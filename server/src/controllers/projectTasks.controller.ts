import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { imagekit } from '../lib/imagekit';
import { createNotification, roleBasePath } from '../lib/notifications';
import { awardTaskPoints } from '../lib/taskPoints';
import { logActivity, ACTIVITY_ACTIONS } from '../lib/activityLog';

// Who can access a project task:
//   - Anyone in the project's `members` list (leader + members)
//   - CEO / MD (they can view every project's tasks — they're not usually
//     project members themselves, which was the cause of the drawer 403ing
//     for executives)
// Task is any row that includes { assigneeId, project: { members: [...] } }.
function canAccessProjectTask(
  req: AuthRequest,
  task: { assigneeId?: string | null; project: { members: { userId: string }[] } },
): boolean {
  const uid = req.userId;
  if (!uid) return false;
  if (req.userRole === 'CEO' || req.userRole === 'MD') return true;
  if (task.assigneeId === uid) return true;
  return task.project.members.some((m) => m.userId === uid);
}

// ── Shared include for full project task detail ──────────────────────────────
const projectTaskFullInclude = {
  assignee: { select: { id: true, name: true, avatarUrl: true, role: true, email: true } },
  comments: {
    orderBy: { createdAt: 'asc' as const },
    include: { author: { select: { id: true, name: true, avatarUrl: true } } },
  },
  attachments: {
    orderBy: { uploadedAt: 'desc' as const },
    include: { uploadedBy: { select: { id: true, name: true, avatarUrl: true } } },
  },
};

