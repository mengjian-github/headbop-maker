const CORS = {
  "Access-Control-Allow-Origin": "same-origin",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

function cleanEmail(value) {
  const email = String(value ?? "").trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

async function sourceHash(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`headbop-contact:${ip}`));
  return [...new Uint8Array(bytes)].map((n) => n.toString(16).padStart(2, "0")).join("");
}

export async function handleContact(request, env) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed", message: "Send the contact form from the contact page." }, 405);
  if (!sameOrigin(request)) return json({ ok: false, error: "invalid_request", message: "This form only accepts messages from Headbop Maker." }, 403);
  if (!env.DB) return json({ ok: false, error: "contact_write_failed", message: "Message storage is temporarily unavailable. Please try again later." }, 503);

  const now = Math.floor(Date.now() / 1000);
  const hash = await sourceHash(request);
  let admission;
  try {
    // Reserve the rate-limit slot before reading the body. The conditional insert
    // is atomic in D1, so simultaneous requests cannot all pass a COUNT first.
    admission = await env.DB.prepare(
      "INSERT INTO contact_rate_limits (source_hash, created_at) SELECT ?, ? WHERE (SELECT COUNT(*) FROM contact_rate_limits WHERE source_hash = ? AND created_at >= ?) < 5"
    ).bind(hash, now, hash, now - 600).run();
  } catch (error) {
    console.error("contact_rate_limit_failed", String(error));
    return json({ ok: false, error: "contact_write_failed", message: "The message could not be stored. Please try again later." }, 503);
  }
  if (!admission?.meta?.changes) {
    const response = json({ ok: false, error: "rate_limited", message: "Five messages were sent recently. Please wait ten minutes and try again." }, 429);
    response.headers.set("Retry-After", "600");
    return response;
  }

  const contentType = request.headers.get("Content-Type") || "";
  if (!/^application\/json\b|^application\/x-www-form-urlencoded\b|^multipart\/form-data\b/i.test(contentType)) {
    return json({ ok: false, error: "invalid_request", message: "Send the form as JSON or form data." }, 415);
  }
  let data;
  try {
    if (/^application\/json\b/i.test(contentType)) data = await request.json();
    else data = Object.fromEntries((await request.formData()).entries());
  } catch {
    return json({ ok: false, error: "invalid_request", message: "The message could not be read. Please try again." }, 400);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return json({ ok: false, error: "invalid_request", message: "The message could not be read. Please try again." }, 400);
  }
  const name = String(data.name ?? "").trim().slice(0, 120);
  const message = String(data.message ?? "").trim();
  const email = cleanEmail(data.email);
  if (!message) return json({ ok: false, error: "invalid_request", message: "Write a message before sending." }, 400);
  if (message.length > 2000) return json({ ok: false, error: "invalid_request", message: "Keep the message to 2,000 characters or fewer." }, 400);
  if (String(data.email ?? "").trim() && !email) return json({ ok: false, error: "invalid_request", message: "Enter a valid reply email or leave it blank." }, 400);

  const id = "msg_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  try {
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, message, email, path, payload) VALUES (?, ?, ?, '/contact/', ?)")
      .bind(id, message, email, JSON.stringify({ name, email: email ?? "", message })).run();
    await env.DB.prepare("DELETE FROM contact_rate_limits WHERE created_at < ?").bind(now - 86400).run();
    return json({ ok: true, id }, 201);
  } catch (error) {
    console.error("contact_store_failed", String(error));
    return json({ ok: false, error: "contact_write_failed", message: "The message could not be stored. Please try again later." }, 503);
  }
}
