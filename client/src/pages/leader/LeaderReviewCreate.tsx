import { useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderTeamApi } from '../../api/leaderTeam';
import { leaderReviewsApi } from '../../api/leaderReviews';
import { useToast } from '../../components/ui/Toast';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import { Slider } from '../../components/ui/slider';
import '../phase6.css';

function getCurrentQuarter() { const d = new Date(); return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`; }
function getLastFourQuarters() {
  const d = new Date(); let year = d.getFullYear(); let q = Math.floor(d.getMonth() / 3) + 1;
  return Array.from({ length: 4 }, () => { const s = `${year}-Q${q}`; q--; if (q === 0) { q = 4; year--; } return s; });
}

const RATINGS: { key: keyof typeof INIT; label: string }[] = [
  { key: 'communication', label: 'Communication' },
  { key: 'qualityOfWork', label: 'Quality of Work' },
  { key: 'ownership',     label: 'Ownership & Initiative' },
  { key: 'teamwork',      label: 'Teamwork' },
  { key: 'punctuality',   label: 'Punctuality' },
];
const INIT = { communication: 3, qualityOfWork: 3, ownership: 3, teamwork: 3, punctuality: 3 };

export default function LeaderReviewCreate() {
  const [searchParams] = useSearchParams();
  const userId = searchParams.get('userId');
  const navigate = useNavigate();
  const toast = useToast();

  const { data: members, isLoading: loadingMembers } = useQuery({
    queryKey: ['leader', 'team', 'members'],
    queryFn: leaderTeamApi.getMembers,
  });

  const member = members?.find(m => m.id === userId);

  const [period, setPeriod]   = useState(getCurrentQuarter());
  const [ratings, setRatings] = useState(INIT);
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [periodErr, setPeriodErr] = useState<string | null>(null);

  const avg = useMemo(() => (Object.values(ratings).reduce((a, b) => a + b, 0) / 5).toFixed(1), [ratings]);
  const quarters = getLastFourQuarters();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setSubmitting(true); setError(null); setPeriodErr(null);
    try {
      await leaderReviewsApi.create({ revieweeId: userId, period, ratings, comments });
      toast.success(`Review for ${member?.name} published!`);
      navigate('/leader/reviews');
    } catch (err: unknown) {
      const msg = (err as any).response?.data?.message ?? 'Failed to submit review.';
      if ((err as any).response?.status === 409) setPeriodErr(msg); else setError(msg);
      toast.error(msg); setSubmitting(false);
    }
  };

  if (loadingMembers) return (
    <div className="app-shell"><Sidebar /><div className="main-content"><Topbar title="Write Review" /><main className="page-area"><div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}><GSpinner size="lg" /></div></main></div></div>
  );

  if (!member || member.status === 'INVITED') return (
    <div className="app-shell"><Sidebar /><div className="main-content"><Topbar title="Write Review" /><main className="page-area">
      <div style={{ padding: '12px 16px', background: 'rgba(255,92,92,0.1)', border: '1px solid rgba(255,92,92,0.3)', borderRadius: 8, color: 'var(--danger)', fontSize: 13 }}>
        User not found or access denied.
      </div>
    </main></div></div>
  );

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Write Review" />
        <main className="page-area">
          <div className="p6-page" style={{ maxWidth: 720 }}>
            <div className="p6-header">
              <div className="p6-header__left">
                <button className="ann-detail__back" onClick={() => navigate('/leader/reviews')} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                  <ArrowLeft size={13} /> Back to reviews
                </button>
                <h1 style={{ marginTop: 8 }}>Write Performance Review</h1>
                <p>Submit a final evaluation for a team member.</p>
              </div>
            </div>

            <div className="p6-create-form">
              {/* Subject identity */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
                <GAvatar src={member.avatarUrl} name={member.name} size="xl" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 16, color: 'var(--text-primary)' }}>{member.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{member.email}</div>
                </div>
              </div>

              {error && <div className="p6-create-form__error">{error}</div>}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {/* Period */}
                <label>
                  Review Period
                  <select value={period} onChange={e => { setPeriod(e.target.value); setPeriodErr(null); }}
                    style={{ borderColor: periodErr ? 'var(--danger)' : undefined }}>
                    {quarters.map(q => <option key={q} value={q}>{q}</option>)}
                  </select>
                  {periodErr && <span className="p6-create-form__error">{periodErr}</span>}
                </label>

                {/* Rating sliders */}
                <div style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Ratings</div>
                  {RATINGS.map(({ key, label }) => (
                    <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>{label}</span>
                        <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--accent)', fontWeight: 600 }}>{ratings[key]} / 5</span>
                      </div>
                      <Slider min={1} max={5} step={1} value={[ratings[key]]} onValueChange={(val) => { const v = Array.isArray(val) ? val[0] : val; setRatings(prev => ({ ...prev, [key]: v })); }} className="w-full" />
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)' }}>
                        <span>1 – Needs Improvement</span><span>5 – Excellent</span>
                      </div>
                    </div>
                  ))}
                  <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Overall Score</span>
                    <span style={{ fontSize: 24, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>{avg}<span style={{ fontSize: 14, color: 'var(--text-tertiary)', fontWeight: 400 }}> / 5.0</span></span>
                  </div>
                </div>

                {/* Comments */}
                <label>
                  Comments (Optional)
                  <textarea rows={4} value={comments} onChange={e => setComments(e.target.value)} placeholder="Highlights, areas for improvement..." />
                </label>

                <div className="p6-create-form__footer">
                  <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => navigate('/leader/reviews')}>Cancel</button>
                  <button type="submit" disabled={submitting} className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }}>
                    {submitting ? 'Submitting…' : 'Submit Review'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
