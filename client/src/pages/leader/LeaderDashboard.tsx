import { useQuery } from '@tanstack/react-query';
import { Users, CheckSquare, Flame } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderApi, type TopPerformer } from '../../api/leader';
import { attendanceApi } from '../../api/attendance';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { AttendanceWidget } from '../../components/shared/AttendanceWidget';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import '../dashboard.css';

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({
  label, value, meta, icon: Icon, color, glowColor,
}: {
  label: string; value: string | number; meta?: string;
  icon: React.ElementType; color: string; glowColor: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-card__glow" style={{ background: glowColor }} />
      <div className="stat-card__header">
        <span className="stat-card__label">{label}</span>
        <div className="stat-card__icon" style={{ background: glowColor }}>
          <Icon size={16} color={color} />
        </div>
      </div>
      <div className="stat-card__value" style={{ color }}>{value}</div>
      {meta && <div className="stat-card__meta">{meta}</div>}
    </div>
  );
}

// ── Performer row ─────────────────────────────────────────────────────────────
function PerformerRow({ p }: { p: TopPerformer }) {
  const rankCls =
    p.rank === 1 ? 'performer-rank--1' :
    p.rank === 2 ? 'performer-rank--2' :
    p.rank === 3 ? 'performer-rank--3' : 'performer-rank--n';

  return (
    <div className="performer-row">
      <div className={`performer-rank ${rankCls}`}>{p.rank}</div>
      <GAvatar src={p.avatarUrl} name={p.name} size="sm" />
      <div className="performer-info">
        <div className="performer-name">{p.name}</div>
      </div>
      <div className="performer-pts">{p.points.toLocaleString()}<span style={{ fontSize: 10, fontWeight: 400, color: 'var(--text-tertiary)', marginLeft: 2 }}>pts</span></div>
    </div>
  );
}

// ── Attendance progress bar ───────────────────────────────────────────────────
function AttendanceBar({ pct }: { pct: number }) {
  const color = pct >= 80 ? 'var(--success)' : pct >= 50 ? 'var(--warning)' : 'var(--danger)';
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 30, fontWeight: 700, color, lineHeight: 1 }}>{pct}%</span>
      </div>
      <div className="dash-progress-bar">
        <div className="dash-progress-bar__fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function LeaderDashboard() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['leader', 'dashboard'],
    queryFn: leaderApi.getDashboard,
    staleTime: 60_000,
  });

  const { data: streakData, isLoading: streakLoading } = useQuery({
    queryKey: ['attendance', 'streak'],
    queryFn: attendanceApi.getMyStreak,
  });

  const pageTitle = data?.departmentName ? `${data.departmentName} Dashboard` : 'Dashboard';

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title={pageTitle} />
        <main className="page-area">
          <div className="dash">
            {/* Greeting */}
            <div className="dash-greeting">
              <h1 className="dash-greeting__title">{data?.departmentName ?? '—'}</h1>
              <p className="dash-greeting__sub">Department overview</p>
            </div>

            {/* Loading */}
            {isLoading && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
                <GSpinner size="lg" />
              </div>
            )}

            {isError && (
              <div style={{ padding: 20, background: 'var(--danger-muted)', color: 'var(--danger)', borderRadius: 'var(--radius-sm)', fontSize: 13 }}>
                Failed to load dashboard data.
              </div>
            )}

            {data && (
              <>
                {/* Stats row */}
                <div className="dash-stats">
                  <StatCard
                    label="Attendance Today"
                    value={`${data.attendanceToday}%`}
                    meta={`${data.checkedInCount} / ${data.totalMembers} members`}
                    icon={Users}
                    color={data.attendanceToday >= 80 ? 'var(--success)' : data.attendanceToday >= 50 ? 'var(--warning)' : 'var(--danger)'}
                    glowColor={data.attendanceToday >= 80 ? 'var(--success-muted)' : 'var(--warning-muted)'}
                  />
                  <StatCard
                    label="Active Tasks"
                    value={data.activeTasks}
                    meta="not yet completed"
                    icon={CheckSquare}
                    color="var(--accent)"
                    glowColor="var(--accent-muted)"
                  />
                  <StatCard
                    label="Attendance Streak"
                    value={streakLoading ? '—' : (streakData?.streak ?? 0)}
                    meta="consecutive days"
                    icon={Flame}
                    color="var(--accent)"
                    glowColor="var(--accent-muted)"
                  />
                </div>

                {/* Body */}
                <div className="dash-body">
                  {/* Left */}
                  <div className="dash-section">
                    {/* Attendance progress */}
                    <h2 className="dash-section__title">Attendance</h2>
                    <div className="dash-panel">
                      <div className="dash-panel__body">
                        <AttendanceBar pct={data.attendanceToday} />
                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 8 }}>
                          {data.checkedInCount} of {data.totalMembers} members checked in
                        </p>
                      </div>
                    </div>

                    {/* Top performers */}
                    <h2 className="dash-section__title" style={{ marginTop: 8 }}>Top Performers</h2>
                    <div className="dash-panel">
                      {data.topPerformers.length === 0 ? (
                        <GEmptyState title="No data yet" description="No performance points recorded yet." />
                      ) : (
                        <>
                          <div className="performer-list">
                            {data.topPerformers.map((p) => (
                              <PerformerRow key={p.userId} p={p} />
                            ))}
                          </div>

                          {/* Bar chart */}
                          <div style={{ height: 180, padding: '12px 16px 0' }}>
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={data.topPerformers} layout="vertical" margin={{ top: 0, right: 16, left: 16, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
                                <XAxis type="number" hide />
                                <YAxis
                                  dataKey="name"
                                  type="category"
                                  axisLine={false}
                                  tickLine={false}
                                  tick={{ fontSize: 11, fill: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}
                                  width={80}
                                />
                                <RechartsTooltip
                                  cursor={{ fill: 'rgba(255,138,61,0.06)' }}
                                  contentStyle={{
                                    background: 'var(--bg-surface-2)',
                                    borderColor: 'var(--border)',
                                    color: 'var(--text-primary)',
                                    borderRadius: 8,
                                    fontSize: 12,
                                  }}
                                />
                                <Bar dataKey="points" name="Points" fill="var(--accent)" radius={[0, 4, 4, 0]} barSize={14} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </>
                      )}
                    </div>

                    <ActivityFeed limit={5} />
                  </div>

                  {/* Right: attendance widget */}
                  <div className="dash-section">
                    <AttendanceWidget />
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
