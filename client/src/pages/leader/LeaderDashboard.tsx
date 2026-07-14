import { useQuery } from '@tanstack/react-query';
import { Users, CheckSquare } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderApi } from '../../api/leader';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { StatCardSkeleton, TaskRowSkeleton } from '../../components/ui/Skeleton';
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



// ── Page ──────────────────────────────────────────────────────────────────────
export default function LeaderDashboard() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['leader', 'dashboard'],
    queryFn: leaderApi.getDashboard,
    staleTime: 60_000,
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
              <>
                <StatCardSkeleton count={1} />
                <TaskRowSkeleton rows={3} />
              </>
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
                    label="Active Tasks"
                    value={data.activeTasks}
                    meta="not yet completed"
                    icon={CheckSquare}
                    color="var(--accent)"
                    glowColor="var(--accent-muted)"
                  />
                </div>

                <div className="dash-body">
                  <div className="dash-section">
                    <ActivityFeed limit={5} />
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