// ── GET /api/project-tasks/:taskId ──────────────────────────────────────────
export async function getProjectTaskDetail(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: {
        ...projectTaskFullInclude,
        project: { include: { members: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    if (!canAccessProjectTask(req, task)) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    res.json(task);
  } catch (err) {
    console.error('[projectTasks/getProjectTaskDetail]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/project-tasks/:taskId/status — assignee submits for approval ─
export async function updateProjectTaskStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };
    const { status: newStatus } = req.body as { status: string };

    const allowed = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'];
    if (!newStatus || !allowed.includes(newStatus)) {
      res.status(400).json({ message: 'Invalid status' });
      return;
    }

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: { project: { include: { members: true } } },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    if (!canAccessProjectTask(req, task)) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    // Assignee can only move their own task; project leader can approve/reject
    const isAssignee = task.assigneeId === userId;
    const isLeader = task.project.leaderId === userId;

    if (!isAssignee && !isLeader) {
      res.status(403).json({ message: 'Access denied: Not assignee or project leader' });
      return;
    }

    // Assignees can only move TODO->IN_PROGRESS or IN_PROGRESS->PENDING_APPROVAL
    if (isAssignee && !isLeader) {
      if (task.status === 'TODO' && newStatus !== 'IN_PROGRESS') {
        res.status(400).json({ message: 'Tasks must move from TODO to IN_PROGRESS first' });
        return;
      }
      if (task.status === 'IN_PROGRESS' && newStatus !== 'PENDING_APPROVAL') {
        res.status(400).json({ message: 'Submit for leader approval first' });
        return;
      }
      if (task.status === 'DONE') {
        res.status(400).json({ message: 'Completed tasks cannot be changed' });
        return;
      }
      if (task.status === 'PENDING_APPROVAL') {
        res.status(400).json({ message: 'Task is awaiting leader approval' });
        return;
      }
    }

    // Submitting for approval requires at least one attachment uploaded by the
    // submitter (files shared by others don't count).
    if (newStatus === 'PENDING_APPROVAL') {
      const ownAttachments = await prisma.projectTaskAttachment.count({ where: { taskId, uploadedById: userId } });
      if (ownAttachments === 0) {
        res.status(400).json({ message: 'Upload your own file before submitting for approval.' });
        return;
      }
    }

    const updated = await prisma.projectTask.update({
      where: { id: taskId },
      data: { status: newStatus as any },
      include: projectTaskFullInclude,
    });

    res.json(updated);
  } catch (err) {
    console.error('[projectTasks/updateProjectTaskStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/project-tasks/:taskId/approve — project leader approves ──────
export async function approveProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: { project: true },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    // Only the project leader (or CEO) can approve
    const isLeader = task.project.leaderId === userId;
    const actor = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!isLeader && actor?.role !== 'CEO') {
      res.status(403).json({ message: 'Only the project leader can approve tasks' });
      return;
    }

    if (task.status !== 'PENDING_APPROVAL') {
      res.status(400).json({ message: 'Task is not pending approval' });
      return;
    }

    const updated = await prisma.projectTask.update({
      where: { id: taskId },
      data: { status: 'DONE' },
      include: projectTaskFullInclude,
    });

    // Recompute project progress
    await recomputeProjectProgress(task.projectId);

    // Notify assignee
    const assignee = await prisma.user.findUnique({
      where: { id: task.assigneeId },
      select: { role: true },
    });
    if (assignee) {
      const path = roleBasePath(assignee.role);
      await createNotification({
        userId: task.assigneeId,
        type: 'TASK_ASSIGNED',
        title: 'Project task approved',
        body: `Your task "${task.title}" has been approved.`,
        linkPath: `${path}/projects/${task.projectId}`,
        entityId: taskId,
      });
    }

    res.json(updated);
  } catch (err) {
    console.error('[projectTasks/approveProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/project-tasks/:taskId/reject — project leader rejects ─────────
export async function rejectProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };
    const { reason } = req.body as { reason?: string };

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: { project: true },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const isLeader = task.project.leaderId === userId;
    const actor = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!isLeader && actor?.role !== 'CEO') {
      res.status(403).json({ message: 'Only the project leader can reject tasks' });
      return;
    }

    if (task.status !== 'PENDING_APPROVAL') {
      res.status(400).json({ message: 'Task is not pending approval' });
      return;
    }

    const updated = await prisma.projectTask.update({
      where: { id: taskId },
      data: { status: 'IN_PROGRESS' },
      include: projectTaskFullInclude,
    });

    // Notify assignee
    const assignee = await prisma.user.findUnique({
      where: { id: task.assigneeId },
      select: { role: true },
    });
    if (assignee) {
      const path = roleBasePath(assignee.role);
      const body = reason
        ? `"${task.title}" was sent back: ${reason}`
        : `"${task.title}" was sent back for changes.`;
      await createNotification({
        userId: task.assigneeId,
        type: 'TASK_ASSIGNED',
        title: 'Project task needs changes',
        body,
        linkPath: `${path}/projects/${task.projectId}`,
        entityId: taskId,
      });
    }

    res.json(updated);
  } catch (err) {
    console.error('[projectTasks/rejectProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── GET /api/project-tasks/:taskId/comments ──────────────────────────────────
export async function getProjectTaskComments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: { project: { include: { members: true } } },
    });
    if (!task) { res.status(404).json({ message: 'Task not found' }); return; }

    if (!canAccessProjectTask(req, task)) { res.status(403).json({ message: 'Access denied' }); return; }

    const comments = await prisma.projectTaskComment.findMany({
      where: { taskId },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    });

    res.json(comments);
  } catch (err) {
    console.error('[projectTasks/getProjectTaskComments]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── POST /api/project-tasks/:taskId/comments ─────────────────────────────────
export async function createProjectTaskComment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };
    const { body, replyToId } = req.body as { body: string; replyToId?: string };

    if (!body?.trim()) {
      res.status(400).json({ message: 'Comment body is required' });
      return;
    }

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: {
        project: { include: { members: true, leader: { select: { id: true, role: true } } } },
        assignee: { select: { id: true, role: true } },
      },
    });
    if (!task) { res.status(404).json({ message: 'Task not found' }); return; }

    if (!canAccessProjectTask(req, task)) { res.status(403).json({ message: 'Access denied' }); return; }

    const comment = await prisma.projectTaskComment.create({
      data: {
        taskId,
        authorId: userId,
        body: body.trim(),
        replyToId: replyToId || null
      },
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    });

    res.status(201).json(comment);

    // Background: notify assignee, project leader, and (for replies) parent comment author
    (async () => {
      try {
        const commenterName = comment.author?.name || 'Someone';
        const preview = body.trim().slice(0, 120);
        const recipients = new Map<string, { role: string }>();

        if (task.assignee && task.assignee.id !== userId) {
          recipients.set(task.assignee.id, { role: task.assignee.role });
        }
        if (task.project?.leader && task.project.leader.id !== userId && !recipients.has(task.project.leader.id)) {
          recipients.set(task.project.leader.id, { role: task.project.leader.role });
        }

        if (replyToId) {
          const parent = await prisma.projectTaskComment.findUnique({
            where: { id: replyToId },
            select: { authorId: true, author: { select: { role: true } } },
          });
          if (parent && parent.authorId !== userId && !recipients.has(parent.authorId)) {
            recipients.set(parent.authorId, { role: parent.author.role });
          }
        }

        if (recipients.size === 0) return;

        await Promise.all(
          Array.from(recipients.entries()).map(([recipientId, { role }]) =>
            createNotification({
              userId: recipientId,
              type: 'CHAT_MESSAGE',
              title: replyToId
                ? `${commenterName} replied on "${task.title}"`
                : `${commenterName} commented on "${task.title}"`,
              body: preview,
              // Deep-link to the task detail page and jump to the comments section.
              linkPath: `${roleBasePath(role)}/projects/${task.projectId}/tasks/${task.id}#comments`,
              entityId: task.id,
            })
          )
        );
      } catch (err) {
        console.error('[projectTasks/createProjectTaskComment] notify failed:', err);
      }
    })();
  } catch (err) {
    console.error('[projectTasks/createProjectTaskComment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/project-tasks/:taskId/comments/:commentId/react ────────────────
export async function toggleProjectTaskCommentReaction(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { commentId } = req.params as { commentId: string };
    const { emoji } = req.body as { emoji: string };

    if (!emoji) {
      res.status(400).json({ message: 'Emoji is required' });
      return;
    }

    const comment = await prisma.projectTaskComment.findUnique({
      where: { id: commentId },
    });

    if (!comment) {
      res.status(404).json({ message: 'Comment not found' });
      return;
    }

    const currentReactions = (comment.reactions as Record<string, string[]>) || {};
    const userIds = currentReactions[emoji] || [];

    let updatedUserIds: string[];
    if (userIds.includes(userId)) {
      updatedUserIds = userIds.filter((id) => id !== userId);
    } else {
      updatedUserIds = [...userIds, userId];
    }

    const newReactions = { ...currentReactions };
    if (updatedUserIds.length === 0) {
      delete newReactions[emoji];
    } else {
      newReactions[emoji] = updatedUserIds;
    }

    const updated = await prisma.projectTaskComment.update({
      where: { id: commentId },
      data: { reactions: newReactions },
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    });

    res.json(updated);
  } catch (err) {
    console.error('[projectTasks/toggleProjectTaskCommentReaction]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/project-tasks/:taskId/comments/:commentId ────────────────────
export async function editProjectTaskComment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { commentId } = req.params as { commentId: string };
    const { body } = req.body as { body: string };

    if (!body || typeof body !== 'string' || body.trim().length === 0) {
      res.status(400).json({ message: 'Comment body is required' });
      return;
    }

    const comment = await prisma.projectTaskComment.findUnique({ where: { id: commentId } });
    if (!comment) { res.status(404).json({ message: 'Comment not found' }); return; }
    if (comment.authorId !== userId) { res.status(403).json({ message: 'You can only edit your own comments' }); return; }

    const updated = await prisma.projectTaskComment.update({
      where: { id: commentId },
      data: { body: body.trim(), editedAt: new Date() },
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    });

    res.json(updated);
  } catch (err) {
    console.error('[projectTasks/editProjectTaskComment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── DELETE /api/project-tasks/:taskId/comments/:commentId ────────────────────
export async function deleteProjectTaskComment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const role = req.userRole;
    const { commentId } = req.params as { commentId: string };

    const comment = await prisma.projectTaskComment.findUnique({ where: { id: commentId } });
    if (!comment) { res.status(404).json({ message: 'Comment not found' }); return; }

    if (comment.authorId !== userId && role !== 'CEO' && role !== 'MD') {
      res.status(403).json({ message: 'You can only delete your own comments' });
      return;
    }

    await prisma.projectTaskComment.delete({ where: { id: commentId } });
    res.json({ success: true });
  } catch (err) {
    console.error('[projectTasks/deleteProjectTaskComment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── GET /api/project-tasks/:taskId/attachments ───────────────────────────────
export async function getProjectTaskAttachments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: { project: { include: { members: true } } },
    });
    if (!task) { res.status(404).json({ message: 'Task not found' }); return; }

    if (!canAccessProjectTask(req, task)) { res.status(403).json({ message: 'Access denied' }); return; }

    const attachments = await prisma.projectTaskAttachment.findMany({
      where: { taskId },
      orderBy: { uploadedAt: 'desc' },
      include: { uploadedBy: { select: { id: true, name: true, avatarUrl: true } } },
    });

    res.json(attachments);
  } catch (err) {
    console.error('[projectTasks/getProjectTaskAttachments]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── POST /api/project-tasks/:taskId/attachments/upload ───────────────────────
export async function uploadProjectTaskAttachment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };

    if (!req.file) {
      res.status(400).json({ message: 'No file provided' });
      return;
    }

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: { project: { include: { members: true } } },
    });
    if (!task) { res.status(404).json({ message: 'Task not found' }); return; }

    if (!canAccessProjectTask(req, task)) { res.status(403).json({ message: 'Access denied' }); return; }

    const result = await imagekit.upload({
      file: req.file.buffer,
      fileName: req.file.originalname,
      folder: '/gfix-portal/project-tasks',
    });

    const attachment = await prisma.projectTaskAttachment.create({
      data: {
        taskId,
        fileName: result.name,
        fileUrl: result.url,
        fileSize: result.size,
        uploadedById: userId,
      },
      include: { uploadedBy: { select: { id: true, name: true, avatarUrl: true } } },
    });

    res.status(201).json(attachment);
  } catch (err) {
    console.error('[projectTasks/uploadProjectTaskAttachment]', err);
    res.status(500).json({ message: 'Upload failed' });
  }
}

