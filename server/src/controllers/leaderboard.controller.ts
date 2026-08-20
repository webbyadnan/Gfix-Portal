import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { aggregateRanks, resolveMonthFilter } from '../lib/rankHelper';

// GET /api/leaderboard
// Aggregates PointsLog by userId.
// ?month=YYYY-MM  → filter to that monthly cycle (14th → 13th)
// ?month=all      → all-time (portal launch onwards)
// omitted         → current cycle
// Returns top 20 + current user's rank even if outside top 20.
export async function getLeaderboard(req: AuthRequest, res: Response): Promise<void> {
  try {
    const currentUserId = req.userId!;
    const userRole = req.userRole;
    const scope = req.query.scope as string;
    const departmentIdQuery = req.query.departmentId as string;
    const monthQueryParam = req.query.month as string | undefined;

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

    const { month, from, to, availableMonths } = resolveMonthFilter(monthQueryParam);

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
      currentUserRank   = ranked.length + 1;
      currentUserPoints = 0;
    }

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

    // ── 6. Build response ───────────────────────────────────────────────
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
      month,
      availableMonths,
      dateRange: {
        from: from ? from.toISOString() : null,
        to:   to   ? to.toISOString()   : null,
      },
    });
  } catch (err) {
    console.error('[leaderboard/getLeaderboard]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
