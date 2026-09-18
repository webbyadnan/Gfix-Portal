import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { requireOM } from '../middleware/requireOM';
import { prisma } from '../lib/prisma';
import { z } from 'zod';
import type { AuthRequest } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(verifyToken);

// ─── OM Only: Create a Meeting ───────────────────────────────────────────────

const createMeetingSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  // Optional — an in-person meeting has no link, and sometimes the link is
  // shared later. An empty string from the form is normalised to undefined so
  // it does not fail the url() check.
  meetUrl: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),
  scheduledAt: z.string().datetime(), // ISO string
  recipientType: z.enum(['ALL', 'DEPARTMENT', 'USER']),
  targetId: z.string().optional(),
  userIds: z.array(z.string()).optional(),
});

// POST /api/meetings
// Protected by requireOM to ensure only Operations Manager can schedule
router.post('/', requireOM, async (req: AuthRequest, res, next) => {
  try {
    const data = createMeetingSchema.parse(req.body);
    const omUser = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!omUser) {
      res.status(404).json({ message: 'OM User not found' });
      return;
    }

    // 1. Determine invitees
    let targetUsers: { id: string; email: string; name: string }[] = [];
    if (data.recipientType === 'ALL') {
      targetUsers = await prisma.user.findMany({
        where: { isActive: true },
        select: { id: true, email: true, name: true }
      });
    } else if (data.recipientType === 'DEPARTMENT' && data.targetId) {
      targetUsers = await prisma.user.findMany({
        where: { departmentId: data.targetId, isActive: true },
        select: { id: true, email: true, name: true }
      });
    } else if (data.recipientType === 'USER' && data.userIds) {
      targetUsers = await prisma.user.findMany({
        where: { id: { in: data.userIds }, isActive: true },
        select: { id: true, email: true, name: true }
      });
    }

    // 2. Save meeting to database
    const meeting = await prisma.meeting.create({
      data: {
        title: data.title,
        description: data.description,
        meetUrl: data.meetUrl,
        scheduledAt: new Date(data.scheduledAt),
        createdById: omUser.id,
        invitees: {
          create: targetUsers.map(u => ({ userId: u.id }))
        }
      }
    });

    const dateStr = new Date(data.scheduledAt).toLocaleString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    // 3. Dispatch In-App Portal Notifications
    if (targetUsers.length > 0) {
      await prisma.notification.createMany({
        data: targetUsers.map(u => ({
          userId: u.id,
          type: 'MEETING_SCHEDULED',
          title: 'New Google Meet Scheduled',
          body: `Meeting "${data.title}" has been scheduled by OM ${omUser.name} on ${dateStr}.`,
          linkPath: `/meetings`,
          entityId: meeting.id
        }))
      });
    }

    // 4. Dispatch Email Invites via Resend
    const { buildMeetingEmailHtml } = await import('../lib/meetingEmailTemplate');
    const { resend } = await import('../lib/mailer');

    for (const rec of targetUsers) {
      const htmlContent = buildMeetingEmailHtml({
        omName: omUser.name,
        title: data.title,
        description: data.description || 'No description provided.',
        dateString: dateStr,
        meetUrl: data.meetUrl,
        memberName: rec.name
      });

      await resend.emails.send({
        from: `GFix Operations <${process.env.RESEND_FROM_EMAIL || 'portal@gfixdigital.com'}>`,
        to: rec.email,
        replyTo: omUser.email,
        subject: `[Meeting Invitation] ${data.title}`,
        html: htmlContent
      }).catch(err => console.error(`[OM Meeting Email] Failed to send email to ${rec.email}:`, err));
    }

    res.json({ success: true, meetingId: meeting.id });
  } catch (err) {
    next(err);
  }
});

// ─── General Users: View Meetings ────────────────────────────────────────────

// GET /api/meetings
// Retrieves upcoming meetings the current user is invited to, or all if the user is OM.
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    let meetings;
    const now = new Date();
    // buffer 2 hours so recent meetings stay briefly
    const cutoff = new Date(now.getTime() - 2 * 60 * 60 * 1000); 

    if (user.isOM) {
      // OM sees all meetings they created
      meetings = await prisma.meeting.findMany({
        where: { createdById: user.id, scheduledAt: { gte: cutoff } },
        orderBy: { scheduledAt: 'asc' },
        include: {
          invitees: {
            include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } }
          }
        }
      });
    } else {
      // Standard user sees meetings they are invited to
      const invites = await prisma.meetingInvitee.findMany({
        where: { 
          userId: user.id,
          meeting: { scheduledAt: { gte: cutoff } }
        },
        include: {
          meeting: {
            include: {
              createdBy: { select: { id: true, name: true, avatarUrl: true } }
            }
          }
        },
        orderBy: { meeting: { scheduledAt: 'asc' } }
      });
      meetings = invites.map(i => i.meeting);
    }

    res.json(meetings);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/meetings/:id
// Cancel a meeting (OM only)
router.delete('/:id', requireOM, async (req: AuthRequest, res, next) => {
  try {
    const id = req.params.id as string;
    await prisma.meeting.delete({ where: { id } });
    // Note: Optionally send cancellation emails here. We are keeping it fast and deleting it from DB.
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// AI Summary & Action Items
import { generateMeetingActionItems, convertMeetingActionItem } from '../controllers/aiDecompose.controller';
router.post('/:id/generate-action-items', generateMeetingActionItems);
router.post('/:id/convert-action-item', convertMeetingActionItem);

export default router;
