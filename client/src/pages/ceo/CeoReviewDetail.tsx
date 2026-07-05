import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoReviewsApi } from '../../api/ceoReviews';
import ReviewRatingBars from '../../components/reviews/ReviewRatingBars';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import '../phase6.css';

function scoreClass(s: number) {
  if (s >= 4) return 'review-card__score review-card__score--high';
  if (s >= 3) return 'review-card__score review-card__score--mid';
  return 'review-card__score review-card__score--low';
}

export default function CeoReviewDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: review, isLoading, error } = useQuery({
    queryKey: ['ceo', 'reviews', 'detail', id],
    queryFn: () => ceoReviewsApi.getReviewById(id!),
    enabled: !!id,
    retry: false,
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Review Detail" />
        <main className="page-area">
          <div className="p6-page" style={{ maxWidth: 800 }}>
            {/* Back link */}
            <button className="ann-detail__back" onClick={() => navigate('/ceo/reviews')} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
              <ArrowLeft size={13} /> Back to reviews
            </button>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 56 }}><GSpinner size="lg" /></div>}
            {error && (
              <div className="p6-empty">
                <div className="p6-empty__title" style={{ color: 'var(--danger)' }}>Review not found or failed to load.</div>
              </div>
            )}

            {review && (
              <div className="review-card" style={{ overflow: 'hidden' }}>
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <GAvatar src={review.reviewee.avatarUrl} name={review.reviewee.name} size="xl" />
                    <div>
                      <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)' }}>{review.reviewee.name}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                        {review.reviewee.department ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 7px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            <DepartmentIcon name={review.reviewee.department.name} size={11} className="" />
                            {review.reviewee.department.name}
                          </span>
                        ) : <span style={{ color: 'var(--text-tertiary)', fontSize: 12, fontStyle: 'italic' }}>No Department</span>}
                        <span style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>·</span>
                        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Reviewed by <strong style={{ color: 'var(--text-primary)' }}>{review.reviewer.name}</strong></span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)' }}>Period</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{review.period}</span>
                    <span style={{ marginTop: 4 }} className={scoreClass(review.overallScore)}>
                      {review.overallScore.toFixed(1)} / 5.0
                    </span>
                  </div>
                </div>

                {/* Ratings */}
                <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: 16, fontFamily: 'var(--font-sans)' }}>
                    Category Breakdown
                  </div>
                  <ReviewRatingBars ratings={review.ratings ?? undefined} />
                </div>

                {/* Comments */}
                <div style={{ padding: '20px 24px' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: 12, fontFamily: 'var(--font-sans)' }}>
                    Review Comments
                  </div>
                  {review.comments ? (
                    <div style={{ fontSize: 14, lineHeight: 1.72, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '16px 18px', whiteSpace: 'pre-wrap' }}>
                      {review.comments}
                    </div>
                  ) : (
                    <p style={{ fontSize: 13, color: 'var(--text-tertiary)', fontStyle: 'italic', fontFamily: 'var(--font-sans)' }}>No comments provided.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
