import { prisma } from './prisma';
import { cached } from './cache';
import { aggregateRanks } from './rankHelper';

/**
 * Builds the "what the assistant knows about you" block injected into the
 * support AI's system prompt.
 *
 * SECURITY: this function is the single place portal data leaves the database
 * for an outbound AI request. It takes a userId and nothing else, and every
 * query below is scoped to that one user. Never add a parameter sourced from
 * the request body, and never widen a query to other people's rows — doing so
 * would leak one employee's tasks, attendance or review score into another's
 * chat.
 */

/** Long enough that a multi-question conversation doesn't re-run every query,
 *  short enough that a task completed mid-chat isn't stale for long. */
const CONTEXT_TTL_MS = 60 * 1000;

/** Task.priority is an Int in the schema. Sent as a digit, the model parrots
 *  "priority 3" back at the user, which means nothing to them. */
const PRIORITY_WORDS: Record<number, string> = {
  1: 'Low',
  2: 'Medium',
  3: 'High',
  4: 'Urgent',
};

const MAX_TASKS = 8;
const MAX_LEAVE = 5;
const MAX_MEETINGS = 5;

/** ISO date only — unambiguous for a model, unlike locale-formatted dates. */
function isoDate(d: Date | null | undefined): string {
  return d ? d.toISOString().slice(0, 10) : 'no date set';
}

