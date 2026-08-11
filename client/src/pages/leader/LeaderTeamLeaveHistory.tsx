import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, History, User, Clock } from 'lucide-react';
import { leaderTeamApi, type TeamMember } from '../../api/leaderTeam';
import { leaveApi, type LeaveRequest, type LeaveStatus } from '../../api/leave';
import { Card, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../components/ui/dialog';
import PageShell from '../../components/layout/PageShell';

const STATUS_COLOR: Record<LeaveStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400',
  REJECTED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400',
};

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

function Avatar({ url, name }: { url: string | null; name: string }) {
  const initials = name.split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
  if (url) return <img src={url} alt={name} className="w-9 h-9 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-800" />;
  return (
    <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-800">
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
    // Newest first within each member.
    for (const list of map.values()) {
      list.sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
    }
    return map;
  }, [leaves]);

  const rows = (members ?? []).filter((m) => !m.isPending);
  const historyLeaves = historyMember ? leavesByUser.get(historyMember.id) ?? [] : [];

  return (
    <PageShell title="Team Leave History">
      <div className="max-w-5xl mx-auto w-full space-y-6">
        <div className="mb-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Team Leave History</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            See each team member's full leave record — past and upcoming, approved, pending, or rejected.
          </p>
        </div>

        {isLoading ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center bg-card text-card-foreground rounded-lg border border-border">
            <Calendar className="w-12 h-12 text-slate-400 mb-4" />
            <h3 className="text-lg font-medium">No team members yet</h3>
          </div>
        ) : (
          <div className="grid gap-3">
            {rows.map((m) => {
              const memberLeaves = leavesByUser.get(m.id) ?? [];
              const onLeaveNow = isOnLeaveToday(memberLeaves);
              const currentLeave = onLeaveNow
                ? memberLeaves.find((l) => l.status === 'APPROVED')
                : undefined;
              return (
                <Card key={m.id} className="border-border shadow-sm">
                  <CardContent className="p-4 flex items-center gap-4 flex-wrap">
                    <Avatar url={m.avatarUrl} name={m.name} />
                    <div className="flex-1 min-w-[160px]">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{m.name}</span>
                        {onLeaveNow && (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 uppercase text-[10px]">
                            On leave now
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {memberLeaves.length === 0
                          ? 'No leave requests on record'
                          : `${memberLeaves.length} leave request${memberLeaves.length === 1 ? '' : 's'}`}
                        {currentLeave && (
                          <> · until {new Date(currentLeave.endDate).toLocaleDateString()}</>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={memberLeaves.length === 0}
                      onClick={() => setHistoryMember(m)}
                    >
                      <History className="w-3.5 h-3.5" /> View history
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Member leave history dialog ─────────────────────────────────── */}
      <Dialog open={!!historyMember} onOpenChange={(open) => { if (!open) setHistoryMember(null); }}>
        <DialogContent className="sm:max-w-[560px] max-h-[80vh] overflow-y-auto bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="text-xl flex items-center gap-2">
              <User className="w-4 h-4" /> {historyMember?.name}'s leave history
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Every leave request this member has submitted, newest first.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 pt-2">
            {historyLeaves.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-6">No leave requests yet.</p>
            )}
            {historyLeaves.map((l) => (
              <div key={l.id} className="p-3 rounded-md border border-border bg-slate-50 dark:bg-slate-800/50">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-sm">{l.type.replace('_', ' ')}</span>
                  <Badge variant="outline" className={`${STATUS_COLOR[l.status]} uppercase text-[10px]`}>
                    {l.status}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  {new Date(l.startDate).toLocaleDateString()} — {new Date(l.endDate).toLocaleDateString()}
                </div>
                <div className="text-xs mt-2">
                  <span className="font-medium text-muted-foreground">Reason: </span>{l.reason}
                </div>
                {l.reviewNote && (
                  <div className="text-xs mt-1.5 pt-1.5 border-t border-border">
                    <span className="font-medium text-muted-foreground">Review note: </span>{l.reviewNote}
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
