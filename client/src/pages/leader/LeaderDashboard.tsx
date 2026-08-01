import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Users, CheckSquare, AlertTriangle, ClipboardCheck, Trophy, ArrowRight, Circle, PlayCircle, Clock, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { leaderApi } from '../../api/leader';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { GAvatar } from '../../components/ui/GAvatar';
import { StatCardSkeleton, TaskRowSkeleton } from '../../components/ui/Skeleton';
import { LiveClock } from '../../components/shared/LiveClock';
import PageShell from '../../components/layout/PageShell';
import { useAuth } from '../../hooks/useAuth';

// ── Helpers ──────────────────────────────────────────────────────────────────

function getTimeOfDay(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

// ── Animation Variants ───────────────────────────────────────────────────────

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants: any = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 300, damping: 24 },
  },
};

// ── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  label, value, meta, icon: Icon, color, bgVariant, onClick,
}: {
  label: string; value: string | number; meta?: string;
  icon: React.ElementType; color: string; bgVariant: string; onClick?: () => void;
}) {
  return (
    <motion.div
      variants={itemVariants}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      className="relative overflow-hidden p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-bright)] shadow-sm hover:shadow-md transition-all group cursor-default flex flex-col gap-3"
    >
      <div className={`absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl opacity-20 group-hover:opacity-40 transition-opacity ${bgVariant}`} />

      <div className="flex items-start justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">{label}</span>
        <div className="p-2 rounded-xl bg-[var(--bg-surface-2)] shadow-inner border border-[var(--border-subtle)] group-hover:scale-110 transition-transform">
          <Icon size={18} style={{ color }} />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-3xl font-black text-[var(--text-primary)] tracking-tight">{value}</span>
        {meta && <span className="text-[11px] font-medium text-[var(--text-tertiary)]">{meta}</span>}
      </div>
    </motion.div>
  );
}

// ── Task-status breakdown row ────────────────────────────────────────────────

