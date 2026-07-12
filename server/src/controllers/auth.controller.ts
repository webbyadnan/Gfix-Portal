import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { JWT_SECRET } from '../lib/jwtSecret';

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { email, password } = req.body as { email: string; password: string };

    if (!email || !password) {
      res.status(400).json({ message: 'Email and password are required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ message: 'Your account has been suspended. Contact your administrator.' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        departmentId: user.departmentId,
        avatarUrl: user.avatarUrl,
        isOM: user.isOM,
      },
    });
  } catch (err) {
    console.error('[auth/login]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function acceptInvite(req: Request, res: Response): Promise<void> {
  try {
    const { token, name, password } = req.body as {
      token: string;
      name: string;
      password: string;
    };

    const invite = await prisma.inviteToken.findUnique({ where: { token } });
    if (!invite || invite.usedAt || invite.expiresAt < new Date()) {
      res.status(400).json({ message: 'Invite link is invalid or has expired' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    // If a deactivated user with this email exists, reactivate them instead of creating a new user
    const existingUser = await prisma.user.findUnique({ where: { email: invite.email } });
    const user = existingUser
      ? await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            name,
            passwordHash,
            role: invite.role,
            departmentId: invite.departmentId,
            isActive: true,
            deletedAt: null,
            agreedToTerms: true,
          },
        })
      : await prisma.user.create({
          data: {
            email: invite.email,
            name,
            passwordHash,
            role: invite.role,
            departmentId: invite.departmentId,
            agreedToTerms: true,
          },
        });

    await prisma.inviteToken.update({
      where: { token },
      data: { usedAt: new Date() },
    });

    const jwt_token = jwt.sign(
      { userId: user.id, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token: jwt_token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        departmentId: user.departmentId,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (err) {
    console.error('[auth/accept-invite]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
