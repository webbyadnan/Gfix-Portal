import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { createAndSendInvite } from '../lib/inviteHelper';
import { fetchTaskList, buildOverdueWhere } from '../lib/taskQuery';

import { aggregateRanks, getCurrentCycleDates } from '../lib/rankHelper';
import { TaskStatus } from '@prisma/client';
import { awardTaskPoints, readTzOffset } from '../lib/taskPoints';
import { createNotification, roleBasePath } from '../lib/notifications';
import { sendTaskAssignmentEmail } from '../lib/mailer';
import { logActivity, ACTIVITY_ACTIONS } from '../lib/activityLog';
import { rejectIfSuspended } from '../lib/assignGuard';

// GET /api/leader/dashboard
export async function getLeaderDashboard(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    // ── 0. Resolve the leader's department ────────────────────────────────────
    const leader = await prisma.user.findUnique({
      where: { id: userId },
      include: { department: true },
    });

    if (!leader?.departmentId || !leader.department) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const { departmentId } = leader;
    const departmentName = leader.department.name;

    // ── 1. Total active members in department ─────────────────────────────────
    const totalMembers = await prisma.user.count({
      where: { departmentId, isActive: true },
    });

    // ── 2. Task breakdown for department ──────────────────────────────────────
    const tzOffsetMinutes = parseInt((req.headers['x-timezone-offset'] as string) || '0', 10);
    const [activeTasks, todoTasks, inProgressTasks, pendingApprovalTasks, doneTasks, overdueTasks] = await Promise.all([
      prisma.task.count({ where: { departmentId, status: 'IN_PROGRESS' } }),
      prisma.task.count({ where: { departmentId, status: 'TODO' } }),
      prisma.task.count({ where: { departmentId, status: 'IN_PROGRESS' } }),
      prisma.task.count({ where: { departmentId, status: 'PENDING_APPROVAL' } }),
      prisma.task.count({ where: { departmentId, status: 'DONE' } }),
      prisma.task.count({ where: buildOverdueWhere({ departmentId }, tzOffsetMinutes) }),
    ]);

    // ── 3. Top 5 performers in department (Current Cycle only) ────────────────
    const { from, to } = getCurrentCycleDates();
    const ranked = await aggregateRanks(departmentId, from, to);
    const top5 = ranked.slice(0, 5);
    const top5UserIds = top5.map((r) => r.userId);

    const top5Users = await prisma.user.findMany({
      where: { id: { in: top5UserIds } },
      select: { id: true, name: true, avatarUrl: true },
    });
    const userMap = new Map(top5Users.map((u) => [u.id, u]));

    const topPerformers = top5.map((r) => {
      const u = userMap.get(r.userId);
      return {
        rank: r.rank,
        userId: r.userId,
        name: u?.name ?? 'Unknown',
        avatarUrl: u?.avatarUrl ?? null,
        points: r.points,
      };
    });

    res.json({
      departmentName,
      totalMembers,
      activeTasks,
      overdueTasks,
      pendingApprovalTasks,
      tasksByStatus: {
        todo: todoTasks,
        inProgress: inProgressTasks,
        pendingApproval: pendingApprovalTasks,
        done: doneTasks,
      },
      topPerformers,
    });
  } catch (err) {
    console.error('[leader/getLeaderDashboard]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/leader/team/members
export async function getTeamMembers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    const leader = await prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const { departmentId } = leader;

    // All TEAM and LEADER-role members in the department
    const members = await prisma.user.findMany({
      // Suspended members are excluded everywhere except the CEO People page,
      // which manages them. Leaving them here put them in the assignee picker.
      where: { departmentId, isActive: true, role: { in: ['TEAM', 'LEADER'] } },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        isActive: true,
        role: true,
        isCoLeader: true,
      },
      orderBy: { name: 'asc' },
    });

    // Current cycle points via aggregateRanks (dept-scoped)
    const { from, to } = getCurrentCycleDates();
    const ranked = await aggregateRanks(departmentId, from, to);
    const pointsMap = new Map(ranked.map((r) => [r.userId, r.points]));

    // Combine: also surface INVITED users who haven't joined yet
    const pendingInvites = await prisma.inviteToken.findMany({
      where: {
        usedAt: null,
        expiresAt: { gt: new Date() },
        createdBy: userId,
        role: 'TEAM',
      },
      select: { id: true, email: true, name: true, expiresAt: true },
    });

    // Active (in-progress) task load per member — one grouped query instead of
    // one count per member.
    const activeGroups = await prisma.task.groupBy({
      by: ['assigneeId'],
      where: {
        departmentId,
        status: 'IN_PROGRESS',
        assigneeId: { in: members.map((m) => m.id) },
      },
      _count: { _all: true },
    });
    const activeMap = new Map(
      activeGroups.map((g) => [g.assigneeId as string, g._count._all])
    );

    const memberRows = members.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      avatarUrl: m.avatarUrl,
      status: m.isActive ? 'ACTIVE' : 'INACTIVE',
      points: pointsMap.get(m.id) ?? 0,
      activeTasks: activeMap.get(m.id) ?? 0,
      lastAttendance: null,
      isPending: false,
      role: m.role,
      isCoLeader: (m as any).isCoLeader ?? false,
    }));

    const inviteRows = pendingInvites.map((inv) => ({
      id: inv.id,
      name: inv.name ?? inv.email,
      email: inv.email,
      avatarUrl: null,
      status: 'INVITED',
      points: 0,
      activeTasks: 0,
      lastAttendance: null,
      isPending: true,
    }));

    res.json([...memberRows, ...inviteRows]);
  } catch (err) {
    console.error('[leader/getTeamMembers]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/leader/team/invite
export async function inviteTeamMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { name, email } = req.body as { name: string; email: string };

    if (!name?.trim() || !email?.trim()) {
      res.status(400).json({ message: 'Name and email are required.' });
      return;
    }

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    try {
      await createAndSendInvite({
        email,
        name,
        role: 'TEAM',
        departmentId: leader.departmentId,
        creatorId: leaderId,
      });
      res.status(201).json({ message: `Invite sent to ${email.trim()}` });
    } catch (err: any) {
      if (err.message === 'A user with this email already exists.' || err.message === 'An active invite for this email already exists.') {
        res.status(409).json({ message: err.message });
        return;
      }
      throw err;
    }
  } catch (err: any) {
    console.error('[leader/inviteTeamMember]', err);
    // If the error came from email sending, surface a friendlier message
    if (err.message?.includes('Failed to send invite email')) {
      res.status(502).json({ message: 'Could not send email. Check RESEND_API_KEY configuration.' });
      return;
    }
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/leader/tasks?status=&page=&pageSize=
export async function getDeptTasks(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId   = req.userId!;
    const page     = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.max(1, parseInt(req.query.pageSize as string) || 20);
    const statusQS = req.query.status as string | undefined;
    const assigneeId = req.query.assigneeId as string | undefined;
    const month = req.query.month as string | undefined;
    const scope = req.query.scope === 'expo' ? 'expo' : undefined;
    const search = req.query.q as string | undefined;
    const priority = req.query.priority ? parseInt(req.query.priority as string, 10) : undefined;
    const createdById = req.query.ownership === 'created' ? userId : undefined;

    const leader = await prisma.user.findUnique({
      where:  { id: userId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const tzOffsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);

    const result = await fetchTaskList({
      departmentId: leader.departmentId,
      status: statusQS,
      assigneeId,
      page,
      pageSize,
      tzOffsetMinutes,
      month,
      scope,
      search,
      priority,
      createdById,
    });

    // Done count for the current scope (whole dept, or filtered by assignee / month).
    const doneCount = result.counts.done;

    res.json({
      data: result.tasks,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      doneCount,
      counts: result.counts,
      month: result.month,
      availableMonths: result.availableMonths,
      dateRange: result.dateRange,
      expoCount: result.expoCount,
    });
  } catch (err) {
    console.error('[leader/getDeptTasks]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/leader/team/:userId
export async function updateTeamMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const userId = req.params.userId as string;
    const { name } = req.body as { name?: string };

    if (!name?.trim()) {
      res.status(400).json({ message: 'Name is required.' });
      return;
    }

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const access = await checkValidDepartmentTeamMember(userId, leader.departmentId, 'Member');
    if (access.error) {
      res.status(access.error).json({ message: access.message });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { name: name.trim() },
      select: { id: true, name: true, email: true, avatarUrl: true },
    });

    res.json(updated);
  } catch (err) {
    console.error('[leader/updateTeamMember]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/leader/team/:userId
export async function removeTeamMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const userId = req.params.userId as string;
    const isInvite = req.query.type === 'invite';

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    if (isInvite) {
      const invite = await prisma.inviteToken.findFirst({
        where: { id: userId, createdBy: leaderId, usedAt: null },
      });
      if (!invite) {
        res.status(404).json({ message: 'Invite not found or already used.' });
        return;
      }
      await prisma.inviteToken.delete({ where: { id: userId } });
      res.json({ message: 'Invite cancelled.' });
    } else {
      const access = await checkValidDepartmentTeamMember(userId, leader.departmentId, 'Member');
      if (access.error) {
        res.status(access.error).json({ message: access.message });
        return;
      }

      await prisma.user.update({
        where: { id: userId },
        data: { isActive: false, departmentId: null },
      });

      res.json({ message: 'Member removed from department.' });
    }
  } catch (err) {
    console.error('[leader/removeTeamMember]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/leader/team/:userId
export async function getMemberDetail(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const userId = req.params.userId as string;

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const access = await checkValidDepartmentTeamMember(userId, leader.departmentId, 'Member');
    if (access.error) {
      res.status(access.error).json({ message: access.message });
      return;
    }

    const member = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, avatarUrl: true, isActive: true, createdAt: true },
    });

    if (!member) {
      res.status(404).json({ message: 'Member not found.' });
      return;
    }

    // Active Task Count
    const activeTaskCount = await prisma.task.count({
      where: { assigneeId: userId, status: { not: 'DONE' } },
    });

    // Short list (max 5) of active tasks
    const activeTasks = await prisma.task.findMany({
      where: { assigneeId: userId, status: { not: 'DONE' } },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      take: 5,
      select: { id: true, title: true, status: true, dueDate: true },
    });

    // All-time points
    const pointsSum = await prisma.pointsLog.aggregate({
      _sum: { amount: true },
      where: { userId },
    });
    const allTimePoints = pointsSum._sum?.amount || 0;

    // This-month attendance % — attendance tracking removed
    const attendanceMonthPercent = 0;

    // Latest review summary
    const latestReview = await prisma.review.findFirst({
      where: { revieweeId: userId },
      orderBy: [ { period: 'desc' }, { createdAt: 'desc' } ],
      include: { reviewer: { select: { name: true } } },
    });

    res.json({
      user: {
        id: member.id,
        name: member.name,
        email: member.email,
        avatarUrl: member.avatarUrl,
        status: member.isActive ? 'ACTIVE' : 'INACTIVE',
        createdAt: member.createdAt,
      },
      stats: {
        activeTaskCount,
        allTimePoints,
        attendanceMonthPercent,
      },
      activeTasks,
      latestReview: latestReview ? {
        period: latestReview.period,
        score: latestReview.score,
        reviewerName: latestReview.reviewer?.name,
      } : null,
    });
  } catch (err) {
    console.error('[leader/getMemberDetail]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/leader/tasks/:id/approve — approve a pending task ──────────
export async function approveTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { id } = req.params as { id: string };

    const result = await getLeaderDeptAndVerifyTask(leaderId, id);
    if ('error' in result) {
      res.status(result.error as number).json({ message: result.message });
      return;
    }

    const task = result.task;

    if (task.assignee?.role === 'LEADER') {
      res.status(400).json({ message: 'Only the CEO can approve leader tasks.' });
      return;
    }

    // A Co-Leader can create and self-assign a task, which puts them in this
    // department's approver pool too — without this check they could approve
    // their own submission.
    if (task.assigneeId === leaderId) {
      res.status(400).json({ message: 'You cannot approve your own task.' });
      return;
    }

    if (task.status !== 'PENDING_APPROVAL') {
      res.status(400).json({ message: 'Task is not pending approval.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.task.update({
        where: { id },
        data: { status: 'DONE' },
        include: {
          assignee: { select: { id: true, name: true, avatarUrl: true, role: true } },
        },
      });

      if (task.points > 0) {
        await awardTaskPoints(tx, {
          userId: task.assigneeId!,
          taskId: id,
          points: task.points,
          dueDate: task.dueDate,
          tzOffsetMinutes: readTzOffset(req.headers),
        });
      }

      return saved;
    });

    // Notify assignee
    if (task.assigneeId) {
      const assignee = await prisma.user.findUnique({
        where: { id: task.assigneeId },
        select: { role: true },
      });
      if (assignee) {
        await createNotification({
          userId: task.assigneeId,
          type: 'TASK_ASSIGNED',
          title: 'Task approved',
          body: `Your task "${task.title}" has been approved.`,
          linkPath: `${roleBasePath(assignee.role)}/tasks/${id}`,
          entityId: id,
        });
      }
    }

    logActivity({
      actorId: leaderId,
      action: ACTIVITY_ACTIONS.TASK_APPROVED,
      targetType: 'TASK',
      targetId: id,
      summary: `Approved task "${task.title}"`,
      metadata: { taskTitle: task.title, assigneeId: task.assigneeId },
    });

    res.json(updated);
  } catch (err) {
    console.error('[leader/approveTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/leader/tasks/:id/reject — reject a pending task ───────────
export async function rejectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { id } = req.params as { id: string };
    const { reason } = req.body as { reason?: string };

    const result = await getLeaderDeptAndVerifyTask(leaderId, id);
    if ('error' in result) {
      res.status(result.error as number).json({ message: result.message });
      return;
    }

    const task = result.task;

    if (task.assignee?.role === 'LEADER') {
      res.status(400).json({ message: 'Only the CEO can reject leader tasks.' });
      return;
    }

    if (task.assigneeId === leaderId) {
      res.status(400).json({ message: 'You cannot reject your own task.' });
      return;
    }

    if (task.status !== 'PENDING_APPROVAL') {
      res.status(400).json({ message: 'Task is not pending approval.' });
      return;
    }

    const updated = await prisma.task.update({
      where: { id },
      data: { status: 'IN_PROGRESS' },
      select: { id: true, status: true, updatedAt: true, title: true, assigneeId: true },
    });

    if (task.assigneeId) {
      const assignee = await prisma.user.findUnique({
        where: { id: task.assigneeId },
        select: { role: true },
      });
      if (assignee) {
        const body = reason
          ? `"${task.title}" was sent back: ${reason}`
          : `"${task.title}" was sent back for changes.`;
        await createNotification({
          userId: task.assigneeId,
          type: 'TASK_ASSIGNED',
          title: 'Task needs changes',
          body,
          linkPath: `${roleBasePath(assignee.role)}/tasks/${id}`,
          entityId: id,
        });
      }
    }

    logActivity({
      actorId: leaderId,
      action: ACTIVITY_ACTIONS.TASK_REJECTED,
      targetType: 'TASK',
      targetId: id,
      summary: `Sent back task "${task.title}" for changes`,
      metadata: { taskTitle: task.title, assigneeId: task.assigneeId, reason: reason ?? null },
    });

    res.json(updated);
  } catch (err) {
    console.error('[leader/rejectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

 // ─── Leader Tasks ─────────────────────────────────────────────────────────────

// Shared: resolve leader's departmentId + verify task belongs to it
async function getLeaderDeptAndVerifyTask(leaderId: string, taskId: string) {
  const leader = await prisma.user.findUnique({
    where:  { id: leaderId },
    select: { departmentId: true },
  });
  if (!leader?.departmentId) return { error: 400 as const, message: 'You are not assigned to a department.' };

  const userRoleSelect = { id: true, name: true, avatarUrl: true, role: true, isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true };

  const task = await prisma.task.findUnique({
    where:  { id: taskId },
    include: {
      assignee: { select: userRoleSelect },
      createdBy: { select: userRoleSelect },
    },
  });
  if (!task) return { error: 404 as const, message: 'Task not found.' };
  if (task.departmentId !== leader.departmentId) return { error: 403 as const, message: 'This task does not belong to your department.' };

  return { task, departmentId: leader.departmentId };
}

// Shared: verify user belongs to the given department and has TEAM or LEADER role
async function checkValidDepartmentTeamMember(userId: string, departmentId: string, entityLabel = 'Assignee') {
  const user = await prisma.user.findUnique({
    where:  { id: userId },
    select: { departmentId: true, role: true },
  });
  if (!user || user.departmentId !== departmentId || !['TEAM', 'LEADER'].includes(user.role)) {
    return { error: 400 as const, message: `${entityLabel} must be in your department.` };
  }
  return { error: null };
}

// GET /api/leader/tasks/:id
export async function getLeaderTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const result = await getLeaderDeptAndVerifyTask(req.userId!, id);

    if ('error' in result) {
      res.status(result.error as number).json({ message: result.message });
      return;
    }

    const t = result.task;
    const mappedPriority = t.priority === 4 ? 'URGENT' : t.priority === 3 ? 'HIGH' : t.priority === 2 ? 'MEDIUM' : 'LOW';

    res.json({ ...t, priority: mappedPriority });
  } catch (err) {
    console.error('[leader/getLeaderTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/leader/tasks/:id
export async function updateLeaderTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { id }   = req.params as { id: string };

    const result = await getLeaderDeptAndVerifyTask(leaderId, id);
    if ('error' in result) {
      res.status(result.error as number).json({ message: result.message });
      return;
    }

    const { task, departmentId } = result;
    const {
      title, description, dueDate, points, priority, status, assigneeId,
    } = req.body as {
      title?:       string;
      description?: string;
      dueDate?:     string | null;
      points?:      number;
      priority?:    string;
      status?:      TaskStatus;
      assigneeId?:  string | null;
    };

    // If reassigning, verify the new assignee is a TEAM member in the same dept
    if (assigneeId && assigneeId !== task.assigneeId) {
      const assigneeCheck = await checkValidDepartmentTeamMember(assigneeId, departmentId, 'Assignee');
      if (assigneeCheck.error) {
        res.status(assigneeCheck.error).json({ message: assigneeCheck.message });
        return;
      }
    }

    const prevStatus   = task.status;
    const nextStatus   = status ?? prevStatus;
    const nextAssignee = assigneeId ?? task.assigneeId;
    const pointsValue  = points !== undefined ? points : task.points;
    const mappedPriority = priority === 'URGENT' ? 4 : priority === 'HIGH' ? 3 : priority === 'MEDIUM' ? 2 : priority === 'LOW' ? 1 : undefined;

    if (prevStatus === TaskStatus.DONE && status !== undefined && status !== TaskStatus.DONE) {
      res.status(400).json({ message: 'Completed tasks cannot be moved out of DONE status.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.task.update({
        where: { id },
        data: {
          ...(title       !== undefined ? { title }                       : {}),
          ...(description !== undefined ? { description }                 : {}),
          ...(dueDate     !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
          ...(points      !== undefined ? { points }                      : {}),
          ...(mappedPriority !== undefined ? { priority: mappedPriority } : {}),
          ...(status      !== undefined ? { status }                      : {}),
          ...(assigneeId  !== undefined ? { assigneeId }                  : {}),
          ...(assigneeId !== undefined && assigneeId !== task.assigneeId ? { assignedAt: assigneeId ? new Date() : null } : {}),
        },
        include: {
          assignee: { select: { id: true, name: true, avatarUrl: true, role: true } },
        },
      });

      // Award points when status moves TO Done (and wasn't already Done).
      // Judged against the due date that was actually persisted, so a leader
      // who extends the deadline and completes in the same call is on time.
      if (nextStatus === TaskStatus.DONE && prevStatus !== TaskStatus.DONE) {
        await awardTaskPoints(tx, {
          userId:  nextAssignee!, // points go to the (possibly new) assignee
          taskId:  id,
          points:  pointsValue,
          dueDate: saved.dueDate,
          tzOffsetMinutes: readTzOffset(req.headers),
        });
      }

      // Revert points when status moves FROM Done to something else
      if (prevStatus === TaskStatus.DONE && nextStatus !== TaskStatus.DONE) {
        const lastAward = await tx.pointsLog.findFirst({
          where: {
            sourceId: id,
            sourceType: 'TASK',
          },
          orderBy: { createdAt: 'desc' },
        });

        if (lastAward && lastAward.amount > 0) {
          await tx.pointsLog.create({
            data: {
              userId: lastAward.userId, // Deduct from the person who actually got them
              sourceType: 'TASK_REVERTED',
              sourceId: id,
              amount: -lastAward.amount,
            },
          });
        }
      }

      return saved;
    });

    if (assigneeId && assigneeId !== task.assigneeId) {
      const assignee = await prisma.user.findUnique({
        where: { id: assigneeId },
        select: { role: true, email: true, name: true },
      });
      if (assignee) {
        await createNotification({
          userId: assigneeId,
          type: 'TASK_ASSIGNED',
          title: 'Task assigned to you',
          body: updated.title,
          linkPath: `${roleBasePath(assignee.role)}/tasks/${id}`,
          entityId: id,
        });

        // Send task assignment email in the background
        sendTaskAssignmentEmail({
          toEmail: assignee.email,
          toName: assignee.name,
          taskTitle: updated.title,
          taskDescription: updated.description,
          taskDeadline: updated.dueDate,
          taskPriority: priority || (updated.priority === 3 ? 'HIGH' : updated.priority === 2 ? 'MEDIUM' : 'LOW'),
          taskId: id,
          taskRole: assignee.role,
        }).catch(err => console.error('Failed to send task assignment email:', err));
      }
    }

    // Audit: log status change if it changed; otherwise a generic update.
    if (status && status !== task.status) {
      logActivity({
        actorId: leaderId,
        action: ACTIVITY_ACTIONS.TASK_STATUS_CHANGED,
        targetType: 'TASK',
        targetId: id,
        summary: `Changed "${updated.title}" from ${task.status} to ${status}`,
        metadata: { taskTitle: updated.title, from: task.status, to: status },
      });
    }

    res.json(updated);
  } catch (err) {
    console.error('[leader/updateLeaderTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/leader/tasks
export async function createLeaderTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    
    const leader = await prisma.user.findUnique({
      where:  { id: leaderId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const { departmentId } = leader;
    const { title, description, dueDate, points, priority, assigneeId, assigneeIds, isExpoTask } = req.body as {
      title:        string;
      description?: string;
      dueDate:      string;
      points:       number;
      priority?:    string;
      assigneeId?:  string;
      assigneeIds?: string[];
      isExpoTask?:  boolean;
    };

    if (!title?.trim()) {
      res.status(400).json({ message: 'Title is required.' });
      return;
    }

    if (typeof points !== 'number' || points < 0) {
      res.status(400).json({ message: 'Points must be 0 or greater.' });
      return;
    }
    
    if (!dueDate) {
      res.status(400).json({ message: 'Due date is required.' });
      return;
    }

    const requestedAssignees = Array.isArray(assigneeIds)
      ? assigneeIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    const targetAssigneeIds = Array.from(new Set(requestedAssignees.length > 0 ? requestedAssignees : (assigneeId ? [assigneeId] : [])));

    for (const targetId of targetAssigneeIds) {
      const suspendedErr = await rejectIfSuspended(targetId);
      if (suspendedErr) {
        res.status(400).json({ message: suspendedErr });
        return;
      }
      const assigneeCheck = await checkValidDepartmentTeamMember(targetId, departmentId, 'Assignee');
      if (assigneeCheck.error) {
        res.status(assigneeCheck.error).json({ message: assigneeCheck.message });
        return;
      }
    }

    const mappedPriority = priority === 'URGENT' ? 4 : priority === 'HIGH' ? 3 : priority === 'MEDIUM' ? 2 : 1;
    const normalizedTitle = title.trim();
    const normalizedDescription = description?.trim() || null;
    const normalizedDueDate = new Date(dueDate);
    const expoFlag = isExpoTask === true;

    const notifyAssignment = (task: { id: string; title: string; description: string | null; dueDate: Date | null }, targetId: string) => {
      (async () => {
        try {
          const assignee = await prisma.user.findUnique({
            where: { id: targetId },
            select: { role: true, email: true, name: true },
          });
          if (!assignee) return;
          await createNotification({
            userId: targetId,
            type: 'TASK_ASSIGNED',
            title: expoFlag ? 'New Malakand Expo task' : 'New task assigned to you',
            body: `${expoFlag ? 'Malakand Expo · ' : ''}${normalizedTitle}`,
            linkPath: `${roleBasePath(assignee.role)}/tasks/${task.id}`,
            entityId: task.id,
          });
          // Expo assignments are intentionally in-app and web-push only.
          if (!expoFlag) sendTaskAssignmentEmail({
            toEmail: assignee.email,
            toName: assignee.name,
            taskTitle: task.title,
            taskDescription: task.description,
            taskDeadline: task.dueDate,
            taskPriority: priority || 'MEDIUM',
            taskId: task.id,
            taskRole: assignee.role,
          }).catch(err => console.error('Failed to send task assignment email:', err));
        } catch (err) {
          console.error('[leader/createLeaderTask] background notify failed:', err);
        }
      })();
    };

    if (targetAssigneeIds.length > 1) {
      const tasks = await prisma.$transaction(
        targetAssigneeIds.map((targetId) =>
          prisma.task.create({
            data: {
              title: normalizedTitle,
              description: normalizedDescription,
              status: TaskStatus.TODO, // hardcoded
              priority: mappedPriority,
              points,
              dueDate: normalizedDueDate,
              departmentId,
              createdById: leaderId,
              assigneeId: targetId,
              assignedAt: new Date(),
              isExpoTask: expoFlag,
            },
          })
        )
      );

      res.status(201).json({ tasks, count: tasks.length, bulk: true });
      for (const task of tasks) {
        if (task.assigneeId) notifyAssignment(task, task.assigneeId);
      }
      logActivity({
        actorId: leaderId,
        action: ACTIVITY_ACTIONS.TASK_CREATED,
        targetType: 'TASK',
        targetId: tasks[0]?.id,
        summary: `Created ${expoFlag ? 'Malakand Expo ' : ''}task "${normalizedTitle}" for ${tasks.length} members`,
        metadata: { taskTitle: normalizedTitle, assigneeIds: targetAssigneeIds, isExpoTask: expoFlag, count: tasks.length, bulk: true },
      });
      return;
    }

    const singleAssigneeId = targetAssigneeIds[0] || null;
    const task = await prisma.task.create({
      data: {
        title: normalizedTitle,
        description: normalizedDescription,
        status: TaskStatus.TODO, // hardcoded
        priority: mappedPriority,
        points,
        dueDate: normalizedDueDate,
        departmentId,
        createdById: leaderId,
        assigneeId: singleAssigneeId,
        assignedAt: singleAssigneeId ? new Date() : null,
        isExpoTask: expoFlag,
      },
    });

    if (singleAssigneeId) {
      notifyAssignment(task, singleAssigneeId);
    }

    logActivity({
      actorId: leaderId,
      action: ACTIVITY_ACTIONS.TASK_CREATED,
      targetType: 'TASK',
      targetId: task.id,
      summary: `Created ${expoFlag ? 'Malakand Expo ' : ''}task "${task.title}"`,
      metadata: { taskTitle: task.title, assigneeId: singleAssigneeId, isExpoTask: expoFlag },
    });

    res.status(201).json(task);
  } catch (err) {
    console.error('[leader/createLeaderTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/leader/tasks/:id
export async function deleteLeaderTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { id }   = req.params as { id: string };

    const result = await getLeaderDeptAndVerifyTask(leaderId, id);
    if ('error' in result) {
      res.status(result.error as number).json({ message: result.message });
      return;
    }

    const { task } = result;

    await prisma.$transaction(async (tx) => {
      // Reverse points if the task was in DONE status
      if (task.status === TaskStatus.DONE) {
        const lastAward = await tx.pointsLog.findFirst({
          where: {
            sourceId: id,
            sourceType: 'TASK',
          },
          orderBy: { createdAt: 'desc' },
        });

        if (lastAward && lastAward.amount > 0) {
          await tx.pointsLog.create({
            data: {
              userId: lastAward.userId,
              sourceType: 'TASK_REVERTED',
              sourceId: id,
              amount: -lastAward.amount,
            },
          });
        }
      }

      // Delete comments, attachments (cascade), then the task itself
      await tx.taskComment.deleteMany({ where: { taskId: id } });
      await tx.taskAttachment.deleteMany({ where: { taskId: id } });
      await tx.task.delete({ where: { id } });
    });

    res.json({ message: 'Task deleted.' });
  } catch (err) {
    console.error('[leader/deleteLeaderTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Leader Attendance ───────────────────────────────────────────────────────



// ─── Leader Reviews ──────────────────────────────────────────────────────────

// GET /api/leader/reviews/overview
export async function getLeaderReviewsOverview(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    // 1. Get all TEAM members in the Leader's department
    const members = await prisma.user.findMany({
      where: {
        departmentId: leader.departmentId,
        role: 'TEAM',
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
      },
      orderBy: { name: 'asc' },
    });

    const memberIds = members.map((m) => m.id);

    // 2. Fetch the most recent review for each member (order by period desc)
    // Prisma does not have a simple DISTINCT ON / row_number() approach without raw SQL,
    // but since there aren't thousands of reviews, we can fetch all or group.
    // An efficient way without raw SQL is to fetch reviews for these members, order by period desc,
    // and manually pick the first one per user in JS.
    const allReviews = await prisma.review.findMany({
      where: {
        revieweeId: { in: memberIds },
      },
      orderBy: [
        { period: 'desc' },
        { createdAt: 'desc' },
      ],
      select: {
        revieweeId: true,
        period: true,
        score: true,
      },
    });

    // 3. Map the most recent review to each member
    const reviewMap = new Map<string, { period: string; score: number | null }>();
    for (const r of allReviews) {
      if (!reviewMap.has(r.revieweeId)) {
        reviewMap.set(r.revieweeId, { period: r.period, score: r.score });
      }
    }

    const overview = members.map((m) => {
      const review = reviewMap.get(m.id);
      return {
        userId: m.id,
        name: m.name,
        avatarUrl: m.avatarUrl,
        lastPeriod: review?.period ?? null,
        lastScore: review?.score ?? null,
      };
    });

    res.json(overview);
  } catch (err) {
    console.error('[leader/getLeaderReviewsOverview]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/leader/reviews
export async function createLeaderReview(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { revieweeId, period, ratings, comments } = req.body;

    if (!revieweeId || !period || !ratings) {
      res.status(400).json({ message: 'Missing required fields.' });
      return;
    }

    const { communication, qualityOfWork, ownership, teamwork, punctuality } = ratings;
    if (
      typeof communication !== 'number' ||
      typeof qualityOfWork !== 'number' ||
      typeof ownership !== 'number' ||
      typeof teamwork !== 'number' ||
      typeof punctuality !== 'number'
    ) {
      res.status(400).json({ message: 'All 5 ratings must be provided as numbers.' });
      return;
    }

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });

    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const revieweeCheck = await checkValidDepartmentTeamMember(revieweeId, leader.departmentId, 'Reviewee');
    if (revieweeCheck.error) {
      res.status(revieweeCheck.error).json({ message: revieweeCheck.message });
      return;
    }

    // Compute the average score
    const score = (communication + qualityOfWork + ownership + teamwork + punctuality) / 5;

    // Create the review directly as COMPLETED
    const review = await prisma.review.create({
      data: {
        reviewerId: leaderId,
        revieweeId,
        period,
        score,
        ratings, // Prisma will serialize this to JSON
        comments: comments || null,
        status: 'COMPLETED',
      },
    });

    const reviewee = await prisma.user.findUnique({
      where: { id: revieweeId },
      select: { role: true },
    });

    if (reviewee) {
      await createNotification({
        userId: revieweeId,
        type: 'REVIEW',
        title: 'Performance review published',
        body: `Your review for ${period} is now available`,
        linkPath: `${roleBasePath(reviewee.role)}/reviews`,
        entityId: review.id,
      });
    }

    res.status(201).json(review);
  } catch (err: any) {
    console.error('[leader/createLeaderReview]', err);

    if (err.code === 'P2002' && err.meta?.target?.includes('revieweeId') && err.meta?.target?.includes('period')) {
      res.status(409).json({ message: 'A review for this period already exists for this member.' });
      return;
    }

    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Co-Leaders ──────────────────────────────────────────────────────────────
// A Leader can appoint a Co-Leader from their own team — task-only leader
// powers (assign, approve/reject, change status) for that one department.
// See ceo.controller.ts for the CEO-side equivalent (org-wide).

// GET /api/leader/co-leaders
export async function listCoLeadersForLeader(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });
    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const coLeaders = await prisma.user.findMany({
      where: { departmentId: leader.departmentId, isCoLeader: true, isActive: true },
      select: { id: true, name: true, email: true, avatarUrl: true },
      orderBy: { name: 'asc' },
    });
    res.json(coLeaders);
  } catch (err) {
    console.error('[leader/listCoLeadersForLeader]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/leader/co-leaders/:userId — appoint a dept member as Co-Leader
export async function assignCoLeaderForLeader(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { userId } = req.params as { userId: string };

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });
    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const access = await checkValidDepartmentTeamMember(userId, leader.departmentId, 'Member');
    if (access.error) {
      res.status(access.error).json({ message: access.message });
      return;
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, role: true, isCoLeader: true, isOM: true, isSubOM: true },
    });
    if (!target) {
      res.status(404).json({ message: 'Member not found.' });
      return;
    }
    if (target.role !== 'TEAM') {
      res.status(400).json({ message: 'Only Team members can be appointed Co-Leader.' });
      return;
    }
    if (target.isCoLeader) {
      res.status(409).json({ message: `${target.name} is already a Co-Leader.` });
      return;
    }
    if (target.isOM || target.isSubOM) {
      res.status(409).json({ message: `${target.name} already has Operations access and can't also be a Co-Leader.` });
      return;
    }

    await prisma.user.update({ where: { id: userId }, data: { isCoLeader: true } });

    logActivity({
      actorId: leaderId,
      action: ACTIVITY_ACTIONS.CO_LEADER_ASSIGNED,
      targetType: 'USER',
      targetId: userId,
      summary: `Appointed ${target.name} as Co-Leader`,
      metadata: { targetName: target.name, departmentId: leader.departmentId },
    });

    res.json({ message: `${target.name} is now a Co-Leader.` });
  } catch (err) {
    console.error('[leader/assignCoLeaderForLeader]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/leader/co-leaders/:userId — revoke
export async function revokeCoLeaderForLeader(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId!;
    const { userId } = req.params as { userId: string };

    const leader = await prisma.user.findUnique({
      where: { id: leaderId },
      select: { departmentId: true },
    });
    if (!leader?.departmentId) {
      res.status(400).json({ message: 'You are not assigned to a department.' });
      return;
    }

    const access = await checkValidDepartmentTeamMember(userId, leader.departmentId, 'Member');
    if (access.error) {
      res.status(access.error).json({ message: access.message });
      return;
    }

    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    if (!target) {
      res.status(404).json({ message: 'Member not found.' });
      return;
    }

    await prisma.user.update({ where: { id: userId }, data: { isCoLeader: false } });

    logActivity({
      actorId: leaderId,
      action: ACTIVITY_ACTIONS.CO_LEADER_REVOKED,
      targetType: 'USER',
      targetId: userId,
      summary: `Revoked the Co-Leader role from ${target.name}`,
      metadata: { targetName: target.name },
    });

    res.json({ message: `Co-Leader role revoked from ${target.name}.` });
  } catch (err) {
    console.error('[leader/revokeCoLeaderForLeader]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
