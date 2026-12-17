CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY NOT NULL, message TEXT NOT NULL CHECK(length(trim(message)) BETWEEN 1 AND 2000), email TEXT CHECK(email IS NULL OR length(email) BETWEEN 1 AND 254), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE INDEX IF NOT EXISTS idx_shipsite_contact_created ON shipsite_contact_messages(created_at DESC, id);
CREATE TABLE IF NOT EXISTS contact_rate_limits (id INTEGER PRIMARY KEY, source_hash TEXT NOT NULL CHECK(length(source_hash)=64), created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_contact_rate_source_time ON contact_rate_limits(source_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_contact_rate_expiry ON contact_rate_limits(created_at);
