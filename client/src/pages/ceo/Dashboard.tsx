import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare, FolderKanban, Users, Building2, Trophy, ArrowRight, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { ceoDashboardApi } from '../../api/ceoDashboard';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../../components/ui/GAvatar';
import { StatCardSkeleton, DeptCardSkeleton, ProjectCardSkeleton } from '../../components/ui/Skeleton';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import { LiveClock } from '../../components/shared/LiveClock';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer, Legend,
} from 'recharts';
import PageShell from '../../components/layout/PageShell';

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

// ── Components ───────────────────────────────────────────────────────────────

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

function TopPerformers({ items }: { items: { rank: number; userId: string; name: string; avatarUrl: string | null; points: number; departmentName?: string | null }[] }) {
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
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-medium text-[var(--text-primary)] truncate">{p.name}</div>
            {p.departmentName && <div className="text-[10px] text-[var(--text-tertiary)] truncate">{p.departmentName}</div>}
          </div>
          <span className="inline-flex items-center gap-1 text-[12px] font-mono text-[var(--accent)] font-bold bg-[var(--accent-muted)] px-2 py-1 rounded-full shrink-0">
            {p.points} <span className="opacity-80 text-[10px]">pts</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function CeoDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data, isLoading, error } = useQuery({
    queryKey: ['ceo', 'dashboard'],
    queryFn: ceoDashboardApi.getDashboard,
    refetchInterval: 30000,
  });

  const totalMembers = data?.departments.reduce((sum, d) => sum + d.memberCount, 0) ?? 0;

  return (
    <PageShell title="Dashboard" mainClassName="overflow-x-hidden">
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
          <div className="absolute -right-32 -bottom-32 w-96 h-96 bg-gradient-to-tl from-purple-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-[var(--text-tertiary)] uppercase tracking-widest">
              Overview
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight">
              Good {getTimeOfDay()}, <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--accent)] to-purple-400">{user?.name ?? 'CEO'}</span>
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1 font-medium">
              GFix Digital organisation overview — departments, projects and performance.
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
            <DeptCardSkeleton count={4} />
          </>
        )}

        {error && (
          <div className="p-5 rounded-2xl bg-[var(--danger-muted)] text-[var(--danger)] text-[13px]">
            Failed to load dashboard data.
          </div>
        )}

        {data && (
          <>
            {/* 2. Stat Cards (Bento) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <StatCard
                label="Active Tasks"
                value={data.activeTasks}
                meta="across all departments"
                icon={CheckSquare}
                color="#3b82f6"
                bgVariant="bg-blue-500"
                onClick={() => navigate('/ceo/tasks?status=IN_PROGRESS')}
              />
              <StatCard
                label="Active Projects"
                value={data.activeProjectsCount}
                meta="currently running"
                icon={FolderKanban}
                color="#eab308"
                bgVariant="bg-yellow-500"
              />
              <StatCard
                label="Departments"
                value={data.departments.length}
                meta="in the organisation"
                icon={Building2}
                color="#8b5cf6"
                bgVariant="bg-purple-500"
              />
              <StatCard
                label="Total Members"
                value={totalMembers}
                meta="across the organisation"
                icon={Users}
                color="#22c55e"
                bgVariant="bg-green-500"
              />
            </div>

            {/* 3. Departments */}
            <motion.div variants={itemVariants} className="flex flex-col gap-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Building2 size={18} className="text-purple-500" />
                  Departments
                </h2>
                <button
                  onClick={() => navigate('/ceo/departments')}
                  className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent)] uppercase tracking-wider transition-colors flex items-center gap-1"
                >
                  View All <ArrowRight size={12} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {data.departments.map((dept) => (
                  <Link
                    key={dept.departmentId}
                    to={`/ceo/departments/${dept.departmentId}`}
                    className="group relative overflow-hidden p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--accent)] hover:shadow-md cursor-pointer transition-all flex flex-col gap-3"
                  >
                    <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full blur-2xl opacity-10 group-hover:opacity-30 transition-opacity bg-purple-500" />
                    <div className="relative z-10 flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] group-hover:scale-110 transition-transform">
                        <DepartmentIcon name={dept.name} size={16} className="" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors truncate">{dept.name}</div>
                        <div className="text-[10px] text-[var(--text-tertiary)] truncate">Lead: {dept.leadName}</div>
                      </div>
                    </div>
                    <div className="relative z-10 grid grid-cols-2 gap-2 mt-1">
                      <div className="flex flex-col gap-0.5 p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                        <span className="text-lg font-black text-[var(--text-primary)]">{dept.memberCount}</span>
                        <span className="text-[10px] font-medium text-[var(--text-tertiary)] uppercase tracking-wider">Members</span>
                      </div>
                      <div className="flex flex-col gap-0.5 p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                        <span className="text-lg font-black text-[var(--accent)]">{dept.activeTaskCount}</span>
                        <span className="text-[10px] font-medium text-[var(--text-tertiary)] uppercase tracking-wider">Active Tasks</span>
                      </div>
                    </div>
                    <div className="relative z-10 text-[10px] font-bold text-[var(--text-tertiary)] group-hover:text-[var(--accent)] uppercase tracking-wider transition-colors flex items-center gap-1">
                      View Department <ArrowRight size={11} />
                    </div>
                  </Link>
                ))}
              </div>
            </motion.div>

            {/* 4. Analytics + Projects + Performers */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Analytics chart (2/3) */}
              <motion.div variants={itemVariants} className="lg:col-span-2 flex flex-col gap-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Sparkles size={18} className="text-[var(--accent)]" />
                    Department Analytics
                  </h2>
                </div>
                <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm p-4">
                  <div style={{ height: 280, padding: '8px 0' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.departments} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          yAxisId="left"
                          orientation="left"
                          tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <RechartsTooltip
                          contentStyle={{
                            background: 'var(--bg-surface-2)',
                            borderColor: 'var(--border)',
                            color: 'var(--text-primary)',
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                        />
                        <Legend wrapperStyle={{ paddingTop: 16, fontSize: 12, fontFamily: 'var(--font-sans)' }} />
                        <Bar yAxisId="left" dataKey="activeTaskCount" name="Active Tasks" fill="var(--accent)" radius={[4, 4, 0, 0]} barSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </motion.div>

              {/* Active Projects (1/3) */}
              <div className="flex flex-col gap-6">
                <motion.div variants={itemVariants} className="flex flex-col gap-4">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <FolderKanban size={18} className="text-yellow-500" />
                      Active Projects
                    </h2>
                    <button
                      onClick={() => navigate('/ceo/projects')}
                      className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-yellow-500 uppercase tracking-wider transition-colors flex items-center gap-1"
                    >
                      View All <ArrowRight size={12} />
                    </button>
                  </div>

                  <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm p-4 flex flex-col gap-3">
                    {data.activeProjects.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-[var(--border-bright)] rounded-xl bg-[var(--bg-surface-2)]/50">
                        <p className="text-[11px] text-[var(--text-tertiary)] italic">No active projects right now.</p>
                      </div>
                    ) : (
                      data.activeProjects.slice(0, 5).map((project) => (
                        <Link
                          key={project.id}
                          to={`/ceo/projects/${project.id}`}
                          className="group relative p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--accent)] hover:shadow-sm cursor-pointer transition-all overflow-hidden flex flex-col gap-2.5"
                        >
                          <div className="relative z-10 flex items-start justify-between gap-2">
                            <span className="text-[13px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors leading-tight line-clamp-2">
                              {project.title}
                            </span>
                            <span className="text-[11px] font-black text-[var(--text-tertiary)] group-hover:text-[var(--accent)] transition-colors shrink-0">
                              {Math.round(project.progress)}%
                            </span>
                          </div>
                          <div className="relative z-10 w-full h-1.5 bg-[var(--bg-surface-3)] rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(100, Math.max(0, project.progress))}%` }}
                              transition={{ duration: 1, ease: 'easeOut' }}
                              className="h-full bg-gradient-to-r from-[var(--accent)] to-purple-500 rounded-full"
                            />
                          </div>
                          {project.deadline && (
                            <div className="relative z-10 text-[10px] font-mono text-[var(--text-tertiary)]">
                              Due {new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                            </div>
                          )}
                        </Link>
                      ))
                    )}
                  </div>
                </motion.div>

                {/* Top Performers */}
                <motion.div variants={itemVariants} className="flex flex-col gap-4">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <Trophy size={18} className="text-yellow-500" />
                      Top Performers
                    </h2>
                    <button
                      onClick={() => navigate('/ceo/people')}
                      className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-yellow-500 uppercase tracking-wider transition-colors flex items-center gap-1"
                    >
                      View All <ArrowRight size={12} />
                    </button>
                  </div>
                  <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm px-3.5 py-1.5">
                    <TopPerformers items={data.topPerformers} />
                  </div>
                </motion.div>
              </div>
            </div>
          </>
        )}
      </motion.div>
    </PageShell>
  );
}
