import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

// GET /api/profile/me
export async function getMyProfile(req: AuthRequest, res: Response): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        avatarUrl: true,
        departmentId: true,
        createdAt: true,
        isOM: true,
        notificationsEnabled: true,
      },
    });

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    res.json(user);
  } catch (err) {
    console.error('[profile/getMyProfile]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/profile/me
export async function updateMyProfile(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { name, avatarUrl, notificationsEnabled } = req.body as { name?: string; avatarUrl?: string; notificationsEnabled?: boolean };

    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = name.trim();
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;
    if (notificationsEnabled !== undefined) data.notificationsEnabled = notificationsEnabled;

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        avatarUrl: true,
        departmentId: true,
        notificationsEnabled: true,
      },
    });

    res.json(updated);
  } catch (err) {
    console.error('[profile/updateMyProfile]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
