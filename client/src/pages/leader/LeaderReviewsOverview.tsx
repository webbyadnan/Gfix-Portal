import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderReviewsApi, type LeaderReviewOverviewItem } from '../../api/leaderReviews';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import '../phase6.css';

function scoreClass(s: number | null) {
  if (s === null) return 'review-card__score review-card__score--none';
  if (s >= 4) return 'review-card__score review-card__score--high';
  if (s >= 3) return 'review-card__score review-card__score--mid';
  return 'review-card__score review-card__score--low';
}

export default function LeaderReviewsOverview() {
  const navigate = useNavigate();

  const { data: members = [], isLoading, isError } = useQuery({
    queryKey: ['leader', 'reviews', 'overview'],
    queryFn: leaderReviewsApi.getOverview,
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Performance Reviews" />
        <main className="page-area">
          <div className="p6-page">
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>Performance Reviews</h1>
                <p>Track and write reviews for your department members.</p>
              </div>
            </div>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {isError   && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load reviews.</div>}

            {!isLoading && members.length === 0 && (
              <div className="p6-empty">
                <div className="p6-empty__icon"><Users size={36} /></div>
                <div className="p6-empty__title">No team members</div>
                <div className="p6-empty__sub">No team members found in your department.</div>
              </div>
            )}

            {members.length > 0 && (
              <div className="review-overview-grid">
                {members.map((m: LeaderReviewOverviewItem) => (
                  <div key={m.userId} className="review-member-card">
                    <GAvatar src={m.avatarUrl} name={m.name} size="xl" />
                    <div className="review-member-card__name">{m.name}</div>
                    <div className="review-member-card__dept">{m.lastPeriod ?? 'No review yet'}</div>
                    <span className={scoreClass(m.lastScore)}>
                      {m.lastScore !== null ? `${m.lastScore.toFixed(1)} / 5` : 'No score'}
                    </span>
                    <button
                      className="review-member-card__btn"
                      id={`btn-write-review-${m.userId}`}
                      onClick={() => navigate(`/leader/reviews/new?userId=${m.userId}`)}
                    >
                      Write Review
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
