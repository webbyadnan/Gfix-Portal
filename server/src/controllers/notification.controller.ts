import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

// GET /api/notifications?page=1&pageSize=20
export async function getNotifications(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize as string) || 20));

    const [total, data, unreadCount] = await Promise.all([
      prisma.notification.count({ where: { userId } }),
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    res.json({
      data,
      unreadCount,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    });
  } catch (err) {
    console.error('[notifications/getNotifications]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/notifications/unread-count
export async function getUnreadCount(req: AuthRequest, res: Response): Promise<void> {
  try {
    const count = await prisma.notification.count({
      where: { userId: req.userId!, readAt: null },
    });
    res.json({ count });
  } catch (err) {
    console.error('[notifications/getUnreadCount]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/notifications/:id/read
export async function markAsRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const notification = await prisma.notification.findFirst({
      where: { id, userId: req.userId! },
    });

    if (!notification) {
      res.status(404).json({ message: 'Notification not found' });
      return;
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { readAt: notification.readAt ?? new Date() },
    });

    res.json(updated);
  } catch (err) {
    console.error('[notifications/markAsRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/notifications/read-all
export async function markAllAsRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.userId!, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ success: true });
  } catch (err) {
    console.error('[notifications/markAllAsRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/notifications
export async function clearAll(req: AuthRequest, res: Response): Promise<void> {
  try {
    await prisma.notification.deleteMany({ where: { userId: req.userId! } });
    res.json({ success: true });
  } catch (err) {
    console.error('[notifications/clearAll]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ── POST /api/notifications/read-entity ─────────────────────────────────────
// Marks every unread notification pointing at one entity as read.
//
// Opening the thing a notification is about IS reading it. Without this the
// bell kept a badge for a task or announcement the user had already looked at,
// and the only way to clear it was to find that exact row in the notification
// list and click it.
export async function markEntityRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { entityId } = req.body as { entityId?: string };

    if (!entityId) {
      res.status(400).json({ message: 'entityId is required' });
      return;
    }

    const { count } = await prisma.notification.updateMany({
      where: { userId, entityId, readAt: null },
      data: { readAt: new Date() },
    });

    res.json({ updated: count });
  } catch (err) {
    console.error('[notifications/markEntityRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
