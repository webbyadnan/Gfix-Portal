import { TableSkeleton } from '../../components/ui/Skeleton';
import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { leaderTeamApi, type TeamMember } from '../../api/leaderTeam';
import { leaderCoLeaderApi } from '../../api/leaderCoLeader';
import { departmentsApi } from '../../api/departments';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useOpenDm } from '../../hooks/useOpenDm';
import { useToast } from '../../components/ui/Toast';
import { MessageSquare, UserPlus, Pencil, Trash2, Users, ListChecks, ShieldCheck, ShieldOff } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '../../components/ui/dialog';
import PageShell from '../../components/layout/PageShell';
import '../tasks.css';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function Avatar({ url, name, isPending }: { url: string | null; name: string, isPending?: boolean }) {
  const initials = name.split(' ').slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('');
  if (url) {
    return <img src={url} alt={name} className={`w-8 h-8 rounded-full object-cover shadow-sm ring-1 ring-slate-200 dark:ring-slate-800 ${isPending ? 'opacity-50 grayscale' : ''}`} />;
  }
  return (
    <div className={`w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-800 ${isPending ? 'opacity-50' : ''}`}>
      {initials}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'ACTIVE') {
    return <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">Active</Badge>;
  }
  if (status === 'INVITED') {
    return <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20">Invited</Badge>;
  }
  return <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-muted-foreground dark:border-slate-700">Inactive</Badge>;
}

/**
 * How many tasks this member currently has in progress. Zero reads as a calm
 * "None" rather than a loud 0, so a busy column only draws the eye where there
 * is actual work in flight.
 */
