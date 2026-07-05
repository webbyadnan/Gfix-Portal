import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart2, ChevronDown, ChevronUp } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { reviewsApi, type Review } from '../../api/reviews';
import { GSpinner } from '../../components/ui/GSpinner';
import ReviewRatingBars from '../../components/reviews/ReviewRatingBars';
import '../phase6.css';

function scoreClass(score: number | null) {
  if (score === null) return 'review-card__score--none';
  if (score >= 4) return 'review-card__score--high';
  if (score >= 3) return 'review-card__score--mid';
  return 'review-card__score--low';
}

function ReviewCard({ review }: { review: Review }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="review-card">
      <div className="review-card__head" onClick={() => setOpen(o => !o)} style={{ cursor: 'pointer' }}>
        <div>
          <div className="review-card__period">{review.period}</div>
          <div className="review-card__reviewer">Reviewed by {review.reviewer.name}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className={`review-card__score ${scoreClass(review.score)}`}>
            {review.score !== null ? `${review.score.toFixed(1)} / 5.0` : 'No score'}
          </span>
          <span style={{ color: 'var(--text-tertiary)' }}>
            {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </div>
      </div>
      {open && (
        <div className="review-card__body">
          <ReviewRatingBars ratings={review.ratings ?? undefined} />
          {review.comments && (
            <div className="review-card__comments">{review.comments}</div>
          )}
          {!review.comments && (
            <p style={{ fontSize: 13, color: 'var(--text-tertiary)', fontStyle: 'italic', fontFamily: 'var(--font-sans)', marginTop: 12 }}>
              No comments provided.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function Reviews() {
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data, isLoading, isError } = useQuery({
    queryKey: ['reviews', 'list', page],
    queryFn: () => reviewsApi.getMyList(page, pageSize),
    staleTime: 5 * 60_000,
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
                <p>Your past evaluation records</p>
              </div>
            </div>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {isError   && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load reviews.</div>}

            {data?.data.length === 0 && !isLoading && (
              <div className="p6-empty">
                <div className="p6-empty__icon"><BarChart2 size={36} /></div>
                <div className="p6-empty__title">No reviews yet</div>
                <div className="p6-empty__sub">Your leader will add a review after your first review cycle.</div>
              </div>
            )}

            {data && data.data.length > 0 && (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {data.data.map(rev => <ReviewCard key={rev.id} review={rev} />)}
                </div>

                {data.meta.totalPages > 1 && (
                  <div className="p6-pagination">
                    <span>Page <strong>{page}</strong> of <strong>{data.meta.totalPages}</strong></span>
                    <div className="p6-pagination__btns">
                      <button className="p6-pagination__btn" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</button>
                      <button className="p6-pagination__btn" disabled={page === data.meta.totalPages} onClick={() => setPage(p => p + 1)}>Next</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
