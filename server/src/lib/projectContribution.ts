interface ContribTask {
  status: string;
  assigneeId: string | null;
}

interface ContribMember {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
}

export interface Contribution {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  assigned: number;
  completed: number;
  /** Still to do — excludes DONE and anything cancelled. */
  open: number;
  /** null — not 0 — when the project has delivered nothing yet. */
  contributionPct: number | null;
}

export interface ContributionSummary {
  contributors: Contribution[];
  totalCompleted: number;
  totalOpen: number;
  /**
   * Completed tasks that are unassigned, or done by someone no longer on the
   * project. They still count toward the total, so without surfacing this the
   * percentages quietly fail to sum to 100 with no explanation.
   */
  unattributedCompleted: number;
}

/**
 * Per-member share of a project's delivered work.
 *
 * Contribution is share of COMPLETED tasks, not share of assigned tasks.
 * Assigned share only reflects who was handed the most tickets — that measures
 * the person doing the assigning. Completed share reflects what actually
 * shipped.
 *
 * Shared by the OM overview and the leader's project page so the same project
 * can never report two different splits.
 */
export function computeContributions(
  tasks: ContribTask[],
  members: ContribMember[],
): ContributionSummary {
  const done = tasks.filter((t) => t.status === 'DONE');
  // Open work drives the workload-balance read. Completed share says who has
  // delivered; it says nothing about who is carrying what right now.
  const open = tasks.filter((t) => t.status !== 'DONE' && t.status !== 'CANCELLED');

  const doneByUser = new Map<string, number>();
  const assignedByUser = new Map<string, number>();
  const openByUser = new Map<string, number>();
  for (const t of tasks) {
    if (!t.assigneeId) continue;
    assignedByUser.set(t.assigneeId, (assignedByUser.get(t.assigneeId) ?? 0) + 1);
  }
  for (const t of done) {
    if (!t.assigneeId) continue;
    doneByUser.set(t.assigneeId, (doneByUser.get(t.assigneeId) ?? 0) + 1);
  }
  for (const t of open) {
    if (!t.assigneeId) continue;
    openByUser.set(t.assigneeId, (openByUser.get(t.assigneeId) ?? 0) + 1);
  }

  const contributors: Contribution[] = members
    .map((m) => {
      const completed = doneByUser.get(m.id) ?? 0;
      return {
        id: m.id,
        name: m.name,
        avatarUrl: m.avatarUrl,
        role: m.role,
        assigned: assignedByUser.get(m.id) ?? 0,
        completed,
        open: openByUser.get(m.id) ?? 0,
        // Rounded to one decimal — whole numbers hide the difference between
        // 0.4% and 0 on a large project.
        contributionPct: done.length > 0
          ? Math.round((completed / done.length) * 1000) / 10
          : null,
      };
    })
    .sort((a, b) => b.completed - a.completed || a.name.localeCompare(b.name));

  const memberIds = new Set(members.map((m) => m.id));
  const unattributedCompleted = done.filter(
    (t) => !t.assigneeId || !memberIds.has(t.assigneeId),
  ).length;

  return {
    contributors,
    totalCompleted: done.length,
    totalOpen: open.length,
    unattributedCompleted,
  };
}
