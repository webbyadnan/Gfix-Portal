// Formats a task's due date, appending the time only when the task carries a
// real time-of-day (urgent tasks). Date-only tasks are stored at UTC midnight,
// so a non-midnight UTC time means an explicit time was set.
import { formatTimeOfDay } from './timeFormat';

export function formatTaskDue(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';

  const dateStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const hasTime = d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0;
  if (!hasTime) return dateStr;

  const timeStr = formatTimeOfDay(d, { hour: 'numeric', minute: '2-digit' });
  return `${dateStr} · ${timeStr}`;
}

// When the assignee submitted the task — set on the move to PENDING_APPROVAL,
// or to DONE for self-assigned tasks that skip approval. Null for anything
// submitted before the field existed, which renders as an em dash.
export function formatSubmittedAt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  // Matches formatTaskDue so the two columns line up: same date shape, plus
  // the time that tells you whether work landed before the deadline.
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · ${formatTimeOfDay(d, { hour: 'numeric', minute: '2-digit' })}`;
}

// When the task was assigned/reassigned to its current assignee.
export function formatAssignedAt(iso: string | null | undefined): string {
  return formatSubmittedAt(iso);
}

// True when the task has an explicit due time (used to show a clock accent, etc.).
export function taskHasDueTime(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0;
}
