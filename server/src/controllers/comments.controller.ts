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
    const { body } = req.body as { body: string };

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