function BreakdownBar({ tasksByStatus }: { tasksByStatus: { todo: number; inProgress: number; pendingApproval: number; done: number } }) {
  const total = tasksByStatus.todo + tasksByStatus.inProgress + tasksByStatus.pendingApproval + tasksByStatus.done;
  if (total === 0) {
    return <div className="text-[12px] text-[var(--text-tertiary)] italic py-2.5">No tasks in this department yet.</div>;
  }
  const pct = (n: number) => `${(n / total) * 100}%`;

  const segments = [
    { key: 'todo',            count: tasksByStatus.todo,            color: 'var(--text-tertiary)',  Icon: Circle,        label: 'To Do' },
    { key: 'inProgress',      count: tasksByStatus.inProgress,      color: 'var(--accent)',         Icon: PlayCircle,    label: 'In Progress' },
    { key: 'pendingApproval', count: tasksByStatus.pendingApproval, color: 'var(--warning)',        Icon: Clock,         label: 'Pending' },
    { key: 'done',            count: tasksByStatus.done,            color: 'var(--success)',        Icon: CheckCircle2,  label: 'Done' },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex w-full h-2 rounded-full overflow-hidden bg-[var(--bg-surface-2)]">
        {segments.map((s) => s.count > 0 && (
          <div key={s.key} title={`${s.label}: ${s.count}`} style={{ width: pct(s.count), background: s.color, transition: 'width 300ms var(--ease-out)' }} />
        ))}
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        {segments.map(({ key, count, color, Icon, label }) => (
          <div key={key} className="flex items-center gap-2 text-[12px]">
            <Icon size={13} style={{ color, flexShrink: 0 }} />
            <span className="text-[var(--text-secondary)] flex-1">{label}</span>
            <span className="text-[var(--text-primary)] font-bold font-mono">{count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Top Performers list ──────────────────────────────────────────────────────

function TopPerformers({ items }: { items: { rank: number; userId: string; name: string; avatarUrl: string | null; points: number }[] }) {
  if (items.length === 0) {
    return <div className="text-[12px] text-[var(--text-tertiary)] italic py-3 px-2">No performance data yet.</div>;
  }
  const medal = (rank: number) => (rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`);
  return (
    <div className="flex flex-col">
      {items.map((p, i) => (
        <div
          key={p.userId}
          className={`flex items-center gap-2.5 py-2.5 px-1 ${i === items.length - 1 ? '' : 'border-b border-[var(--border-subtle)]'}`}
        >
          <span className="text-[15px] min-w-[26px] text-center">{medal(p.rank)}</span>
          <GAvatar size="sm" name={p.name} src={p.avatarUrl} />
          <span className="flex-1 min-w-0 text-[13px] font-medium text-[var(--text-primary)] truncate">{p.name}</span>
          <span className="inline-flex items-center gap-1 text-[12px] font-mono text-[var(--accent)] font-bold bg-[var(--accent-muted)] px-2 py-1 rounded-full shrink-0">
            {p.points} <span className="opacity-80 text-[10px]">pts</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function LeaderDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['leader', 'dashboard'],
    queryFn: leaderApi.getDashboard,
    staleTime: 60_000,
  });

  const pageTitle = data?.departmentName ? `${data.departmentName} Dashboard` : 'Dashboard';

  return (
    <PageShell title={pageTitle} mainClassName="overflow-x-hidden">
      <motion.div
        className="flex flex-col gap-6 w-full max-w-7xl mx-auto pb-8"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {/* 1. Hero Greeting */}
        <motion.div
          variants={itemVariants}
          className="relative overflow-hidden rounded-3xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
        >
          <div className="absolute -left-32 -top-32 w-96 h-96 bg-gradient-to-br from-[var(--accent)]/10 to-transparent rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -right-32 -bottom-32 w-96 h-96 bg-gradient-to-tl from-yellow-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[var(--accent)] bg-[var(--accent-muted)] px-2.5 py-1 rounded-full w-fit">
              <Trophy size={11} /> Leader Overview
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight">
              Good {getTimeOfDay()}, <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--accent)] to-yellow-400">{user?.name ?? 'Leader'}</span>
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1 font-medium">
              Here is what is happening in {data?.departmentName ?? 'your department'} today.
            </p>
          </div>

          <div className="relative z-10 shrink-0">
            <div className="px-5 py-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] shadow-inner flex flex-col items-center justify-center gap-1 backdrop-blur-sm">
              <div className="text-[var(--text-primary)] font-mono font-bold text-lg tracking-tight">
                <LiveClock />
              </div>
            </div>
          </div>
        </motion.div>

        {/* Loading / Error */}
        {isLoading && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <StatCardSkeleton count={4} />
            </div>
            <TaskRowSkeleton rows={3} />
          </>
        )}

        {isError && (
          <div className="p-5 rounded-2xl bg-[var(--danger-muted)] text-[var(--danger)] text-[13px]">
            Failed to load dashboard data.
          </div>
        )}

        {data && (
          <>
            {/* 2. Stat Cards (Bento) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <StatCard
                label="Team Members"
                value={data.totalMembers}
                meta={`${data.totalMembers} in ${data.departmentName}`}
                icon={Users}
                color="#3b82f6"
                bgVariant="bg-blue-500"
                onClick={() => navigate('/leader/team')}
              />
              <StatCard
                label="Active Tasks"
                value={data.activeTasks}
                meta="currently in progress"
                icon={CheckSquare}
                color="#8b5cf6"
                bgVariant="bg-purple-500"
                onClick={() => navigate('/leader/tasks?status=IN_PROGRESS')}
              />
              <StatCard
                label="Overdue"
                value={data.overdueTasks}
                meta={data.overdueTasks > 0 ? 'past due date' : 'all on track'}
                icon={AlertTriangle}
                color={data.overdueTasks > 0 ? '#ef4444' : '#22c55e'}
                bgVariant={data.overdueTasks > 0 ? 'bg-red-500' : 'bg-green-500'}
                onClick={() => navigate('/leader/tasks?status=OVERDUE')}
              />
              <StatCard
                label="Pending Approval"
                value={data.pendingApprovalTasks}
                meta={data.pendingApprovalTasks > 0 ? 'waiting on you' : 'nothing to review'}
                icon={ClipboardCheck}
                color="#f59e0b"
                bgVariant="bg-amber-500"
                onClick={() => navigate('/leader/tasks?status=PENDING_APPROVAL')}
              />
            </div>

            {/* 3. Task Breakdown */}
            <motion.div variants={itemVariants} className="flex flex-col gap-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <PlayCircle size={18} className="text-[var(--accent)]" />
                  Task Breakdown
                </h2>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm p-5">
                <BreakdownBar tasksByStatus={data.tasksByStatus} />
              </div>
            </motion.div>

            {/* 4. Performers + Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <motion.div variants={itemVariants} className="flex flex-col gap-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Trophy size={18} className="text-yellow-500" />
                    Top Performers
                  </h2>
                  <button
                    onClick={() => navigate('/leader/team')}
                    className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-yellow-500 uppercase tracking-wider transition-colors flex items-center gap-1"
                  >
                    View Team <ArrowRight size={12} />
                  </button>
                </div>
                <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm px-3.5 py-1.5">
                  <TopPerformers items={data.topPerformers} />
                </div>
              </motion.div>

              <motion.div variants={itemVariants} className="flex flex-col gap-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Clock size={18} className="text-blue-500" />
                    Recent Activity
                  </h2>
                </div>
                <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm p-4">
                  <ActivityFeed limit={6} />
                </div>
              </motion.div>
            </div>
          </>
        )}
      </motion.div>
    </PageShell>
  );
}
