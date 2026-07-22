import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare, Trophy, Clock, ArrowRight, Sparkles, Users } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAuth } from '../../hooks/useAuth';
import { tasksApi } from '../../api/tasks';
import { teamProjectsApi } from '../../api/teamProjects';
import { pointsApi } from '../../api/points';
import { departmentsApi } from '../../api/departments';
import type { Task } from '../../types';
import { isTaskOverdue } from '../../lib/overdue';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { TaskRowSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { LiveClock } from '../../components/shared/LiveClock';
import '../dashboard.css';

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

// ── Task row ─────────────────────────────────────────────────────────────────

function TaskRow({ task, onClick }: { task: Task; onClick: () => void }) {
  const overdue = isOverdue(task);
  return (
    <button
      id={`task-row-${task.id}`}
      className={`dash-task-row${overdue ? ' dash-task-row--overdue' : ''}`}
      onClick={onClick}
    >
      <span className="dash-task-row__title">{task.title}</span>
      <span className="dash-task-row__meta">
        {task.priority && <GPriorityBadge priority={task.priority} />}
        <GStatusBadge status={overdue ? 'OVERDUE' : task.status} />
        <span className={`dash-task-row__due${overdue ? ' dash-task-row__due--overdue' : ''}`}>
          <Clock size={11} style={{ display: 'inline', marginRight: 3 }} />
          {formatDueDate(task.dueDate)}
        </span>
      </span>
    </button>
  );
}

// ── Stat card ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  label: string;
  value: string | number;
  meta?: string;
  icon: React.ElementType;
  color: string;
  glowColor: string;
}

function StatCard({ label, value, meta, icon: Icon, color, glowColor }: StatCardProps) {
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

  const top3Projects = projects.slice(0, 3);

  const overdueCount = tasks.filter(isOverdue).length;

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Dashboard" />
        <main className="page-area">
          <div className="dash">
            {/* Greeting */}
            <div className="dash-greeting">
              <div>
                <h1 className="dash-greeting__title">
                  Good {getTimeOfDay()}, {user?.name}
                </h1>
                <p className="dash-greeting__sub">Here's your summary for today.</p>
              </div>
              <LiveClock />
            </div>

            {/* Stats */}
            <div className="dash-stats">
              <StatCard
                label="Tasks Due Today"
                value={tasksLoading ? '—' : tasks.length}
                meta={overdueCount > 0 ? `${overdueCount} overdue` : 'All on track'}
                icon={CheckSquare}
                color={overdueCount > 0 ? 'var(--danger)' : 'var(--success)'}
                glowColor={overdueCount > 0 ? 'var(--danger-muted)' : 'var(--success-muted)'}
              />
              <StatCard
                label="Points This Week"
                value={pointsSummary?.weeklyPoints ?? '—'}
                meta={
                  pointsSummary
                    ? pointsSummary.tasksCompleted > 0
                      ? `from ${pointsSummary.tasksCompleted} completed task${pointsSummary.tasksCompleted === 1 ? '' : 's'}`
                      : 'no tasks completed yet'
                    : 'loading…'
                }
                icon={Sparkles}
                color="var(--accent)"
                glowColor="var(--accent-muted)"
              />
              <StatCard
                label="Active Projects"
                value={projectsLoading ? '—' : projects.length}
                meta={projects.length === 0 ? 'none assigned' : 'you are a member of'}
                icon={Trophy}
                color="var(--warning)"
                glowColor="var(--warning-muted)"
              />
              {deptInfo && deptInfo.departmentId && (
                <StatCard
                  label="Department Members"
                  value={deptInfo.memberCount}
                  meta={deptInfo.departmentName ?? 'your department'}
                  icon={Users}
                  color="var(--accent)"
                  glowColor="var(--accent-muted)"
                />
              )}
            </div>

            {/* My Projects widget */}
            <div className="dash-section" style={{ marginTop: 8 }}>
              <h2 className="dash-section__title">My Projects</h2>
              <div className="dash-panel" style={{ padding: 18 }}>
                {projectsLoading ? (
                  <div className="skeleton-project-grid" style={{ gap: 14 }}>
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="skeleton-card" style={{ minHeight: 120 }}>
                        <Skeleton width="60%" height={14} />
                        <Skeleton width="100%" height={6} className="skeleton--rounded" />
                        <Skeleton width="40%" height={10} />
                      </div>
                    ))}
                  </div>
                ) : top3Projects.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-tertiary)', fontStyle: 'italic', padding: '10px 0' }}>
                    You are not assigned to any active projects.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
                    {top3Projects.map((project) => (
                      <div key={project.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: 14 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {project.title}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }} className="font-mono">
                            {Math.round(project.progress)}%
                          </span>
                        </div>
                        <div className="dash-progress-bar">
                          <div 
                            className="dash-progress-bar__fill" 
                            style={{ width: `${Math.min(100, Math.max(0, project.progress))}%`, backgroundColor: 'var(--accent)' }}
                          />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                          {project.deadline ? (
                            <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }} className="font-mono">
                              Due: {new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                          ) : (
                            <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>No deadline</span>
                          )}
                          <button 
                            onClick={() => navigate(`/team/projects/${project.id}`)}
                            style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}
                            className="hover:underline"
                          >
                            Open Details
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 12 }}>
                  <button 
                    onClick={() => navigate('/team/projects')}
                    style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--accent)', fontWeight: 600, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}
                    className="hover:underline"
                  >
                    View all <ArrowRight size={12} style={{ display: 'inline' }} />
                  </button>
                </div>
              </div>
            </div>

            {/* Main body */}
            <div className="dash-body">
              {/* Left: tasks */}
              <div className="dash-section">
                <h2 className="dash-section__title">My Tasks Today</h2>

                {tasksLoading && (
                  <TaskRowSkeleton rows={4} />
                )}

                {!tasksLoading && tasks.length === 0 && (
                  <div className="dash-panel">
                    <GEmptyState
                      icon={Trophy}
                      title="All caught up!"
                      description="No tasks due today. Great work!"
                    />
                  </div>
                )}

                {!tasksLoading && tasks.length > 0 && (
                  <div className="dash-task-list">
                    {tasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        onClick={() => navigate(`/team/tasks/${task.id}`)}
                      />
                    ))}
                  </div>
                )}

                <ActivityFeed limit={5} />
              </div>

            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
