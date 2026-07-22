// Single source of truth for "is this task overdue?".
//
// Date-only tasks are overdue once their due DAY has fully passed — they flip at
// local midnight (a task due "today" is never overdue today). Urgent tasks that
// carry an exact time become overdue right after that time instead.
//
// Tasks that are DONE or awaiting approval (PENDING_APPROVAL) are never overdue —
// the owner has already done their part.
export function isTaskOverdue(
  dueDate: string | Date | null | undefined,
  status?: string | null,
): boolean {
  if (!dueDate) return false;
  if (status === 'DONE' || status === 'PENDING_APPROVAL') return false;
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
