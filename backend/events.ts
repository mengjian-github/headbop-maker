const NAME = /^[a-z][a-z0-9_]{1,39}$/;
const ALLOWED = new Set([
  // task_result_shown is the measurement truth the owner asked for: the moment a visitor gets a result.
  "page_view", "task_start", "task_complete", "task_error", "export", "task_result_shown",
  "paywall_shown", "cta_click", "price_view", "first_paid_use",
  "checkout_cancel_return", "checkout_failure_return",
  // The checkout funnel: the buy click (cta_click), the payment page opening (checkout_opened,
  // fired by the Worker when the Stripe session is created), sign-in in the middle of checkout
  // and any failure to open a session. Counts stay aggregate; no session or email ever lands here.
  // checkout_opened and checkout_signin_required are funnel markers the Worker
  // also writes; checkout_error is a trusted server event name and is refused here.
  "checkout_opened", "checkout_signin_required",
  // The owner's funnel for the one-time HD export: preview, intent to export, the quote shown, the buy click and the export's outcome.
  "preview_play", "export_intent", "quote_shown", "buy_click", "export_success", "export_failure",
]);
const PRIVATE_KEY = /^(?:sid|shipsite_sid|session_?id|attempt_?id|checkout_?(ref(erence)?|id|session)|ref|sfr|shipsite_ref|test_?run_?id)$/i;
// Raw page content never lands in aggregate rows: no URLs, titles, referrers or
// query strings, and no free-text prop values.
const RAW_CONTENT_KEY = /^(?:url|raw_?url|href|full_?url|title|page_?title|document_?title|referrer|document_referrer|referer|utm_.*)$/i;
const STRING_VALUE = /^[A-Za-z0-9_.:@/#-]{0,64}$/;

function response(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function handleEvents(request, env) {
  if (request.method !== "POST") return response({ ok: false, error: "method_not_allowed" }, 405);
  if (!sameOrigin(request)) return response({ ok: false, error: "origin_rejected" }, 403);
  if (!env.DB) return response({ ok: false, error: "storage_unavailable" }, 503);
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) {
    return response({ ok: false, error: "unsupported_media_type" }, 415);
  }
  if (Number(request.headers.get("Content-Length") || 0) > 32768) return response({ ok: false, error: "body_too_large" }, 413);

  let event;
  try { event = await request.json(); } catch { return response({ ok: false, error: "invalid_body" }, 400); }
  if (!event || typeof event !== "object" || Array.isArray(event)) return response({ ok: false, error: "invalid_body" }, 400);
  const name = String(event.name || "");
  const path = String(event.path || "/");
  if (!NAME.test(name) || !ALLOWED.has(name)) return response({ ok: false, error: "invalid_event" }, 400);
  if (!path.startsWith("/") || path.startsWith("//") || path.length > 300) return response({ ok: false, error: "invalid_path" }, 400);

  // This site uses aggregate measurement only. Identifiers are never persisted,
  // even if an older or manually crafted client includes them.
  const props: Record<string, string | number | boolean> = {};
  if (event.props && typeof event.props === "object" && !Array.isArray(event.props)) {
    for (const [key, value] of Object.entries(event.props).slice(0, 40)) {
      if (PRIVATE_KEY.test(key) || RAW_CONTENT_KEY.test(key) || !/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key)) continue;
      const v: unknown = value;
      if (typeof v === "string" && STRING_VALUE.test(v)) props[key] = v;
      else if (typeof v === "number" || typeof v === "boolean") props[key] = v;
    }
  }
  // The rendered version is the server's fact, never the browser's claim: drop
  // whatever version a client sent and stamp only the build this Worker runs,
  // from the variable the deploy sets. Omitted when absent.
  delete props.site_version_id;
  const envVersion = String(env.SHIPSITE_EVENT_VERSION ?? "");
  if (/^ver_[a-zA-Z0-9_.-]{1,124}$/.test(envVersion)) props.site_version_id = envVersion;

  // Test traffic never counts as a real signal: every row written outside production is marked, so the
  // funnel readers exclude it (the preview is where the test payments and QA presses run).
  if (env.SHIPSITE_ENVIRONMENT !== "production") props.test = 1;
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props_json, props, occurred_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5)")
      .bind("evt_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16), name, path.split(/[?#]/)[0], JSON.stringify(props), new Date().toISOString()).run();
    return response({ ok: true }, 202);
  } catch (error) {
    console.error("event_store_failed", String(error));
    return response({ ok: false, error: "storage_unavailable" }, 503);
  }
}
