import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, History, User, Clock, Users, CheckCircle2, UserX } from 'lucide-react';
import { leaderTeamApi, type TeamMember } from '../../api/leaderTeam';
import { leaveApi, type LeaveRequest } from '../../api/leave';
import { Button } from '../../components/ui/button';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../components/ui/dialog';
import PageShell from '../../components/layout/PageShell';
import {
  LeaveStatCard,
  LeaveStatusBadge,
  LeaveTypeBadge,
  LeaveDurationBadge,
} from '../../components/leave/LeaveComponents';

function isOnLeaveToday(leaves: LeaveRequest[]): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return leaves.some((l) => {
    if (l.status !== 'APPROVED') return false;
    const start = new Date(l.startDate);
    const end = new Date(l.endDate);
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    return start <= today && today <= end;
  });
}

function UserAvatar({ url, name }: { url: string | null; name: string }) {
  const initials = name.split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
  if (url) {
    return <img src={url} alt={name} className="w-10 h-10 rounded-full object-cover ring-1 ring-[var(--border)]" />;
  }
  return (
    <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-2)] flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] ring-1 ring-[var(--border)]">
      {initials}
    </div>
  );
}

export default function LeaderTeamLeaveHistory() {
  const [historyMember, setHistoryMember] = useState<TeamMember | null>(null);

  const { data: members, isLoading: membersLoading } = useQuery({
    queryKey: ['leader', 'team', 'members'],
    queryFn: leaderTeamApi.getMembers,
    staleTime: 30_000,
  });

  const { data: leaves, isLoading: leavesLoading } = useQuery({
    queryKey: ['leave', 'department'],
    queryFn: leaveApi.getDepartmentLeaves,
    staleTime: 30_000,
  });

  const isLoading = membersLoading || leavesLoading;

  const leavesByUser = useMemo(() => {
    const map = new Map<string, LeaveRequest[]>();
    for (const l of leaves ?? []) {
      const list = map.get(l.userId) ?? [];
      list.push(l);
      map.set(l.userId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
    }
    return map;
  }, [leaves]);

  const rows = (members ?? []).filter((m) => !m.isPending);

  // Overall department team leave stats
  const { onLeaveTodayCount, totalTeamLeaves } = useMemo(() => {
    let onLeaveCount = 0;
    let totalLeaves = 0;
    rows.forEach((m) => {
      const mLeaves = leavesByUser.get(m.id) ?? [];
      totalLeaves += mLeaves.length;
      if (isOnLeaveToday(mLeaves)) {
        onLeaveCount++;
      }
    });
    return { onLeaveTodayCount: onLeaveCount, totalTeamLeaves: totalLeaves };
  }, [rows, leavesByUser]);

  const historyLeaves = historyMember ? leavesByUser.get(historyMember.id) ?? [] : [];

  return (
    <PageShell title="Team Leave History">
      <div className="leave-page-wrapper">
        
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Team Leave Records & History</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Complete attendance and time-off records for all department team members.
          </p>
        </div>

        {/* Stats */}
        <div className="leave-stat-grid">
          <LeaveStatCard
            label="Total Team Members"
            value={rows.length}
            icon={Users}
            meta="Active department members"
          />
          <LeaveStatCard
            label="On Leave Today"
            value={onLeaveTodayCount}
            icon={UserX}
            meta="Currently absent today"
            accentColor={onLeaveTodayCount > 0 ? 'var(--accent)' : undefined}
          />
          <LeaveStatCard
            label="Total Recorded Leaves"
            value={totalTeamLeaves}
            icon={History}
            meta="Cumulative leave submissions"
          />
          <LeaveStatCard
            label="Department Availability"
            value={`${Math.max(0, rows.length - onLeaveTodayCount)} / ${rows.length}`}
            icon={CheckCircle2}
            meta="Active team capacity today"
            accentColor="var(--success)"
          />
        </div>

        {/* Team Members List */}
        {isLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-lg border border-[var(--border)]">
            <Calendar className="w-10 h-10 text-[var(--text-tertiary)] mb-3" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No team members found</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">No active members found in your department.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((m) => {
              const memberLeaves = leavesByUser.get(m.id) ?? [];
              const onLeaveNow = isOnLeaveToday(memberLeaves);
              const currentLeave = onLeaveNow
                ? memberLeaves.find((l) => l.status === 'APPROVED')
                : undefined;

              return (
                <div
                  key={m.id}
                  className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] p-4 md:p-4 md:flex md:items-center md:gap-4 hover:border-[var(--border-bright)] transition-all"
                >
                  {/* Top row on mobile: avatar + name + status */}
                  <div className="flex items-center gap-3 md:contents">
                    <UserAvatar url={m.avatarUrl} name={m.name} />
                    <div className="flex-1 min-w-0 md:contents">
                      <div className="flex-1 min-w-[180px]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-[var(--text-primary)] truncate">{m.name}</span>
                          {onLeaveNow && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--success-muted)] text-[var(--success)] border border-emerald-500/20 uppercase tracking-wide shrink-0">
                              On leave today
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] mt-1 font-mono">
                          {memberLeaves.length === 0
                            ? 'No leave requests on record'
                            : `${memberLeaves.length} leave request${memberLeaves.length === 1 ? '' : 's'}`}
                          {currentLeave && (
                            <span className="block sm:inline"> · returning {new Date(currentLeave.endDate).toLocaleDateString()}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs shrink-0 md:hidden"
                      disabled={memberLeaves.length === 0}
                      onClick={() => setHistoryMember(m)}
                    >
                      <History size={14} /> View Log
                    </Button>
                  </div>

                  {/* Desktop button row */}
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs shrink-0 mt-3 md:mt-0 hidden md:inline-flex"
                    disabled={memberLeaves.length === 0}
                    onClick={() => setHistoryMember(m)}
                  >
                    <History size={14} /> View Member Log
                  </Button>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Member History Modal Dialog */}
      <Dialog open={!!historyMember} onOpenChange={(open) => { if (!open) setHistoryMember(null); }}>
        <DialogContent className="sm:max-w-[600px] max-h-[85vh] overflow-y-auto bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border)]">
          <DialogHeader>
            <DialogTitle className="text-lg flex items-center gap-2">
              <User size={18} className="text-[var(--accent)]" />
              <span>{historyMember?.name}'s Time Off History</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">
              Chronological log of leave requests submitted by this department member.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-3">
            {historyLeaves.length === 0 && (
              <p className="text-xs text-[var(--text-secondary)] text-center py-8">
                No leave requests found for this member.
              </p>
            )}
            {historyLeaves.map((l) => (
              <div key={l.id} className="p-4 rounded-md border border-[var(--border)] bg-[var(--bg-surface-2)] space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <LeaveTypeBadge type={l.type} />
                  <div className="flex items-center gap-2">
                    <LeaveDurationBadge startDate={l.startDate} endDate={l.endDate} />
                    <LeaveStatusBadge status={l.status} />
                  </div>
                </div>

                <div className="text-xs text-[var(--text-secondary)] font-mono flex items-center gap-1.5">
                  <Clock size={12} />
                  <span>
                    {new Date(l.startDate).toLocaleDateString()} — {new Date(l.endDate).toLocaleDateString()}
                  </span>
                </div>

                <div className="text-xs text-[var(--text-primary)] pt-1">
                  <strong className="text-[var(--text-secondary)]">Reason: </strong>
                  {l.reason}
                </div>

                {l.reviewNote && (
                  <div className="text-xs pt-2 border-t border-[var(--border)] text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Reviewer note: </strong>
                    {l.reviewNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
