/** What each tier's export may be, as the pricing contract states it.
 *
 *  The Worker sends the same numbers from /api/pay/status; these are the values the tool uses before that answer
 *  arrives, and when it fails. Nothing here grants anything: the HD export is unlocked by the Worker's entitlement
 *  for the current video, and the free allowance is counted on this device only. */

export type ExportPlan = {
  id: 'free' | 'hd';
  width: number;
  height: number;
  /** The longest export the plan makes, in seconds. A longer setting is cut to this, never refused. */
  maxSeconds: number;
  watermark: boolean;
  /** Basic exports per local day; null when the plan does not count them. */
  dailyExports: number | null;
};

export const FREE_PLAN: ExportPlan = { id: 'free', width: 480, height: 854, maxSeconds: 5, watermark: true, dailyExports: 1 };
export const HD_PLAN: ExportPlan = { id: 'hd', width: 1080, height: 1920, maxSeconds: 30, watermark: false, dailyExports: null };

export type PlanStatus = { free?: Record<string, unknown> | null; hd?: Record<string, unknown> | null } | null | undefined;

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

/** The plans as /api/pay/status reports them, falling back to the contract's numbers field by field. */
export function plansFromStatus(status: PlanStatus): { free: ExportPlan; hd: ExportPlan } {
  const free = status?.free ?? {};
  const hd = status?.hd ?? {};
  const daily = free.dailyExports;
  return {
    free: {
      id: 'free',
      width: num(free.width, FREE_PLAN.width),
      height: num(free.height, FREE_PLAN.height),
      maxSeconds: num(free.maxSeconds, FREE_PLAN.maxSeconds),
      watermark: typeof free.watermark === 'boolean' ? free.watermark : FREE_PLAN.watermark,
      dailyExports: typeof daily === 'number' && Number.isFinite(daily) && daily > 0 ? Math.floor(daily) : FREE_PLAN.dailyExports,
    },
    hd: {
      id: 'hd',
      width: num(hd.width, HD_PLAN.width),
      height: num(hd.height, HD_PLAN.height),
      maxSeconds: num(hd.maxSeconds, HD_PLAN.maxSeconds),
      watermark: typeof hd.watermark === 'boolean' ? hd.watermark : HD_PLAN.watermark,
      dailyExports: null,
    },
  };
}

/** The seconds an export of `seconds` runs for under a plan: a plan never renders more than its cap. */
export function planSeconds(plan: ExportPlan, seconds: number): number {
  return Math.max(1, Math.min(seconds, plan.maxSeconds));
}

const KEY = 'hb_free_export_day';

/** The local calendar day as YYYY-MM-DD. A new day starts the free allowance again; reloading the page does not. */
export function localDay(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

type Used = { day: string; count: number };

function readUsed(): Used | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { day, count } = parsed as Partial<Used>;
    if (typeof day !== 'string' || day !== localDay()) return null;
    return { day, count: typeof count === 'number' && Number.isFinite(count) && count > 0 ? Math.floor(count) : 0 };
  } catch {
    return null;
  }
}

/** How many free basic exports this device has made today: 0 before the first, and 0 again tomorrow. */
export function freeExportsUsedToday(): number {
  return readUsed()?.count ?? 0;
}

/** Count one free basic export for today and return the new count. */
export function recordFreeExport(): number {
  const count = freeExportsUsedToday() + 1;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ day: localDay(), count } satisfies Used));
  } catch {
    /* a private window that stores nothing still gets this export */
  }
  return count;
}

/** Whether this device may still make a free basic export today. */
export function freeExportAvailable(plan: ExportPlan): boolean {
  const allowed = plan.dailyExports;
  return allowed === null || freeExportsUsedToday() < allowed;
}
