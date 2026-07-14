import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { ACTIVITY_ACTION_LABELS } from '../lib/activityLog';

// GET /api/activity
// Query: actorId?, action?, from? (ISO date), to? (ISO date), page?, pageSize?
// CEO/MD only (enforced at the route level).
export async function getActivityLog(req: AuthRequest, res: Response): Promise<void> {
  try {
    const page     = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize as string) || 30));
    const actorId  = (req.query.actorId as string) || undefined;
    const action   = (req.query.action as string) || undefined;
    const from     = req.query.from as string | undefined;
    const to       = req.query.to as string | undefined;

    const where: any = {};
    if (actorId) where.actorId = actorId;
    if (action)  where.action = action;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(`${from}T00:00:00.000Z`);
      // `to` is inclusive — cover the whole day
      if (to)   where.createdAt.lte = new Date(`${to}T23:59:59.999Z`);
    }

    const [total, rows] = await Promise.all([
      prisma.activityLog.count({ where }),
      prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          actor: { select: { id: true, name: true, avatarUrl: true, role: true } },
        },
      }),
    ]);

    res.json({
      items: rows,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    console.error('[activity/getActivityLog]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/activity/filters — data to populate the log's filter dropdowns.
export async function getActivityFilters(_req: AuthRequest, res: Response): Promise<void> {
  try {
    // Distinct actors who appear in the log
    const distinctActors = await prisma.activityLog.findMany({
      distinct: ['actorId'],
      select: { actorId: true },
    });
    const actorIds = distinctActors.map((a) => a.actorId);
    const actors = await prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true, avatarUrl: true, role: true },
      orderBy: { name: 'asc' },
    });

    const actionTypes = Object.entries(ACTIVITY_ACTION_LABELS).map(([value, label]) => ({
      value,
      label,
    }));

    res.json({ actors, actionTypes });
  } catch (err) {
    console.error('[activity/getActivityFilters]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
