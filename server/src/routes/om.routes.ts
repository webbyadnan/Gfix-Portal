import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { requireOM, requireOperations } from '../middleware/requireOM';
import { prisma } from '../lib/prisma';
import { z } from 'zod';
import type { AuthRequest } from '../middleware/auth';
import { cached } from '../lib/cache';
import { setPrivateCache } from '../lib/httpCache';
import { buildOverdueWhere, buildMonthCycleWhere } from '../lib/taskQuery';
import { resolveMonthFilter } from '../lib/rankHelper';
import { computeContributions } from '../lib/projectContribution';
import { ensureExpoTasksInPortal } from '../lib/expoTaskBridge';

const router = Router();

// All OM routes require both a valid token AND isOM=true
router.use(verifyToken);
// Sub-OMs share the whole Operations section except Leave Requests, which
// keeps its own requireOM guard on each route below.
router.use(requireOperations);

// ─── OM Leave endpoints ────────────────────────────────────────────────────────

// GET /api/om/leave?status=PENDING|APPROVED|REJECTED&month=YYYY-MM
router.get('/leave', requireOM, async (req: AuthRequest, res, next) => {
  try {
    const { status, month } = req.query as { status?: string; month?: string };

    const where: any = {};
    if (status) where.status = status;
    if (month) {
      const [year, mon] = month.split('-').map(Number);
      const start = new Date(year, mon - 1, 1);
      const end   = new Date(year, mon, 1);
      where.createdAt = { gte: start, lt: end };
    }

    const leaves = await prisma.leaveRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true, name: true, avatarUrl: true, role: true,
            department: { select: { id: true, name: true } },
          },
        },
        reviewer: { select: { id: true, name: true } },
      },
    });
    res.json(leaves);
  } catch (err) { next(err); }
});

// PATCH /api/om/leave/:id/approve
router.patch('/leave/:id/approve', requireOM, async (req: AuthRequest, res, next) => {
  try {
    const id = req.params.id as string;
    const leave = await prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) { res.status(404).json({ message: 'Leave request not found' }); return; }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: { status: 'APPROVED', reviewerId: req.userId!, reviewedAt: new Date() },
      include: { user: { select: { id: true, name: true, avatarUrl: true, role: true } }, reviewer: { select: { id: true, name: true } } },
    });
    res.json(updated);
  } catch (err) { next(err); }
});

// PATCH /api/om/leave/:id/reject
const rejectSchema = z.object({ note: z.string().optional() });

router.patch('/leave/:id/reject', requireOM, async (req: AuthRequest, res, next) => {
  try {
    const id = req.params.id as string;
    const { note } = rejectSchema.parse(req.body);
    const leave = await prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) { res.status(404).json({ message: 'Leave request not found' }); return; }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: { status: 'REJECTED', reviewerId: req.userId!, reviewedAt: new Date(), reviewNote: note ?? null },
      include: { user: { select: { id: true, name: true, avatarUrl: true, role: true } }, reviewer: { select: { id: true, name: true } } },
    });
    res.json(updated);
  } catch (err) { next(err); }
});

// ─── OM Email endpoints ────────────────────────────────────────────────────────

const sendEmailSchema = z.object({
  recipients: z.array(z.string().email()).nonempty(),
  subject: z.string().min(1),
  body: z.string().min(1),
});

