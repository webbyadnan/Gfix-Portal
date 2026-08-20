import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { aggregateRanks } from '../lib/rankHelper';

// ── Month-cycle helpers ─────────────────────────────────────────────────────
// The leaderboard "month" cycle starts on the 14th and ends on the 13th of
// the following calendar month.  e.g. "2026-08" → Aug 14 00:00 UTC … Sep 13
// 23:59:59.999 UTC.  When no month is specified (or "all"), all-time is shown.

function monthCycleDates(monthStr: string): { from: Date; to: Date } {
  const [year, mon] = monthStr.split('-').map(Number);
  const from = new Date(Date.UTC(year, mon - 1, 14, 0, 0, 0, 0));
  // Next calendar month, day 13 at end of day
  const to = new Date(Date.UTC(year, mon, 13, 23, 59, 59, 999));
  return { from, to };
}

// GET /api/leaderboard
// Aggregates PointsLog by userId.
// ?month=YYYY-MM  → filter to that monthly cycle (14th → 13th)
// ?month=all | omitted → all-time
// Returns top 20 + current user's rank even if outside top 20.
export async function getLeaderboard(req: AuthRequest, res: Response): Promise<void> {
  try {
    const currentUserId = req.userId!;
    const userRole = req.userRole;
    const scope = req.query.scope as string;
    const departmentIdQuery = req.query.departmentId as string;
    const monthQuery = (req.query.month as string) || 'all';

    let filterDeptId: string | undefined = undefined;

    if (departmentIdQuery && departmentIdQuery !== 'all') {
      if (userRole !== 'CEO' && userRole !== 'MD') {
        res.status(403).json({ message: 'Only Executives can view arbitrary departments' });
        return;
      }
      filterDeptId = departmentIdQuery;
    } else if (scope === 'department') {
      const user = await prisma.user.findUnique({
        where: { id: currentUserId },
        select: { departmentId: true },
      });
      if (!user?.departmentId) {
        res.status(400).json({ message: 'You are not assigned to a department.' });
        return;
      }
      filterDeptId = user.departmentId;
    }

    // ── Date range for monthly filtering ────────────────────────────────
    let from: Date | undefined;
    let to:   Date | undefined;

    if (monthQuery && monthQuery !== 'all' && /^\d{4}-\d{2}$/.test(monthQuery)) {
      const range = monthCycleDates(monthQuery);
      from = range.from;
      to   = range.to;
    }

    // ── 1 & 2: Sum points per user + assign ranks (via shared helper) ───
    const ranked = await aggregateRanks(filterDeptId, from, to);

    // ── 3. Slice top 20 ─────────────────────────────────────────────────
    const top20 = ranked.slice(0, 20);
    const top20UserIds = top20.map((r) => r.userId);

    // ── 4. Fetch user + department data for top 20 in one query ─────────
    const usersData = await prisma.user.findMany({
      where: { id: { in: top20UserIds } },
      select: {
        id:         true,
        name:       true,
        avatarUrl:  true,
        department: { select: { name: true } },
      },
    });
    const userMap = new Map(usersData.map((u) => [u.id, u]));

    // ── 5. Current user's rank + points ─────────────────────────────────
    const currentUserEntry = ranked.find((r) => r.userId === currentUserId);

    let currentUserRank:   number;
    let currentUserPoints: number;
    const inTop20 = top20.some((r) => r.userId === currentUserId);

    if (currentUserEntry) {
      currentUserRank   = currentUserEntry.rank;
      currentUserPoints = currentUserEntry.points;
    } else {
      // User has no PointsLog entries — they rank after everyone with points
      currentUserRank   = ranked.length + 1;
      currentUserPoints = 0;
    }

    // Fetch current user's display data (needed if they're outside top 20)
    let currentUserName:   string       = '';
    let currentUserAvatar: string|null  = null;
    let currentUserDept:   string|null  = null;

    if (!inTop20) {
      const cu = await prisma.user.findUnique({
        where: { id: currentUserId },
        select: {
          name:       true,
          avatarUrl:  true,
          department: { select: { name: true } },
        },
      });
      currentUserName   = cu?.name              ?? '';
      currentUserAvatar = cu?.avatarUrl          ?? null;
      currentUserDept   = cu?.department?.name   ?? null;
    }

    // ── 6. Available months — distinct months from PointsLog ────────────
    // We derive the month-cycle label from the PointsLog.createdAt dates.
    // A log entry on Aug 1 falls in the July cycle (Jul 14 → Aug 13), so
    // the cycle month is: date < 14th ? previous calendar month : same month.
    const firstLog = await prisma.pointsLog.findFirst({
      orderBy: { createdAt: 'asc' },
      select:  { createdAt: true },
    });

    const availableMonths: string[] = [];
    if (firstLog) {
      const start = firstLog.createdAt;
      const now   = new Date();

      // Walk from the first log's cycle month to the current cycle month
      let cursor = new Date(Date.UTC(
        start.getUTCDate() < 14 ? (start.getUTCMonth() === 0 ? start.getUTCFullYear() - 1 : start.getUTCFullYear()) : start.getUTCFullYear(),
        start.getUTCDate() < 14 ? (start.getUTCMonth() === 0 ? 11 : start.getUTCMonth() - 1) : start.getUTCMonth(),
        14,
      ));

      const currentCycleMonth = new Date(Date.UTC(
        now.getUTCDate() < 14 ? (now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear()) : now.getUTCFullYear(),
        now.getUTCDate() < 14 ? (now.getUTCMonth() === 0 ? 11 : now.getUTCMonth() - 1) : now.getUTCMonth(),
        14,
      ));

      while (cursor <= currentCycleMonth) {
        const y = cursor.getUTCFullYear();
        const m = cursor.getUTCMonth() + 1;
        availableMonths.push(`${y}-${String(m).padStart(2, '0')}`);
        // Next cycle month
        cursor = new Date(Date.UTC(y, cursor.getUTCMonth() + 1, 14));
      }
    }

    // ── 7. Build response ───────────────────────────────────────────────
    const top = top20.map((r) => {
      const u = userMap.get(r.userId);
      return {
        rank:       r.rank,
        userId:     r.userId,
        name:       u?.name              ?? 'Unknown',
        avatarUrl:  u?.avatarUrl          ?? null,
        department: u?.department?.name   ?? null,
        points:     r.points,
      };
    });

    res.json({
      top,
      currentUser: {
        rank:       currentUserRank,
        points:     currentUserPoints,
        name:       inTop20 ? (userMap.get(currentUserId)?.name ?? '') : currentUserName,
        avatarUrl:  inTop20 ? (userMap.get(currentUserId)?.avatarUrl ?? null) : currentUserAvatar,
        department: inTop20 ? (userMap.get(currentUserId)?.department?.name ?? null) : currentUserDept,
        inTop20,
      },
      // Month metadata — the client uses these to build the filter UI
      month:           monthQuery,
      availableMonths,
      dateRange: from && to ? { from: from.toISOString(), to: to.toISOString() } : null,
    });
  } catch (err) {
    console.error('[leaderboard/getLeaderboard]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