// ── POST /api/project-tasks/:taskId/attachments/drive-link ───────────────────
export async function addProjectTaskDriveLink(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };
    const { fileName, driveLink } = req.body as { fileName: string; driveLink: string };

    if (!fileName?.trim() || !driveLink?.trim()) {
      res.status(400).json({ message: 'File name and drive link are required' });
      return;
    }

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: { project: { include: { members: true } } },
    });
    if (!task) { res.status(404).json({ message: 'Task not found' }); return; }

    if (!canAccessProjectTask(req, task)) { res.status(403).json({ message: 'Access denied' }); return; }

    const attachment = await prisma.projectTaskAttachment.create({
      data: { taskId, fileName: fileName.trim(), driveLink: driveLink.trim(), uploadedById: userId },
      include: { uploadedBy: { select: { id: true, name: true, avatarUrl: true } } },
    });

    res.status(201).json(attachment);
  } catch (err) {
    console.error('[projectTasks/addProjectTaskDriveLink]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── DELETE /api/project-tasks/:taskId/attachments/:id ────────────────────────
export async function deleteProjectTaskAttachment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId, id } = req.params as { taskId: string; id: string };

    const attachment = await prisma.projectTaskAttachment.findUnique({ where: { id } });
    if (!attachment || attachment.taskId !== taskId) {
      res.status(404).json({ message: 'Attachment not found' });
      return;
    }

    await prisma.projectTaskAttachment.delete({ where: { id } });

    const task = await prisma.projectTask.findUnique({ where: { id: taskId }, select: { status: true } });
    if (task?.status === 'PENDING_APPROVAL') {
      await prisma.projectTask.update({ where: { id: taskId }, data: { status: 'IN_PROGRESS' } });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[projectTasks/deleteProjectTaskAttachment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── PATCH /api/project-tasks/:taskId/cancel ──────────────────────────────────
export async function cancelProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { taskId } = req.params as { taskId: string };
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

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: {
        project: { include: { members: true } },
        assignee: { select: { id: true, name: true, role: true, email: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const isExec = userRole === 'CEO' || userRole === 'MD';
    const isOps = req.isOM === true || req.isSubOM === true;
    const isLeader = task.project.leaderId === userId;

    if (!isExec && !isOps && !isLeader && userRole !== 'LEADER' && !req.isCoLeader) {
      res.status(403).json({ message: 'You cannot cancel this task.' });
      return;
    }

    if ((task.status as string) === 'CANCELLED') {
      res.status(400).json({ message: 'This task is already cancelled.' });
      return;
    }

    if (task.status === 'DONE') {
      res.status(400).json({ message: 'A completed task cannot be cancelled.' });
      return;
    }

    const updated = await prisma.projectTask.update({
      where: { id: taskId },
      data: {
        status: 'CANCELLED',
        cancelReason: trimmed,
        cancelledAt: new Date(),
        cancelledById: userId,
      },
      include: projectTaskFullInclude,
    });

    // Recompute project progress
    await recomputeProjectProgress(task.projectId);

    // Notify assignee
    if (task.assigneeId && task.assigneeId !== userId) {
      const actor = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
      const path = roleBasePath(task.assignee?.role ?? 'TEAM');
      await createNotification({
        userId: task.assigneeId,
        type: 'TASK_ASSIGNED',
        title: `Project task cancelled: ${task.title}`,
        body: `${actor?.name ?? 'A manager'} cancelled this task. Reason: ${trimmed}`,
        linkPath: `${path}/projects/${task.projectId}`,
        entityId: taskId,
      }).catch(() => {});
    }

    await logActivity({
      actorId: userId,
      action: ACTIVITY_ACTIONS.TASK_CANCELLED,
      targetType: 'PROJECT_TASK',
      targetId: taskId,
      summary: `Cancelled project task "${task.title}" — ${trimmed}`,
      metadata: {
        taskTitle: task.title,
        reason: trimmed,
        projectId: task.projectId,
        assigneeName: task.assignee?.name ?? null,
      },
    }).catch(() => {});

    res.json(updated);
  } catch (err) {
    console.error('[projectTasks/cancelProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── DELETE /api/project-tasks/:taskId ────────────────────────────────────────
export async function deleteProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { taskId } = req.params as { taskId: string };

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId },
      include: {
        project: { include: { members: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const isExec = userRole === 'CEO' || userRole === 'MD';
    const isOps = req.isOM === true || req.isSubOM === true;
    const isLeader = task.project.leaderId === userId;

    if (!isExec && !isOps && !isLeader && userRole !== 'LEADER' && !req.isCoLeader) {
      res.status(403).json({ message: 'You cannot delete this task.' });
      return;
    }

    await prisma.projectTask.delete({
      where: { id: taskId },
    });

    await recomputeProjectProgress(task.projectId);

    res.json({ message: 'Task deleted successfully' });
  } catch (err) {
    console.error('[projectTasks/deleteProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── Helper ────────────────────────────────────────────────────────────────────
async function recomputeProjectProgress(projectId: string): Promise<void> {
  const totalTasks = await prisma.projectTask.count({ where: { projectId, status: { not: 'CANCELLED' } } });
  if (totalTasks === 0) {
    await prisma.project.update({ where: { id: projectId }, data: { progress: 0 } });
    return;
  }
  const doneTasks = await prisma.projectTask.count({ where: { projectId, status: 'DONE' } });
  const progress = Math.round((doneTasks / totalTasks) * 100);
  await prisma.project.update({ where: { id: projectId }, data: { progress } });
}
