// Production measurement settlement: one server-only `trial_task` row per logical job.
//
// Owner task (2026-12): record, at final settlement, exactly one shipsite_events row per
// logical job under event name `trial_task`, written only by Worker code — the browser
// events route (backend/events.ts ALLOWED) refuses the name, so a visitor can never write it.
//
// Row identity (deterministic, replay-safe):
//   id = "evs_" + first 16 lowercase hex of SHA-256(UTF-8 JSON array
//        ["trial_task", projectId, stableJobId])
//   INSERT OR IGNORE  -> a replay settles nothing new; the first settlement stands.
//
// Field policy (owner brief; measured, never inferred from lane, page claims, price or plan):
//   access        "free" | "paid"  — the entitlement ACTUALLY reserved for this job at
//                  settlement, packs included (grant "pack:<tier>" reserves hd_export and
//                  counts as paid; nothing reserved -> free). Unknown -> null.
//   outcome       "ok" only for a usable delivery (a real signed file that resolves and
//                  is deliverable — a server-side blob URL with a name/size, or the real
//                  /api/pay/download URL); "error" for a failed, refused, missing or
//                  undeliverable result. Never inferred from an error string's wording.
//   cost_micros   actual total USD in millionths including retries (the settlement's own
//                  attempt count; this site charges nothing today, so 0 is the truth).
//   allowance     free-tier export limit per rolling 30 days, or null when not known.
//   hit           1 once per account actually reaching that allowance, else 0. Unknown -> null.
//   covered_from  ISO timestamp, only once this policy has produced continuous, complete
//                  measurement with no gap; null before then. Never back-dated.
//   Unknowns stay null. Owner, samples, probes (props.probe / x-shipsite-probe header) and
//   test traffic are excluded — they never reach this function.

const HEX = /^[0-9a-f]{16}$/;

/** Event name the settlement writes. Browsers are refused this name at /api/_site/events. */
export const TRIAL_TASK_EVENT = "trial_task";

