import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderMemberDetailApi } from '../../api/leaderMemberDetail';
import { useOpenDm } from '../../hooks/useOpenDm';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import { GStatusBadge } from '../../components/ui/GStatusBadge';
import '../phase6.css';

function formatDue(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function LeaderMemberDetail() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const openDm = useOpenDm();

  const { data, isLoading, error } = useQuery({
    queryKey: ['leader', 'team', userId],
    queryFn: () => leaderMemberDetailApi.getMemberDetail(userId!),
    enabled: !!userId,
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Member Detail" />
        <main className="page-area">
          <div className="p6-page" style={{ alignItems: 'center' }}>

            {/* Back */}
            <div style={{ maxWidth: 640, width: '100%' }}>
              <button className="ann-detail__back" onClick={() => navigate(-1)}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                <ArrowLeft size={13} /> Back
              </button>
            </div>

            {isLoading && <GSpinner size="lg" />}
            {(error || (!isLoading && !data)) && (
              <div style={{ color: 'var(--danger)', fontSize: 13, background: 'rgba(255,92,92,.08)', border: '1px solid rgba(255,92,92,.25)', borderRadius: 8, padding: '12px 16px' }}>
                Member not found or access denied.
              </div>
            )}

            {data && (() => {
              const { user, stats, activeTasks, latestReview } = data;
              return (
                <div className="profile-card">
                  {/* Hero */}
                  <div className="profile-card__hero">
                    <GAvatar src={user.avatarUrl} name={user.name} size="xxl" />
                    <h2 className="profile-card__name">{user.name}</h2>
                    <div className="profile-card__email">{user.email}</div>
                    <div className="profile-card__badges">
                      <span className="people-card__badge people-card__badge--role">TEAM</span>
                      <span className={`people-card__badge ${user.status === 'ACTIVE' ? 'people-card__badge--dept' : 'people-card__badge--susp'}`}>
                        {user.status}
                      </span>
                    </div>
                    {/* DM button */}
                    <button
                      id={`btn-dm-${user.id}`}
                      className="tasks-btn tasks-btn--ghost"
                      style={{ width: 'auto', height: 32, display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}
                      onClick={() => openDm(user.id, user.name)}
                    >
                      <MessageSquare size={13} /> Message
                    </button>
                  </div>

                  <div className="profile-card__divider" />

                  {/* Stats */}
                  <div className="profile-card__stats">
                    <div className="profile-stat">
                      <span className="profile-stat__val">{stats.allTimePoints}</span>
                      <span className="profile-stat__label">All-time Points</span>
                    </div>
                    <div className="profile-stat">
                      <span className="profile-stat__val">{stats.attendanceMonthPercent}%</span>
                      <span className="profile-stat__label">Attendance (month)</span>
                    </div>
                    <div className="profile-stat">
                      <span className="profile-stat__val">{stats.activeTaskCount}</span>
                      <span className="profile-stat__label">Active Tasks</span>
                    </div>
                  </div>

                  {/* Active tasks */}
                  {activeTasks.length > 0 && (
                    <div className="profile-card__section">
                      <div className="profile-card__section-title">Active Tasks</div>
                      {activeTasks.map(t => (
                        <div key={t.id} className="mini-task-row">
                          <GStatusBadge status={t.status} />
                          <span className="mini-task-row__title">{t.title}</span>
                          <span className="mini-task-row__due">{formatDue(t.dueDate)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Latest review */}
                  <div className="profile-card__section">
                    <div className="profile-card__section-title">Latest Review</div>
                    {latestReview ? (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)' }}>{latestReview.period}</div>
                          {latestReview.reviewerName && (
                            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', marginTop: 2 }}>by {latestReview.reviewerName}</div>
                          )}
                        </div>
                        {latestReview.score !== null && (
                          <span className={latestReview.score >= 4 ? 'review-card__score review-card__score--high' : latestReview.score >= 3 ? 'review-card__score review-card__score--mid' : 'review-card__score review-card__score--low'}>
                            {latestReview.score.toFixed(1)} / 5
                          </span>
                        )}
                      </div>
                    ) : (
                      <p style={{ fontSize: 13, color: 'var(--text-tertiary)', fontStyle: 'italic', fontFamily: 'var(--font-sans)', margin: 0 }}>No reviews yet.</p>
                    )}
                    <button
                      id={`btn-write-review-${userId}`}
                      className="tasks-btn tasks-btn--primary"
                      style={{ width: '100%', marginTop: 12, height: 34 }}
                      onClick={() => navigate(`/leader/reviews/new?userId=${userId}`)}
                    >
                      Write Review
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </main>
      </div>
    </div>
  );
}
