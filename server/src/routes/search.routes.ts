// Global search — powers the Ctrl+K palette.
// Case-insensitive substring match against tasks, projects, and people.
// Role-scoped: TEAM sees only their own tasks and projects they're in;
// LEADER also sees department tasks; CEO/MD see everything.

import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import type { AuthRequest } from '../middleware/auth';
import { searchLimiter } from '../middleware/rateLimit';
import { getFlag } from '../lib/featureFlags';

const router = Router();
router.use(verifyToken);
router.use(searchLimiter);

// Kill switch — an admin can disable search from the settings page instantly
// (useful during a DB incident to shed load without a redeploy). Returns
// empty results so the client just shows "no results" instead of crashing.
router.use(async (_req, res, next) => {
  if (!(await getFlag('GLOBAL_SEARCH'))) {
    res.json({ tasks: [], projects: [], people: [], disabled: true });
    return;
  }
  next();
});

const LIMIT_PER_CATEGORY = 6;

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const q = (req.query.q as string | undefined)?.trim();
    if (!q || q.length < 2) {
      res.json({ tasks: [], projects: [], people: [] });
      return;
    }
    const userId = req.userId!;
    const role = req.userRole!;

    // Role scope for tasks: CEO/MD see all, LEADER sees their department + own,
    // TEAM sees only their own.
    const taskWhere: any = { title: { contains: q, mode: 'insensitive' } };
    if (role === 'TEAM') {
      taskWhere.assigneeId = userId;
    } else if (role === 'LEADER') {
      const me = await prisma.user.findUnique({ where: { id: userId }, select: { departmentId: true } });
      taskWhere.OR = [
        { assigneeId: userId },
        me?.departmentId ? { departmentId: me.departmentId } : {},
      ].filter(Boolean);
    }

    // Projects scope: CEO/MD see all, LEADER/TEAM see projects they're in.
    const projectWhere: any = { title: { contains: q, mode: 'insensitive' } };
    if (role !== 'CEO' && role !== 'MD') {
      projectWhere.OR = [
        { leaderId: userId },
        { members: { some: { userId } } },
      ];
    }

    // People: everyone can find people (needed for @mentions, DMs).
    const peopleWhere: any = {
      isActive: true,
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ],
    };

    const [tasks, projects, people] = await Promise.all([
      prisma.task.findMany({
        where: taskWhere,
        select: {
          id: true, title: true, status: true, priority: true,
          assignee: { select: { id: true, name: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: LIMIT_PER_CATEGORY,
      }),
      prisma.project.findMany({
        where: projectWhere,
        select: {
          id: true, title: true, status: true, progress: true,
          leader: { select: { id: true, name: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: LIMIT_PER_CATEGORY,
      }),
      prisma.user.findMany({
        where: peopleWhere,
        select: {
          id: true, name: true, avatarUrl: true, role: true,
          department: { select: { name: true, color: true } },
        },
        orderBy: { name: 'asc' },
        take: LIMIT_PER_CATEGORY,
      }),
    ]);

    res.json({ tasks, projects, people });
  } catch (err) {
    next(err);
  }
});

export default router;
