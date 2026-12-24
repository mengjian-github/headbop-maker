const lifetime = 7 * 86400;

async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The signed-in account for a request, or null. Reads both the standard
 * shipsite_sessions rows the auth module writes (token_hash = SHA-256 hex of
 * the shipsite_session cookie token, expires_at an ISO timestamp) and the
 * site's earlier legacy rows (id = the cookie value itself, expires epoch ms,
 * host-bound profile JSON), so sessions created before the mount stay valid.
 */
export async function readSession(request, env, url) {
  const token = (request.headers.get('cookie') || '').split(/; */).find(s => s.startsWith('shipsite_session='))?.slice(17) || '';
  if (!token || !env.DB) return null;
  try {
    const tokenHash = await sha256Hex(token);
    let std = null;
    try {
      std = await env.DB.prepare('SELECT user_email, user_sub FROM shipsite_sessions WHERE token_hash=? AND expires_at>?')
        .bind(tokenHash, new Date().toISOString()).first();
    } catch { /* table not yet carrying the standard columns */ }
    if (std) {
      const email = String(std.user_email || '').trim().toLowerCase();
      if (!email) return null;
      // The standard session row carries no profile: name and picture live in
      // shipsite_auth_identities, keyed by the session's user_sub.
      let name = '', picture = '';
      try {
        const ident = await env.DB.prepare('SELECT name, picture FROM shipsite_auth_identities WHERE user_sub=? LIMIT 1')
          .bind(std.user_sub || '').first();
        name = typeof ident?.name === 'string' ? ident.name : '';
        picture = typeof ident?.picture === 'string' ? ident.picture : '';
      } catch {}
      return { email, name, picture };
    }
    const row = await env.DB.prepare('SELECT profile FROM shipsite_sessions WHERE id=? AND expires>? AND host=?').bind(token, Date.now(), url.host).first();
    if (!row) return null;
    const profile = JSON.parse(row.profile);
    const email = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
    return email ? { email, name: typeof profile.name === 'string' ? profile.name : '', picture: typeof profile.picture === 'string' ? profile.picture : '' } : null;
  } catch { return null; }
}

export async function auth(request, env) {
  const url = new URL(request.url), route = url.pathname.slice(10), query = url.searchParams;
  const headers = new Headers({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000', 'x-robots-tag': 'noindex, nofollow' });
  const json = (data, status = 200) => Response.json(data, { headers, status });
  const redirect = (location, status = 302) => { headers.set('Location', location); return new Response(null, { headers, status }); };
  const cookie = (key, value, age) => headers.append('Set-Cookie', `${key}=${value}; Path=/; Secure; SameSite=Lax; Max-Age=${age}${key.endsWith('_hint') ? '' : '; HttpOnly'}`);
  const cookies = Object.fromEntries((request.headers.get('cookie') || '').split(/; */).map(s => s.split('=')));
  const sid = cookies.shipsite_session || '';
  const html = request.headers.get('accept')?.includes('text/html');
  const db = env.DB;
  // OAuth config, start and callback live only in handleShipsiteAuth
  // (lib/shipsite-auth.mjs, mounted in worker.mjs); nothing here duplicates it.
  if (route === 'config' || route.startsWith('google/')) return json({ error: 'not_found' }, 404);
  if (route === 'logout') {
    if (request.method !== 'POST' || (request.headers.has('origin') && request.headers.get('origin') !== url.origin)) return json({ error: 'invalid_request' }, 403);
    if (sid && db) {
      const tokenHash = await sha256Hex(sid);
      // Revoke both the standard row (by token hash) and any legacy row (by id).
      await db.batch([
        db.prepare('DELETE FROM shipsite_sessions WHERE token_hash=?').bind(tokenHash),
        db.prepare('DELETE FROM shipsite_sessions WHERE id=?').bind(sid),
      ]);
    }
    cookie('shipsite_session', '', 0); cookie('shipsite_session_hint', '', 0);
    return html && !request.headers.has('x-requested-with') ? redirect('/', 303) : json({ ok: true });
  }
  if (route === 'me') {
    const session = sid && db ? await readSession(request, env, url) : null;
    if (!session) return json({ signedIn: false }, 401);
    const paid = await db.prepare("SELECT COUNT(*) AS n FROM hb_grants WHERE user_email=? AND mode=? AND status='active'")
      .bind(session.email, env.SHIPSITE_ENVIRONMENT === 'production' ? 'live' : 'test').first();
    return json({ signedIn: true, user: { email: session.email, name: session.name, picture: session.picture }, plan: Number(paid?.n ?? 0) > 0 ? 'hd_export' : 'free', subscription: false });
  }
  return json({ error: 'not_found' }, 404);
}
