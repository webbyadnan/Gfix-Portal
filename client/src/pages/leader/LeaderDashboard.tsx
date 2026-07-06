import { useQuery } from '@tanstack/react-query';
import { Users, CheckSquare, Flame } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderApi } from '../../api/leader';
import { attendanceApi } from '../../api/attendance';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { AttendanceWidget } from '../../components/shared/AttendanceWidget';
import { GSpinner } from '../../components/ui/GSpinner';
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
