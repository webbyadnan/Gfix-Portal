import { isTaskOverdue } from './overdue';

/**
 * Status filter vocabulary for task lists.
 *
 * Kept separate from the TaskStatusTabs component so that file exports only a
 * component — mixing exports breaks Vite fast refresh (eslint
 * `only-export-components`) and forces a full reload on every edit.
 *
 * 'OVERDUE' is a view, not a stored status — it matches tasks whose due date
 * has passed. It is derived via lib/overdue rather than read off `status`, which
 * is why a DONE task never counts as overdue. This mirrors the OVERDUE group
 * TaskList derives on the fly.
 */
export type StatusFilter = 'ALL' | 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE' | 'CANCELLED';

export const STATUS_TABS: { label: string; value: StatusFilter }[] = [
  { label: 'All',         value: 'ALL'         },
  { label: 'To Do',       value: 'TODO'        },
  { label: 'In Progress', value: 'IN_PROGRESS' },
  { label: 'Done',        value: 'DONE'        },
  { label: 'Overdue',     value: 'OVERDUE'     },
  { label: 'Cancelled',   value: 'CANCELLED'   },
];

export const STATUS_FILTER_VALUES: readonly StatusFilter[] = STATUS_TABS.map((t) => t.value);

interface Filterable {
  status: string;
  dueDate?: string | Date | null;
}

/**
 * Narrow a full task array to one status tab. Same semantics TaskList gets
 * from its API query (`status: activeTab`), done client-side because a project
 * detail page already has every task in hand.
 */
export function filterTasksByStatus<T extends Filterable>(tasks: T[], tab: StatusFilter): T[] {
  if (tab === 'ALL') return tasks;
  if (tab === 'OVERDUE') return tasks.filter((t) => isTaskOverdue(t.dueDate, t.status));
  return tasks.filter((t) => t.status === tab);
}

/**
 * Per-tab counts for the badges. Always computed from the FULL task array —
 * narrowing by the active tab would zero every other badge and make the filter
 * look broken.
 */
export function countTasksByStatus<T extends Filterable>(tasks: T[]): Partial<Record<StatusFilter, number>> {
  const counts: Partial<Record<StatusFilter, number>> = {
    ALL: tasks.length,
    TODO: 0, IN_PROGRESS: 0, DONE: 0, CANCELLED: 0, OVERDUE: 0,
  };
  for (const t of tasks) {
    if (t.status === 'TODO') counts.TODO = (counts.TODO ?? 0) + 1;
    else if (t.status === 'IN_PROGRESS') counts.IN_PROGRESS = (counts.IN_PROGRESS ?? 0) + 1;
    else if (t.status === 'DONE') counts.DONE = (counts.DONE ?? 0) + 1;
    else if (t.status === 'CANCELLED') counts.CANCELLED = (counts.CANCELLED ?? 0) + 1;
    if (isTaskOverdue(t.dueDate, t.status)) counts.OVERDUE = (counts.OVERDUE ?? 0) + 1;
  }
  return counts;
}
