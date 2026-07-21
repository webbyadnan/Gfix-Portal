// Single source of truth for "is this task overdue?".
//
// A task is overdue only once its due DAY has fully passed — it flips at local
// midnight, NOT the instant the clock passes the stored due time. So a task due
// "today" is never overdue today; it becomes overdue at 12:00 AM tomorrow.
//
// Tasks that are DONE or awaiting approval (PENDING_APPROVAL) are never overdue —
// the owner has already done their part. This matches the server-side OVERDUE
// filter in tasks.controller.ts so the badge and the "Overdue" tab always agree.
export function isTaskOverdue(
  dueDate: string | Date | null | undefined,
  status?: string | null,
): boolean {
  if (!dueDate) return false;
  if (status === 'DONE' || status === 'PENDING_APPROVAL') return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const endOfDueDay = new Date(
    due.getFullYear(),
    due.getMonth(),
    due.getDate(),
    23, 59, 59, 999,
  );
  return endOfDueDay.getTime() < Date.now();
}
