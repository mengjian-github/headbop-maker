CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, path TEXT NOT NULL, props_json TEXT NOT NULL DEFAULT '{}', session_id TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE INDEX IF NOT EXISTS idx_shipsite_events_created ON shipsite_events(created_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_created ON shipsite_events(name, created_at DESC);
