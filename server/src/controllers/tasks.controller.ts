import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { TaskStatus } from '@prisma/client';
import { awardTaskPoints, readTzOffset } from '../lib/taskPoints';
import { createNotification, roleBasePath } from '../lib/notifications';
import { logActivity, ACTIVITY_ACTIONS } from '../lib/activityLog';
import { buildOverdueWhere, NOT_OVERDUE_STATUSES } from '../lib/taskQuery';
import { ensureExpoTasksInPortal } from '../lib/expoTaskBridge';

// Legal status transitions — forward only, no skipping
// TEAM users: TODO -> IN_PROGRESS -> PENDING_APPROVAL
// LEADER (CEO-assigned): TODO -> IN_PROGRESS -> PENDING_APPROVAL (CEO approves)
// LEADER (self-assigned): TODO -> IN_PROGRESS -> DONE (no approval needed)
const LEGAL_NEXT: Partial<Record<TaskStatus, TaskStatus>> = {
  [TaskStatus.TODO]:             TaskStatus.IN_PROGRESS,
  [TaskStatus.IN_PROGRESS]:      TaskStatus.PENDING_APPROVAL,
  [TaskStatus.PENDING_APPROVAL]: TaskStatus.DONE,
  [TaskStatus.OVERDUE]:          TaskStatus.IN_PROGRESS,
};

