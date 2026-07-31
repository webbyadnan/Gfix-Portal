import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare, Trophy, Clock, ArrowRight, Sparkles, Users, Calendar, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import PageShell from '../../components/layout/PageShell';
import { useAuth } from '../../hooks/useAuth';
import { tasksApi } from '../../api/tasks';
import { teamProjectsApi } from '../../api/teamProjects';
import { pointsApi } from '../../api/points';
import { departmentsApi } from '../../api/departments';
import type { Task } from '../../types';
import { isTaskOverdue } from '../../lib/overdue';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { LiveClock } from '../../components/shared/LiveClock';

// ── Helpers ──────────────────────────────────────────────────────────────────

function getTimeOfDay(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

function formatDueDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.floor((d.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  if (diff === 0) return 'Due today';
  return `In ${diff}d`;
}

function isOverdue(task: Task): boolean {
  return isTaskOverdue(task.dueDate, task.status);
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'IN_PROGRESS': return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
    case 'PENDING_APPROVAL': return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
    case 'DONE': return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
    case 'OVERDUE': return 'text-red-400 bg-red-500/10 border-red-500/30';
    default: return 'text-slate-400 bg-slate-500/10 border-slate-500/30';
  }
}

// ── Animation Variants ───────────────────────────────────────────────────────

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    }
  }
};

const itemVariants: any = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 300, damping: 24 }
  }
};

// ── Components ───────────────────────────────────────────────────────────────

