import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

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
      select: { id: true },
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

    res.status(201).json(comment);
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
