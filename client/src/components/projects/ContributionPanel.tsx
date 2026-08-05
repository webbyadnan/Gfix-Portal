import { GAvatar } from '../ui/GAvatar';
import type { ProjectContribution } from '../../api/ceoProjects';

/**
 * Per-member share of a project's delivered work.
 *
 * Shows share of COMPLETED tasks rather than assigned tasks — assigned share
 * only reflects who was handed the most tickets, which measures the person
 * doing the assigning.
 */
export function ContributionPanel({ contribution }: { contribution: ProjectContribution }) {
  const { contributors, totalCompleted, unattributedCompleted } = contribution;

  return (
    <div className="contrib">
      <div className="contrib__head">
        <h3 className="contrib__title">Contribution</h3>
        <span className="contrib__sub">
          share of {totalCompleted} completed task{totalCompleted === 1 ? '' : 's'}
        </span>
      </div>

      {contributors.length === 0 ? (
        <p className="contrib__note">No members on this project yet.</p>
      ) : (
        <div className="contrib__rows">
          {contributors.map((c) => (
            <div className="contrib__row" key={c.id}>
              <GAvatar size="xs" name={c.name} src={c.avatarUrl} />
              <span className="contrib__name">{c.name}</span>
              <span className="contrib__bar">
                <span
                  className="contrib__fill"
                  style={{ width: `${c.contributionPct ?? 0}%` }}
                />
              </span>
              <span className="contrib__pct">
                {c.contributionPct === null ? '—' : `${c.contributionPct}%`}
              </span>
              <span className="contrib__count">{c.completed}/{c.assigned}</span>
            </div>
          ))}
        </div>
      )}

      {/* Both of these exist so a reader never has to wonder why the numbers
          look wrong — an unexplained set of empty bars, or percentages that
          don't reach 100, reads as a broken feature. */}
      {totalCompleted === 0 && contributors.length > 0 && (
        <p className="contrib__note">
          Nothing delivered yet — contribution can't be split until tasks are completed.
        </p>
      )}
      {unattributedCompleted > 0 && (
        <p className="contrib__note">
          {unattributedCompleted} completed task{unattributedCompleted === 1 ? '' : 's'} unassigned
          or done by someone no longer on the project, so these won't total 100%.
        </p>
      )}
    </div>
  );
}
