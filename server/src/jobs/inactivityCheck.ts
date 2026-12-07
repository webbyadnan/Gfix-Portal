import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { createNotification } from '../lib/notifications';
import {
  sendInactivityWarningEmail,
  sendAccountSuspendedEmail,
  sendAccountSuspendedAlertEmail,
} from '../lib/mailer';

const DAY_MS = 24 * 60 * 60 * 1000;
const WARNING_AFTER_DAYS = 6;
const SUSPEND_AFTER_DAYS = 7;

interface UserWithLastSeen {
  id: string;
  email: string;
  name: string;
  role: string;
  isOM: boolean;
  isSubOM: boolean;
  isSupportAgent: boolean;
  lastSeenAt: Date;
  inactivityWarningSentAt: Date | null;
}

interface LeaveSpan {
  startDate: Date;
  endDate: Date;
}

function isInactivityExempt(user: UserWithLastSeen): boolean {
  return (
    user.role === 'CEO'
    || user.role === 'MD'
    || user.isOM
    || user.isSubOM
    || user.isSupportAgent
  );
}

/**
 * Counts approved-leave days that fall inside [windowStart, windowEnd]. Leave
 * dates are stored as `@db.Date` (midnight), so each fully-covered calendar
 * day counts as one excluded day.
 */
function approvedLeaveDaysInWindow(
  leaves: LeaveSpan[],
  windowStart: Date,
  windowEnd: Date,
): number {
  let days = 0;
  for (const leave of leaves) {
    const start = Math.max(leave.startDate.getTime(), windowStart.getTime());
    const end = Math.min(leave.endDate.getTime(), windowEnd.getTime());
    if (end >= start) {
      days += Math.floor((end - start) / DAY_MS) + 1;
    }
  }
  return days;
}

/**
 * Notifies every CEO / MD / OM about an auto-suspended account via an in-app
 * notification and an email, so someone can review and reactivate the user.
 */
async function notifyAdminsOfSuspension(suspendedUserName: string, suspendedAt: Date): Promise<void> {
  const admins = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [{ role: 'CEO' }, { role: 'MD' }, { isOM: true }],
    },
    select: { id: true, email: true, name: true },
  });

  const dateStr = suspendedAt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  for (const admin of admins) {
    try {
      await createNotification({
        userId: admin.id,
        type: 'ACCOUNT_SUSPENDED',
        title: 'Account auto-suspended',
        body: `${suspendedUserName} was auto-suspended for inactivity on ${dateStr}.`,
        linkPath: '/ceo/people',
      });
    } catch (err) {
      logger.error({ userId: admin.id, err }, '[inactivity] failed to notify admin');
    }

    try {
      await sendAccountSuspendedAlertEmail({
        toEmail: admin.email,
        toName: admin.name,
        suspendedUserName,
      });
    } catch (err) {
      logger.error({ userId: admin.id, err }, '[inactivity] failed to email admin');
    }
  }
}

/**
 * Daily inactivity sweep:
 *  - 6+ days inactive → send a warning email (once per inactivity period)
 *  - 7+ days inactive → auto-suspend the account, notify the user, CEO and OM
 * Approved leave days are excluded from the inactivity count.
 *
 * Both paths are claimed via guarded UPDATEs so the job is safe to run from
 * multiple server instances without double-sending.
 */
export async function runInactivityCheck(): Promise<void> {
  const now = new Date();

  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      lastSeenAt: { not: null },
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isOM: true,
      isSubOM: true,
      isSupportAgent: true,
      lastSeenAt: true,
      inactivityWarningSentAt: true,
    },
  });

  const activeUsers: UserWithLastSeen[] = users
    .filter((u): u is typeof u & { lastSeenAt: Date } => u.lastSeenAt !== null)
    .filter((u) => !isInactivityExempt(u));

  if (activeUsers.length === 0) {
    logger.debug('[inactivity] no active users with a last-seen timestamp to check');
    return;
  }

  const approvedLeaves = await prisma.leaveRequest.findMany({
    where: {
      userId: { in: activeUsers.map((u) => u.id) },
      status: 'APPROVED',
    },
    select: { userId: true, startDate: true, endDate: true },
  });

  const leavesByUser = new Map<string, LeaveSpan[]>();
  for (const leave of approvedLeaves) {
    const spans = leavesByUser.get(leave.userId) ?? [];
    spans.push({ startDate: leave.startDate, endDate: leave.endDate });
    leavesByUser.set(leave.userId, spans);
  }

  const warnings: UserWithLastSeen[] = [];
  const suspensions: UserWithLastSeen[] = [];

  for (const user of activeUsers) {
    const rawDays = Math.floor((now.getTime() - user.lastSeenAt.getTime()) / DAY_MS);
    const excludedDays = approvedLeaveDaysInWindow(leavesByUser.get(user.id) ?? [], user.lastSeenAt, now);
    const effectiveDays = Math.max(0, rawDays - excludedDays);

    if (effectiveDays >= SUSPEND_AFTER_DAYS) {
      suspensions.push(user);
    } else if (effectiveDays >= WARNING_AFTER_DAYS) {
      warnings.push(user);
    }
  }

  // ── Day 6: warning email ────────────────────────────────────────────────
  for (const user of warnings) {
    // Only warn once per inactivity period — a warning already sent after the
    // user's last activity means the current inactivity period is covered.
    const claimed = await prisma.user.updateMany({
      where: {
        id: user.id,
        isActive: true,
        OR: [
          { inactivityWarningSentAt: null },
          { inactivityWarningSentAt: { lt: user.lastSeenAt } },
        ],
      },
      data: { inactivityWarningSentAt: now },
    });
    if (claimed.count === 0) continue;

    try {
      await sendInactivityWarningEmail({ toEmail: user.email, toName: user.name });
      logger.info({ userId: user.id }, '[inactivity] inactivity warning email sent');
    } catch (err) {
      logger.error({ userId: user.id, err }, '[inactivity] failed to send warning email; will retry next run');
      // Release the claim so the next daily run retries the warning.
      await prisma.user
        .update({ where: { id: user.id }, data: { inactivityWarningSentAt: null } })
        .catch(() => {});
    }
  }

  // ── Day 7: auto-suspend + notify user, CEO and OM ───────────────────────
  for (const user of suspensions) {
    // Guarded claim — another instance may have already suspended this user.
    const claimed = await prisma.user.updateMany({
      where: { id: user.id, isActive: true },
      data: { isActive: false, suspendedAt: now, inactivityWarningSentAt: null },
    });
    if (claimed.count === 0) continue;

    logger.info({ userId: user.id }, '[inactivity] account auto-suspended for inactivity');

    try {
      await createNotification({
        userId: user.id,
        type: 'ACCOUNT_SUSPENDED',
        title: 'Account suspended',
        body: 'Your account was suspended due to 7+ days of inactivity. Contact your administrator to reactivate.',
        linkPath: '/login',
      });
    } catch (err) {
      logger.error({ userId: user.id, err }, '[inactivity] failed to notify suspended user');
    }

    try {
      await sendAccountSuspendedEmail({ toEmail: user.email, toName: user.name });
    } catch (err) {
      logger.error({ userId: user.id, err }, '[inactivity] failed to email suspended user');
    }

    await notifyAdminsOfSuspension(user.name, now);
  }

  logger.info(
    { warned: warnings.length, suspended: suspensions.length },
    '[inactivity] daily inactivity check complete',
  );
}
