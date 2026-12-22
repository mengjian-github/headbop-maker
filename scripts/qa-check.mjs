// Run QA checks: verify the trial_task route and analyticsTags on the built site.
// This is a local script that the site runs with run_command. It does NOT replace
// the platform's build check — it just validates the measurement wiring and the
// analyticsTags configuration the task asks about.

import { readFile } from "node:fs/promises";
import { execSync } from "node:child_process";

const SITE_ROOT = new URL("..", import.meta.url).pathname;

async function main() {
  const results = { ok: true, checks: [] };
  const add = (name, ok, detail) => { results.checks.push({ name, ok, detail }); if (!ok) results.ok = false; };

  // 1. analyticsTags present and non-empty in site config
  try {
    const raw = await readFile(`${SITE_ROOT}lib/site-config.json`, "utf8");
    const cfg = JSON.parse(raw);
    const tags = cfg.analyticsTags || {};
    const keys = Object.keys(tags).filter((k) => tags[k]);
    add("analyticsTags populated", keys.length > 0, `keys: ${keys.join(", ")}`);
    add("analyticsTags.ga4", typeof tags.ga4 === "string" && tags.ga4.startsWith("G-"), `ga4=${tags.ga4}`);
    add("analyticsTags.plausible.src", typeof tags.plausible?.src === "string" && tags.plausible.src.startsWith("https://"), `src=${tags.plausible?.src}`);
  } catch (e) {
    add("analyticsTags readable", false, String(e.message || e));
  }

  // 2. Analytics component reads siteConfig.analyticsTags
  try {
    const src = await readFile(`${SITE_ROOT}components/Analytics.tsx`, "utf8");
    add("Analytics.tsx reads analyticsTags", src.includes("analyticsTags"), "found analyticsTags reference");
  } catch (e) {
    add("Analytics.tsx readable", false, String(e.message || e));
  }

  // 3. trial_task settlement module exists and exports the required API
  try {
    const src = await readFile(`${SITE_ROOT}backend/trial-task.mjs`, "utf8");
    for (const fn of ["trialEventId", "buildTrialTaskRow", "settleTrialTask", "accessFromReservation", "outcomeFromDelivery", "freeAllowancePer30Days", "hitFromCount", "coveredFromSince"]) {
      add(`trial-task exports ${fn}`, src.includes(`export ${fn.includes("Event") || fn.includes("Row") || fn.includes("Trial") ? "async function" : "function"} ${fn}`) || src.includes(`export const ${fn}`), fn);
    }
    add("trial-task evs_ id rule", src.includes('"evs_"') && src.includes('"trial_task"'), "id prefix and event name present");
    add("trial-task INSERT OR IGNORE", src.includes("INSERT OR IGNORE INTO shipsite_events"), "replay-safe insert");
  } catch (e) {
    add("trial-task readable", false, String(e.message || e));
  }

  // 4. migration adds the required columns
  try {
    const sql = await readFile(`${SITE_ROOT}migrations/0006_trial_task.sql`, "utf8");
    for (const col of ["access", "outcome", "cost_micros", "allowance", "hit", "covered_from"]) {
      add(`migration adds ${col}`, sql.includes(`ADD COLUMN ${col}`), col);
    }
  } catch (e) {
    add("migration readable", false, String(e.message || e));
  }

  // 5. browser events route does NOT allow trial_task
  try {
    const src = await readFile(`${SITE_ROOT}backend/events.ts`, "utf8");
    const allowedBlock = src.match(/ALLOWED\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
    const allowed = allowedBlock ? allowedBlock[1] : "";
    add("events route rejects trial_task", !allowed.includes("trial_task"), "ALLOWED set does not include trial_task");
  } catch (e) {
    add("events.ts readable", false, String(e.message || e));
  }

  // 6. worker.mjs imports and calls settleTrialTask
  try {
    const src = await readFile(`${SITE_ROOT}worker.mjs`, "utf8");
    add("worker imports settleTrialTask", src.includes("settleTrialTask"), "import present");
    add("worker calls settleTrialTask", src.includes("settleTrialTask("), "call site present");
  } catch (e) {
    add("worker.mjs readable", false, String(e.message || e));
  }

  console.log(JSON.stringify(results, null, 2));
  process.exit(results.ok ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
