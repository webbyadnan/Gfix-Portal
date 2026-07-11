import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { CheckSquare, Users, ArrowRight, FolderKanban, Clock } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoDashboardApi } from '../../api/ceoDashboard';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer, Legend,
} from 'recharts';
import '../dashboard.css';

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({
  label, value, icon: Icon, color, glowColor,
}: {
  label: string; value: string | number;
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
    </div>
  );
}

function LiveClock() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = time.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: true });
  const dateStr = time.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <div className="dash-clock">
      <div className="dash-clock__icon"><Clock size={20} /></div>
      <div className="dash-clock__info">
        <div className="dash-clock__time">{timeStr}</div>
        <div className="dash-clock__date">{dateStr}</div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function CeoDashboard() {
  const { user } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['ceo', 'dashboard'],
    queryFn: ceoDashboardApi.getDashboard,
    refetchInterval: 30000,
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Admin Dashboard" />
        <main className="page-area">
          <div className="dash">
            {/* Greeting */}
            <div className="dash-greeting">
              <div>
                <h1 className="dash-greeting__title">Welcome, {user?.name?.split(' ')[0] ?? 'CEO'}</h1>
                <p className="dash-greeting__sub">GFix Digital Organisation Overview</p>
              </div>
              <LiveClock />
            </div>

            {/* Loading */}
            {isLoading && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
                <GSpinner size="lg" />
              </div>
            )}

            {(error || (!isLoading && !data)) && (
              <div style={{ padding: 20, background: 'var(--danger-muted)', color: 'var(--danger)', borderRadius: 'var(--radius-sm)', fontSize: 13 }}>
                Failed to load dashboard data.
              </div>
            )}

            {data && (
              <>
                {/* ── 4-stat row ── */}
                <div className="dash-stats">
                  <StatCard
                    label="Active Tasks"
                    value={data.activeTasks}
                    icon={CheckSquare}
                    color="var(--accent)"
                    glowColor="var(--accent-muted)"
                  />
                  <StatCard
                    label="Active Projects"
                    value={data.activeProjectsCount}
                    icon={FolderKanban}
                    color="var(--accent)"
                    glowColor="var(--accent-muted)"
                  />
                  <StatCard
                    label="Departments"
                    value={data.departments.length}
                    icon={Users}
                    color="var(--warning)"
                    glowColor="var(--warning-muted)"
                  />
                </div>

                {/* ── Main body — departments + performers ── */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* Left: departments + chart */}
                  <div className="dash-section">
                    <h2 className="dash-section__title">Departments</h2>
                    <div className="dept-grid">
                      {data.departments.map((dept) => (
                        <Link
                          key={dept.departmentId}
                          to={`/ceo/departments/${dept.departmentId}`}
                          className="dept-card"
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <DepartmentIcon name={dept.name} size={16} className="" />
                            <span className="dept-card__name">{dept.name}</span>
                          </div>
                          <span className="dept-card__lead">Lead: {dept.leadName}</span>
                          <div className="dept-card__stats">
                            <div className="dept-card__stat-row">
                              <span>Members</span>
                              <span className="dept-card__stat-val">{dept.memberCount}</span>
                            </div>
                            <div className="dept-card__stat-row">
                              <span>Active Tasks</span>
                              <span className="dept-card__stat-val">{dept.activeTaskCount}</span>
                            </div>
                            <div className="dept-card__stat-row">
                              <span>Attendance</span>
                              <span className="dept-card__stat-val">{dept.attendanceToday}%</span>
                            </div>
                          </div>
                          <div className="dept-card__link">
                            View Department <ArrowRight size={11} style={{ display: 'inline' }} />
                          </div>
                        </Link>
                      ))}
                    </div>

                    {/* Dept analytics chart */}
                    <h2 className="dash-section__title" style={{ marginTop: 8 }}>Department Analytics</h2>
                    <div className="dash-panel">
                      <div style={{ height: 280, padding: '16px 8px 8px' }}>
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
                            <Legend
                              wrapperStyle={{ paddingTop: 16, fontSize: 12, fontFamily: 'var(--font-sans)' }}
                            />
                            <Bar yAxisId="left" dataKey="activeTaskCount" name="Active Tasks" fill="var(--accent)" radius={[4, 4, 0, 0]} barSize={28} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Active Projects Widget */}
                    <h2 className="dash-section__title" style={{ marginTop: 24 }}>Active Projects</h2>
                    <div className="dash-panel" style={{ padding: 18 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {data.activeProjects.map((project) => (
                          <div key={project.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                              <Link to={`/ceo/projects/${project.id}`} style={{ fontWeight: 600, color: 'var(--text-primary)' }} className="hover:text-[var(--accent)] transition-colors">
                                {project.title}
                              </Link>
                              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }} className="font-mono">
                                {Math.round(project.progress)}% Complete
                              </span>
                            </div>
                            <div className="dash-progress-bar">
                              <div 
                                className="dash-progress-bar__fill" 
                                style={{ width: `${Math.min(100, Math.max(0, project.progress))}%`, backgroundColor: 'var(--accent)' }}
                              />
                            </div>
                            {project.deadline && (
                              <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }} className="font-mono">
                                Due: {new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                            )}
                          </div>
                        ))}
                        {data.activeProjects.length === 0 && (
                          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', fontStyle: 'italic', padding: '10px 0' }}>
                            No active projects.
                          </div>
                        )}
                      </div>
                      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 12 }}>
                        <Link to="/ceo/projects" className="flex items-center gap-1 text-xs text-[var(--accent)] font-medium hover:underline">
                          View all projects <ArrowRight size={12} style={{ display: 'inline' }} />
                        </Link>
                      </div>
                    </div>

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
