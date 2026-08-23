import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { ACTIVITY_ACTION_LABELS } from '../lib/activityLog';

// GET /api/activity
// Query: actorId?, action?, search?, role?, from? (ISO date), to? (ISO date), page?, pageSize?
export async function getActivityLog(req: AuthRequest, res: Response): Promise<void> {
  try {
    const page     = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize as string) || 30));
    const actorId  = (req.query.actorId as string) || undefined;
    const action   = (req.query.action as string) || undefined;
    const search   = (req.query.search as string) || undefined;
    const role     = (req.query.role as string) || undefined;
    const from     = req.query.from as string | undefined;
    const to       = req.query.to as string | undefined;

    const where: any = {};
    if (actorId) where.actorId = actorId;
    if (action)  where.action = action;

    if (search) {
      where.OR = [
        { summary: { contains: search, mode: 'insensitive' } },
        { targetId: { contains: search, mode: 'insensitive' } },
        { targetType: { contains: search, mode: 'insensitive' } },
        { actor: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    if (role) {
      where.actor = { ...where.actor, role };
    }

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

    const roles = Array.from(new Set(actors.map((a) => a.role)));

    res.json({ actors, actionTypes, roles });
  } catch (err) {
    console.error('[activity/getActivityFilters]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/activity/stats — summary statistics for active tracking dashboard.
export async function getActivityStats(_req: AuthRequest, res: Response): Promise<void> {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const [totalToday, totalCount, loginToday, activeUsersCount, topActorsRaw] = await Promise.all([
      prisma.activityLog.count({
        where: { createdAt: { gte: startOfToday } },
      }),
      prisma.activityLog.count(),
      prisma.activityLog.count({
        where: {
          action: 'USER_LOGIN',
          createdAt: { gte: startOfToday },
        },
      }),
      prisma.activityLog.groupBy({
        by: ['actorId'],
        where: { createdAt: { gte: startOfToday } },
      }).then((res) => res.length),
      prisma.activityLog.groupBy({
        by: ['actorId'],
        where: { createdAt: { gte: sevenDaysAgo } },
        _count: { actorId: true },
        orderBy: { _count: { actorId: 'desc' } },
        take: 5,
      }),
    ]);

    const actorIds = topActorsRaw.map((a) => a.actorId);
    const users = await prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true, avatarUrl: true, role: true },
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    const topActors = topActorsRaw.map((item) => ({
      user: userMap.get(item.actorId) || { id: item.actorId, name: 'Unknown User', avatarUrl: null, role: 'USER' },
      count: item._count.actorId,
    }));

    res.json({
      totalToday,
      totalCount,
      loginToday,
      activeUsersCount,
      topActors,
    });
  } catch (err) {
    console.error('[activity/getActivityStats]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

