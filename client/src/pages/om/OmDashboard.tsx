import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarCheck2, Users, MailPlus, BellPlus, ArrowRight, Video, Clock3, Building2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { omApi } from '../../api/om';
import { departmentsApi } from '../../api/departments';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { StatCardSkeleton, TaskRowSkeleton } from '../../components/ui/Skeleton';
import { LiveClock } from '../../components/shared/LiveClock';
import PageShell from '../../components/layout/PageShell';
import { useAuth } from '../../hooks/useAuth';
import { getTimeOfDay } from '../../lib/greeting';
import { withTimeFormat } from '../../lib/timeFormat';
import SupportLiveCard from '../support/SupportLiveCard';

// ── Helpers ──────────────────────────────────────────────────────────────────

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

function fmtRelative(iso: string) {
  const d = new Date(iso);
  const diffMin = Math.round((d.getTime() - Date.now()) / 60000);
  if (diffMin < 60 && diffMin > 0) return `in ${diffMin}m`;
  if (diffMin >= 60 && diffMin < 60 * 24) return `in ${Math.round(diffMin / 60)}h`;
  return d.toLocaleString(undefined, withTimeFormat({ month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }));
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function OmDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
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

  const hasDeptCard = !!deptInfo?.departmentId;

  return (
    <PageShell title="Operations Dashboard" mainClassName="overflow-x-hidden">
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
          <div className="absolute -right-32 -bottom-32 w-96 h-96 bg-gradient-to-tl from-blue-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-[var(--text-tertiary)] uppercase tracking-widest">
              Approvals, Meetings &amp; Outreach
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight">
              Good {getTimeOfDay()}, <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--accent)] to-blue-400">{user?.name ?? 'Operations Manager'}</span>
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1 font-medium">
              Here is what is happening across the organisation today.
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

        {/* Live support queue. Outside the `data &&` block on purpose — it has
            its own realtime subscription, and the alert must still fire while
            the rest of the dashboard is loading or has failed. */}
        <SupportLiveCard />

        {/* Loading / Error */}
        {isLoading && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              <StatCardSkeleton count={4} />
            </div>
            <TaskRowSkeleton rows={4} />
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
            <div className={`grid grid-cols-2 gap-4 sm:gap-6 ${hasDeptCard ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
              <StatCard
                label="Pending Leaves"
                value={data.pendingLeaves}
                meta={data.pendingLeaves > 0 ? 'awaiting your review' : 'all reviewed'}
                icon={CalendarClock}
                color={data.pendingLeaves > 0 ? '#f59e0b' : '#22c55e'}
                bgVariant={data.pendingLeaves > 0 ? 'bg-amber-500' : 'bg-green-500'}
                onClick={() => navigate('/om/leave')}
              />
              <StatCard
                label="Meetings Today"
                value={data.meetingsToday}
                meta="scheduled for today"
                icon={CalendarCheck2}
                color="#3b82f6"
                bgVariant="bg-blue-500"
                onClick={() => navigate('/om/meetings')}
              />
              <StatCard
                label="Active Users"
                value={data.totalActiveUsers}
                meta="across the organisation"
                icon={Users}
                color="#8b5cf6"
                bgVariant="bg-purple-500"
              />
              <StatCard
                label="Reviewed This Week"
                value={data.approvedThisWeek + data.rejectedThisWeek}
                meta={`${data.approvedThisWeek} approved · ${data.rejectedThisWeek} rejected`}
                icon={CalendarCheck2}
                color="#22c55e"
                bgVariant="bg-green-500"
              />
              {hasDeptCard && deptInfo && (
                <StatCard
                  label="Department Members"
                  value={deptInfo.memberCount}
                  meta={deptInfo.departmentName ?? 'your department'}
                  icon={Building2}
                  color="#eab308"
                  bgVariant="bg-yellow-500"
                />
              )}
            </div>

            {/* 3. Pending leaves + upcoming meetings */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <motion.div variants={itemVariants} className="flex flex-col gap-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <CalendarClock size={18} className="text-amber-500" />
                    Pending Leave Requests
                  </h2>
                  <button
                    onClick={() => navigate('/om/leave')}
                    className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-amber-500 uppercase tracking-wider transition-colors flex items-center gap-1"
                  >
                    Review All <ArrowRight size={12} />
                  </button>
                </div>

                <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm px-3.5 py-2">
                  {data.recentPending.length === 0 ? (
                    <GEmptyState icon={CalendarCheck2} title="No pending requests" description="You're all caught up." />
                  ) : (
                    <div className="flex flex-col">
                      {data.recentPending.map((l, i) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => navigate('/om/leave')}
                          className={`flex items-center gap-3 py-3 text-left cursor-pointer w-full transition-colors ${i === data.recentPending.length - 1 ? '' : 'border-b border-[var(--border-subtle)]'} hover:bg-[var(--bg-surface-2)]/60 rounded-lg`}
                        >
                          <GAvatar size="sm" name={l.user.name} src={l.user.avatarUrl} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">{l.user.name}</span>
                              <GBadge variant="muted" size="sm">{l.type}</GBadge>
                            </div>
                            <div className="text-[11px] text-[var(--text-tertiary)] font-mono mt-0.5">
                              {new Date(l.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                              {' → '}
                              {new Date(l.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                            </div>
                          </div>
                          <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">
                            {new Date(l.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>

              <motion.div variants={itemVariants} className="flex flex-col gap-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Video size={18} className="text-[var(--accent)]" />
                    Upcoming Meetings
                  </h2>
                  <button
                    onClick={() => navigate('/om/meetings')}
                    className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent)] uppercase tracking-wider transition-colors flex items-center gap-1"
                  >
                    View All <ArrowRight size={12} />
                  </button>
                </div>

                <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm px-3.5 py-2">
                  {data.upcomingMeetings.length === 0 ? (
                    <GEmptyState icon={Clock3} title="Nothing scheduled" description="No upcoming meetings on the calendar." />
                  ) : (
                    <div className="flex flex-col">
                      {data.upcomingMeetings.map((m, i) => (
                        <div key={m.id} className={`flex items-center gap-3 py-3 ${i === data.upcomingMeetings.length - 1 ? '' : 'border-b border-[var(--border-subtle)]'}`}>
                          <div className="w-8 h-8 rounded-lg bg-[var(--accent-muted)] flex items-center justify-center flex-shrink-0">
                            <Video size={15} color="var(--accent)" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate">{m.title}</div>
                            <div className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                              {m._count.invitees} invitee{m._count.invitees === 1 ? '' : 's'} · by {m.createdBy.name}
                            </div>
                          </div>
                          <span className="text-[11px] font-mono text-[var(--text-secondary)] shrink-0">
                            {fmtRelative(m.scheduledAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            </div>

            {/* 4. Weekly outreach */}
            <motion.div variants={itemVariants} className="flex flex-col gap-4">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[15px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <MailPlus size={18} className="text-green-500" />
                  Your Outreach This Week
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex items-center gap-4 p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm">
                  <div className="p-3 rounded-xl bg-[var(--accent-muted)] flex items-center justify-center">
                    <BellPlus size={18} color="var(--accent)" />
                  </div>
                  <div>
                    <div className="text-2xl font-black text-[var(--text-primary)] font-mono leading-none">{data.notificationsSentWeek}</div>
                    <div className="text-[11px] text-[var(--text-tertiary)] mt-1.5">notifications sent</div>
                  </div>
                </div>
                <div className="flex items-center gap-4 p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm">
                  <div className="p-3 rounded-xl bg-[var(--success-muted)] flex items-center justify-center">
                    <MailPlus size={18} color="var(--success)" />
                  </div>
                  <div>
                    <div className="text-2xl font-black text-[var(--text-primary)] font-mono leading-none">{data.emailsSentWeek}</div>
                    <div className="text-[11px] text-[var(--text-tertiary)] mt-1.5">emails sent</div>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </motion.div>
    </PageShell>
  );
}
