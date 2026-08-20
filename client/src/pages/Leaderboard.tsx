import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy, Medal, Crown, Calendar } from 'lucide-react';
import { GAvatar } from '../components/ui/GAvatar';
import { leaderboardApi, type LeaderboardEntry } from '../api/leaderboard';
import { ceoDepartmentsApi } from '../api/ceoDepartments';
import { useAuth } from '../hooks/useAuth';
import PageShell from '../components/layout/PageShell';
import './leaderboard.css';

const MEDAL_COLORS = ['#F5C518', '#C0C4CC', '#CD7F32']; // gold, silver, bronze

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Format "2026-08" → "Aug 14 – Sep 13, 2026"
function formatMonthCycle(monthStr: string): string {
  if (monthStr === '2026-07') {
    return 'Portal Start – Aug 13, 2026';
  }
  const [year, mon] = monthStr.split('-').map(Number);
  const startMonth = MONTH_NAMES[mon - 1];
  const endMonIdx = mon % 12; // 0-indexed for next month
  const endMonth = MONTH_NAMES[endMonIdx];
  const endYear = mon === 12 ? year + 1 : year;
  return `${startMonth} 14 – ${endMonth} 13, ${endYear}`;
}

// Get the current cycle month key (YYYY-MM). If today < 14th, we're in last month's cycle.
function getCurrentCycleMonth(): string {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth(); // 0-indexed
  if (now.getDate() < 14) {
    m -= 1;
    if (m < 0) { m = 11; y -= 1; }
  }
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

function PodiumCard({ entry, place, isMe }: { entry?: LeaderboardEntry; place: 0 | 1 | 2; isMe: boolean }) {
  const heights = [128, 96, 78];
  const labels = ['1st', '2nd', '3rd'];
  return (
    <div className={`lb-podium__col lb-podium__col--${place}`}>
      {entry ? (
        <>
          <div className="lb-podium__avatar" style={{ borderColor: MEDAL_COLORS[place] }}>
            <GAvatar src={entry.avatarUrl} name={entry.name} size="lg" />
            {place === 0 && <Crown className="lb-podium__crown" size={22} />}
          </div>
          <div className="lb-podium__name" title={entry.name}>{entry.name}{isMe && ' (You)'}</div>
          <div className="lb-podium__pts">{entry.points.toLocaleString()} pts</div>
        </>
      ) : (
        <div className="lb-podium__empty">—</div>
      )}
      <div
        className="lb-podium__bar"
        style={{ height: heights[place], background: `linear-gradient(180deg, ${MEDAL_COLORS[place]}33, ${MEDAL_COLORS[place]}0d)`, borderColor: `${MEDAL_COLORS[place]}66` }}
      >
        <span className="lb-podium__place" style={{ color: MEDAL_COLORS[place] }}>{labels[place]}</span>
      </div>
    </div>
  );
}

export default function Leaderboard() {
  const { user } = useAuth();
  const isExec = user?.role === 'CEO' || user?.role === 'MD';
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>(getCurrentCycleMonth());

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
    enabled: isExec,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['leaderboard', deptFilter, monthFilter],
    queryFn: () => leaderboardApi.get(undefined, deptFilter, monthFilter),
    placeholderData: (prev) => prev,
  });

  const top = data?.top ?? [];
  const me = data?.currentUser;
  const podium = [top[0], top[1], top[2]];
  const rest = top.slice(3);
  const availableMonths = data?.availableMonths ?? [];

  // Build month options from available months (newest first for the dropdown)
  const monthOptions = useMemo(() => {
    const opts = availableMonths.map((m) => ({
      value: m,
      label: formatMonthCycle(m),
    }));
    return opts.reverse(); // newest first
  }, [availableMonths]);

  return (
    <PageShell title="Leaderboard">
      <div className="lb-page">

        <div className="lb-header">
          <div className="lb-header__title-block">
            <h1 className="lb-title"><Trophy size={22} className="lb-title__icon" /> Leaderboard</h1>
            <p className="lb-subtitle">Ranked by points earned from completed tasks</p>
          </div>
          <div className="lb-header__filters">
            {/* Month filter */}
            <div className="lb-filter-group">
              <Calendar size={14} className="lb-filter-icon" />
              <select className="lb-dept-select" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
                {monthOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
                <option value="all">All Time</option>
              </select>
            </div>

            {/* Department filter (exec only) */}
            {isExec && (
              <select className="lb-dept-select" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                <option value="all">All Departments</option>
                {departments?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            )}
          </div>
        </div>

        {/* Active period indicator */}
        {data?.dateRange && (
          <div className="lb-period-badge">
            <Calendar size={13} />
            <span>
              {data.dateRange.from
                ? `${new Date(data.dateRange.from).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${new Date(data.dateRange.to).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
                : `Portal Launch – ${new Date(data.dateRange.to).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`}
            </span>
          </div>
        )}

        {isLoading && !data ? (
          <div className="lb-loading">Loading rankings…</div>
        ) : top.length === 0 ? (
          <div className="lb-empty">
            <Trophy size={26} />
            <div className="lb-empty__title">No points yet</div>
            <div className="lb-empty__sub">
              {monthFilter !== 'all'
                ? 'No points earned during this period. Try a different month.'
                : 'Complete tasks with points to climb the board.'}
            </div>
          </div>
        ) : (
          <>
            {/* Podium — top 3 */}
            <div className="lb-podium">
              <PodiumCard entry={podium[1]} place={1} isMe={podium[1]?.userId === user?.id} />
              <PodiumCard entry={podium[0]} place={0} isMe={podium[0]?.userId === user?.id} />
              <PodiumCard entry={podium[2]} place={2} isMe={podium[2]?.userId === user?.id} />
            </div>

            {/* Full ranked list */}
            <div className="lb-list">
              {rest.map((e) => {
                const isMe = e.userId === user?.id;
                return (
                  <div key={e.userId} className={`lb-row${isMe ? ' lb-row--me' : ''}`}>
                    <span className="lb-row__rank">{e.rank}</span>
                    <GAvatar src={e.avatarUrl} name={e.name} size="sm" />
                    <div className="lb-row__info">
                      <span className="lb-row__name">{e.name}{isMe && ' (You)'}</span>
                      {e.department && <span className="lb-row__dept">{e.department}</span>}
                    </div>
                    <span className="lb-row__pts">{e.points.toLocaleString()} <small>pts</small></span>
                  </div>
                );
              })}
            </div>

            {/* Your position — shown when you're outside the top 20 */}
            {me && !me.inTop20 && (
              <div className="lb-you-card">
                <div className="lb-you-card__label"><Medal size={14} /> Your position</div>
                <div className="lb-row lb-row--me lb-row--flush">
                  <span className="lb-row__rank">{me.rank}</span>
                  <GAvatar src={me.avatarUrl} name={me.name} size="sm" />
                  <div className="lb-row__info">
                    <span className="lb-row__name">{me.name} (You)</span>
                    {me.department && <span className="lb-row__dept">{me.department}</span>}
                  </div>
                  <span className="lb-row__pts">{me.points.toLocaleString()} <small>pts</small></span>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