function ActiveTaskCount({ count }: { count: number }) {
  if (count === 0) {
    return <span className="text-xs text-muted-foreground">None</span>;
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-400"
      title={`${count} task${count === 1 ? '' : 's'} in progress`}
    >
      <ListChecks size={12} />
      {count}
    </span>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function LeaderTeam() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const openDm = useOpenDm();
  const [showModal, setShowModal] = useState(false);
  const toast = useToast();
  
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState('');

  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editName, setEditName] = useState('');
  const [deletingMember, setDeletingMember] = useState<TeamMember | null>(null);

  const { data: members, isLoading, isError } = useQuery({
    queryKey: ['leader', 'team', 'members'],
    queryFn: leaderTeamApi.getMembers,
    staleTime: 30_000,
  });

  const { data: deptInfo } = useQuery({
    queryKey: ['departments', 'my'],
    queryFn: departmentsApi.getMyDepartment,
  });

  const inviteMutation = useAppMutation({
    mutationFn: () => leaderTeamApi.inviteMember(inviteName.trim(), inviteEmail.trim()),
    successMessage: () => `Invite sent to ${inviteEmail.trim()}!`,
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leader', 'team', 'members'] });
      setShowModal(false);
      setInviteName('');
      setInviteEmail('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      const msg = err.response?.data?.message ?? 'Something went wrong.';
      setInviteError(msg);
      toast.error(msg);
    },
  });

  const updateMutation = useAppMutation({
    mutationFn: () => leaderTeamApi.updateMember(editingMember!.id, editName.trim()),
    successMessage: 'Team member updated.',
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leader', 'team', 'members'] });
      setEditingMember(null);
      setEditName('');
    },
  });

  const deleteMutation = useAppMutation({
    mutationFn: () => leaderTeamApi.removeMember(deletingMember!.id, deletingMember?.isPending),
    successMessage: deletingMember?.isPending ? 'Invite cancelled.' : 'Member removed from department.',
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leader', 'team', 'members'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'messageable-users'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
      setDeletingMember(null);
    },
  });

  // Task-only leader powers for one team member — see leaderCoLeaderApi.
  const [coLeaderPendingId, setCoLeaderPendingId] = useState<string | null>(null);
  const toggleCoLeaderMutation = useAppMutation({
    mutationFn: (member: TeamMember) =>
      member.isCoLeader ? leaderCoLeaderApi.revoke(member.id) : leaderCoLeaderApi.assign(member.id),
    successMessage: (data: { message: string }) => data.message,
    onMutate: (member: TeamMember) => { setCoLeaderPendingId(member.id); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leader', 'team', 'members'] });
      setCoLeaderPendingId(null);
    },
    onError: () => setCoLeaderPendingId(null),
  });

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    if (!inviteName.trim() || !inviteEmail.trim()) {
      const msg = 'Both fields are required.';
      setInviteError(msg);
      toast.error(msg);
      return;
    }
    inviteMutation.mutate();
  };

  return (
    <>
      <PageShell title="My Team">
        <div className="max-w-[1200px] mx-auto w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">My Team</h1>
            <p className="text-muted-foreground mt-1 text-sm">Department members and their status</p>
          </div>
          <button className="tasks-btn tasks-btn--primary self-start sm:self-auto flex-shrink-0" onClick={() => setShowModal(true)}>
            <UserPlus size={15} /> Invite Team Member
          </button>
        </div>

        {deptInfo && deptInfo.departmentId && (
          <div className="flex items-center gap-3 p-4 mb-6 rounded-lg border border-border bg-card">
            <div className="flex items-center justify-center w-10 h-10 rounded-lg" style={{ background: 'var(--accent-muted)' }}>
              <Users size={18} style={{ color: 'var(--accent)' }} />
            </div>
            <div>
              <div className="text-2xl font-bold text-foreground">{deptInfo.memberCount}</div>
              <div className="text-xs text-muted-foreground">Total members in {deptInfo.departmentName ?? 'your department'}</div>
            </div>
          </div>
        )}

        <Card className="border-border shadow-sm overflow-hidden bg-card text-card-foreground">
          {isLoading && <div className="p-6"><TableSkeleton /></div>}
          {isError && <div className="p-8 text-center text-red-500 bg-red-50 dark:bg-red-950/20">Failed to load team members.</div>}

          {members && members.length === 0 && (
            <div className="p-16 text-center flex flex-col items-center">
              <span className="text-4xl mb-4">👥</span>
              <p className="text-muted-foreground dark:text-muted-foreground">No team members yet. Invite your first member.</p>
            </div>
          )}

          {members && members.length > 0 && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-secondary/30">
                  <TableRow className="hover:bg-transparent border-border/60">
                    <TableHead className="py-4 px-6 font-medium text-slate-600 dark:text-muted-foreground">Member</TableHead>
                    <TableHead className="py-4 px-6 font-medium text-slate-600 dark:text-muted-foreground w-[140px]">Active Tasks</TableHead>
                    <TableHead className="py-4 px-6 font-medium text-slate-600 dark:text-muted-foreground">Status</TableHead>
                    <TableHead className="py-4 px-6 font-medium text-slate-600 dark:text-muted-foreground text-center w-[160px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((m: TeamMember) => (
                    <TableRow
                      key={m.id}
                      onClick={() => { if (!m.isPending) navigate(`/leader/team/${m.id}`); }}
                      className={`border-border/60 transition-colors ${
                        m.isPending 
                          ? 'cursor-default opacity-70 bg-slate-50/30 dark:bg-slate-900/30' 
                          : 'cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      <TableCell className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <Avatar url={m.avatarUrl} name={m.name} isPending={m.isPending} />
                          <div>
                            <div className={`font-medium text-sm flex items-center gap-1.5 ${m.isPending ? 'text-muted-foreground dark:text-muted-foreground' : 'text-slate-900 dark:text-slate-100'}`}>
                              {m.name}
                              {m.isCoLeader && (
                                <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20 gap-1 py-0 px-1.5 text-[10px] font-semibold uppercase tracking-wide">
                                  <ShieldCheck className="h-2.5 w-2.5" /> Co-Leader
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground dark:text-muted-foreground">{m.email}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="py-4 px-6">
                        {m.isPending ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <ActiveTaskCount count={m.activeTasks ?? 0} />
                        )}
                      </TableCell>
                      <TableCell className="py-4 px-6">
                        <StatusBadge status={m.status} />
                      </TableCell>
                      <TableCell className="py-4 px-6 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {m.isPending ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                              title="Cancel invite"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingMember(m);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          ) : (
                            <>
                              {m.role === 'TEAM' && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={`h-8 w-8 ${m.isCoLeader ? 'text-blue-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30' : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30'}`}
                                  title={m.isCoLeader ? 'Remove Co-Leader role' : 'Make Co-Leader'}
                                  disabled={toggleCoLeaderMutation.isPending && coLeaderPendingId === m.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleCoLeaderMutation.mutate(m);
                                  }}
                                >
                                  {m.isCoLeader ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Edit member"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingMember(m);
                                  setEditName(m.name);
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                                title="Remove member"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeletingMember(m);
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Send message"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDm.mutate(m.id);
                                }}
                              >
                                <MessageSquare className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
                </div>
      </PageShell>

      <Dialog 
        open={showModal} 
        onOpenChange={(open) => {
          if (!open) {
            setShowModal(false);
            setInviteError('');
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px] bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="text-xl">Invite Team Member</DialogTitle>
            <DialogDescription className="text-muted-foreground dark:text-muted-foreground">
              Role: Team Member · Department: your department
            </DialogDescription>
          </DialogHeader>
          
          <form onSubmit={handleInviteSubmit} className="space-y-4 pt-4">
            {inviteError && (
              <div className="p-3 text-sm text-red-600 bg-red-50 dark:bg-red-500/10 dark:text-red-400 rounded-md border border-red-200 dark:border-red-500/20">
                {inviteError}
              </div>
            )}
            
            <div className="space-y-2">
              <Label htmlFor="invite-name">Full Name</Label>
              <Input
                id="invite-name"
                placeholder="Jane Smith"
                value={inviteName}
                onChange={e => setInviteName(e.target.value)}
                autoFocus
                className="bg-card text-card-foreground border-slate-300 dark:border-slate-700"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email Address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="jane@example.com"
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                className="bg-card text-card-foreground border-slate-300 dark:border-slate-700"
              />
            </div>

            <DialogFooter className="pt-4">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setShowModal(false)} 
                disabled={inviteMutation.isPending}
                className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={inviteMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {inviteMutation.isPending ? 'Sending…' : 'Send Invite'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Member Dialog */}
      <Dialog open={!!editingMember} onOpenChange={(open) => { if (!open) { setEditingMember(null); setEditName(''); } }}>
        <DialogContent className="sm:max-w-[425px] bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="text-xl">Edit Team Member</DialogTitle>
            <DialogDescription className="text-muted-foreground">Update the member's name.</DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => { e.preventDefault(); if (editName.trim()) updateMutation.mutate(); }} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Full Name</Label>
              <Input
                id="edit-name"
                placeholder="Full Name"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                autoFocus
                className="bg-card text-card-foreground border-slate-300 dark:border-slate-700"
              />
            </div>

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => { setEditingMember(null); setEditName(''); }}
                disabled={updateMutation.isPending}
                className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending || !editName.trim()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {updateMutation.isPending ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deletingMember} onOpenChange={(open) => { if (!open) setDeletingMember(null); }}>
        <DialogContent className="sm:max-w-[400px] bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="text-xl">{deletingMember?.isPending ? 'Cancel Invite' : 'Remove Member'}</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {deletingMember?.isPending
                ? <>Are you sure you want to cancel the invite for <strong>{deletingMember.email}</strong>?</>
                : <>Are you sure you want to remove <strong>{deletingMember?.name}</strong> from the department? This will deactivate their access.</>
              }
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingMember(null)}
              disabled={deleteMutation.isPending}
              className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleteMutation.isPending
                ? 'Removing…'
                : deletingMember?.isPending ? 'Cancel Invite' : 'Remove'
              }
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