function StatCard({ 
  label, value, meta, icon: Icon, color, bgVariant 
}: { 
  label: string; value: string | number; meta?: string; icon: any; color: string; bgVariant: string 
}) {
  return (
    <motion.div 
      variants={itemVariants}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      className="relative overflow-hidden p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-bright)] shadow-sm hover:shadow-md transition-all group cursor-default flex flex-col gap-3"
    >
      <div className={`absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl opacity-20 group-hover:opacity-40 transition-opacity ${bgVariant}`} />
      
      <div className="flex items-start justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">{label}</span>
        <div className={`p-2 rounded-xl bg-[var(--bg-surface-2)] shadow-inner border border-[var(--border-subtle)] group-hover:scale-110 transition-transform`}>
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

function TaskRow({ task, onClick }: { task: Task; onClick: () => void }) {
  const overdue = isOverdue(task);
  
  const getPriorityColor = (p: number) => {
    switch (p) {
      case 4:
      case 3: return 'text-red-400 bg-red-500/10 border-red-500/30';
      case 2: return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
      default: return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
    }
  };

  const getPriorityText = (p: number) => {
    switch (p) {
      case 4: return 'URGENT';
      case 3: return 'HIGH';
      case 2: return 'MEDIUM';
      default: return 'LOW';
    }
  };

  return (
    <motion.div
      variants={itemVariants}
      onClick={onClick}
      className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
        overdue 
          ? 'bg-red-500/5 border-red-500/20 hover:border-red-500/40 hover:bg-red-500/10' 
          : 'bg-[var(--bg-surface-2)] border-[var(--border)] hover:border-[var(--accent)] hover:shadow-sm'
      }`}
    >
      <div className="flex items-start sm:items-center gap-3">
        <div className={`mt-0.5 sm:mt-0 p-1.5 rounded-md shrink-0 ${overdue ? 'bg-red-500/20 text-red-500' : 'bg-[var(--bg-surface-3)] text-[var(--text-secondary)] group-hover:text-[var(--accent)] group-hover:bg-[var(--accent)]/10 transition-colors'}`}>
          {overdue ? <AlertCircle size={16} /> : <CheckSquare size={16} />}
        </div>
        <div className="flex flex-col">
          <span className={`text-sm font-semibold line-clamp-1 ${overdue ? 'text-red-400' : 'text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors'}`}>
            {task.title}
          </span>
          <div className="flex items-center gap-2 mt-1">
            {task.priority !== undefined && task.priority !== null && (
              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border ${getPriorityColor(task.priority)}`}>
                {getPriorityText(task.priority)}
              </span>
            )}
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-medium border ${getStatusColor(overdue ? 'OVERDUE' : task.status)}`}>
              {task.status.replace('_', ' ')}
            </span>
          </div>
        </div>
      </div>
      
      <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
        <span className={`flex items-center gap-1.5 text-[11px] font-mono font-medium px-2 py-1 rounded-md ${overdue ? 'text-red-400 bg-red-500/10' : 'text-[var(--text-tertiary)] bg-[var(--bg-surface)]'}`}>
          <Clock size={12} />
          {formatDueDate(task.dueDate)}
        </span>
      </div>
    </motion.div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function TeamDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: tasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['tasks', 'my-today'],
    queryFn: tasksApi.getMyTasksDueToday,
  });

  const { data: projects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['team', 'projects', 'active'],
    queryFn: () => teamProjectsApi.getProjects('ACTIVE'),
  });

  const { data: pointsSummary } = useQuery({
    queryKey: ['points', 'me', 'summary'],
    queryFn: pointsApi.getMySummary,
    staleTime: 5 * 60_000,
  });

  const { data: deptInfo } = useQuery({
    queryKey: ['departments', 'my'],
    queryFn: departmentsApi.getMyDepartment,
  });

  const topProjects = projects.slice(0, 4);
  const overdueCount = tasks.filter(isOverdue).length;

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
              {/* Decorative Background Elements */}
              <div className="absolute -left-32 -top-32 w-96 h-96 bg-gradient-to-br from-[var(--accent)]/10 to-transparent rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -right-32 -bottom-32 w-96 h-96 bg-gradient-to-tl from-purple-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
              
              <div className="relative z-10 flex flex-col gap-1.5">
                <span className="text-[13px] font-bold text-[var(--text-tertiary)] uppercase tracking-widest">
                  Overview
                </span>
                <h1 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight">
                  Good {getTimeOfDay()}, <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--accent)] to-purple-400">{user?.name?.split(' ')[0]}</span>
                </h1>
                <p className="text-sm text-[var(--text-secondary)] mt-1 font-medium">
                  Here is what is happening with your projects and tasks today.
                </p>
              </div>

              <div className="relative z-10 shrink-0">
                <div className="px-5 py-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] shadow-inner flex flex-col items-center justify-center gap-1 backdrop-blur-sm">
                  <div className="text-[var(--text-primary)] font-mono font-bold text-lg tracking-tight">
                    <LiveClock />
                  </div>
                  <span className="text-[10px] text-[var(--text-tertiary)] uppercase font-semibold tracking-wider">
                    {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </span>
                </div>
              </div>
            </motion.div>

            {/* 2. Stat Cards Grid (Bento style) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <StatCard
                label="Due Today"
                value={tasksLoading ? '—' : tasks.length}
                meta={overdueCount > 0 ? `${overdueCount} overdue tasks` : 'All tasks on track'}
                icon={CheckSquare}
                color={overdueCount > 0 ? '#ef4444' : '#22c55e'}
                bgVariant={overdueCount > 0 ? 'bg-red-500' : 'bg-green-500'}
              />
              <StatCard
                label="Weekly Points"
                value={pointsSummary?.weeklyPoints ?? '—'}
                meta={pointsSummary && pointsSummary.tasksCompleted > 0 ? `From ${pointsSummary.tasksCompleted} completed tasks` : 'Keep it up!'}
                icon={Sparkles}
                color="#8b5cf6"
                bgVariant="bg-purple-500"
              />
              <StatCard
                label="Active Projects"
                value={projectsLoading ? '—' : projects.length}
                meta={projects.length === 0 ? 'No active assignments' : 'Currently contributing to'}
                icon={Trophy}
                color="#eab308"
                bgVariant="bg-yellow-500"
              />
              <StatCard
                label="Department"
                value={deptInfo?.memberCount ?? '—'}
                meta={deptInfo?.departmentName ?? 'Your team'}
                icon={Users}
                color="#3b82f6"
                bgVariant="bg-blue-500"
              />
            </div>

            {/* 3. Main Dashboard Body */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Left Column: Tasks (Takes 2/3 space on large screens) */}
              <motion.div variants={itemVariants} className="lg:col-span-2 flex flex-col gap-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <CheckSquare size={18} className="text-[var(--accent)]" /> 
                    My Tasks Today
                  </h2>
                  <button 
                    onClick={() => navigate('/team/tasks')}
                    className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent)] uppercase tracking-wider transition-colors flex items-center gap-1"
                  >
                    View All <ArrowRight size={12} />
                  </button>
                </div>

                <div className="flex flex-col gap-3">
                  {tasksLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                        <Skeleton width="60%" height={16} className="mb-2" />
                        <Skeleton width="30%" height={12} />
                      </div>
                    ))
                  ) : tasks.length === 0 ? (
                    <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-8">
                      <GEmptyState
                        icon={Sparkles}
                        title="You're all caught up!"
                        description="There are no tasks due today. Enjoy your day!"
                      />
                    </div>
                  ) : (
                    tasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        onClick={() => navigate(`/team/tasks/${task.id}`)}
                      />
                    ))
                  )}
                </div>
              </motion.div>

              {/* Right Column: Projects & Activity */}
              <div className="flex flex-col gap-6">
                
                {/* Active Projects Mini-Board */}
                <motion.div variants={itemVariants} className="flex flex-col gap-4">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <Trophy size={18} className="text-yellow-500" /> 
                      Active Projects
                    </h2>
                    <button 
                      onClick={() => navigate('/team/projects')}
                      className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-yellow-500 uppercase tracking-wider transition-colors"
                    >
                      View All
                    </button>
                  </div>

                  <div className="flex flex-col gap-3">
                    {projectsLoading ? (
                       Array.from({ length: 2 }).map((_, i) => (
                        <div key={i} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                          <Skeleton width="80%" height={16} className="mb-3" />
                          <Skeleton width="100%" height={8} className="rounded-full" />
                        </div>
                      ))
                    ) : topProjects.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-[var(--border-bright)] rounded-2xl bg-[var(--bg-surface-2)]/50">
                        <p className="text-[11px] text-[var(--text-tertiary)] italic">No active projects right now.</p>
                      </div>
                    ) : (
                      topProjects.map((project) => (
                        <div 
                          key={project.id} 
                          onClick={() => navigate(`/team/projects/${project.id}`)}
                          className="group relative p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--accent)] hover:shadow-md cursor-pointer transition-all overflow-hidden flex flex-col gap-3"
                        >
                          {/* Subtle hover gradient */}
                          <div className="absolute inset-0 bg-gradient-to-r from-[var(--accent)]/0 to-[var(--accent)]/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                          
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

                          <div className="relative z-10 flex items-center justify-between text-[10px] font-medium text-[var(--text-tertiary)]">
                            {project.deadline ? (
                              <span className="flex items-center gap-1"><Calendar size={11} /> {new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                            ) : (
                              <span>No deadline</span>
                            )}
                            <span className="uppercase font-bold tracking-wider opacity-0 group-hover:opacity-100 transition-opacity text-[var(--accent)]">
                              Open <ArrowRight size={10} className="inline ml-0.5 -mt-0.5" />
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>

                {/* Activity Feed Widget */}
                <motion.div variants={itemVariants} className="flex flex-col gap-4">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <Clock size={18} className="text-blue-500" /> 
                      Recent Activity
                    </h2>
                  </div>
                  <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-4 shadow-sm">
                    <ActivityFeed limit={4} />
                  </div>
                </motion.div>

              </div>
            </div>

          </motion.div>
    </PageShell>
  );
}
