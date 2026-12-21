-- Headbop Maker's own commerce tables for the one-time HD export (tier hd_export).
-- An order is saved before the buyer is sent to Stripe; a grant is the right
-- to export one local work in HD, written once per paid Stripe session.

CREATE TABLE IF NOT EXISTS hb_orders (
  id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  work_id TEXT NOT NULL,
  work_label TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'stripe',
  mode TEXT NOT NULL,
  session_id TEXT,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hb_orders_email ON hb_orders(user_email, created DESC);
CREATE UNIQUE INDEX IF NOT EXISTS hb_orders_session ON hb_orders(session_id);

CREATE TABLE IF NOT EXISTS hb_grants (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  work_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  mode TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS hb_grants_work ON hb_grants(user_email, work_id, tier, mode);
CREATE INDEX IF NOT EXISTS hb_grants_email ON hb_grants(user_email, created DESC);

CREATE TABLE IF NOT EXISTS hb_refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created INTEGER NOT NULL
);