// POST /api/om/email/send
router.post('/email/send', async (req: AuthRequest, res, next) => {
  try {
    const { recipients, subject, body } = sendEmailSchema.parse(req.body);

    const omUser = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { name: true, email: true },
    });

    if (!omUser) {
      res.status(404).json({ message: 'OM user not found' });
      return;
    }

    // Build GFix Branded Email template
    const { buildOmEmailHtml } = await import('../lib/omEmailTemplate');
    const htmlContent = buildOmEmailHtml({
      omName: omUser.name,
      subject,
      body,
    });

    const { resend } = await import('../lib/mailer');
    let lastMessageId = '';

    // Send email to each recipient
    for (const recipient of recipients) {
      const { data, error } = await resend.emails.send({
        from: `${omUser.name} via GFix Digital <operations@gfixdigital.com>`,
        to: recipient,
        replyTo: omUser.email,
        subject: subject,
        html: htmlContent,
      });

      if (error) {
        console.error(`[OM Email] Failed to send email to ${recipient}:`, error);
        throw new Error(`Failed to send email to ${recipient}: ${error.message}`);
      }

      if (data) {
        lastMessageId = data.id;
      }
    }

    // Store in database
    const saved = await prisma.omEmail.create({
      data: {
        sentById: req.userId!,
        recipients,
        subject,
        body,
      },
    });

    res.json({ sent: true, messageId: lastMessageId, emailId: saved.id });
  } catch (err) {
    next(err);
  }
});

