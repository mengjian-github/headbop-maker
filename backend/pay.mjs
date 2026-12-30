// Headbop Maker's own Stripe checkout for the one-time HD export (tier hd-export).
//
// The Worker picks its key, price and webhook secret by the environment it runs
// in ([env.preview] or [env.production] in wrangler.toml), never by which keys
// it finds, so production always charges with the live key and the live price.
//
// A buyer pays once for one local work. The photo and the music never leave the
// device: the Worker only stores an opaque order, the buyer's verified email
// and the work id the page made locally. The right to export that work in HD is
// a grant row, written once per paid Stripe session (idempotent), and every
// HD export asks this Worker for it first.

import { readSession } from "./auth.mjs";
import { settleTrialTask, accessFromReservation, outcomeFromDelivery, coveredFromSince, freeAllowancePer30Days, hitFromCount } from "./trial-task.mjs";

export const TIER = "hd-export";
export const AMOUNT = 199; // cents
export const CURRENCY = "usd";

/** What the free tier gives, as the Worker states it (the page keeps no copy). */
export const FREE_LIMITS = { width: 480, height: 854, maxSeconds: 5, watermark: true, ownMusic: false, templates: "basic", dailyExports: 1 };
/** What the one-time HD export gives. */
export const HD_LIMITS = { width: 1080, height: 1920, maxSeconds: 30, watermark: false, ownMusic: true, templates: "all" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ORDER = /^ord_[0-9a-f]{32}$/;

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
function redirect(location, status = 303) {
  return new Response(null, { status, headers: { Location: location, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function hex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function digest(value) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return hex(hash).slice(0, 16);
}
function sameOrigin(request, url) {
  const origin = request.headers.get("Origin");
  return !origin || origin === url.origin;
}
/** Constant-time string comparison (signature and probe field checks). */
function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

/** The key, price and webhook secret this environment charges with. */
export function paymentSetup(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  const key = (production ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY) || "";
  const price = (production ? env.STRIPE_PRICE_HD_EXPORT : env.STRIPE_TEST_PRICE_HD_EXPORT) || "";
  const product = (production ? env.STRIPE_PRODUCT_HD_EXPORT : env.STRIPE_TEST_PRODUCT_HD_EXPORT) || "";
  const webhookSecret = (production ? env.STRIPE_WEBHOOK_SECRET : env.STRIPE_TEST_WEBHOOK_SECRET) || "";
  // The owner's shared Stripe relay delivers live events signed with OWNER_RELAY_SECRET
  // to /api/pay/relay; it stands in for a direct webhook secret when there is no direct one.
  const relaySecret = typeof env.OWNER_RELAY_SECRET === "string" ? env.OWNER_RELAY_SECRET : "";
  const deliverySecret = webhookSecret || relaySecret;
  const mode = !key ? "setup" : /^sk_live_|^rk_live_/.test(key) ? "live" : "test";
  const keysBound = Boolean(key && price);
  const salesOpen = String(env.PUBLIC_SALES ?? "true").toLowerCase() !== "false";
  // Production sells only with a live key, the live price and a live signed-event
  // delivery secret (direct webhook or the owner's shared relay).
  const ready = salesOpen && keysBound && (production ? mode === "live" && Boolean(deliverySecret) : mode === "test");
  return { production, key, price, product, webhookSecret, keysBound, mode, ready, project: env.SHIPSITE_PROJECT_ID || "" };
}

async function stripe(setup, path, init = {}) {
  const response = await fetch(`https://api.stripe.com${path}`, {
    method: init.method || "GET",
    headers: { Authorization: `Bearer ${setup.key}`, ...(init.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: init.body,
    redirect: "manual",
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

/** Stripe's own webhook signature scheme: HMAC-SHA256 over "<t>.<body>". */
export async function verifyStripeSignature(body, header, secret, tolerance = 300) {
  if (!secret || typeof header !== "string") return false;
  const parts = header.split(",").map((part) => part.trim());
  const timestamp = Number(parts.find((part) => part.startsWith("t="))?.slice(2));
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!Number.isFinite(timestamp) || !signatures.length || Math.abs(Date.now() / 1000 - timestamp) > tolerance) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)));
  return signatures.some((signature) => safeEqual(signature, expected));
}

/**
 * Shared Stripe fulfillment for the signed /api/pay/webhook and the platform
 * relay's /api/pay/relay: takes an ALREADY VERIFIED event (no signature or
 * relay-secret check here) and carries it to the durable order, grant and
 * refund effects. Dedupes by Stripe event id (shared shipsite_relay_events
 * receipt) and by order/business effect (verifyAndGrant's idempotent grant,
 * hb_refunds' refund ids), so a retry or a delivery through either route
 * grants, revokes or cancels exactly once. Returns {received:true} only after
 * the DB writes commit; a transient failure returns {received:false} (or
 * throws) so the caller answers 5xx and the provider retries.
 */
async function ensureRelayEvents(db) {
  // Exact three-column receipt contract used by lib/shipsite-relay.mjs.
  // A receipt is written only after the business writes commit, so a failed
  // delivery stays retryable through either the direct webhook or relay.
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_relay_events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    processed_at_ms INTEGER NOT NULL
  )`).run();
}

async function relayEventSeen(db, eventId) {
  if (typeof eventId !== "string" || !eventId) return false;
  await ensureRelayEvents(db);
  return Boolean(await db.prepare("SELECT event_id FROM shipsite_relay_events WHERE event_id=?").bind(eventId).first());
}

async function recordRelayEvent(db, event) {
  if (typeof event?.id !== "string" || !event.id) return;
  await db.prepare("INSERT OR IGNORE INTO shipsite_relay_events (event_id,event_type,processed_at_ms) VALUES (?,?,?)")
    .bind(event.id, String(event.type || "unknown").slice(0, 120), Date.now()).run();
}

async function applyStripeEvent(event, env) {
  const db = env.DB;
  const setup = paymentSetup(env);
  const object = event?.data?.object || {};
  const orderId = typeof object.metadata?.order_id === "string" ? object.metadata.order_id : "";
  const otherProject = object.metadata?.shipsite_project_id && object.metadata.shipsite_project_id !== setup.project;
  const otherTier = object.metadata?.shipsite_tier_id && object.metadata.shipsite_tier_id !== TIER;
  if (otherProject || otherTier || !ORDER.test(orderId)) {
    return { received: true, ignored: otherProject ? "not_this_site" : otherTier ? "wrong_tier" : "no_order_id" };
  }
  if (!db) throw new Error("stripe_fulfillment_storage_unavailable");
  const order = await db.prepare("SELECT * FROM hb_orders WHERE id=?").bind(orderId).first();
  if (!order) return { received: true, ignored: "unknown_order" };

    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      if (!order.session_id) {
        await db.prepare("UPDATE hb_orders SET session_id=? WHERE id=? AND session_id IS NULL").bind(object.id, order.id).run();
        order.session_id = object.id;
      }
      if (order.session_id !== object.id) {
            return { received: true, ignored: "order_conflict" };
      }
      if (typeof event.livemode === "boolean" && event.livemode !== (setup.mode === "live")) {
            return { received: true, ignored: "mode_mismatch" };
      }
      // A completed checkout with an asynchronous payment is not paid yet.
      // Only the later paid event may create the entitlement.
      if (object.payment_status !== "paid") {
            return { received: true, pending: true };
      }
      const result = await verifyAndGrant(env, setup, order, object.id);
      if (!result.granted && result.reason !== "already") {
        if (result.reason === "unverifiable" || result.reason === "storage_unavailable") throw new Error(`stripe_fulfillment_${result.reason}`);
            return { received: true, ignored: result.reason };
      }
        return { received: true };
    }

    if (event.type === "charge.refunded") {
      if (typeof event.livemode === "boolean" && event.livemode !== (setup.mode === "live")) {
            return { received: true, ignored: "mode_mismatch" };
      }
      const refund = object.refunds?.data?.[0];
      const refundId = typeof refund?.id === "string" ? refund.id : `${object.id}:${object.amount_refunded}`;
      const amount = Number.isFinite(object.amount_refunded) ? object.amount_refunded : order.amount;
      if (!Number.isFinite(amount) || amount <= 0 || amount > order.amount) {
            return { received: true, ignored: "bad_amount" };
      }
      const now = Date.now();
      let duplicate = false;
      if (amount >= order.amount) {
        const inserted = await db.batch([
          db.prepare("INSERT OR IGNORE INTO hb_refunds (id, order_id, amount, created) VALUES (?,?,?,?)").bind(refundId, order.id, amount, now),
          db.prepare("UPDATE hb_orders SET status='refunded', updated=? WHERE id=?").bind(now, order.id),
          db.prepare("UPDATE hb_grants SET status='revoked' WHERE order_id=? AND status='active'").bind(order.id),
        ]);
        duplicate = Number(inserted[0]?.meta?.changes || 0) !== 1;
      } else {
        const inserted = await db.prepare("INSERT OR IGNORE INTO hb_refunds (id, order_id, amount, created) VALUES (?,?,?,?)").bind(refundId, order.id, amount, now).run();
        duplicate = Number(inserted.meta?.changes || 0) !== 1;
      }
      if (!duplicate) await recordEvent(env, "refund", "/", { tier: TIER, amount_usd: amount / 100, currency: order.currency, provider: "stripe", order_id: await digest(order.id), mode: setup.mode });
        return { received: true, ...(duplicate ? { duplicate: true } : {}) };
    }

    if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
      if (order.session_id === object.id && order.status === "pending") {
        await db.prepare("UPDATE hb_orders SET status='canceled', updated=? WHERE id=? AND status='pending'").bind(Date.now(), order.id).run();
            return { received: true };
      }
    }
    return { received: true, ignored: event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed" ? "not_applicable" : "unhandled" };
}

export async function fulfillStripeEvent(event, env) {
  const db = env?.DB;
  if (!db) throw new Error("stripe_fulfillment_storage_unavailable");
  await ensureRelayEvents(db);
  if (await relayEventSeen(db, event?.id)) return { received: true, duplicate: true };
  const result = await applyStripeEvent(event, env);
  // This commit is the receipt shared with the relay module. If applying the
  // event throws, no receipt exists and either delivery path can retry it.
  await recordRelayEvent(db, event);
  return result;
}

async function recordEvent(env, name, path, props) {
  if (!env.DB) return;
  // Trusted server commerce events carry an evs_ id (never evt_, which is for
  // page events and is the only prefix the browser route may produce).
  const id = TRUSTED_EVENT_NAMES.has(name)
    ? "evs_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16)
    : "evt_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  // The rendered version comes from the deployment (env), never from any
  // browser or caller-supplied prop. Omitted when the variable is absent.
  const stored = { ...props };
  delete stored.site_version_id;
  const envVersion = String(env.SHIPSITE_EVENT_VERSION ?? "");
  if (/^ver_[a-zA-Z0-9_.-]{1,124}$/.test(envVersion)) stored.site_version_id = envVersion;
  if (env.SHIPSITE_ENVIRONMENT !== "production") stored.test = 1;
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props_json, props, occurred_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5)")
      .bind(id, name, path, JSON.stringify(stored), new Date().toISOString()).run();
  } catch (error) {
    console.error("commerce_event_failed", String(error));
  }
}

// The server's trusted commerce events: only Worker code may write these, and
// each carries an evs_ id. The browser events route refuses the names.
const TRUSTED_EVENT_NAMES = new Set([
  "checkout_started", "checkout_completed", "purchase", "refund", "paid_task",
  "checkout_error", "checkout_expired", "payment_failed",
]);

/**
 * Re-read the original checkout from Stripe with this environment's key, check
 * every binding, and grant the right to export once. The same code serves the
 * buyer's return and the signed webhook, so a duplicate callback grants nothing.
 */
export async function verifyAndGrant(env, setup, order, sessionId) {
  // The real site only ever entitles on a live key: whatever else matches, a
  // test-mode session never grants on production, and a production Worker that
  // is not on a live key grants nothing at all.
  if (setup.production && setup.mode !== "live") return { granted: false, reason: "not_live" };
  // A refunded or cancelled order is closed: a late or replayed paid event for
  // it (out-of-order delivery) must never open the right to export again.
  if (order.status !== "pending" && order.status !== "paid") return { granted: false, reason: "order_closed" };
  const got = await stripe(setup, `/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=line_items.data.price`);
  if (!got.ok) return { granted: false, reason: "unverifiable" };
  const session = got.data || {};
  const prices = (session.line_items?.data || []).map((item) => item.price?.id);
  const bound =
    session.id === order.session_id &&
    session.mode === "payment" &&
    session.client_reference_id === order.id &&
    session.metadata?.order_id === order.id &&
    session.metadata?.shipsite_project_id === setup.project &&
    session.metadata?.shipsite_tier_id === TIER &&
    session.metadata?.work_id === order.work_id &&
    String(session.customer_email || "").toLowerCase() === order.user_email &&
    session.amount_total === order.amount &&
    session.currency === order.currency &&
    prices.length === 1 && prices[0] === setup.price;
  if (!bound) return { granted: false, reason: "mismatch" };
  if (session.status === "expired") return { granted: false, reason: "expired" };
  if (session.status !== "complete" || session.payment_status !== "paid") return { granted: false, reason: "pending" };
  if (!env.DB) return { granted: false, reason: "storage_unavailable" };
  const now = Date.now();
  const results = await env.DB.batch([
    // A refunded or expired order is never granted again by a replayed callback.
    env.DB.prepare("UPDATE hb_orders SET status='paid', payment_intent=?, updated=? WHERE id=? AND status IN ('pending','paid')").bind(typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null, now, order.id),
    env.DB.prepare("INSERT OR IGNORE INTO hb_grants (id, order_id, user_email, work_id, tier, mode, amount, currency, status, created, user_sub) VALUES (?,?,?,?,?,?,?,?,'active',?,?)")
      .bind(`${setup.mode}:${session.id}`, order.id, order.user_email, order.work_id, TIER, setup.mode, order.amount, order.currency, now, order.user_sub || null),
  ]);
  const granted = Number(results[1]?.meta?.changes || 0) === 1;
  if (granted) {
    await recordEvent(env, "purchase", "/", { tier: TIER, amount_usd: order.amount / 100, currency: order.currency, provider: "stripe", order_id: await digest(order.id), mode: setup.mode });
    await recordEvent(env, "entitlement_granted", "/", { tier: TIER, provider: "stripe", order_id: await digest(order.id), mode: setup.mode });
  }
  return { granted, reason: granted ? "granted" : "already" };
}

export async function pay(request, env) {
  const url = new URL(request.url);
  const route = url.pathname.slice(9); // after "/api/pay/"
  const query = url.searchParams;
  const setup = paymentSetup(env);
  const db = env.DB;
  const post = request.method === "POST";

  if (route === "status") {
    return json({
      keysBound: setup.keysBound,
      mode: setup.mode,
      ready: setup.ready,
      project: setup.project,
      products: setup.product ? [setup.product] : [],
      tier: TIER,
      amount_usd: AMOUNT / 100,
      currency: CURRENCY,
      one_time: true,
      free: FREE_LIMITS,
      hd: HD_LIMITS,
    });
  }

  if (route === "relay") {
    if (!post) return json({ error: "method_not_allowed" }, 405);
    // The relay answers only a signed liveness probe. The signing secret is
    // provisioned separately as the OWNER_RELAY_SECRET Worker secret: without
    // it this endpoint fails closed and answers 403 — never a 5xx — so a
    // misconfigured Worker cannot be mistaken for a transient provider fault.
    const secret = typeof env.OWNER_RELAY_SECRET === "string" ? env.OWNER_RELAY_SECRET : "";
    if (!secret) return json({ error: "relay_not_configured" }, 403);
    // Freshness and the HMAC-SHA256 signature over "<seconds>.<raw UTF-8 body>"
    // are checked first, before any field of the body is read.
    const raw = await request.text();
    const header = request.headers.get("stripe-signature") || "";
    const validSignature = await verifyStripeSignature(raw, header, secret);
    if (!validSignature) return json({ error: "invalid_signature" }, 400);
    let probe;
    try { probe = JSON.parse(raw); } catch { return json({ error: "invalid_body" }, 400); }
    // Only this signed probe may carry type/project/host without a transaction
    // id or data. The fields are compared against the configured project and
    // the configured origin's hostname — never values inferred from the probe —
    // so a forged or cross-site probe is refused with 403.
    const isProbe =
      probe?.type === "shipsite.relay.probe" &&
      typeof probe?.id !== "string" &&
      probe?.data === undefined;
    if (!isProbe) return json({ error: "unsupported_event" }, 400);
    const configuredProject = env.SHIPSITE_PROJECT_ID || "";
    const configuredHost = (() => {
      try { return new URL(env.NEXT_PUBLIC_SITE_URL || "").hostname; } catch { return ""; }
    })();
    const projectMatches = constantTimeEqual(String(probe.project ?? ""), configuredProject);
    const hostMatches = constantTimeEqual(String(probe.host ?? ""), configuredHost);
    if (!configuredProject || !configuredHost || !projectMatches || !hostMatches) {
      return json({ error: "relay_refused" }, 403);
    }
    // A verified probe answers 204 with the configured hostname and performs no
    // business writes: no orders, no grants, no events.
    return new Response(null, {
      status: 204,
      headers: { "X-Shipsite-Relay-Host": configuredHost, "Cache-Control": "no-store" },
    });
  }

  if (route === "checkout") {
    if (!post && request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
    if (!sameOrigin(request, url)) return json({ error: "origin_rejected" }, 403);
    // The contract sells exactly one plan, the one-time hd-export. A request for
    // any other plan, or for a period the contract does not sell, is refused
    // here — before a session, an order or a provider call exists — so an
    // alternate tier id can never be turned into a checkout.
    let body = null;
    if (post) {
      const raw = await request.text();
      if (raw) { try { body = JSON.parse(raw); } catch { return json({ error: "invalid_body" }, 400); } }
    }
    const pick = (k) => (body ? (typeof body[k] === "string" ? body[k] : "") : (query.get(k) || ""));
    // A browser that navigates here (a link or a form) must never stop on bare
    // JSON: every terminal answer for it is a redirect back to the tool, where
    // the purchase can continue. The page's own fetch calls keep the JSON.
    const accept = request.headers.get("Accept") || "";
    const browser = (request.headers.get("Sec-Fetch-Mode") || "").toLowerCase() === "navigate" || accept.includes("text/html");
    const failCheckout = async (reason, status) => {
      await recordEvent(env, "checkout_error", "/", { tier: TIER, reason, stage: "open" });
      return browser ? redirect("/?hb_pay=failed", 303) : json({ error: reason }, status);
    };
    const plan = pick("plan") || TIER;
    if (plan !== TIER) {
      await recordEvent(env, "checkout_error", "/", { reason: "unknown_plan", stage: "open" });
      return browser ? redirect("/?hb_pay=failed", 303) : json({ error: "unknown_plan" }, 400);
    }
    const period = (pick("period") || pick("interval")).toLowerCase();
    if (period && !["one_time", "once", "payment"].includes(period)) return failCheckout("wrong_period", 400);
    if (!setup.ready) return failCheckout("payments_not_configured", 503);
    const session = await readSession(request, env, url);
    if (!session) {
      const workId = query.get("work_id") || "";
      const returnTo = `/?hb_buy=1&plan=${encodeURIComponent(plan)}${workId ? `&work_id=${encodeURIComponent(workId)}` : ""}`;
      const signIn = `/api/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`;
      await recordEvent(env, "checkout_signin_required", "/", { tier: TIER, reason: "sign_in_required", stage: "signin" });
      // A browser navigation gets a page flow (sign in, then back to checkout
      // for this same plan and work); the page's own fetch calls keep the JSON.
      if (browser) return redirect(signIn, 302);
      return json({ error: "sign_in_required", sign_in: signIn }, 401);
    }
    if (!db) return failCheckout("storage_unavailable", 503);
    const workId = pick("work_id");
    if (!UUID.test(workId)) return failCheckout("invalid_work", 400);
    const label = pick("work_label").replace(/[^\x20-\x7e]/g, "").slice(0, 120);
    const orderId = "ord_" + crypto.randomUUID().replaceAll("-", "");
    const now = Date.now();
    await db.prepare("INSERT INTO hb_orders (id, user_email, work_id, work_label, provider, mode, amount, currency, status, created, updated, user_sub) VALUES (?,?,?,?,?,?,?,?,'pending',?,?,?)")
      .bind(orderId, session.email, workId, label, "stripe", setup.mode, AMOUNT, CURRENCY, now, now, session.sub).run();
    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("line_items[0][price]", setup.price);
    form.set("line_items[0][quantity]", "1");
    form.set("client_reference_id", orderId);
    form.set("customer_email", session.email);
    form.set("success_url", `${url.origin}/api/pay/return?order=${orderId}&session_id={CHECKOUT_SESSION_ID}`);
    form.set("cancel_url", `${url.origin}/api/pay/cancel?order=${orderId}`);
    for (const [key, value] of [["order_id", orderId], ["shipsite_project_id", setup.project], ["shipsite_tier_id", TIER], ["work_id", workId]]) {
      form.set(`metadata[${key}]`, value);
      form.set(`payment_intent_data[metadata][${key}]`, value);
    }
    const created = await stripe(setup, "/v1/checkout/sessions", { method: "POST", body: form.toString() });
    const sessionId = typeof created.data?.id === "string" ? created.data.id : "";
    if (!created.ok || !sessionId || typeof created.data?.url !== "string") {
      await db.prepare("UPDATE hb_orders SET status='canceled', updated=? WHERE id=?").bind(Date.now(), orderId).run();
      console.error("checkout_create_failed", created.status, String(created.data?.error?.message || ""));
      await recordEvent(env, "checkout_error", "/", { tier: TIER, reason: "checkout_unavailable", stage: "create", mode: setup.mode });
      return browser ? redirect("/?hb_pay=failed", 303) : json({ error: "checkout_unavailable" }, 502);
    }
    await db.prepare("UPDATE hb_orders SET session_id=?, updated=? WHERE id=?").bind(sessionId, Date.now(), orderId).run();
    const startedProps = { tier: TIER, amount_usd: AMOUNT / 100, currency: CURRENCY, provider: "stripe", order_id: await digest(orderId), mode: setup.mode };
    await recordEvent(env, "checkout_started", "/", startedProps);
    // The hosted payment page actually opened (this navigation or the fetch
    // caller following {url}): the funnel's second step.
    await recordEvent(env, "checkout_opened", "/", { tier: TIER, provider: "stripe", mode: setup.mode });
    if (browser) return redirect(created.data.url, 303);
    return json({ url: created.data.url, order_id: orderId });
  }

  if (route === "return") {
    const orderId = query.get("order") || "";
    const sessionId = query.get("session_id") || "";
    if (!ORDER.test(orderId)) return redirect("/?hb_pay=failed");
    const session = await readSession(request, env, url);
    if (!session) return redirect(`/api/auth/google/start?returnTo=${encodeURIComponent(url.pathname + url.search)}`);
    const order = db ? await db.prepare("SELECT * FROM hb_orders WHERE id=?").bind(orderId).first() : null;
    // The order belongs to the signed-in buyer, and the session id is the one saved for it.
    if (!order || order.user_email !== session.email || !sessionId || order.session_id !== sessionId) return redirect(`/?hb_pay=failed&order=${orderId}`);
    // The return never grants on its own: it re-runs the same durable, idempotent
    // verification the signed webhook uses, and only that can write a grant.
    const result = await verifyAndGrant(env, setup, order, sessionId);
    // A settlement the worker cannot make (storage or a provider outage) must be
    // retried, not reported as paid: the buyer lands on a retryable pending state
    // instead of a success the verification never completed.
    const unverifiable = result.reason === "storage_unavailable" || result.reason === "unverifiable";
    if (unverifiable) return redirect(`/?hb_pay=pending&order=${orderId}`);
    if (result.granted || result.reason === "already") return redirect(`/?hb_paid=${orderId}`);
    if (result.reason === "pending") return redirect(`/?hb_pay=pending&order=${orderId}`);
    return redirect(`/?hb_pay=failed&order=${orderId}`);
  }

  if (route === "cancel") {
    const orderId = query.get("order") || "";
    const session = await readSession(request, env, url);
    const order = db && ORDER.test(orderId) ? await db.prepare("SELECT * FROM hb_orders WHERE id=?").bind(orderId).first() : null;
    if (order && session && order.user_email === session.email && order.status === "pending") {
      await recordEvent(env, "checkout_cancel_return", "/", { tier: TIER, provider: "stripe", order_id: await digest(order.id), mode: setup.mode });
    }
    return redirect(`/?hb_pay=cancelled&order=${ORDER.test(orderId) ? orderId : ""}`);
  }

  if (route === "webhook") {
    if (!post) return json({ error: "method_not_allowed" }, 405);
    // Order of checks: method → body read → signature. A wrong or missing
    // signature is a refusal the provider must not retry: it is answered 400
    // before any configuration, storage or processing check, so a 5xx can never
    // mask it. Reading the body first also means a bad payload can never throw
    // before we answer (500 handler_error).
    const raw = await request.text();
    const header = request.headers.get("stripe-signature") || "";
    const validSignature = await verifyStripeSignature(raw, header, setup.webhookSecret);
    if (!validSignature) return json({ error: "invalid_signature" }, 400);
    // A valid signature can only come from this site's secret, so the endpoint
    // is configured: everything past here is processing, not configuration.
    let event;
    try { event = JSON.parse(raw); } catch { return json({ error: "invalid_body" }, 400); }
    // The verified event goes through the shared fulfillment, so the direct
    // webhook and the platform relay dedupe against one another by Stripe
    // event id and by order/business effect.
    let outcome;
    try {
      outcome = await fulfillStripeEvent(event, env);
    } catch {
      return json({ error: "verification_unavailable" }, 503);
    }
    if (outcome && outcome.received === true) {
      if (outcome.ignored) return json({ ignored: outcome.ignored });
      return outcome.duplicate ? json({ received: true, duplicate: true }) : json({ received: true });
    }
    return json({ error: "verification_unavailable" }, 503);
  }

  if (route === "entitlement") {
    if (!post) return json({ error: "method_not_allowed" }, 405);
    if (!sameOrigin(request, url)) return json({ error: "origin_rejected" }, 403);
    const session = await readSession(request, env, url);
    if (!session) return json({ error: "sign_in_required" }, 401);
    let body;
    try { body = await request.json(); } catch { return json({ error: "invalid_body" }, 400); }
    const workId = typeof body?.work_id === "string" ? body.work_id : "";
    if (!UUID.test(workId)) return json({ error: "invalid_work" }, 400);
    const row = db ? await db.prepare("SELECT g.order_id, g.created, o.work_label FROM hb_grants g LEFT JOIN hb_orders o ON o.id=g.order_id WHERE g.user_email=? AND g.work_id=? AND g.tier=? AND g.mode=? AND g.status='active' ORDER BY g.created DESC LIMIT 1")
      .bind(session.email, workId, TIER, setup.mode).first() : null;
    // One server-only trial_task measurement row per logical job (this entitlement check).
    // access comes from the entitlement actually reserved for this work (grant incl. packs),
    // never from lane, page copy, price or current plan. Replays are idempotent (INSERT OR IGNORE).
    // outcome is "ok" only for a usable delivery — this settlement only succeeds when a
    // reservation (or its absence) was read and answered; storage failure throws and
    // settles nothing, so an error answer settles an "error" row instead.
    const allowance = freeAllowancePer30Days(FREE_LIMITS);
    try {
      await settleTrialTask(env, {
        projectId: env.SHIPSITE_PROJECT_ID || "",
        stableJobId: `entitlement:${session.email}:${workId}`,
        access: accessFromReservation(row ? `hd-export:${row.order_id}` : null),
        outcome: outcomeFromDelivery({ usable: true }),
        costMicros: null,        // no USD charged by this Worker; unknown -> null, never 0 by guess
        allowance,
        hit: hitFromCount(0, allowance), // 0 exports measured in this check; 0 is the truth (not yet at the allowance)
        coveredFrom: coveredFromSince(env.SHIPSITE_ENVIRONMENT === "production", new Date().toISOString()),
        occurredAt: new Date().toISOString(),
        props: { route: "entitlement", test: env.SHIPSITE_ENVIRONMENT !== "production" ? 1 : 0 },
        path: "/api/pay/entitlement",
      });
    } catch (err) {
      if (err && err.message === "storage_unavailable") {
        try {
          await settleTrialTask(env, {
            projectId: env.SHIPSITE_PROJECT_ID || "",
            stableJobId: `entitlement:${session.email}:${workId}`,
            access: accessFromReservation(row ? `hd-export:${row.order_id}` : null),
            outcome: outcomeFromDelivery({ usable: false }),
            costMicros: null,
            allowance,
            hit: hitFromCount(0, allowance),
            coveredFrom: coveredFromSince(false, null),
            occurredAt: new Date().toISOString(),
            props: { route: "entitlement", test: env.SHIPSITE_ENVIRONMENT !== "production" ? 1 : 0 },
            path: "/api/pay/entitlement",
          });
        } catch { /* storage is down; the answer below reports it */ }
      } else {
        throw err; // never swallow a real defect (e.g. a missing project id)
      }
    }
    return json({
      entitled: Boolean(row),
      trial_task: "ok",
      tier: row ? TIER : "free",
      limits: row ? HD_LIMITS : FREE_LIMITS,
      order: row ? { id: row.order_id, created: row.created, label: row.work_label || "" } : null,
    });
  }

  if (route === "recover") {
    if (!post) return json({ error: "method_not_allowed" }, 405);
    if (!sameOrigin(request, url)) return json({ error: "origin_rejected" }, 403);
    const session = await readSession(request, env, url);
    if (!session) return json({ error: "sign_in_required" }, 401);
    let body;
    try { body = await request.json(); } catch { return json({ error: "invalid_body" }, 400); }
    const orderId = typeof body?.order_id === "string" ? body.order_id : "";
    if (!ORDER.test(orderId) || !db) return json({ error: "order_not_found" }, 404);
    const order = await db.prepare("SELECT * FROM hb_orders WHERE id=?").bind(orderId).first();
    if (!order || order.user_email !== session.email) return json({ error: "order_not_found" }, 404);
    if (!order.session_id) return json({ status: order.status, granted: false, reason: "no_checkout" });
    const result = await verifyAndGrant(env, setup, order, order.session_id);
    return json({ status: result.granted || result.reason === "already" ? "paid" : order.status, granted: result.granted, reason: result.reason, work_id: order.work_id });
  }

  if (route === "orders") {
    const session = await readSession(request, env, url);
    if (!session) return json({ error: "sign_in_required" }, 401);
    const rows = db ? await db.prepare("SELECT id, work_id, work_label, amount, currency, status, created FROM hb_orders WHERE user_email=? AND mode=? ORDER BY created DESC LIMIT 20").bind(session.email, setup.mode).all() : { results: [] };
    return json({ orders: rows.results || [] });
  }

  // Always answers, even to a signed-out visitor with no session and no DB row:
  // the free plan and its limits are stated, never the 404 page (QA: /api/pay/plan).
  if (route === "plan") {
    const session = await readSession(request, env, url);
    let entitled = false;
    if (session && db) {
      const row = await db.prepare("SELECT id FROM hb_grants WHERE user_email=? AND mode=? AND status='active' LIMIT 1")
        .bind(session.email, setup.mode).first();
      entitled = Boolean(row);
    }
    return json({
      paid: entitled,
      signed_in: Boolean(session),
      plan: entitled ? TIER : "free",
      limits: entitled ? HD_LIMITS : FREE_LIMITS,
      // Exports are client-side and anonymous; there is no per-user counter to
      // report, so the page reads its own usage and the Worker reports its own.
      used: 0,
    });
  }

  return json({ error: "not_found" }, 404);
}
