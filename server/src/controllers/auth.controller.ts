import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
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
        notificationsEnabled: user.notificationsEnabled,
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
        notificationsEnabled: user.notificationsEnabled,
      },
    });
  } catch (err) {
    console.error('[auth/accept-invite]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  try {
    const { email } = req.body as { email: string };
    if (!email) {
      res.status(400).json({ message: 'Email is required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });

    // Always return success to prevent email enumeration
    if (!user || !user.isActive) {
      res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.passwordResetToken.create({
      data: { token, email: user.email, expiresAt },
    });

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetUrl = `${clientUrl}/reset-password?token=${token}`;

    try {
      const { resend } = await import('../lib/mailer');
      const { buildOmEmailHtml } = await import('../lib/omEmailTemplate');

      const fromEmail = process.env.RESEND_FROM_EMAIL || 'GFix Digital <onboarding@resend.dev>';

      const html = buildOmEmailHtml({
        omName: 'GFix Digital',
        subject: 'Password Reset Request',
        body: `We received a request to reset your password. Click the link below to set a new password. This link expires in 1 hour.\n\n${resetUrl}\n\nIf you did not request a password reset, you can safely ignore this email. Your password will not be changed.`,
      });

      await resend.emails.send({
        from: fromEmail,
        to: user.email,
        subject: 'Password Reset Request — GFix Digital',
        html,
      });
    } catch (emailErr) {
      console.error('[auth/forgot-password] email send failed:', emailErr);
    }

    res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
  } catch (err) {
    console.error('[auth/forgot-password]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  try {
    const { token, password } = req.body as { token: string; password: string };

    if (!token || !password) {
      res.status(400).json({ message: 'Token and password are required' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ message: 'Password must be at least 6 characters' });
      return;
    }

    const record = await prisma.passwordResetToken.findUnique({ where: { token } });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      res.status(400).json({ message: 'This password reset link is invalid or has expired.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.user.update({
      where: { email: record.email },
      data: { passwordHash },
    });

    await prisma.passwordResetToken.update({
      where: { token },
      data: { usedAt: new Date() },
    });

    res.json({ message: 'Password has been reset successfully. You can now sign in.' });
  } catch (err) {
    console.error('[auth/reset-password]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
