// Headbop Maker's own Stripe checkout for the one-time HD export (tier hd_export).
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

export const TIER = "hd_export";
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
/**
 * A browser that followed a link here (click, address bar) is never handed a raw
 * JSON error: it gets a small page of the site's own in plain words, with the way
 * back. A fetch call (the checkout button's own) stays on the JSON answer — this
 * only fires on a real navigation request.
 */
function htmlPage(title, message, backHref = "/pricing/") {
  const safe = String(backHref);
  const esc = (text) => String(text)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const body = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)}</title>
<style>body{margin:0;background:#1D2129;color:#ECEEF2;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:36rem;margin:0 auto;padding:3rem 1.25rem}h1{font-size:1.5rem;line-height:1.3;margin:0 0 .75rem}
p{margin:0 0 1.25rem;color:#C7CCD4}a{display:inline-block;padding:.7rem 1.1rem;border-radius:8px;background:#C81E3C;color:#fff;
font-weight:600;text-decoration:none}a:hover{background:#a8182f}</style></head>
<body><main><h1>${esc(title)}</h1><p>${esc(message)}</p><a href="${esc(safe)}">${safe === "/pricing/" ? "Back to pricing" : "Back to the site"}</a></main></body></html>`;
  return new Response(body, { status: 200, headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
  } });
}
/** Is this a browser opening an address by hand or by a click, not the page's own fetch? */
function browserNavigation(request) {
  const mode = request.headers.get("sec-fetch-mode") || "";
  const accept = request.headers.get("accept") || "";
  return mode === "navigate" || (mode === "" && accept.includes("text/html"));
}
/** The one message the site gives a visitor who lands on a checkout address that is not open yet. */
const CHECKOUT_CLOSED = "Checkout is not open yet: the payment keys are not bound and sales are paused, so no payment can be taken. The free plan keeps working — preview and your basic export stay as they are. When sales open, this buy button works straight away.";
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

/** The key, price and webhook secret this environment charges with. */
export function paymentSetup(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  const key = (production ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY) || "";
  const price = (production ? env.STRIPE_PRICE_HD_EXPORT : env.STRIPE_TEST_PRICE_HD_EXPORT) || "";
  const product = (production ? env.STRIPE_PRODUCT_HD_EXPORT : env.STRIPE_TEST_PRODUCT_HD_EXPORT) || "";
  const webhookSecret = (production ? env.STRIPE_WEBHOOK_SECRET : env.STRIPE_TEST_WEBHOOK_SECRET) || "";
  const mode = !key ? "setup" : /^sk_live_|^rk_live_/.test(key) ? "live" : "test";
  const keysBound = Boolean(key && price);
  const salesOpen = String(env.PUBLIC_SALES ?? "true").toLowerCase() !== "false";
  // Production sells only with a live key, the live price and a live webhook secret.
  const ready = salesOpen && keysBound && (production ? mode === "live" && Boolean(webhookSecret) : mode === "test");
  return { production, key, price, product, webhookSecret, keysBound, mode, ready, amount: AMOUNT, project: env.SHIPSITE_PROJECT_ID || "" };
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

async function recordEvent(env, name, path, props) {
  if (!env.DB) return;
  const stored = { ...props };
  if (env.SHIPSITE_ENVIRONMENT !== "production") stored.test = 1;
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props_json, props, occurred_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5)")
      .bind("evt_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16), name, path, JSON.stringify(stored), new Date().toISOString()).run();
  } catch (error) {
    console.error("commerce_event_failed", String(error));
  }
}

/**
 * Re-read the original checkout from Stripe with this environment's key, check
 * every binding, and grant the right to export once. The same code serves the
 * buyer's return and the signed webhook, so a duplicate callback grants nothing.
 */
export async function verifyAndGrant(env, setup, order, sessionId) {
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
    env.DB.prepare("UPDATE hb_orders SET status='paid', updated=? WHERE id=? AND status IN ('pending','paid')").bind(now, order.id),
    env.DB.prepare("INSERT OR IGNORE INTO hb_grants (id, order_id, user_email, work_id, tier, mode, amount, currency, status, created) VALUES (?,?,?,?,?,?,?,?,'active',?)")
      .bind(`${setup.mode}:${session.id}`, order.id, order.user_email, order.work_id, TIER, setup.mode, order.amount, order.currency, now),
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
  // A visitor who opens a checkout address by clicking it gets a page of this
  // site in plain words, never a raw JSON error (see htmlPage above). The
  // page's own fetch calls carry neither Sec-Fetch-Mode: navigate nor an
  // HTML Accept header, so they keep the JSON answer below.
  const opened = browserNavigation(request);

  if (route === "status") {
    // One tier today (TIER); plan_ready per tier is what the page's buy
    // control reads to decide whether the checkout link may be offered —
    // exactly the condition under which the checkout route below opens a
    // session (keys bound, sales open, mode set, amount present).
    const planReady = Boolean(setup.ready && setup.key && setup.amount);
    return json({
      keysBound: setup.keysBound,
      mode: setup.mode,
      ready: setup.ready,
      plan_ready: planReady,
      tiers: { [TIER]: { planReady: planReady } },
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

  if (route === "checkout") {
    // A visitor who opens this address by clicking gets a page of this site in
    // plain words, never a raw JSON error; the button's own fetch carries
    // neither Sec-Fetch-Mode: navigate nor an HTML Accept, so it keeps JSON.
    if (!post) return opened
      ? htmlPage("Checkout is not open yet", CHECKOUT_CLOSED)
      : json({ error: "method_not_allowed" }, 405);
    if (!sameOrigin(request, url)) return json({ error: "origin_rejected" }, 403);
    if (!setup.ready) return opened
      ? htmlPage("Checkout is not open yet", CHECKOUT_CLOSED)
      : json({ error: "payments_not_configured" }, 503);
    const session = await readSession(request, env, url);
    if (!session) {
      return json({ error: "sign_in_required", sign_in: `/api/auth/google/start?returnTo=${encodeURIComponent("/?hb_buy=1")}` }, 401);
    }
    if (!db) return json({ error: "storage_unavailable" }, 503);
    let body;
    try { body = await request.json(); } catch { return json({ error: "invalid_body" }, 400); }
    const workId = typeof body?.work_id === "string" ? body.work_id : "";
    if (!UUID.test(workId)) return json({ error: "invalid_work" }, 400);
    const label = typeof body?.work_label === "string" ? body.work_label.replace(/[^\x20-\x7e]/g, "").slice(0, 120) : "";
    const orderId = "ord_" + crypto.randomUUID().replaceAll("-", "");
    const now = Date.now();
    await db.prepare("INSERT INTO hb_orders (id, user_email, work_id, work_label, provider, mode, amount, currency, status, created, updated) VALUES (?,?,?,?,?,?,?,?,'pending',?,?)")
      .bind(orderId, session.email, workId, label, "stripe", setup.mode, AMOUNT, CURRENCY, now, now).run();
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
      return json({ error: "checkout_unavailable" }, 502);
    }
    await db.prepare("UPDATE hb_orders SET session_id=?, updated=? WHERE id=?").bind(sessionId, Date.now(), orderId).run();
    await recordEvent(env, "checkout_started", "/", { tier: TIER, amount_usd: AMOUNT / 100, currency: CURRENCY, provider: "stripe", order_id: await digest(orderId), mode: setup.mode });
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
    const result = await verifyAndGrant(env, setup, order, sessionId);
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
    const raw = await request.text();
    // The signature check comes first, whatever the setup: a mismatch is a
    // refusal (400), never a server failure, so the provider stops retrying
    // an event that was signed with the wrong secret. With no secret on the
    // Worker nothing can match, so every delivery is refused the same way.
    if (!(await verifyStripeSignature(raw, request.headers.get("stripe-signature"), setup.webhookSecret))) return json({ error: "invalid_signature" }, 400);
    let event;
    try { event = JSON.parse(raw); } catch { return json({ error: "invalid_body" }, 400); }
    const object = event?.data?.object || {};
    const orderId = typeof object.metadata?.order_id === "string" ? object.metadata.order_id : "";
    const otherProject = object.metadata?.shipsite_project_id && object.metadata.shipsite_project_id !== setup.project;
    if (otherProject || !db || !ORDER.test(orderId)) return json({ received: true, ignored: "not_this_site" });
    const order = await db.prepare("SELECT * FROM hb_orders WHERE id=?").bind(orderId).first();
    if (!order) return json({ received: true, ignored: "unknown_order" });

    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      if (!order.session_id) {
        await db.prepare("UPDATE hb_orders SET session_id=? WHERE id=? AND session_id IS NULL").bind(object.id, order.id).run();
        order.session_id = object.id;
      }
      if (order.session_id !== object.id) return json({ received: true, ignored: "order_conflict" });
      const result = await verifyAndGrant(env, setup, order, object.id);
      return json({ received: true, granted: result.granted, reason: result.reason });
    }

    if (event.type === "charge.refunded") {
      const refund = object.refunds?.data?.[0];
      const refundId = typeof refund?.id === "string" ? refund.id : `${object.id}:${object.amount_refunded}`;
      const amount = Number.isFinite(object.amount_refunded) ? object.amount_refunded : order.amount;
      const inserted = await db.prepare("INSERT OR IGNORE INTO hb_refunds (id, order_id, amount, created) VALUES (?,?,?,?)").bind(refundId, order.id, amount, Date.now()).run();
      if (Number(inserted.meta?.changes || 0) !== 1) return json({ received: true, ignored: "duplicate_refund" });
      await recordEvent(env, "refund", "/", { tier: TIER, amount_usd: amount / 100, currency: order.currency, provider: "stripe", order_id: await digest(order.id), mode: setup.mode });
      if (amount >= order.amount) {
        // A refunded order no longer carries the right to export in HD.
        await db.batch([
          db.prepare("UPDATE hb_orders SET status='refunded', updated=? WHERE id=?").bind(Date.now(), order.id),
          db.prepare("UPDATE hb_grants SET status='revoked' WHERE order_id=? AND status='active'").bind(order.id),
        ]);
      }
      return json({ received: true, refunded: true });
    }

    if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
      if (order.session_id === object.id && order.status === "pending") {
        await db.prepare("UPDATE hb_orders SET status='canceled', updated=? WHERE id=? AND status='pending'").bind(Date.now(), order.id).run();
      }
      return json({ received: true });
    }
    return json({ received: true, ignored: "unhandled" });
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
        access: accessFromReservation(row ? `hd_export:${row.order_id}` : null),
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
            access: accessFromReservation(row ? `hd_export:${row.order_id}` : null),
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

  return json({ error: "not_found" }, 404);
}
