import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { sendInviteEmail } from '../lib/mailer';

const PORTAL_API_SECRET = process.env.PORTAL_API_SECRET;

export async function inviteMember(req: Request, res: Response): Promise<void> {
  // ── Part 1: API key gate ────────────────────────────────────
  // No DB call must happen before this check passes.
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== PORTAL_API_SECRET) {
    res.status(401).json({ message: 'Unauthorized — invalid or missing x-api-key' });
    return;
  }

  // ── Part 2: Validate body ───────────────────────────────────
  const { email, name, department } = req.body as {
    email?: string;
    name?: string;
    department?: string;
  };

  if (!email || !name || !department) {
    res.status(400).json({ message: 'Missing required fields: email, name, department' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const cleanDept = department.trim();

  try {
    // ── Check for existing portal user ──────────────────────────
    const existingUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existingUser && existingUser.isActive) {
      res.status(409).json({ message: 'A user with this email already exists in the portal.' });
      return;
    }

    // ── Check for a still-valid pending invite ───────────────────
    const existingInvite = await prisma.inviteToken.findFirst({
      where: { email: cleanEmail, usedAt: null, expiresAt: { gt: new Date() } },
    });
    if (existingInvite) {
      res.status(409).json({ message: 'An active invite for this email already exists.' });
      return;
    }

    // ── Resolve department ──────────────────────────────────────
    const dept = await prisma.department.findFirst({ where: { name: cleanDept } });
    if (!dept) {
      res.status(400).json({ message: `Department "${cleanDept}" not found.` });
      return;
    }

    // ── Find a system user (CEO) to credit as the invite creator ─
    const systemUser = await prisma.user.findFirst({
      where: { role: 'CEO', isActive: true },
      select: { id: true },
    });
    if (!systemUser) {
      res.status(500).json({ message: 'No active CEO user found to authorize invite.' });
      return;
    }

    // ── Create invite token ─────────────────────────────────────
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const invite = await prisma.inviteToken.create({
      data: {
        email: cleanEmail,
        name: cleanName,
        role: 'TEAM',
        departmentId: dept.id,
        expiresAt,
        createdBy: systemUser.id,
      },
    });

    // ── Send invite email via Resend ────────────────────────────
    try {
      await sendInviteEmail({ toEmail: cleanEmail, toName: cleanName, token: invite.token });
    } catch (emailErr: any) {
      // Rollback the token if email failed
      await prisma.inviteToken.delete({ where: { id: invite.id } });
      console.error('[portal/invite-member] email send failed:', emailErr);
      res.status(500).json({ message: `Failed to send invite email: ${emailErr.message}` });
      return;
    }

    // ── Build the invite link ───────────────────────────────────
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const inviteLink = `${clientUrl}/accept-invite/${invite.token}`;

    // ── Create the portal user (inactive, will be activated on accept) ─
    let portalUser;
    if (existingUser) {
      portalUser = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          name: cleanName,
          departmentId: dept.id,
          role: 'TEAM',
          isActive: true,
          deletedAt: null,
        },
      });
    } else {
      portalUser = await prisma.user.create({
        data: {
          email: cleanEmail,
          name: cleanName,
          passwordHash: 'pending-invite', // placeholder — set on accept-invite
          role: 'TEAM',
          departmentId: dept.id,
        },
      });
    }

    res.status(201).json({
      portal_user_id: portalUser.id,
      invite_link: inviteLink,
      message: 'Member invited successfully.',
    });
  } catch (err) {
    console.error('[portal/invite-member]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
