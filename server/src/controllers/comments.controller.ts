import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { createNotifications, roleBasePath } from '../lib/notifications';

// GET /api/tasks/:taskId/comments
export async function getTaskComments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId } = req.params as { taskId: string };

    const comments = await prisma.taskComment.findMany({
      where: { taskId },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    res.json(comments);
  } catch (err) {
    console.error('[comments/getTaskComments]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/tasks/:taskId/comments
export async function createTaskComment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { taskId } = req.params as { taskId: string };
    const { body, replyToId } = req.body as { body: string; replyToId?: string };

    if (!body || typeof body !== 'string' || body.trim().length === 0) {
      res.status(400).json({ message: 'Comment body is required' });
      return;
    }

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: {
        id: true,
        title: true,
        assigneeId: true,
        createdById: true,
        assignee:  { select: { id: true, role: true } },
        createdBy: { select: { id: true, role: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const comment = await prisma.taskComment.create({
      data: {
        taskId,
        authorId: userId,
        body: body.trim(),
        replyToId: replyToId || null,
      },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    // Respond first — never make the client wait on notifications
    res.status(201).json(comment);

    // Background fan-out: notify everyone involved in the task (except the commenter)
    (async () => {
      try {
        const commenterName = comment.author?.name || 'Someone';
        const preview = body.trim().slice(0, 120);

        // Build recipient set: assignee + creator + (if reply) parent-comment author
        const recipients = new Map<string, { role: string }>();

        if (task.assignee && task.assignee.id !== userId) {
          recipients.set(task.assignee.id, { role: task.assignee.role });
        }
        if (task.createdBy && task.createdBy.id !== userId && !recipients.has(task.createdBy.id)) {
          recipients.set(task.createdBy.id, { role: task.createdBy.role });
        }

        if (replyToId) {
          const parent = await prisma.taskComment.findUnique({
            where: { id: replyToId },
            select: { authorId: true, author: { select: { role: true } } },
          });
          if (parent && parent.authorId !== userId && !recipients.has(parent.authorId)) {
            recipients.set(parent.authorId, { role: parent.author.role });
          }
        }

        if (recipients.size === 0) return;

        await createNotifications(
          Array.from(recipients.entries()).map(([recipientId, { role }]) => ({
            userId: recipientId,
            type: 'CHAT_MESSAGE' as const,
            title: replyToId
              ? `${commenterName} replied on "${task.title}"`
              : `${commenterName} commented on "${task.title}"`,
            body: preview,
            // Deep-link to the task detail page and jump to the comments section.
            linkPath: `${roleBasePath(role)}/tasks/${task.id}#comments`,
            entityId: task.id,
          }))
        );
      } catch (err) {
        console.error('[comments/createTaskComment] notify failed:', err);
      }
    })();
  } catch (err) {
    console.error('[comments/createTaskComment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/tasks/:taskId/comments/:commentId/react
export async function toggleTaskCommentReaction(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { commentId } = req.params as { commentId: string };
    const { emoji } = req.body as { emoji: string };

    if (!emoji) {
      res.status(400).json({ message: 'Emoji is required' });
      return;
    }

    const comment = await prisma.taskComment.findUnique({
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

    const updated = await prisma.taskComment.update({
      where: { id: commentId },
      data: { reactions: newReactions },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    res.json(updated);
  } catch (err) {
    console.error('[comments/toggleTaskCommentReaction]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/tasks/:taskId/comments/:commentId
export async function editTaskComment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { commentId } = req.params as { commentId: string };
    const { body } = req.body as { body: string };

    if (!body || typeof body !== 'string' || body.trim().length === 0) {
      res.status(400).json({ message: 'Comment body is required' });
      return;
    }

    const comment = await prisma.taskComment.findUnique({ where: { id: commentId } });
    if (!comment) {
      res.status(404).json({ message: 'Comment not found' });
      return;
    }

    if (comment.authorId !== userId) {
      res.status(403).json({ message: 'You can only edit your own comments' });
      return;
    }

    const updated = await prisma.taskComment.update({
      where: { id: commentId },
      data: { body: body.trim(), editedAt: new Date() },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    res.json(updated);
  } catch (err) {
    console.error('[comments/editTaskComment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/tasks/:taskId/comments/:commentId
export async function deleteTaskComment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const role = req.userRole;
    const { commentId } = req.params as { commentId: string };

    const comment = await prisma.taskComment.findUnique({ where: { id: commentId } });
    if (!comment) {
      res.status(404).json({ message: 'Comment not found' });
      return;
    }

    // Only the author or CEO/MD can delete
    if (comment.authorId !== userId && role !== 'CEO' && role !== 'MD') {
      res.status(403).json({ message: 'You can only delete your own comments' });
      return;
    }

    await prisma.taskComment.delete({ where: { id: commentId } });

    res.json({ success: true });
  } catch (err) {
    console.error('[comments/deleteTaskComment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
