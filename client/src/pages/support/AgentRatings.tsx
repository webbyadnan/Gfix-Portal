import { Star } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { useMyAgentRatings } from '../../hooks/useSupport';
import { timeAgo } from '../../components/SupportWidget/supportFormat';
import { categoryLabel } from '../../api/support';

function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          size={size}
          style={{ color: s <= n ? 'var(--warning)' : 'var(--text-tertiary)' }}
          fill={s <= n ? 'currentColor' : 'none'}
        />
      ))}
    </span>
  );
}

/** The signed-in agent's own support record: average, spread, and every note. */
export default function AgentRatings() {
  const { data, isLoading } = useMyAgentRatings(true);

  if (isLoading) return <div className="sw-empty">Loading your ratings…</div>;
  if (!data) return null;

  if (data.totalRatings === 0) {
    return (
      <div className="sw-empty">
        No ratings yet. They appear here once users rate the chats you have handled.
      </div>
    );
  }

  const max = Math.max(...data.breakdown.map((b) => b.count), 1);

  return (
    <div className="sd-ratings">
      <div className="sd-rating-top">
        <div>
          <div className="sd-avg">{data.averageStars?.toFixed(2) ?? '—'}</div>
          <div className="sd-stat-label">Average</div>
        </div>
        <div>
          <div className="sd-avg">{data.totalRatings}</div>
          <div className="sd-stat-label">Ratings</div>
        </div>
        <div>
          <div className="sd-avg">{data.ticketsHandled}</div>
          <div className="sd-stat-label">Tickets closed</div>
        </div>

        {/* The spread matters: a 4.5 from 2★+5★ is a different story from
            straight 4s and 5s. */}
        <div className="sd-bars">
          {[...data.breakdown].reverse().map((b) => (
            <div className="sd-bar-row" key={b.stars}>
              <span style={{ width: 12 }}>{b.stars}</span>
              <Star size={11} style={{ color: 'var(--warning)' }} fill="currentColor" />
              <span className="sd-bar-track">
                <span className="sd-bar-fill" style={{ width: `${(b.count / max) * 100}%` }} />
              </span>
              <span style={{ width: 20, textAlign: 'right' }}>{b.count}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        {data.ratings.map((r) => (
          <div className="sd-rating-item" key={r.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              <GAvatar size="xs" name={r.user.name} src={r.user.avatarUrl} />
              <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', fontWeight: 500 }}>
                {r.user.name}
              </span>
              <Stars n={r.stars} />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                {timeAgo(r.createdAt)}
              </span>
            </div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
              <span className="sw-ticketno">{r.ticket.ticketNumber}</span> · {r.ticket.subject} ·{' '}
              {categoryLabel(r.ticket.category)}
            </div>
            {r.note && (
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>“{r.note}”</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
