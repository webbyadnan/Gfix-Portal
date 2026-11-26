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

/**
 * True when a DONE task was completed after its due deadline.
 * Uses submittedAt (when work was handed in) rather than "is due date past now",
 * so old on-time completions are not misclassified as late.
 */
export function isTaskCompletedLate(
  dueDate: string | Date | null | undefined,
  submittedAt: string | Date | null | undefined,
  status?: string | null,
): boolean {
  if (status !== 'DONE') return false;
  if (!dueDate || !submittedAt) return false;
  const due = new Date(dueDate);
  const submitted = new Date(submittedAt);
  if (Number.isNaN(due.getTime()) || Number.isNaN(submitted.getTime())) return false;

  const hasTime = due.getUTCHours() !== 0 || due.getUTCMinutes() !== 0;
  if (hasTime) return submitted.getTime() > due.getTime();

  const endOfDueDay = new Date(
    due.getFullYear(),
    due.getMonth(),
    due.getDate(),
    23, 59, 59, 999,
  );
  return submitted.getTime() > endOfDueDay.getTime();
}

/**
 * A project is overdue once its deadline has fully passed while it is still
 * ACTIVE. COMPLETED and ARCHIVED are never overdue — the work is finished or
 * shelved, so a passed deadline reports nothing anyone can act on.
 *
 * This used to be copy-pasted into ProjectCard and three KPI blocks with an
 * instant-based comparison, which flagged a project overdue at 00:00 of its own
 * due day. It now shares the end-of-day rule above so a project due "today" is
 * not overdue while its day is still running, and so project and task overdue
 * can no longer drift apart — taskQuery.ts:30-33 records what happened the last
 * time two definitions of "overdue" diverged.
 */
export function isProjectOverdue(project: {
  deadline?: string | Date | null;
  status?: string | null;
}): boolean {
  if (!project.deadline || project.status !== 'ACTIVE') return false;
  return isTaskOverdue(project.deadline);
}
