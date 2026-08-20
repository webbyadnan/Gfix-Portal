import { prisma } from './prisma';

// ── Month-cycle helpers ──────────────────────────────────────────────────────
// Leaderboard / task "months" run from the 14th → 13th (UTC).
// e.g. "2026-08" → Aug 14 00:00 UTC … Sep 13 23:59:59.999 UTC
//
// Initial portal cycle ("2026-07"): everything from launch up to
// Aug 13 23:59:59.999 UTC. From Aug 14 onwards counts in "2026-08".

export const INITIAL_CYCLE_MONTH = '2026-07';

/** Instant the first 14th→13th cycle begins (new month after portal start). */
export const FIRST_STANDARD_CYCLE_START = new Date(Date.UTC(2026, 7, 14, 0, 0, 0, 0));

/** End of the initial portal cycle (just before Aug 14 UTC). */
export const INITIAL_CYCLE_END = new Date(Date.UTC(2026, 7, 13, 23, 59, 59, 999));

/** YYYY-MM key for the cycle that contains `date` (defaults to now). */
export function getCycleMonthKey(date: Date = new Date()): string {
  let y = date.getUTCFullYear();
  let m = date.getUTCMonth(); // 0-indexed
  if (date.getUTCDate() < 14) {
    m -= 1;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
  }
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function getCurrentCycleMonthKey(): string {
  return getCycleMonthKey(new Date());
}

/**
 * Date range for a cycle key.
 * - "2026-07" (initial): portal launch → Aug 13 end-of-day UTC (`from` omitted)
 * - later keys: 14th 00:00 UTC of that month → 13th end-of-day UTC of next month
 */
export function monthCycleDates(monthStr: string): { from?: Date; to: Date } {
  const [year, mon] = monthStr.split('-').map(Number);

  if (monthStr === INITIAL_CYCLE_MONTH) {
    return { from: undefined, to: INITIAL_CYCLE_END };
  }

  const from = new Date(Date.UTC(year, mon - 1, 14, 0, 0, 0, 0));
  const to = new Date(Date.UTC(year, mon, 13, 23, 59, 59, 999));
  return { from, to };
}

/** Every cycle key from the initial portal month through the current cycle. */
export function getAvailableCycleMonths(now: Date = new Date()): string[] {
  const availableMonths: string[] = [INITIAL_CYCLE_MONTH];
  const currentCycleKey = getCycleMonthKey(now);

  let [cursorY, cursorM] = INITIAL_CYCLE_MONTH.split('-').map(Number);
  while (`${cursorY}-${String(cursorM).padStart(2, '0')}` !== currentCycleKey) {
    cursorM += 1;
    if (cursorM > 12) {
      cursorM = 1;
      cursorY += 1;
    }
    const key = `${cursorY}-${String(cursorM).padStart(2, '0')}`;
    if (!availableMonths.includes(key)) {
      availableMonths.push(key);
    }
  }

  return availableMonths;
}

/** Resolve `?month=` into a from/to filter (undefined from = unbounded start). */
export function resolveMonthFilter(monthQuery: string | undefined): {
  month: string;
  from?: Date;
  to?: Date;
  availableMonths: string[];
} {
  const availableMonths = getAvailableCycleMonths();
  const currentCycleKey = getCurrentCycleMonthKey();

  // Omitted → current cycle. Explicit "all" → no date bound.
  if (monthQuery === 'all') {
    return { month: 'all', from: undefined, to: undefined, availableMonths };
  }

  const month = monthQuery && /^\d{4}-\d{2}$/.test(monthQuery)
    ? monthQuery
    : currentCycleKey;

  const range = monthCycleDates(month);
  return { month, ...range, availableMonths };
}

/** Current cycle window — used by dashboards' Top Performers. */
export function getCurrentCycleDates(): { from: Date; to: Date } {
  const key = getCurrentCycleMonthKey();
  const { from, to } = monthCycleDates(key);
  // Current cycle is never the open-ended initial month after Aug 14,
  // but if we are somehow still in it, clamp the start to epoch+0 via a far past date.
  return {
    from: from ?? new Date(0),
    to,
  };
}

// Shared ranking helper — reused by org-wide leaderboard and leader dashboard.
// Returns every user who has PointsLog entries, sorted by total desc, with
// standard competition ranks (ties share a rank, next rank skips).
// Pass `departmentId` to scope to one department; omit for org-wide.
// Pass `from`/`to` to restrict to a date range (e.g. monthly leaderboard).
export type RankedEntry = { userId: string; points: number; rank: number };

export async function aggregateRanks(
  departmentId?: string,
  from?: Date,
  to?: Date,
): Promise<RankedEntry[]> {
  const where: Record<string, unknown> = {};

  if (departmentId) {
    where.user = { departmentId };
  }

  if (from || to) {
    const createdAt: Record<string, Date> = {};
    if (from) createdAt.gte = from;
    if (to) createdAt.lte = to;
    where.createdAt = createdAt;
  }

  const totals = await prisma.pointsLog.groupBy({
    by: ['userId'],
    where: Object.keys(where).length > 0 ? where : undefined,
    _sum: { amount: true },
    orderBy: { _sum: { amount: 'desc' } },
  });

  const ranked: RankedEntry[] = [];
  for (let i = 0; i < totals.length; i++) {
    const points = totals[i]._sum.amount ?? 0;
    const rank =
      i > 0 && points === ranked[i - 1].points
        ? ranked[i - 1].rank // tie — same rank
        : i + 1;             // positional rank
    ranked.push({ userId: totals[i].userId, points, rank });
  }

  return ranked;
}
