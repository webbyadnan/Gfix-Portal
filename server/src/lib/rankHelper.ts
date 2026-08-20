import { prisma } from './prisma';

// ── Cycle Calculation ────────────────────────────────────────────────────────
// The leaderboard "month" cycle starts on the 14th and ends on the 13th.
export function getCurrentCycleDates(): { from: Date; to: Date } {
  const now = new Date();
  let y = now.getUTCFullYear();
  let m = now.getUTCMonth(); // 0-indexed
  if (now.getUTCDate() < 14) {
    m -= 1;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
  }
  const from = new Date(Date.UTC(y, m, 14, 0, 0, 0, 0));
  const to = new Date(Date.UTC(y, m + 1, 13, 23, 59, 59, 999));
  return { from, to };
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
  // Build the where clause
  const where: any = {};

  if (departmentId) {
    where.user = { departmentId };
  }

  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = from;
    if (to)   where.createdAt.lte = to;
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

