import { Response } from 'express';
import bcrypt from 'bcryptjs';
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
        isSubOM: true,
        isSupportAgent: true,
        isCoLeader: true,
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

// POST /api/profile/change-password
export async function changePassword(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };

    if (!currentPassword || !newPassword) {
      res.status(400).json({ message: 'Current password and new password are required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(403).json({ message: 'Current password is incorrect' });
      return;
    }

    // Password strength validation (same rules as resetPassword)
    const hasUpperCase = /[A-Z]/.test(newPassword);
    const hasLowerCase = /[a-z]/.test(newPassword);
    const hasNumbers = /[0-9]/.test(newPassword);
    const hasNonalphas = /[^A-Za-z0-9]/.test(newPassword);

    if (newPassword.length < 8 || !hasUpperCase || !hasLowerCase || !hasNumbers || !hasNonalphas) {
      res.status(400).json({
        message: 'Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash, passwordChangedAt: new Date() },
    });

    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    console.error('[profile/changePassword]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
