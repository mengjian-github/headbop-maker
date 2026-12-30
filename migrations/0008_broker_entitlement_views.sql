-- Bind new purchases to the verified Google subject used by both the direct
-- and broker session handlers. Historical rows keep their existing email-based
-- tool entitlement; only rows with an explicit subject enter the broker's
-- account-plan projection.

ALTER TABLE hb_orders ADD COLUMN user_sub TEXT;
ALTER TABLE hb_orders ADD COLUMN payment_intent TEXT;
ALTER TABLE hb_grants ADD COLUMN user_sub TEXT;

CREATE VIEW IF NOT EXISTS shipsite_pay_orders AS
SELECT
  o.id AS id,
  o.user_sub AS user_sub,
  o.mode AS mode,
  'stripe' AS provider,
  o.status AS status,
  'hd-export' AS plan,
  NULL AS subscription_id,
  o.payment_intent AS payment_id,
  o.amount AS amount_minor,
  o.currency AS currency
FROM hb_orders AS o
WHERE o.user_sub IS NOT NULL;

CREATE VIEW IF NOT EXISTS shipsite_entitlements AS
SELECT
  'user:' || g.user_sub AS subject,
  g.user_sub AS user_sub,
  g.order_id AS order_id,
  g.mode AS mode,
  'stripe' AS provider,
  g.status AS status,
  g.tier AS plan_key,
  NULL AS subscription_id,
  -- This product sells a non-expiring one-time grant. The platform's shared
  -- paid-plan reader requires an ISO date, including for one-time purchases.
  '9999-12-31T23:59:59.000Z' AS current_period_end
FROM hb_grants AS g
WHERE g.user_sub IS NOT NULL;
