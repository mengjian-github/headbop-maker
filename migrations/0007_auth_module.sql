-- Columns the platform auth module (lib/shipsite-auth.mjs) writes on the
-- shared session table. The legacy rows from the direct Google flow
-- (id, profile JSON, expires ms, host) stay valid as they are; the module's
-- rows use token_hash (SHA-256 hex of the shipsite_session cookie token),
-- user_sub, user_email and an ISO expires_at. SQLite cannot add NOT NULL
-- columns to an existing table, so the module's inserts rely on these being
-- nullable here; the module's CREATE TABLE IF NOT EXISTS is a no-op on a
-- table that already exists in the legacy shape.
ALTER TABLE shipsite_sessions ADD COLUMN token_hash TEXT;
ALTER TABLE shipsite_sessions ADD COLUMN user_sub TEXT;
ALTER TABLE shipsite_sessions ADD COLUMN user_email TEXT;
ALTER TABLE shipsite_sessions ADD COLUMN expires_at TEXT;
CREATE INDEX IF NOT EXISTS idx_shipsites_sessions_token_hash ON shipsite_sessions(token_hash);