// GET /api/om/email/sent?page=&pageSize=
router.get('/email/sent', async (req: AuthRequest, res, next) => {
  try {
    const page = parseInt(req.query.page as string || '1', 10);
    const pageSize = parseInt(req.query.pageSize as string || '10', 10);
    const skip = (page - 1) * pageSize;

    const [emails, total] = await Promise.all([
      prisma.omEmail.findMany({
        where: { sentById: req.userId! },
        orderBy: { sentAt: 'desc' },
        skip,
        take: pageSize,
        include: {
          sentBy: {
            select: { name: true, email: true, avatarUrl: true },
          },
        },
      }),
      prisma.omEmail.count({
        where: { sentById: req.userId! },
      }),
    ]);

    res.json({
      emails,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/om/users — cached 30s (only changes on invite/deactivate)
router.get('/users', async (_req: AuthRequest, res, next) => {
  try {
    const users = await cached('om:users:active', 30_000, () =>
      prisma.user.findMany({
        where: { isActive: true },
        select: {
          id: true, name: true, email: true, avatarUrl: true, role: true,
          department: { select: { id: true, name: true, color: true } },
        },
        orderBy: { name: 'asc' },
      }),
    );
    setPrivateCache(res, 30);
    res.json(users);
  } catch (err) {
    next(err);
  }
});

// GET /api/om/departments — cached 5min (essentially never changes)
router.get('/departments', async (_req: AuthRequest, res, next) => {
  try {
    const departments = await cached('om:departments', 5 * 60_000, () =>
      prisma.department.findMany({ orderBy: { name: 'asc' } }),
    );
    setPrivateCache(res, 300);
    res.json(departments);
  } catch (err) {
    next(err);
  }
});

// Helper function for querying leave report data
async function getLeaveReportData(userId?: string, departmentId?: string, month?: string) {
  const where: any = {};
  if (userId) {
    where.userId = userId;
  }
  if (departmentId) {
    where.user = {
      departmentId: departmentId,
    };
  }
  if (month) {
    const [year, mon] = month.split('-').map(Number);
    const start = new Date(year, mon - 1, 1);
    const end   = new Date(year, mon, 1);
    where.createdAt = { gte: start, lt: end };
  }

  return prisma.leaveRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          department: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      reviewer: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
}

// GET /api/om/reports/leave?userId=&departmentId=&month=
router.get('/reports/leave', async (req: AuthRequest, res, next) => {
  try {
    const { userId, departmentId, month } = req.query as { userId?: string; departmentId?: string; month?: string };
    const leaves = await getLeaveReportData(userId, departmentId, month);
    res.json(leaves);
  } catch (err) {
    next(err);
  }
});

// GET /api/om/reports/member?userId=&month=
router.get('/reports/member', async (req: AuthRequest, res, next) => {
  try {
    const { userId, month } = req.query as { userId?: string; month?: string };
    if (!userId) {
      res.status(400).json({ message: 'User ID is required' });
      return;
    }
    const leaves = await getLeaveReportData(userId, undefined, month);
    res.json(leaves);
  } catch (err) {
    next(err);
  }
});

// GET /api/om/reports/department?departmentId=&month=
router.get('/reports/department', async (req: AuthRequest, res, next) => {
  try {
    const { departmentId, month } = req.query as { departmentId?: string; month?: string };
    if (!departmentId) {
      res.status(400).json({ message: 'Department ID is required' });
      return;
    }
    const leaves = await getLeaveReportData(undefined, departmentId, month);
    res.json(leaves);
  } catch (err) {
    next(err);
  }
});

// GET /api/om/reports/org?month=
router.get('/reports/org', async (req: AuthRequest, res, next) => {
  try {
    const { month } = req.query as { month?: string };
    const leaves = await getLeaveReportData(undefined, undefined, month);
    res.json(leaves);
  } catch (err) {
    next(err);
  }
});

const sendNotificationSchema = z.object({
  recipientType: z.enum(['ALL', 'DEPARTMENT', 'USER']),
  targetId: z.string().optional(),
  targetIds: z.array(z.string()).optional(),
  title: z.string().min(1),
  body: z.string().min(1),
});

// POST /api/om/notifications/send
router.post('/notifications/send', async (req: AuthRequest, res, next) => {
  try {
    const { recipientType, targetId, targetIds, title, body } = sendNotificationSchema.parse(req.body);

    const omUser = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { name: true, email: true },
    });

    if (!omUser) {
      res.status(404).json({ message: 'OM user not found' });
      return;
    }

    let targetUsers: { id: string; email: string; name: string }[] = [];
    if (recipientType === 'ALL') {
      targetUsers = await prisma.user.findMany({
        where: { isActive: true },
        select: { id: true, email: true, name: true },
      });
    } else if (recipientType === 'DEPARTMENT') {
      if (!targetId) {
        res.status(400).json({ message: 'Department ID is required' });
        return;
      }
      targetUsers = await prisma.user.findMany({
        where: { isActive: true, departmentId: targetId },
        select: { id: true, email: true, name: true },
      });
    } else if (recipientType === 'USER') {
      // Support both legacy single targetId and new multi targetIds
      const ids = targetIds && targetIds.length > 0 ? targetIds : (targetId ? [targetId] : []);
      if (ids.length === 0) {
        res.status(400).json({ message: 'At least one user must be selected' });
        return;
      }
      targetUsers = await prisma.user.findMany({
        where: { id: { in: ids }, isActive: true },
        select: { id: true, email: true, name: true },
      });
    }

    const { createNotification } = await import('../lib/notifications');
    const { buildOmEmailHtml } = await import('../lib/omEmailTemplate');
    const { resend } = await import('../lib/mailer');

    const htmlContent = buildOmEmailHtml({
      omName: omUser.name,
      subject: title,
      body,
    });

    // Send to each recipient, create notification, and record OmNotification
    for (const rec of targetUsers) {
      // 1. Create standard database notification (emits socket)
      await createNotification({
        userId: rec.id,
        type: 'ANNOUNCEMENT',
        title: title,
        body: body,
        linkPath: '/notifications',
      }).catch(err => console.error(`[OM Notification] Failed to create notification for ${rec.id}:`, err));

      // 2. Create OmNotification record
      await prisma.omNotification.create({
        data: {
          sentById: req.userId!,
          sentToId: rec.id,
          title,
          body,
        },
      }).catch(err => console.error(`[OM Notification] Failed to save OmNotification for ${rec.id}:`, err));

      // 3. Send email via Resend
      await resend.emails.send({
        from: `${omUser.name} via GFix Digital <operations@gfixdigital.com>`,
        to: rec.email,
        replyTo: omUser.email,
        subject: title,
        html: htmlContent,
      }).catch(err => console.error(`[OM Notification] Failed to send email to ${rec.email}:`, err));
    }

    res.json({ sent: true, count: targetUsers.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/om/notifications?page=&pageSize=
router.get('/notifications', async (req: AuthRequest, res, next) => {
  try {
    const page = parseInt(req.query.page as string || '1', 10);
    const pageSize = parseInt(req.query.pageSize as string || '10', 10);
    const skip = (page - 1) * pageSize;

    const [notifications, total] = await Promise.all([
      prisma.omNotification.findMany({
        where: { sentToId: req.userId! },
        orderBy: { sentAt: 'desc' },
        skip,
        take: pageSize,
        include: {
          sentBy: {
            select: { name: true, email: true, avatarUrl: true, role: true },
          },
        },
      }),
      prisma.omNotification.count({
        where: { sentToId: req.userId! },
      }),
    ]);

    res.json({
      notifications,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/om/notifications/sent?page=&pageSize=
router.get('/notifications/sent', async (req: AuthRequest, res, next) => {
  try {
    const page = parseInt(req.query.page as string || '1', 10);
    const pageSize = parseInt(req.query.pageSize as string || '10', 10);
    const skip = (page - 1) * pageSize;

    const [notifications, total] = await Promise.all([
      prisma.omNotification.findMany({
        where: { sentById: req.userId! },
        orderBy: { sentAt: 'desc' },
        skip,
        take: pageSize,
        include: {
          sentTo: {
            select: { name: true, email: true, avatarUrl: true, role: true },
          },
        },
      }),
      prisma.omNotification.count({
        where: { sentById: req.userId! },
      }),
    ]);

    res.json({
      notifications,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/om/reports/tasks?userId=&departmentId=&status=&startDate=&endDate=
router.get('/reports/tasks', async (req: AuthRequest, res, next) => {
  try {
    const { userId, departmentId, status, startDate, endDate } = req.query as {
      userId?: string; departmentId?: string; status?: string;
      startDate?: string; endDate?: string;
    };

    const where: any = {};
    if (userId) where.assigneeId = userId;
    if (departmentId) where.departmentId = departmentId;
    if (status && status !== 'ALL') where.status = status;
    if (startDate || endDate) {
      const dateFilter: any = {};
      if (startDate) dateFilter.gte = new Date(startDate);
      if (endDate) dateFilter.lte = new Date(endDate + 'T23:59:59.999Z');
      where.OR = [
        { dueDate: dateFilter },
        { createdAt: dateFilter },
        { dueDate: null },
      ];
    }

    const userRoleSelect = {
      id: true, name: true, avatarUrl: true, role: true,
      isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true,
      department: { select: { id: true, name: true } },
    };
    const createdBySelect = {
      id: true, name: true, avatarUrl: true, role: true,
      isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true,
    };

    const tasks = await prisma.task.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        assignee: { select: userRoleSelect },
        createdBy: { select: createdBySelect },
      },
    });

    res.json(tasks);
  } catch (err) { next(err); }
});

// GET /api/om/tasks?departmentId=&status=&assigneeId=&page=&pageSize=&month=
router.get('/tasks', async (req: AuthRequest, res, next) => {
  try {
    await ensureExpoTasksInPortal();
    const { departmentId, status, assigneeId, page: pageStr, pageSize: pageSizeStr, month, q, priority: priorityStr, scope, ownership } = req.query as Record<string, string | undefined>;
    const page = Math.max(1, parseInt(pageStr ?? '1', 10));
    const pageSize = Math.min(200, parseInt(pageSizeStr ?? '20', 10));
    const skip = (page - 1) * pageSize;

    const tzOffsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);

    const applyMonth = Boolean(month && month !== 'all');
    const monthFilter = applyMonth
      ? resolveMonthFilter(month)
      : { month: 'all' as const, from: undefined, to: undefined, availableMonths: resolveMonthFilter(undefined).availableMonths };
    const monthWhere = applyMonth
      ? await buildMonthCycleWhere(monthFilter.from, monthFilter.to)
      : undefined;

    // Counts ignore the status dimension so the stat cards stay stable.
    const baseWhere: any = { ...(monthWhere ?? {}) };
    if (departmentId) baseWhere.departmentId = departmentId;
    if (assigneeId) baseWhere.assigneeId = assigneeId;
    if (q?.trim()) baseWhere.title = { contains: q.trim(), mode: 'insensitive' };
    const priority = parseInt(priorityStr ?? '', 10);
    if (priority >= 1 && priority <= 4) baseWhere.priority = priority;
    if (scope === 'expo') baseWhere.isExpoTask = true;
    if (ownership === 'created') baseWhere.createdById = req.userId;

    const overdueWhere: any = buildOverdueWhere(baseWhere, tzOffsetMinutes);

    // The Overdue tab has to filter the list too — it previously only skipped
    // setting `status`, so the tab listed every task while the badge counted
    // the real overdue ones.
    const where: any = status === 'OVERDUE'
      ? overdueWhere
      : { ...baseWhere, ...(status && status !== 'ALL' ? { status } : {}) };

    const userRoleSelect = {
      id: true, name: true, avatarUrl: true, role: true,
      isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true,
      department: { select: { id: true, name: true } },
    };
    const createdBySelect = {
      id: true, name: true, avatarUrl: true, role: true,
      isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true,
    };

    const [tasks, total, allCount, todoCount, inProgressCount, pendingApprovalCount, doneCount, overdueCount, cancelledCount, expoCount] =
      await prisma.$transaction([
        prisma.task.findMany({
          where,
          orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
          skip,
          take: pageSize,
          include: {
            assignee: { select: userRoleSelect },
            createdBy: { select: createdBySelect },
          },
        }),
        prisma.task.count({ where }),
        prisma.task.count({ where: baseWhere }),
        prisma.task.count({ where: { ...baseWhere, status: 'TODO' } }),
        prisma.task.count({ where: { ...baseWhere, status: 'IN_PROGRESS' } }),
        prisma.task.count({ where: { ...baseWhere, status: 'PENDING_APPROVAL' } }),
        prisma.task.count({ where: { ...baseWhere, status: 'DONE' } }),
        prisma.task.count({ where: overdueWhere }),
        prisma.task.count({ where: { ...baseWhere, status: 'CANCELLED' } }),
        prisma.task.count({ where: { isExpoTask: true, ...(departmentId ? { departmentId } : {}), ...(assigneeId ? { assigneeId } : {}) } }),
      ]);

    res.json({
      data: tasks,
      total,
      page,
      pageSize,
      month: applyMonth ? monthFilter.month : 'all',
      availableMonths: monthFilter.availableMonths,
      dateRange: applyMonth
        ? {
            from: monthFilter.from ? monthFilter.from.toISOString() : null,
            to:   monthFilter.to   ? monthFilter.to.toISOString()   : null,
          }
        : null,
      counts: {
        all: allCount,
        todo: todoCount,
        inProgress: inProgressCount,
        pendingApproval: pendingApprovalCount,
        done: doneCount,
        overdue: overdueCount,
        cancelled: cancelledCount,
      },
      expoCount,
    });
  } catch (err) { next(err); }
});

// ── GET /api/om/dashboard ────────────────────────────────────────────────────
// Overview for the Operations Manager: pending approvals, meetings today,
// activity this week — everything the OM needs before drilling in.
router.get('/dashboard', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;

    const now = new Date();
    const startOfToday = new Date(now); startOfToday.setHours(0, 0, 0, 0);
    const endOfToday   = new Date(startOfToday); endOfToday.setDate(startOfToday.getDate() + 1);
    const weekAgo      = new Date(now); weekAgo.setDate(now.getDate() - 7);

    const [
      pendingLeaves,
      approvedThisWeek,
      rejectedThisWeek,
      meetingsToday,
      upcomingMeetings,
      notificationsSentWeek,
      emailsSentWeek,
      totalActiveUsers,
    ] = await Promise.all([
      prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
      prisma.leaveRequest.count({ where: { status: 'APPROVED', reviewedAt: { gte: weekAgo } } }),
      prisma.leaveRequest.count({ where: { status: 'REJECTED', reviewedAt: { gte: weekAgo } } }),
      prisma.meeting.count({ where: { scheduledAt: { gte: startOfToday, lt: endOfToday } } }),
      prisma.meeting.findMany({
        where: { scheduledAt: { gte: now } },
        orderBy: { scheduledAt: 'asc' },
        take: 5,
        select: {
          id: true,
          title: true,
          scheduledAt: true,
          meetUrl: true,
          createdBy: { select: { id: true, name: true, avatarUrl: true } },
          _count: { select: { invitees: true } },
        },
      }),
      prisma.omNotification.count({ where: { sentById: userId, sentAt: { gte: weekAgo } } }),
      prisma.omEmail.count({ where: { sentById: userId, sentAt: { gte: weekAgo } } }),
      prisma.user.count({ where: { isActive: true } }),
    ]);

    // Recent pending leaves — the OM's main to-do surface.
    const recentPending = await prisma.leaveRequest.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        user: {
          select: {
            id: true, name: true, avatarUrl: true, role: true,
            department: { select: { name: true, color: true } },
          },
        },
      },
    });

    res.json({
      pendingLeaves,
      approvedThisWeek,
      rejectedThisWeek,
      meetingsToday,
      notificationsSentWeek,
      emailsSentWeek,
      totalActiveUsers,
      upcomingMeetings,
      recentPending,
    });
  } catch (err) { next(err); }
});

// ── Placeholder routes — will be wired in future sprints ──────────────────────
router.get('/reports',       (_req, res) => res.json({ message: 'OM Reports — coming soon' }));

// ─── OM Project Overview ───────────────────────────────────────────────────

// GET /api/om/projects — every project with delivery stats and per-member
// contribution. Operations needs a cross-project view; the CEO and Leader
// project pages are both scoped to what that person owns.
router.get('/projects', async (req: AuthRequest, res, next) => {
  try {
    const { status, leaderId, q } = req.query as {
      status?: string; leaderId?: string; q?: string;
    };

    const where: any = {};
    if (status && status !== 'ALL') where.status = status;
    if (leaderId) where.leaderId = leaderId;
    if (q?.trim()) where.title = { contains: q.trim(), mode: 'insensitive' };

    const projects = await prisma.project.findMany({
      where,
      orderBy: [{ status: 'asc' }, { deadline: 'asc' }],
      include: {
        leader:  { select: { id: true, name: true, avatarUrl: true } },
        members: {
          select: {
            user: { select: { id: true, name: true, avatarUrl: true, role: true } },
          },
        },
        tasks: {
          select: { id: true, status: true, assigneeId: true, dueDate: true },
        },
        _count: { select: { phases: true } },
      },
    });

    const now = new Date();

    const rows = projects.map((p) => {
      const tasks = p.tasks;
      const done = tasks.filter((t) => t.status === 'DONE');

      // Overdue counts only unfinished work — a task delivered late is late
      // history, not an open risk.
      const overdue = tasks.filter(
        (t) => t.status !== 'DONE' && t.dueDate && t.dueDate < now,
      ).length;

      // Shared with the leader project page so one project can never report
      // two different splits.
      const { contributors, unattributedCompleted: unattributed } = computeContributions(
        tasks,
        p.members.map((m) => ({
          id: m.user.id, name: m.user.name, avatarUrl: m.user.avatarUrl, role: m.user.role,
        })),
      );


      return {
        id: p.id,
        title: p.title,
        status: p.status,
        deadline: p.deadline,
        progress: p.progress,
        createdAt: p.createdAt,
        leader: p.leader,
        phaseCount: p._count.phases,
        memberCount: p.members.length,
        taskCounts: {
          total: tasks.length,
          todo: tasks.filter((t) => t.status === 'TODO').length,
          inProgress: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
          pendingApproval: tasks.filter((t) => t.status === 'PENDING_APPROVAL').length,
          done: done.length,
          overdue,
        },
        contributors,
        unattributedCompleted: unattributed,
      };
    });

    res.json({
      projects: rows,
      totals: {
        projects: rows.length,
        active: rows.filter((r) => r.status === 'ACTIVE').length,
        completed: rows.filter((r) => r.status === 'COMPLETED').length,
        archived: rows.filter((r) => r.status === 'ARCHIVED').length,
        overdueTasks: rows.reduce((n, r) => n + r.taskCounts.overdue, 0),
      },
    });
  } catch (err) { next(err); }
});

export default router;
