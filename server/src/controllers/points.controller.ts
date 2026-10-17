import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { getCurrentCycleMonthKey, monthCycleDates } from '../lib/rankHelper';

// GET /api/points/me/summary — returns points earned this calendar week (Mon–Sun)
// Source: PointsLog (same table the Leaderboard reads) so both surfaces are consistent.
export async function getMyPointsSummary(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    // Current week: Monday 00:00 → Sunday 23:59 (client local time)
    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    const now = new Date();
    const nowLocal = new Date(now.getTime() - offsetMinutes * 60000);
    const dayOfWeek = nowLocal.getUTCDay(); // 0=Sun, 1=Mon…
    const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

    const localWeekStart = new Date(nowLocal);
    localWeekStart.setUTCDate(nowLocal.getUTCDate() - daysFromMonday);
    
    const weekStartStr = localWeekStart.toISOString().split('T')[0];
    const weekStart = new Date(`${weekStartStr}T00:00:00.000Z`);

    const localWeekEnd = new Date(localWeekStart);
    localWeekEnd.setUTCDate(localWeekStart.getUTCDate() + 6);
    const weekEndStr = localWeekEnd.toISOString().split('T')[0];
    const weekEnd = new Date(`${weekEndStr}T23:59:59.999Z`);

    // Sum from PointsLog — same source the Leaderboard uses, now consistent.
    const result = await prisma.pointsLog.aggregate({
      where: {
        userId,
        createdAt: { gte: weekStart, lte: weekEnd },
      },
      _sum:   { amount: true },
      _count: { id:     true },
    });

    // Response shape is IDENTICAL to before — Dashboard client needs no changes.
    res.json({
      weeklyPoints:   result._sum.amount ?? 0,
      tasksCompleted: result._count.id   ?? 0,
      weekStart:      weekStart.toISOString(),
      weekEnd:        weekEnd.toISOString(),
    });
  } catch (err) {
    console.error('[points/getMyPointsSummary]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/points/me/monthly — points earned in the current month CYCLE (14th → 13th).
// Same window the leaderboard and task month filters use, so the dashboard number
// always agrees with the member's own leaderboard row.
export async function getMyMonthlyPoints(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    const month = getCurrentCycleMonthKey();
    const { from, to } = monthCycleDates(month);
    // The initial portal cycle has no lower bound ("everything up to Aug 13").
    const gte = from ?? new Date(0);

    const [net, awarded] = await prisma.$transaction([
      // Net points: every log entry in the window, including TASK_REVERTED negatives.
      prisma.pointsLog.aggregate({
        where: { userId, createdAt: { gte, lte: to } },
        _sum: { amount: true },
      }),
      // Tasks that actually earned points (a completed-late task writes no row,
      // so it is correctly excluded here too).
      prisma.pointsLog.count({
        where: {
          userId,
          sourceType: 'TASK',
          amount: { gt: 0 },
          createdAt: { gte, lte: to },
        },
      }),
    ]);

    res.json({
      monthlyPoints:  net._sum.amount ?? 0,
      tasksCompleted: awarded,
      month,
      cycleStart: gte.toISOString(),
      cycleEnd:   to.toISOString(),
    });
  } catch (err) {
    console.error('[points/getMyMonthlyPoints]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

