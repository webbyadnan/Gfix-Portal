import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarCheck2, Users, MailPlus, BellPlus, ArrowRight, Video, Clock3 } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { omApi } from '../../api/om';
import { departmentsApi } from '../../api/departments';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { StatCardSkeleton, TaskRowSkeleton } from '../../components/ui/Skeleton';
import '../dashboard.css';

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

function fmtRelative(iso: string) {
  const d = new Date(iso);
  const diffMin = Math.round((d.getTime() - Date.now()) / 60000);
  if (diffMin < 60 && diffMin > 0) return `in ${diffMin}m`;
  if (diffMin >= 60 && diffMin < 60 * 24) return `in ${Math.round(diffMin / 60)}h`;
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function OmDashboard() {
  const navigate = useNavigate();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['om', 'dashboard'],
    queryFn: omApi.getDashboard,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });

  const { data: deptInfo } = useQuery({
    queryKey: ['departments', 'my'],
    queryFn: departmentsApi.getMyDepartment,
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Operations Dashboard" />
        <main className="page-area">
          <div className="dash">
            <div className="dash-greeting">
              <div>
                <h1 className="dash-greeting__title">Operations</h1>
                <p className="dash-greeting__sub">Approvals, meetings, and outreach at a glance.</p>
              </div>
            </div>

            {isLoading && (
              <>
                <StatCardSkeleton count={4} />
                <TaskRowSkeleton rows={4} />
              </>
            )}
            {isError && (
              <div style={{ padding: 20, background: 'var(--danger-muted)', color: 'var(--danger)', borderRadius: 'var(--radius-md)', fontSize: 13 }}>
                Failed to load dashboard.
              </div>
            )}

            {data && (
              <>
                {/* Stat row */}
                <div className="dash-stats">
                  <StatCard
                    label="Pending Leaves"
                    value={data.pendingLeaves}
                    meta={data.pendingLeaves > 0 ? 'awaiting your review' : 'all reviewed'}
                    icon={CalendarClock}
                    color={data.pendingLeaves > 0 ? 'var(--warning)' : 'var(--success)'}
                    glow={data.pendingLeaves > 0 ? 'var(--warning-muted)' : 'var(--success-muted)'}
                    onClick={() => navigate('/om/leave')}
                  />
                  <StatCard
                    label="Meetings Today"
                    value={data.meetingsToday}
                    meta="scheduled for today"
                    icon={CalendarCheck2}
                    color="var(--accent)"
                    glow="var(--accent-muted)"
                    onClick={() => navigate('/om/meetings')}
                  />
                  <StatCard
                    label="Active Users"
                    value={data.totalActiveUsers}
                    meta="across the organisation"
                    icon={Users}
                    color="var(--text-primary)"
                    glow="rgba(136,146,170,0.14)"
                  />
                  <StatCard
                    label="Reviewed This Week"
                    value={data.approvedThisWeek + data.rejectedThisWeek}
                    meta={`${data.approvedThisWeek} approved · ${data.rejectedThisWeek} rejected`}
                    icon={CalendarCheck2}
                    color="var(--success)"
                    glow="var(--success-muted)"
                  />
                  {deptInfo && deptInfo.departmentId && (
                    <StatCard
                      label="Department Members"
                      value={deptInfo.memberCount}
                      meta={deptInfo.departmentName ?? 'your department'}
                      icon={Users}
                      color="var(--accent)"
                      glow="var(--accent-muted)"
                    />
                  )}
                </div>

                {/* Two-column: pending leaves + upcoming meetings */}
                <div className="dash-body" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, marginTop: 8 }}>
                  <div className="dash-section" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <h2 className="dash-section__title" style={{ margin: 0 }}>Pending Leave Requests</h2>
                      <button
                        type="button"
                        onClick={() => navigate('/om/leave')}
                        style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--accent)', fontWeight: 600, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      >
                        Review all <ArrowRight size={12} />
                      </button>
                    </div>
                    <div className="dash-panel" style={{ padding: '4px 14px' }}>
                      {data.recentPending.length === 0 ? (
                        <GEmptyState icon={CalendarCheck2} title="No pending requests" description="You're all caught up." />
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          {data.recentPending.map((l) => (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => navigate('/om/leave')}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 12,
                                padding: '10px 4px',
                                borderBottom: '1px solid var(--border-subtle)',
                                background: 'transparent',
                                border: 'none',
                                textAlign: 'left',
                                cursor: 'pointer',
                              }}
                            >
                              <GAvatar size="sm" name={l.user.name} src={l.user.avatarUrl} />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{l.user.name}</span>
                                  <GBadge variant="muted" size="sm">{l.type}</GBadge>
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
                                  {new Date(l.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                  {' → '}
                                  {new Date(l.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                </div>
                              </div>
                              <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                                {new Date(l.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="dash-section" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <h2 className="dash-section__title" style={{ margin: 0 }}>Upcoming Meetings</h2>
                      <button
                        type="button"
                        onClick={() => navigate('/om/meetings')}
                        style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--accent)', fontWeight: 600, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      >
                        View all <ArrowRight size={12} />
                      </button>
                    </div>
                    <div className="dash-panel" style={{ padding: '4px 14px' }}>
                      {data.upcomingMeetings.length === 0 ? (
                        <GEmptyState icon={Clock3} title="Nothing scheduled" description="No upcoming meetings on the calendar." />
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          {data.upcomingMeetings.map((m) => (
                            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 4px', borderBottom: '1px solid var(--border-subtle)' }}>
                              <div style={{ width: 32, height: 32, borderRadius: 'var(--radius-sm)', background: 'var(--accent-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <Video size={15} color="var(--accent)" />
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {m.title}
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
                                  {m._count.invitees} invitee{m._count.invitees === 1 ? '' : 's'} · by {m.createdBy.name}
                                </div>
                              </div>
                              <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                                {fmtRelative(m.scheduledAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Weekly outreach mini-stats */}
                <div className="dash-section" style={{ marginTop: 8 }}>
                  <h2 className="dash-section__title">Your Outreach This Week</h2>
                  <div className="dash-panel" style={{ padding: 18, display: 'flex', gap: 32, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', background: 'var(--accent-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <BellPlus size={16} color="var(--accent)" />
                      </div>
                      <div>
                        <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', lineHeight: 1 }}>{data.notificationsSentWeek}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>notifications sent</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', background: 'var(--success-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <MailPlus size={16} color="var(--success)" />
                      </div>
                      <div>
                        <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', lineHeight: 1 }}>{data.emailsSentWeek}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>emails sent</div>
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
