import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { BarChart2 } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoReviewsApi, type CeoReviewData } from '../../api/ceoReviews';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import '../phase6.css';

function scoreClass(s: number) {
  if (s >= 4) return 'review-card__score review-card__score--high';
  if (s >= 3) return 'review-card__score review-card__score--mid';
  return 'review-card__score review-card__score--low';
}

export default function CeoReviews() {
  const navigate = useNavigate();
  const [filterDept, setFilterDept] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['ceo', 'reviews', filterDept, page],
    queryFn: () => ceoReviewsApi.getReviews({ departmentId: filterDept, page, pageSize }),
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Reviews Audit" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">
            {/* Header */}
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>Reviews Audit</h1>
                <p>Org-wide log of all individual performance reviews</p>
              </div>
              {/* Dept filter */}
              <select
                value={filterDept}
                onChange={e => { setFilterDept(e.target.value); setPage(1); }}
                style={{ height: 32, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}
              >
                <option value="all">All Departments</option>
                {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {error     && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load reviews.</div>}

            {!isLoading && data?.data.length === 0 && (
              <div className="p6-empty">
                <div className="p6-empty__icon"><BarChart2 size={36} /></div>
                <div className="p6-empty__title">No reviews found</div>
                <div className="p6-empty__sub">No reviews match the current filter.</div>
              </div>
            )}

            {data && data.data.length > 0 && (
              <div className="p6-table-wrap">
                <table className="p6-table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Department</th>
                      <th>Reviewer</th>
                      <th>Period</th>
                      <th>Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.map((r: CeoReviewData) => (
                      <tr
                        key={r.id}
                        id={`review-row-${r.id}`}
                        onClick={() => navigate(`/ceo/reviews/${r.id}`)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <GAvatar src={r.reviewee.avatarUrl} name={r.reviewee.name} size="xs" />
                            <span style={{ fontWeight: 500 }}>{r.reviewee.name}</span>
                          </div>
                        </td>
                        <td>
                          {r.reviewee.department ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 7px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              <DepartmentIcon name={r.reviewee.department.name} size={11} className="" />
                              {r.reviewee.department.name}
                            </span>
                          ) : <span style={{ color: 'var(--text-tertiary)', fontSize: 12, fontStyle: 'italic' }}>—</span>}
                        </td>
                        <td className="muted">{r.reviewer.name}</td>
                        <td style={{ fontWeight: 500 }}>{r.period}</td>
                        <td><span className={scoreClass(r.overallScore)}>{r.overallScore.toFixed(1)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {data.meta.totalPages > 1 && (
                  <div className="p6-pagination">
                    <span>Page <strong>{page}</strong> of <strong>{data.meta.totalPages}</strong></span>
                    <div className="p6-pagination__btns">
                      <button className="p6-pagination__btn" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</button>
                      <button className="p6-pagination__btn" disabled={page === data.meta.totalPages} onClick={() => setPage(p => p + 1)}>Next</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
