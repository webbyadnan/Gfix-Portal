import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Users, CheckSquare, AlertTriangle, ClipboardCheck, Trophy, ArrowRight, Circle, PlayCircle, Clock, CheckCircle2 } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderApi } from '../../api/leader';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { GAvatar } from '../../components/ui/GAvatar';
import { StatCardSkeleton, TaskRowSkeleton } from '../../components/ui/Skeleton';
import '../dashboard.css';

// ── Stat card ──────────────────────────────────────────────────────────────
interface StatProps {
  label: string;
  value: string | number;
  meta?: string;
  icon: React.ElementType;
  color: string;
  glow: string;
  onClick?: () => void;
}
function StatCard({ label, value, meta, icon: Icon, color, glow, onClick }: StatProps) {
  return (
    <button
      type="button"
      className="stat-card"
      onClick={onClick}
      style={{
        cursor: onClick ? 'pointer' : 'default',
        textAlign: 'left',
        border: '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}
    >
      <div className="stat-card__glow" style={{ background: glow }} />
      <div className="stat-card__header">
        <span className="stat-card__label">{label}</span>
        <div className="stat-card__icon" style={{ background: glow }}>
          <Icon size={16} color={color} />
        </div>
      </div>
      <div className="stat-card__value" style={{ color }}>{value}</div>
      {meta && <div className="stat-card__meta">{meta}</div>}
    </button>
  );
}

// ── Task-status breakdown row ──────────────────────────────────────────────
function BreakdownBar({ tasksByStatus }: { tasksByStatus: { todo: number; inProgress: number; pendingApproval: number; done: number } }) {
  const total = tasksByStatus.todo + tasksByStatus.inProgress + tasksByStatus.pendingApproval + tasksByStatus.done;
  if (total === 0) {
    return (
      <div style={{ fontSize: 12, color: 'var(--text-tertiary)', fontStyle: 'italic', padding: '10px 0' }}>
        No tasks in this department yet.
      </div>
    );
  }
  const pct = (n: number) => `${(n / total) * 100}%`;

  const segments = [
    { key: 'todo',            count: tasksByStatus.todo,            color: 'var(--text-tertiary)',  Icon: Circle,        label: 'To Do' },
    { key: 'inProgress',      count: tasksByStatus.inProgress,      color: 'var(--accent)',         Icon: PlayCircle,    label: 'In Progress' },
    { key: 'pendingApproval', count: tasksByStatus.pendingApproval, color: 'var(--warning)',        Icon: Clock,         label: 'Pending' },
    { key: 'done',            count: tasksByStatus.done,            color: 'var(--success)',        Icon: CheckCircle2,  label: 'Done' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Stacked progress bar */}
      <div style={{ display: 'flex', width: '100%', height: 8, borderRadius: 999, overflow: 'hidden', background: 'var(--bg-surface-2)' }}>
        {segments.map((s) => s.count > 0 && (
          <div key={s.key} title={`${s.label}: ${s.count}`} style={{ width: pct(s.count), background: s.color, transition: 'width 300ms var(--ease-out)' }} />
        ))}
      </div>
      {/* Legend */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
        {segments.map(({ key, count, color, Icon, label }) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <Icon size={13} style={{ color, flexShrink: 0 }} />
            <span style={{ color: 'var(--text-secondary)', flex: 1 }}>{label}</span>
            <span style={{ color: 'var(--text-primary)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Top Performers list ────────────────────────────────────────────────────
function TopPerformers({ items }: { items: { rank: number; userId: string; name: string; avatarUrl: string | null; points: number }[] }) {
  if (items.length === 0) {
    return <div style={{ fontSize: 12, color: 'var(--text-tertiary)', fontStyle: 'italic', padding: '16px 8px' }}>No performance data yet.</div>;
  }
  const medal = (rank: number) => (rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`);
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {items.map((p, i) => (
        <div
          key={p.userId}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 4px',
            borderBottom: i === items.length - 1 ? 'none' : '1px solid var(--border-subtle)',
          }}
        >
          <span style={{ fontSize: 15, minWidth: 26, textAlign: 'center' }}>
            {medal(p.rank)}
          </span>
          <GAvatar size="sm" name={p.name} src={p.avatarUrl} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--accent)', fontWeight: 700, background: 'var(--accent-muted)', padding: '3px 8px', borderRadius: 999, flexShrink: 0 }}>
            {p.points} <span style={{ opacity: 0.8, fontSize: 10 }}>pts</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function LeaderDashboard() {
  const navigate = useNavigate();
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
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent)', background: 'var(--accent-muted)', padding: '4px 10px', borderRadius: 999, marginBottom: 10 }}>
                  <Trophy size={11} /> Leader Overview
                </div>
                <h1 className="dash-greeting__title">{data?.departmentName ?? 'Dashboard'}</h1>
                <p className="dash-greeting__sub" style={{ marginTop: 2 }}>A quick snapshot of your department's activity.</p>
              </div>
            </div>

            {isLoading && (
              <>
                <StatCardSkeleton count={4} />
                <TaskRowSkeleton rows={3} />
              </>
            )}

            {isError && (
              <div style={{ padding: 20, background: 'var(--danger-muted)', color: 'var(--danger)', borderRadius: 'var(--radius-md)', fontSize: 13 }}>
                Failed to load dashboard data.
              </div>
            )}

            {data && (
              <>
                {/* Stats row — 4 real stats now */}
                <div className="dash-stats">
                  <StatCard
                    label="Team Members"
                    value={data.totalMembers}
                    meta={`${data.totalMembers} in ${data.departmentName}`}
                    icon={Users}
                    color="var(--accent)"
                    glow="var(--accent-muted)"
                    onClick={() => navigate('/leader/team')}
                  />
                  <StatCard
                    label="Active Tasks"
                    value={data.activeTasks}
                    meta="currently in progress"
                    icon={CheckSquare}
                    color="var(--text-primary)"
                    glow="rgba(136,146,170,0.14)"
                    onClick={() => navigate('/leader/tasks?status=IN_PROGRESS')}
                  />
                  <StatCard
                    label="Overdue"
                    value={data.overdueTasks}
                    meta={data.overdueTasks > 0 ? 'past due date' : 'all on track'}
                    icon={AlertTriangle}
                    color={data.overdueTasks > 0 ? 'var(--danger)' : 'var(--success)'}
                    glow={data.overdueTasks > 0 ? 'var(--danger-muted)' : 'var(--success-muted)'}
                    onClick={() => navigate('/leader/tasks?status=OVERDUE')}
                  />
                  <StatCard
                    label="Pending Approval"
                    value={data.pendingApprovalTasks}
                    meta={data.pendingApprovalTasks > 0 ? 'waiting on you' : 'nothing to review'}
                    icon={ClipboardCheck}
                    color={data.pendingApprovalTasks > 0 ? 'var(--warning)' : 'var(--text-secondary)'}
                    glow={data.pendingApprovalTasks > 0 ? 'var(--warning-muted)' : 'rgba(136,146,170,0.10)'}
                    onClick={() => navigate('/leader/tasks?status=PENDING_APPROVAL')}
                  />
                </div>

                {/* Task breakdown */}
                <div className="dash-section" style={{ marginTop: 8 }}>
                  <h2 className="dash-section__title">Task Breakdown</h2>
                  <div className="dash-panel" style={{ padding: 18 }}>
                    <BreakdownBar tasksByStatus={data.tasksByStatus} />
                  </div>
                </div>

                {/* Two-column: Top Performers + Activity */}
                <div className="dash-body">
                  <div className="dash-section" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <h2 className="dash-section__title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Trophy size={15} color="var(--warning)" /> Top Performers
                      </h2>
                      <button
                        type="button"
                        onClick={() => navigate('/leader/team')}
                        style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--accent)', fontWeight: 600, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      >
                        View team <ArrowRight size={12} />
                      </button>
                    </div>
                    <div className="dash-panel" style={{ padding: '4px 14px' }}>
                      <TopPerformers items={data.topPerformers} />
                    </div>
                  </div>

                  <div className="dash-section" style={{ margin: 0, minWidth: 0 }}>
                    <ActivityFeed limit={6} />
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
