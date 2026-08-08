// Single source of truth for "is this task overdue?".
//
// Date-only tasks are overdue once their due DAY has fully passed — they flip at
// local midnight (a task due "today" is never overdue today). Urgent tasks that
// carry an exact time become overdue right after that time instead.
//
// DONE and PENDING_APPROVAL are never overdue — the owner has already done
// their part. Neither is CANCELLED: the work was called off, so flagging it as
// a missed deadline reports a problem that no longer exists.
//
// Mirrors NOT_OVERDUE_STATUSES on the server. The two must agree, or a task is
// counted in the Overdue badge but missing from the list under it.
const NEVER_OVERDUE = new Set(['DONE', 'PENDING_APPROVAL', 'CANCELLED']);

export function isTaskOverdue(
  dueDate: string | Date | null | undefined,
  status?: string | null,
): boolean {
  if (!dueDate) return false;
  if (status && NEVER_OVERDUE.has(status)) return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;

  // Tasks with an explicit time-of-day (urgent) are stored at a non-midnight
  // UTC time; they're overdue the moment that time passes.
  const hasTime = due.getUTCHours() !== 0 || due.getUTCMinutes() !== 0;
  if (hasTime) return due.getTime() < Date.now();

  // Date-only tasks flip at local midnight (overdue after the day ends).
  const endOfDueDay = new Date(
    due.getFullYear(),
    due.getMonth(),
    due.getDate(),
    23, 59, 59, 999,
  );
  return endOfDueDay.getTime() < Date.now();
}
