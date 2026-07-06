import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare, Trophy, Clock, Zap, Flame } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAuth } from '../../hooks/useAuth';
import { tasksApi } from '../../api/tasks';
import { pointsApi } from '../../api/points';
import { attendanceApi } from '../../api/attendance';
import type { Task } from '../../types';
import ActivityFeed from '../../components/shared/ActivityFeed';
import { AttendanceWidget } from '../../components/shared/AttendanceWidget';
import { GSpinner } from '../../components/ui/GSpinner';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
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
  if (task.status === 'DONE') return false;
  if (!task.dueDate) return false;
  return new Date(task.dueDate) < new Date();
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
        {task.points > 0 && <span className="dash-task-row__pts">+{task.points}p</span>}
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

  const { data: points, isLoading: pointsLoading } = useQuery({
    queryKey: ['points', 'weekly'],
    queryFn: pointsApi.getMySummary,
  });

  const { data: streakData, isLoading: streakLoading } = useQuery({
    queryKey: ['attendance', 'streak'],
    queryFn: attendanceApi.getMyStreak,
  });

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
              <h1 className="dash-greeting__title">
                Good {getTimeOfDay()}, {user?.name?.split(' ')[0]}
              </h1>
              <p className="dash-greeting__sub">Here's your summary for today.</p>
            </div>

            {/* Stats */}
            <div className="dash-stats">
              <StatCard
                label="Points This Week"
                value={pointsLoading ? '—' : (points?.weeklyPoints ?? 0)}
                meta={pointsLoading ? '' : `${points?.tasksCompleted ?? 0} tasks completed`}
                icon={Zap}
                color="var(--accent)"
                glowColor="var(--accent-muted)"
              />
              <StatCard
                label="Tasks Due Today"
                value={tasksLoading ? '—' : tasks.length}
                meta={overdueCount > 0 ? `${overdueCount} overdue` : 'All on track'}
                icon={CheckSquare}
                color={overdueCount > 0 ? 'var(--danger)' : 'var(--success)'}
                glowColor={overdueCount > 0 ? 'var(--danger-muted)' : 'var(--success-muted)'}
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

            {/* Main body */}
            <div className="dash-body">
              {/* Left: tasks */}
              <div className="dash-section">
                {/* Mark your attendance */}
                <h2 className="dash-section__title">Mark your attendance</h2>
                <AttendanceWidget />

                <h2 className="dash-section__title">My Tasks Today</h2>

                {tasksLoading && (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
                    <GSpinner size="md" />
                  </div>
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
