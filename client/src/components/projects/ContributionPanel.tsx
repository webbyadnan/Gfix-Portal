import { GAvatar } from '../ui/GAvatar';
import type { ProjectContribution } from '../../api/ceoProjects';
import { Award, CheckCircle2, UserCheck, AlertCircle } from 'lucide-react';

/**
 * Per-member share of a project's delivered work.
 * Shows share of COMPLETED tasks with sleek visual meters.
 */
export function ContributionPanel({ contribution }: { contribution: ProjectContribution }) {
  const { contributors, totalCompleted, unattributedCompleted } = contribution;

  return (
    <div className="p-3.5 sm:p-5 rounded-[16px] sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] relative overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 sm:pb-4 border-b border-[var(--border-subtle)] mb-3 sm:mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 sm:p-2 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20 shrink-0">
            <Award size={15} />
          </div>
          <div className="min-w-0">
            <h3 className="text-[13px] sm:text-[14px] font-semibold text-[var(--text-primary)] truncate">
              Team Contribution
            </h3>
            <p className="text-[10px] sm:text-[11px] text-[var(--text-secondary)] truncate">
              Share of {totalCompleted} completed task{totalCompleted === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <span className="text-[10px] sm:text-[11px] font-mono font-medium px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
          {contributors.length} Member{contributors.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Contributor List */}
      {contributors.length === 0 ? (
        <div className="py-6 text-center text-[12px] text-[var(--text-tertiary)] flex flex-col items-center gap-2">
          <UserCheck size={24} className="opacity-40" />
          <span>No members assigned to this project yet.</span>
        </div>
      ) : (
        <div className="space-y-3.5">
          {contributors.map((c) => {
            const pct = c.contributionPct ?? 0;
            return (
              <div key={c.id} className="group">
                <div className="flex items-center justify-between gap-2 text-[12px] mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <GAvatar size="xs" name={c.name} src={c.avatarUrl} />
                    <span className="font-medium text-[var(--text-primary)] truncate group-hover:text-[var(--accent)] transition-colors duration-150">
                      {c.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <span className="text-[11px] text-[var(--text-tertiary)] font-mono">
                      {c.completed}/{c.assigned} tasks
                    </span>
                    <span className="font-mono text-[12px] font-bold text-[var(--text-primary)] w-9 text-right">
                      {c.contributionPct === null ? '—' : `${c.contributionPct}%`}
                    </span>
                  </div>
                </div>

                {/* Progress Bar Track */}
                <div className="h-2 w-full bg-[var(--bg-surface-2)] rounded-full overflow-hidden border border-[var(--border-subtle)] relative">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Explanatory footnotes */}
      {totalCompleted === 0 && contributors.length > 0 && (
        <p className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-tertiary)] flex items-center gap-1.5">
          <CheckCircle2 size={12} className="text-amber-500 flex-shrink-0" />
          <span>Nothing delivered yet — contribution splits unlock as tasks are completed.</span>
        </p>
      )}
      {unattributedCompleted > 0 && (
        <p className="mt-3 text-[11px] text-[var(--text-tertiary)] flex items-center gap-1.5">
          <AlertCircle size={12} className="text-blue-500 flex-shrink-0" />
          <span>
            {unattributedCompleted} completed task{unattributedCompleted === 1 ? '' : 's'} unassigned or done by previous members.
          </span>
        </p>
      )}
    </div>
  );
}