function titleCase(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

export async function buildUserContext(userId: string): Promise<string> {
  return cached(`support:aictx:${userId}`, CONTEXT_TTL_MS, () => compute(userId));
}

async function compute(userId: string): Promise<string> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);

  const [
    user,
    openTasks,
    // Counted separately rather than derived from `openTasks`, which is capped
    // at MAX_TASKS. Deriving them meant someone with 12 overdue tasks was told
    // "8", which is the worst kind of wrong: specific, plausible, and the exact
    // number they asked for.
    openTaskTotal,
    overdueTotal,
    attendance,
    pendingLeave,
    approvedLeave,
    review,
    invites,
    ranks,
  ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          name: true,
          role: true,
          isOM: true,
          isSubOM: true,
          department: { select: { name: true } },
        },
      }),

      prisma.task.findMany({
        where: { assigneeId: userId, status: { notIn: ['DONE', 'CANCELLED'] } },
        select: { title: true, status: true, priority: true, dueDate: true },
        // Nulls sort last in Postgres asc, so dated work leads the list.
        orderBy: { dueDate: 'asc' },
        take: MAX_TASKS,
      }),

      prisma.task.count({
        where: { assigneeId: userId, status: { notIn: ['DONE', 'CANCELLED'] } },
      }),

      prisma.task.count({
        where: {
          assigneeId: userId,
          status: { notIn: ['DONE', 'CANCELLED'] },
          dueDate: { lt: now },
        },
      }),

      prisma.attendance.groupBy({
        by: ['status'],
        where: { userId, date: { gte: monthStart } },
        _count: { _all: true },
      }),

      prisma.leaveRequest.findMany({
        where: { userId, status: 'PENDING' },
        select: { type: true, startDate: true, endDate: true },
        orderBy: { startDate: 'asc' },
        take: MAX_LEAVE,
      }),

      prisma.leaveRequest.findMany({
        where: { userId, status: 'APPROVED', startDate: { gte: yearStart } },
        select: { startDate: true, endDate: true },
      }),

      prisma.review.findFirst({
        where: { revieweeId: userId, status: 'COMPLETED' },
        select: { period: true, score: true },
        orderBy: { createdAt: 'desc' },
      }),

      prisma.meetingInvitee.findMany({
        where: { userId, meeting: { scheduledAt: { gte: now } } },
        select: { meeting: { select: { title: true, scheduledAt: true, meetUrl: true } } },
        orderBy: { meeting: { scheduledAt: 'asc' } },
        take: MAX_MEETINGS,
      }),

      aggregateRanks(),
    ]);

  if (!user) return '';

  const lines: string[] = [];
  lines.push(`Today's date: ${isoDate(now)}`);

  // ── Identity ──────────────────────────────────────────────
  const opsLabel = user.isOM ? ', Operations Manager' : user.isSubOM ? ', Sub Operations Manager' : '';
  lines.push(
    `The person you are talking to: ${user.name} (role: ${user.role}${opsLabel}` +
      `${user.department ? `, department: ${user.department.name}` : ''}).`,
  );

  // ── Tasks ─────────────────────────────────────────────────
  if (openTaskTotal === 0) {
    lines.push('\nOpen tasks: 0. Nothing is currently assigned to them.');
  } else {
    // Totals stated first and always accurate; the list below is a sample when
    // it is truncated, and says so, so the model does not present it as
    // exhaustive.
    lines.push(`\nOpen tasks: ${openTaskTotal} total, ${overdueTotal} of them overdue.`);
    lines.push(
      openTaskTotal > openTasks.length
        ? `The ${openTasks.length} with the nearest due dates:`
        : 'The full list:',
    );
    for (const t of openTasks) {
      const late = t.dueDate && t.dueDate < now ? ' [OVERDUE]' : '';
      lines.push(
        `- "${t.title}" — status ${titleCase(t.status.replace(/_/g, ' '))}, ` +
          `priority ${PRIORITY_WORDS[t.priority] ?? 'Low'}, due ${isoDate(t.dueDate)}${late}`,
      );
    }
    if (openTaskTotal > openTasks.length) {
      lines.push(
        `(${openTaskTotal - openTasks.length} further open task(s) are not listed. If asked to name ` +
          `them all, say you can only show the most urgent and point them at the Tasks page.)`,
      );
    }
  }

  // ── Attendance ────────────────────────────────────────────
  if (attendance.length === 0) {
    lines.push('\nAttendance this month: no records.');
  } else {
    const parts = attendance.map((a) => `${titleCase(a.status.replace(/_/g, ' '))}: ${a._count._all}`);
    lines.push(`\nAttendance this month — ${parts.join(', ')}.`);
  }

  // ── Leave ─────────────────────────────────────────────────
  // Inclusive day count: a one-day leave has startDate === endDate.
  const approvedDays = approvedLeave.reduce((sum, l) => {
    const days = Math.round((l.endDate.getTime() - l.startDate.getTime()) / 86_400_000) + 1;
    return sum + Math.max(days, 1);
  }, 0);
  lines.push(`\nApproved leave taken this year: ${approvedDays} day(s).`);
  if (pendingLeave.length > 0) {
    lines.push(`Pending leave requests (${pendingLeave.length}):`);
    for (const l of pendingLeave) {
      lines.push(`- ${titleCase(l.type)} from ${isoDate(l.startDate)} to ${isoDate(l.endDate)}`);
    }
  } else {
    lines.push('No pending leave requests.');
  }

  // ── Review ────────────────────────────────────────────────
  if (review) {
    lines.push(
      `\nMost recent completed review: ${review.period}` +
        `${review.score != null ? `, score ${review.score.toFixed(1)} out of 5` : ', no score recorded'}.`,
    );
  } else {
    lines.push('\nNo completed performance review yet.');
  }

  // ── Meetings ──────────────────────────────────────────────
  if (invites.length > 0) {
    lines.push(`\nUpcoming meetings (${invites.length}):`);
    for (const i of invites) {
      lines.push(
        `- "${i.meeting.title}" on ${i.meeting.scheduledAt.toISOString().slice(0, 16).replace('T', ' ')} UTC` +
          `${i.meeting.meetUrl ? ' (has a meeting link)' : ''}`,
      );
    }
  } else {
    lines.push('\nNo upcoming meetings.');
  }

  // ── Leaderboard ───────────────────────────────────────────
  // aggregateRanks only includes people who have earned points, so someone with
  // none is genuinely unranked rather than last.
  const mine = ranks.find((r) => r.userId === userId);
  if (mine) {
    lines.push(`\nLeaderboard: rank ${mine.rank} of ${ranks.length}, ${mine.points} points.`);
  } else {
    lines.push('\nLeaderboard: not ranked yet (no points earned).');
  }

  return lines.join('\n');
}
