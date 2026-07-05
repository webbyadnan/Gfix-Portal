import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderboardApi } from '../../api/leaderboard';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import '../phase6.css';

function RankBadge({ rank }: { rank: number }) {
  const cls = rank === 1 ? 'lb-rank-badge lb-rank-badge--1' : rank === 2 ? 'lb-rank-badge lb-rank-badge--2' : rank === 3 ? 'lb-rank-badge lb-rank-badge--3' : 'lb-rank-badge lb-rank-badge--n';
  return <span className={cls}>{rank}</span>;
}

export default function CeoLeaderboard() {
  const { user } = useAuth();
  const myId = user?.id ?? '';
  const [filterDept, setFilterDept] = useState('all');

  const { data: departments } = useQuery({ queryKey: ['ceo', 'departments'], queryFn: ceoDepartmentsApi.getDepartments });
  const { data, isLoading, error } = useQuery({
    queryKey: ['leaderboard', 'ceo', filterDept],
    queryFn: () => leaderboardApi.get(undefined, filterDept),
  });

  const top3 = (data?.top ?? []).slice(0, 3);
  const rest = (data?.top ?? []).slice(3);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Leaderboard" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>Leaderboard</h1>
                <p>Org-wide top performers ranking</p>
              </div>
              {/* Dept filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <DepartmentIcon name="" size={14} className="" />
                <select value={filterDept} onChange={e => setFilterDept(e.target.value)}
                  style={{ height: 32, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                  <option value="all">All Departments</option>
                  {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {error     && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load leaderboard.</div>}

            {data && data.top.length === 0 && (
              <div className="p6-empty"><div className="p6-empty__icon"><Trophy size={36} /></div><div className="p6-empty__title">No data</div><div className="p6-empty__sub">No leaderboard data for this filter.</div></div>
            )}

            {data && data.top.length > 0 && (
              <>
                {top3.length === 3 && (
                  <div className="lb-podium">
                    <div className="lb-podium__col lb-podium__col--2nd">
                      <GAvatar src={top3[1].avatarUrl} name={top3[1].name} size="lg" />
                      <div className="lb-podium__name">{top3[1].name}</div>
                      <div className="lb-podium__pts">+{top3[1].points}p</div>
                    </div>
                    <div className="lb-podium__col lb-podium__col--1st">
                      <span className="lb-podium__crown">👑</span>
                      <GAvatar src={top3[0].avatarUrl} name={top3[0].name} size="xl" />
                      <div className="lb-podium__name">{top3[0].name}</div>
                      <div className="lb-podium__pts">+{top3[0].points}p</div>
                    </div>
                    <div className="lb-podium__col lb-podium__col--3rd">
                      <GAvatar src={top3[2].avatarUrl} name={top3[2].name} size="md" />
                      <div className="lb-podium__name">{top3[2].name}</div>
                      <div className="lb-podium__pts">+{top3[2].points}p</div>
                    </div>
                  </div>
                )}
                {rest.length > 0 && (
                  <div className="p6-table-wrap">
                    {rest.map(e => (
                      <div key={e.userId} className={`lb-row${e.userId === myId ? ' lb-row--you' : ''}`} id={`lb-row-${e.userId}`}>
                        <div className="lb-row__rank"><RankBadge rank={e.rank} /></div>
                        <GAvatar src={e.avatarUrl} name={e.name} size="sm" />
                        <div className="lb-row__name">{e.name}</div>
                        {e.department && <span className="lb-row__dept">{e.department}</span>}
                        <div className="lb-row__pts">+{e.points}p</div>
                      </div>
                    ))}
                  </div>
                )}
                {!data.currentUser.inTop20 && (
                  <div className="lb-you-section">
                    <div className="lb-you-section__label">Your Position</div>
                    <div className="lb-row lb-row--you" id="lb-row-current">
                      <div className="lb-row__rank"><RankBadge rank={data.currentUser.rank} /></div>
                      <GAvatar src={data.currentUser.avatarUrl} name={data.currentUser.name} size="sm" />
                      <div className="lb-row__name">{data.currentUser.name}</div>
                      {data.currentUser.department && <span className="lb-row__dept">{data.currentUser.department}</span>}
                      <div className="lb-row__pts">+{data.currentUser.points}p</div>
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
