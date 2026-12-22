-- Production measurement columns for trial_task settlement rows.
-- One row per logical job: access (free/paid from actual entitlement incl. packs),
-- outcome (ok only for usable delivery), cost_micros (actual USD millionths incl. retries),
-- allowance (free limit per rolling 30 days), hit (1 once per account reaching it),
-- covered_from (ISO only since continuous complete measurement). Unknowns stay NULL.

ALTER TABLE shipsite_events ADD COLUMN access TEXT;
ALTER TABLE shipsite_events ADD COLUMN outcome TEXT;
ALTER TABLE shipsite_events ADD COLUMN cost_micros INTEGER;
ALTER TABLE shipsite_events ADD COLUMN allowance INTEGER;
ALTER TABLE shipsite_events ADD COLUMN hit INTEGER;
ALTER TABLE shipsite_events ADD COLUMN covered_from TEXT;
CREATE INDEX IF NOT EXISTS idx_shipsite_events_trial ON shipsite_events(name, occurred_at DESC) WHERE name = 'trial_task';
