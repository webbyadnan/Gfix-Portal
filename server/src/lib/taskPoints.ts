import { PrismaClient } from '@prisma/client';

/**
 * Reads the caller's timezone from the `x-timezone-offset` header.
 *
 * The value is `Date.getTimezoneOffset()` minutes — i.e. minutes to ADD to
 * local time to get UTC, so Pakistan (UTC+5) sends `-300`. Same contract the
 * task-list queries already use (`lib/taskQuery.ts`).
 */
export function readTzOffset(headers: Record<string, string | string[] | undefined>): number {
  const raw = headers['x-timezone-offset'];
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Is this task past its due date right now?
 *
 * Mirrors the client's `isTaskOverdue()` (client/src/lib/overdue.ts) so the
 * red Overdue badge a member sees can never disagree with the points rule:
 *  - a dueDate carrying an explicit time-of-day goes overdue the moment that
 *    instant passes;
 *  - a date-only dueDate goes overdue at the end of that day in the caller's
 *    timezone, not at UTC midnight.
 *
 * Deliberately takes NO status: at award time the task is already DONE, and
 * DONE is one of the statuses the badge rule excludes. Callers that want the
 * badge behaviour should use the client helper instead.
 */
export function isTaskPastDue(
  dueDate: Date | string | null | undefined,
  tzOffsetMinutes = 0,
): boolean {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;

  // Explicit time-of-day (urgent tasks): overdue the instant it passes.
  if (due.getUTCHours() !== 0 || due.getUTCMinutes() !== 0) {
    return due.getTime() < Date.now();
  }

  // Date-only: overdue once the caller's local day of the due date has ended.
  const dueLocal = new Date(due.getTime() - tzOffsetMinutes * 60000);
  const endOfDueDayUtc = Date.UTC(
    dueLocal.getUTCFullYear(),
    dueLocal.getUTCMonth(),
    dueLocal.getUTCDate(),
    23, 59, 59, 999,
  );
  return endOfDueDayUtc + tzOffsetMinutes * 60000 < Date.now();
}

/**
 * Awards points to a user for completing a task.
 * Call this INSIDE an existing transaction (`tx`) when a task's status changes
 * to DONE and it wasn't already DONE.
 *
 * Guards:
 *  - Only creates a PointsLog if the task has points > 0.
 *  - A task completed AFTER its due date earns nothing — the reward is forfeit
 *    in full, not pro-rated.
 *  - Does NOT check for duplicate logs — callers must ensure this is only
 *    called on a genuine DONE transition (i.e. previous status != DONE).
 *
 * Returns true only when a PointsLog row was actually written, so callers can
 * tell the two "no points" cases apart (zero-point task vs late completion).
 */
export async function awardTaskPoints(
  tx: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>,
  {
    userId,
    taskId,
    points,
    dueDate,
    tzOffsetMinutes = 0,
  }: {
    userId: string;
    taskId: string;
    points: number;
    dueDate?: Date | string | null;
    tzOffsetMinutes?: number;
  }
): Promise<boolean> {
  if (points <= 0) return false;
  if (isTaskPastDue(dueDate, tzOffsetMinutes)) return false;

  await tx.pointsLog.create({
    data: {
      userId,
      sourceType: 'TASK',
      sourceId:   taskId,
      amount:     points,
    },
  });

  return true;
}