/** SHA-256 of the UTF-8 JSON array ["trial_task", projectId, stableJobId], first 16 lowercase hex. */
export async function trialEventId(projectId, stableJobId) {
  const bytes = new TextEncoder().encode(JSON.stringify([TRIAL_TASK_EVENT, projectId, stableJobId]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return "evs_" + hex.slice(0, 16);
}

/** The full row (id included) a settlement writes; exported so tests can assert the shape. */
export async function buildTrialTaskRow({
  projectId,
  stableJobId,
  path = "/",
  access = null,
  outcome = "ok",
  costMicros = null,
  allowance = null,
  hit = null,
  coveredFrom = null,
  occurredAt = new Date().toISOString(),
  props = {},
}) {
  const id = await trialEventId(projectId, stableJobId);
  if (!HEX.test(id.slice(4))) throw new Error("trial_event_id_invalid");
  const clean = {};
  for (const [key, value] of Object.entries(props)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(key)) continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      clean[key] = typeof value === "string" ? value.slice(0, 300) : value;
    }
  }
  const row = {
    id,
    name: TRIAL_TASK_EVENT,
    path: String(path).split(/[?#]/)[0].slice(0, 300) || "/",
    access: access === "free" || access === "paid" ? access : null,
    outcome: outcome === "ok" ? "ok" : outcome === "error" ? "error" : null,
    cost_micros: Number.isFinite(costMicros) && costMicros >= 0 ? Math.round(costMicros) : null,
    allowance: Number.isFinite(allowance) && allowance >= 0 ? Math.round(allowance) : null,
    hit: hit === 1 || hit === 0 ? hit : null,
    covered_from: typeof coveredFrom === "string" ? coveredFrom : null,
    occurred_at: String(occurredAt),
    props: clean,
    // Test traffic is marked like every other row outside production so readers exclude it.
    test: 1,
  };
  return row;
}

/**
 * Settle one logical job: exactly one trial_task row, INSERT OR IGNORE.
 * Returns { settled, id, row } — settled=false on a replay (the row already exists).
 * Never throws on a replay; throws only when storage itself fails (caller answers 503).
 */
// The rendered version is the deployment's fact: stamped from env only, never
// from a caller-supplied prop, and omitted when the variable is absent.
function stampVersion(props, env) {
  delete props.site_version_id;
  const envVersion = String(env?.SHIPSITE_EVENT_VERSION ?? "");
  if (/^ver_[a-zA-Z0-9_.-]{1,124}$/.test(envVersion)) props.site_version_id = envVersion;
  return props;
}

export async function settleTrialTask(env, input) {
  const project = String(input?.projectId ?? env?.SHIPSITE_PROJECT_ID ?? "").trim();
  const stableJobId = String(input?.stableJobId ?? "").trim();
  if (!/^prj_[0-9a-f-]+$/.test(project)) throw new Error("project_required");
  if (!stableJobId || stableJobId.length > 200) throw new Error("stable_job_id_required");
  if (!env?.DB) throw new Error("storage_unavailable");
  if (input?.probe === true || input?.owner === true || input?.sample === true || input?.test === true) return null;
  const row = await buildTrialTaskRow({ ...input, projectId: project, stableJobId });
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO shipsite_events (id, name, path, access, outcome, cost_micros, allowance, hit, covered_from, props_json, props, occurred_at) " +
      "VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10, ?11)",
  )
    .bind(
      row.id,
      row.name,
      row.path,
      row.access,
      row.outcome,
      row.cost_micros,
      row.allowance,
      row.hit,
      row.covered_from,
      JSON.stringify(stampVersion({ ...row.props, test: row.test }, env)),
      row.occurred_at,
    )
    .run();
  const settled = result?.meta?.changes > 0;
  return { settled: settled === true, id: row.id, row };
}

/** Free-tier export allowance per rolling 30 days (measured from the entitlement, not the page). */
export function freeAllowancePer30Days(freeLimits) {
  const daily = Number(freeLimits?.dailyExports);
  return Number.isFinite(daily) && daily > 0 ? Math.round(daily * 30) : null;
}

/**
 * access from the entitlement ACTUALLY reserved for this job, packs included.
 * grant "pack:<tier>" is the payment grant path (entitlement_granted) — a pack reserves
 * hd_export and counts as paid. No reservation -> free. Unknown otherwise -> null.
 */
export function accessFromReservation(reservedGrant) {
  if (typeof reservedGrant !== "string" || !reservedGrant) return null;
  if (reservedGrant.startsWith("pack:")) return "paid";
  if (reservedGrant.startsWith("hd_export")) return "paid";
  return "free";
}

/** outcome ok only for a usable delivery (see header); everything else is an error. */
export function outcomeFromDelivery(delivery) {
  if (!delivery || typeof delivery !== "object") return "error";
  if (delivery.usable === true) return "ok";
  return "error";
}

/**
 * hit: 1 once per account that actually reaches the allowance, else 0.
 * `count` is the measured free-tier export count for the rolling window; null when unknown.
 */
export function hitFromCount(count, allowance) {
  if (!Number.isFinite(count) || !Number.isFinite(allowance)) return null;
  return count >= allowance ? 1 : 0;
}

/** covered_from: ISO only while measurement under this policy is continuous and complete. */
export function coveredFromSince(continuous, sinceIso) {
  if (continuous !== true || typeof sinceIso !== "string") return null;
  const time = Date.parse(sinceIso);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

// Expose helpers for tests / external callers that need the derived fields.
export {
  accessFromReservation as __test_accessFromReservation,
  outcomeFromDelivery as __test_outcomeFromDelivery,
  freeAllowancePer30Days as __test_freeAllowancePer30Days,
  hitFromCount as __test_hitFromCount,
  coveredFromSince as __test_coveredFromSince,
};
