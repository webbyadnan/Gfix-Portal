import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { TaskStatus } from '@prisma/client';
import { awardTaskPoints } from '../lib/taskPoints';
import { createNotification, roleBasePath } from '../lib/notifications';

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
    const userId = req.userId!;
    const {
      dueToday,
      status,
      page: pageStr,
      pageSize: pageSizeStr,
    } = req.query as Record<string, string | undefined>;

    const page     = Math.max(1, parseInt(pageStr     ?? '1',  10));
    const pageSize = Math.min(100, parseInt(pageSizeStr ?? '20', 10));
    const skip     = (page - 1) * pageSize;

    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    const now      = new Date();
    const todayLocal = new Date(now.getTime() - offsetMinutes * 60000);
    const todayStr = todayLocal.toISOString().split('T')[0];
    const todayEnd = new Date(`${todayStr}T23:59:59.999Z`);

    const where: Record<string, unknown> = { assigneeId: userId };

    if (dueToday === 'true') {
      where.dueDate = { lte: todayEnd };
      where.status  = { notIn: [TaskStatus.DONE, TaskStatus.PENDING_APPROVAL] };
    } else if (status && status !== 'ALL') {
      where.status = status as TaskStatus;
    }

    const select = {
      id: true, title: true, status: true, priority: true,
      points: true, dueDate: true, createdAt: true,
    };

    const [tasks, total] = await prisma.$transaction([
      prisma.task.findMany({ where, orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }], select, skip, take: pageSize }),
      prisma.task.count({ where }),
    ]);

    res.json({ data: tasks, total, page, pageSize });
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

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        comments: {
          orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { id: true, name: true, avatarUrl: true } },
          },
        },
        attachments: {
          orderBy: { uploadedAt: 'desc' },
        },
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

    res.json(task);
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

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.task.update({
        where: { id },
        data:  { status: effectiveNext },
        select: { id: true, status: true, updatedAt: true },
      });

      if (effectiveNext === TaskStatus.DONE && task.points > 0) {
        await awardTaskPoints(tx, { userId, taskId: id, points: task.points });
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

    res.json(updated);
  } catch (err) {
    console.error('[tasks/updateTaskStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
