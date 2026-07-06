import { Role } from '@prisma/client';
import { prisma } from './prisma';
import { sendInviteEmail } from './mailer';

export async function createAndSendInvite({
  email,
  name,
  role,
  departmentId,
  creatorId,
}: {
  email: string;
  name: string;
  role: Role;
  departmentId: string | null;
  creatorId: string;
}) {
  const cleanEmail = email.trim();
  const cleanName = name.trim();

  // Check for duplicate — don't send a second invite to an already-active user
  const existingUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
  if (existingUser && existingUser.isActive) {
    throw new Error('A user with this email already exists.');
  }

  // Check for a still-valid pending invite
  const existingInvite = await prisma.inviteToken.findFirst({
    where: { email: cleanEmail, usedAt: null, expiresAt: { gt: new Date() } },
  });
  if (existingInvite) {
    throw new Error('An active invite for this email already exists.');
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  const invite = await prisma.inviteToken.create({
    data: {
      email: cleanEmail,
      name: cleanName,
      role,
      departmentId,
      expiresAt,
      createdBy: creatorId,
    },
  });

  try {
    // Send the invite email via Resend
    await sendInviteEmail({ toEmail: cleanEmail, toName: cleanName, token: invite.token });
  } catch (err: any) {
    // Attempt rollback if email sending explicitly failed (though not strictly necessary)
    await prisma.inviteToken.delete({ where: { id: invite.id } });
    throw new Error(`Failed to send invite email: ${err.message}`);
  }

  return invite;
}