// ── GET /api/tasks?assignedTo=me&dueToday=true|status=<s>&page=<n>&pageSize=20 ──
export async function getMyTasks(req: AuthRequest, res: Response): Promise<void> {
  try {
    await ensureExpoTasksInPortal();
    const userId = req.userId!;
    const {
      dueToday,
      status,
      page: pageStr,
      pageSize: pageSizeStr,
      scope,
      q,
      priority: priorityStr,
    } = req.query as Record<string, string | undefined>;

    const page     = Math.max(1, parseInt(pageStr     ?? '1',  10));
    const pageSize = Math.min(100, parseInt(pageSizeStr ?? '20', 10));
    const skip     = (page - 1) * pageSize;

    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    const now      = new Date();
    const todayLocal = new Date(now.getTime() - offsetMinutes * 60000);
    const todayStr = todayLocal.toISOString().split('T')[0];
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
    const todayEnd = new Date(`${todayStr}T23:59:59.999Z`);

    const baseWhere: Record<string, unknown> = { assigneeId: userId };
    if (scope === 'expo') baseWhere.isExpoTask = true;
    if (q?.trim()) baseWhere.title = { contains: q.trim(), mode: 'insensitive' };
    const priority = parseInt(priorityStr ?? '', 10);
    if (priority >= 1 && priority <= 4) baseWhere.priority = priority;
    const where: Record<string, unknown> = { ...baseWhere };

    if (dueToday === 'true') {
      where.dueDate = { lte: todayEnd };
      where.status  = { notIn: NOT_OVERDUE_STATUSES };
    } else if (status === 'OVERDUE') {
      // Overdue = the due day has already passed (flips at local midnight), and
      // the task isn't finished or awaiting approval. Overdue-by-date tasks keep
      // their real status (TODO / IN_PROGRESS), so we filter by dueDate — NOT by
      // a literal OVERDUE status, which is why this tab was returning nothing.
      where.dueDate = { lt: todayStart };
      where.status  = { notIn: NOT_OVERDUE_STATUSES };
    } else if (status && status !== 'ALL') {
      where.status = status as TaskStatus;
    }

    const userRoleSelect = { id: true, name: true, avatarUrl: true, role: true, isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true };

    const select = {
      id: true, title: true, status: true, priority: true,
      points: true, dueDate: true, createdAt: true, updatedAt: true, submittedAt: true, assignedAt: true, isExpoTask: true, expoLegacyTaskId: true,
      assigneeId: true, departmentId: true,
      assignee: { select: userRoleSelect },
      createdBy: { select: userRoleSelect },
      department: { select: { id: true, name: true, color: true } },
    };

    // Counts for every task-page tab, computed against the full "assigned to me"
    // set (not the active status filter) so badges are stable across tabs.
    const overdueWhere = buildOverdueWhere(baseWhere, offsetMinutes);

    const [tasks, total, allCount, todoCount, inProgressCount, pendingApprovalCount, doneCount, overdueCount, cancelledCount, expoCount] =
      await prisma.$transaction([
        prisma.task.findMany({ where, orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }], select, skip, take: pageSize }),
        prisma.task.count({ where }),
        prisma.task.count({ where: baseWhere }),
        prisma.task.count({ where: { ...baseWhere, status: TaskStatus.TODO } }),
        prisma.task.count({ where: { ...baseWhere, status: TaskStatus.IN_PROGRESS } }),
        prisma.task.count({ where: { ...baseWhere, status: TaskStatus.PENDING_APPROVAL } }),
        prisma.task.count({ where: { ...baseWhere, status: TaskStatus.DONE } }),
        prisma.task.count({ where: overdueWhere }),
        prisma.task.count({ where: { ...baseWhere, status: TaskStatus.CANCELLED } }),
        prisma.task.count({ where: { assigneeId: userId, isExpoTask: true } }),
      ]);

    res.json({
      data: tasks,
      total,
      page,
      pageSize,
      doneCount,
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
  } catch (err) {
    console.error('[tasks/getMyTasks]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── GET /api/tasks/:id ────────────────────────────────────────────────────────
export async function getTaskById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { id } = req.params as { id: string };
    const userRoleSelect = { id: true, name: true, avatarUrl: true, role: true, isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true };

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        assignee: { select: userRoleSelect },
        createdBy: { select: userRoleSelect },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { id: true, name: true, avatarUrl: true } },
          },
        },
        attachments: {
          orderBy: { uploadedAt: 'desc' },
          include: {
            uploadedBy: { select: { id: true, name: true, avatarUrl: true } },
          },
        },
        subtasks: {
          include: { assignee: { select: { id: true, name: true, avatarUrl: true } } },
          orderBy: { createdAt: 'asc' },
        },
        parentTask: { select: { id: true, title: true, status: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    // Assignee OR creator. The comment fan-out and the pending-approval
    // notification both deliberately notify the creator (comments.controller.ts
    // and tasks.controller.ts below), so rejecting creators strands those
    // notifications on the task-detail not-found page. Status mutations below
    // stay assignee-only on purpose — a creator may read the task, not move it.
    if (task.assigneeId !== userId && task.createdById !== userId) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    // Resolve blockedBy task details
    let blockedByTasks: { id: string; title: string; status: string }[] = [];
    if (task.blockedBy.length > 0) {
      blockedByTasks = await prisma.task.findMany({
        where: { id: { in: task.blockedBy } },
        select: { id: true, title: true, status: true },
      });
    }

    res.json({ ...task, blockedByTasks });
  } catch (err) {
    console.error('[tasks/getTaskById]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/tasks/:id/status ───────────────────────────────────────────────
export async function updateTaskStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { id } = req.params as { id: string };
    const { status: newStatus } = req.body as { status: string };

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, role: true } },
        assignee:  { select: { id: true, role: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    if (task.assigneeId !== userId) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    // TEAM users: IN_PROGRESS -> PENDING_APPROVAL (not DONE directly)
    if (userRole === 'TEAM' && newStatus === 'DONE') {
      res.status(400).json({ message: 'Submit task for leader approval first.' });
      return;
    }

    // LEADER self-assigned tasks: skip PENDING_APPROVAL, go IN_PROGRESS -> DONE
    const isSelfAssigned = userRole === 'LEADER' && task.createdById === userId;

    let effectiveNext: TaskStatus;
    if (isSelfAssigned && task.status === TaskStatus.IN_PROGRESS && newStatus === 'DONE') {
      effectiveNext = TaskStatus.DONE;
    } else {
      const legalNext = LEGAL_NEXT[task.status];
      if (!legalNext || legalNext !== (newStatus as TaskStatus)) {
        res.status(400).json({
          message: `Cannot move from ${task.status} to ${newStatus}.`,
        });
        return;
      }
      effectiveNext = newStatus as TaskStatus;
    }

    // Block moving to IN_PROGRESS if any dependency task is not yet DONE
    if (effectiveNext === TaskStatus.IN_PROGRESS && task.blockedBy.length > 0) {
      const pendingBlockers = await prisma.task.count({
        where: { id: { in: task.blockedBy }, status: { not: TaskStatus.DONE } },
      });
      if (pendingBlockers > 0) {
        res.status(400).json({
          message: `This task is blocked by ${pendingBlockers} unfinished task(s). Complete them first.`,
        });
        return;
      }
    }

    // Submitting for approval requires at least one attachment uploaded by the
    // submitter (files shared by others don't count).
    if (effectiveNext === TaskStatus.PENDING_APPROVAL) {
      const ownAttachments = await prisma.taskAttachment.count({ where: { taskId: id, uploadedById: userId } });
      if (ownAttachments === 0) {
        res.status(400).json({ message: 'Upload your own file before submitting for approval.' });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.task.update({
        where: { id },
        data: {
          status: effectiveNext,
          // Self-assigned leader tasks go IN_PROGRESS -> DONE and never pass
          // through PENDING_APPROVAL, so stamp on DONE too or they'd show no
          // submission date at all. Never overwrite an existing stamp — the
          // first submission is the one worth reporting.
          ...(effectiveNext === TaskStatus.PENDING_APPROVAL ||
              (effectiveNext === TaskStatus.DONE && !task.submittedAt)
            ? { submittedAt: new Date() }
            : {}),
        },
        select: { id: true, status: true, updatedAt: true, submittedAt: true },
      });

      if (effectiveNext === TaskStatus.DONE && task.points > 0) {
        await awardTaskPoints(tx, {
          userId,
          taskId: id,
          points: task.points,
          dueDate: task.dueDate,
          tzOffsetMinutes: readTzOffset(req.headers),
        });
      }

      return result;
    });

    // Notify task creator when submitted for approval
    if (effectiveNext === TaskStatus.PENDING_APPROVAL && task.createdById !== userId) {
      await createNotification({
        userId: task.createdById,
        type: 'TASK_ASSIGNED',
        title: 'Task pending approval',
        body: task.title,
        linkPath: `${roleBasePath(task.createdBy?.role ?? 'CEO')}/tasks/${id}`,
        entityId: id,
      });
    }

    // Audit — this is the single most common tracked action across the org.
    // Best-effort: logActivity swallows its own errors so it can never break
    // the status change itself.
    logActivity({
      actorId: userId,
      action: ACTIVITY_ACTIONS.TASK_STATUS_CHANGED,
      targetType: 'TASK',
      targetId: id,
      summary: `Moved "${task.title}" from ${task.status} to ${effectiveNext}`,
      metadata: { from: task.status, to: effectiveNext, taskTitle: task.title },
    });

    res.json(updated);
  } catch (err) {
    console.error('[tasks/updateTaskStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/tasks/bulk/status ────────────────────────────────────────────
// Bulk-update the status of many tasks the caller owns. Skips (doesn't error)
// tasks that aren't yours or whose transition isn't legal, and returns a
// per-task result so the client can show which ones moved and which didn't.
export async function bulkUpdateTaskStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { taskIds, status } = req.body as { taskIds: string[]; status: TaskStatus };

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      res.status(400).json({ message: 'taskIds is required (non-empty array).' });
      return;
    }
    if (taskIds.length > 100) {
      res.status(400).json({ message: 'Cannot update more than 100 tasks at once.' });
      return;
    }
    if (!status || !['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'].includes(status)) {
      res.status(400).json({ message: 'Valid status is required.' });
      return;
    }

    const tasks = await prisma.task.findMany({
      where: { id: { in: taskIds } },
      select: { id: true, status: true, title: true, assigneeId: true, points: true, createdById: true, dueDate: true },
    });

    const results: { id: string; ok: boolean; reason?: string; from?: TaskStatus; to?: TaskStatus }[] = [];
    const auditPayloads: Array<{ id: string; title: string; from: TaskStatus; to: TaskStatus }> = [];

    for (const t of tasks) {
      if (t.assigneeId !== userId) {
        results.push({ id: t.id, ok: false, reason: 'not-yours' });
        continue;
      }
      // Guard TEAM users the same way single-update does.
      if (userRole === 'TEAM' && status === 'DONE') {
        results.push({ id: t.id, ok: false, reason: 'team-cannot-mark-done' });
        continue;
      }

      const isSelfAssignedLeader = userRole === 'LEADER' && t.createdById === userId;
      let nextStatus: TaskStatus;
      if (isSelfAssignedLeader && t.status === TaskStatus.IN_PROGRESS && status === 'DONE') {
        nextStatus = TaskStatus.DONE;
      } else {
        const legal = LEGAL_NEXT[t.status];
        if (!legal || legal !== (status as TaskStatus)) {
          results.push({ id: t.id, ok: false, reason: `cannot-move-from-${t.status.toLowerCase()}` });
          continue;
        }
        nextStatus = status;
      }

      try {
        await prisma.$transaction(async (tx) => {
          await tx.task.update({ where: { id: t.id }, data: { status: nextStatus } });
          if (nextStatus === TaskStatus.DONE && t.points > 0) {
            await awardTaskPoints(tx, {
              userId,
              taskId: t.id,
              points: t.points,
              dueDate: t.dueDate,
              tzOffsetMinutes: readTzOffset(req.headers),
            });
          }
        });
        results.push({ id: t.id, ok: true, from: t.status, to: nextStatus });
        auditPayloads.push({ id: t.id, title: t.title, from: t.status, to: nextStatus });
      } catch (err) {
        console.error('[tasks/bulkUpdateTaskStatus] failed for', t.id, err);
        results.push({ id: t.id, ok: false, reason: 'server-error' });
      }
    }

    // Fire audit rows for successful updates in the background — they're
    // best-effort and shouldn't block the bulk response.
    if (auditPayloads.length > 0) {
      (async () => {
        for (const p of auditPayloads) {
          logActivity({
            actorId: userId,
            action: ACTIVITY_ACTIONS.TASK_STATUS_CHANGED,
            targetType: 'TASK',
            targetId: p.id,
            summary: `Moved "${p.title}" from ${p.from} to ${p.to} (bulk)`,
            metadata: { from: p.from, to: p.to, taskTitle: p.title, bulk: true },
          });
        }
      })();
    }

    const okCount = results.filter((r) => r.ok).length;
    res.json({ results, updated: okCount, skipped: results.length - okCount });
  } catch (err) {
    console.error('[tasks/bulkUpdateTaskStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/tasks/:id/cancel ─────────────────────────────────────────────
// Cancelling is not part of the normal status flow: it can happen from any
// state, requires a reason, and is only available to the people who own the
// task's delivery — the creator, the department leader, an OM/Sub-OM, or an
// executive. The assignee cannot cancel their own work.
export async function cancelTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const id = req.params.id as string;
    const { reason } = req.body as { reason?: string };

    const trimmed = (reason ?? '').trim();
    if (!trimmed) {
      res.status(400).json({ message: 'A cancellation reason is required.' });
      return;
    }
    if (trimmed.length > 500) {
      res.status(400).json({ message: 'Keep the reason under 500 characters.' });
      return;
    }

    const task = await prisma.task.findUnique({
      where: { id },
      include: { assignee: { select: { id: true, name: true, role: true } } },
    });
    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const isExec = userRole === 'CEO' || userRole === 'MD';
    const isOps = req.isOM === true || req.isSubOM === true;
    const isCreator = task.createdById === userId;
    if (!isExec && !isOps && !isCreator && userRole !== 'LEADER' && !req.isCoLeader) {
      res.status(403).json({ message: 'You cannot cancel this task.' });
      return;
    }

    if (task.status === TaskStatus.CANCELLED) {
      res.status(400).json({ message: 'This task is already cancelled.' });
      return;
    }
    if (task.status === TaskStatus.DONE) {
      res.status(400).json({ message: 'A completed task cannot be cancelled.' });
      return;
    }

    const updated = await prisma.task.update({
      where: { id },
      data: {
        status: TaskStatus.CANCELLED,
        cancelReason: trimmed,
        cancelledAt: new Date(),
        cancelledById: userId,
      },
      select: { id: true, status: true, cancelReason: true, cancelledAt: true, title: true },
    });

    const actor = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

    // The assignee needs to know why, not just that it happened — the reason is
    // carried in the notification body so it's visible without opening the task.
    if (task.assigneeId && task.assigneeId !== userId) {
      await createNotification({
        userId: task.assigneeId,
        type: 'TASK_ASSIGNED',
        title: `Task cancelled: ${task.title}`,
        body: `${actor?.name ?? 'A manager'} cancelled this task. Reason: ${trimmed}`,
        linkPath: `${roleBasePath(task.assignee?.role ?? 'TEAM')}/tasks/${id}`,
        entityId: id,
      }).catch(() => {});
    }

    await logActivity({
      actorId: userId,
      action: ACTIVITY_ACTIONS.TASK_CANCELLED,
      targetType: 'TASK',
      targetId: id,
      summary: `Cancelled "${task.title}" — ${trimmed}`,
      metadata: {
        taskTitle: task.title,
        reason: trimmed,
        previousStatus: task.status,
        assigneeName: task.assignee?.name ?? null,
      },
    });

    res.json(updated);
  } catch (err) {
    console.error('[tasks/cancelTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
