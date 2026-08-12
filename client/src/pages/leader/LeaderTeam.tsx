import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { leaderTeamApi, type TeamMember } from '../../api/leaderTeam';
import { leaderCoLeaderApi } from '../../api/leaderCoLeader';
import { departmentsApi } from '../../api/departments';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useOpenDm } from '../../hooks/useOpenDm';
import { useToast } from '../../components/ui/Toast';
import {
  MessageSquare, UserPlus, Pencil, Trash2, Users, ListChecks, ShieldCheck,
  ShieldOff, Search, LayoutGrid, LayoutList, Mail, CheckCircle2, Clock, UserCheck
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '../../components/ui/dialog';
import PageShell from '../../components/layout/PageShell';
import '../tasks.css';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function Avatar({ url, name, isPending }: { url: string | null; name: string; isPending?: boolean }) {
  const initials = name.split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        className={`w-9 h-9 rounded-full object-cover shadow-xs ring-1 ring-[var(--border)] ${isPending ? 'opacity-50 grayscale' : ''}`}
      />
    );
  }
  return (
    <div
      className={`w-9 h-9 rounded-full bg-[var(--bg-surface-2)] flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] ring-1 ring-[var(--border)] ${
        isPending ? 'opacity-50' : ''
      }`}
    >
      {initials}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--success-muted)] text-[var(--success)] border border-emerald-500/20 uppercase tracking-wide">
        <CheckCircle2 size={10} /> Active
      </span>
    );
  }
  if (status === 'INVITED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--warning-muted)] text-[var(--warning)] border border-amber-500/20 uppercase tracking-wide">
        <Clock size={10} /> Invited
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--bg-surface-2)] text-[var(--text-tertiary)] border border-[var(--border)] uppercase tracking-wide">
      Inactive
    </span>
  );
}

function ActiveTaskBadge({ count }: { count: number }) {
  if (count === 0) {
    return <span className="text-xs text-[var(--text-tertiary)] font-mono">0 tasks</span>;
  }
  return (
    <span
      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[var(--accent-glow)] bg-[var(--accent-muted)] text-xs font-semibold text-[var(--accent)] font-mono"
      title={`${count} task${count === 1 ? '' : 's'} in progress`}
    >
      <ListChecks size={12} />
      {count} active
    </span>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function LeaderTeam() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const openDm = useOpenDm();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<'ALL' | 'ACTIVE' | 'CO_LEADERS' | 'PENDING'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  const [showModal, setShowModal] = useState(false);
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

  // Calculate Summary Metrics
  const { totalMembers, activeMembers, coLeadersCount, totalActiveTasks } = useMemo(() => {
    if (!members) return { totalMembers: 0, activeMembers: 0, coLeadersCount: 0, totalActiveTasks: 0 };

    let active = 0;
    let coLeaders = 0;
    let tasks = 0;

    for (const m of members) {
      if (!m.isPending) active++;
      if (m.isCoLeader) coLeaders++;
      tasks += m.activeTasks ?? 0;
    }

    return {
      totalMembers: members.length,
      activeMembers: active,
      coLeadersCount: coLeaders,
      totalActiveTasks: tasks,
    };
  }, [members]);

  // Filtered members
  const filteredMembers = useMemo(() => {
    if (!members) return [];
    const q = search.toLowerCase().trim();

    return members.filter((m) => {
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (filterRole === 'ACTIVE') return !m.isPending;
      if (filterRole === 'CO_LEADERS') return m.isCoLeader;
      if (filterRole === 'PENDING') return m.isPending;

      return true;
    });
  }, [members, search, filterRole]);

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

  const [coLeaderPendingId, setCoLeaderPendingId] = useState<string | null>(null);
  const toggleCoLeaderMutation = useAppMutation({
    mutationFn: (member: TeamMember) =>
      member.isCoLeader ? leaderCoLeaderApi.revoke(member.id) : leaderCoLeaderApi.assign(member.id),
    successMessage: (data: { message: string }) => data.message,
    onMutate: (member: TeamMember) => {
      setCoLeaderPendingId(member.id);
    },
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
      const msg = 'Both name and email are required.';
      setInviteError(msg);
      toast.error(msg);
      return;
    }
    inviteMutation.mutate();
  };

  return (
    <PageShell title="My Team">
      <div className="max-w-[1280px] mx-auto w-full space-y-6">

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">My Department Team</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Manage department members, assign Co-Leaders, monitor workloads, and invite new members.
            </p>
          </div>

          <Button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
          >
            <UserPlus size={16} /> Invite Team Member
          </Button>
        </div>

        {/* Executive Stat Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Department Members</span>
              <Users size={16} className="text-[var(--text-tertiary)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-2">
              {deptInfo?.memberCount ?? totalMembers}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">
              {deptInfo?.departmentName ?? 'Your Department'}
            </div>
          </div>

          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Active Members</span>
              <UserCheck size={16} className="text-[var(--success)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--success)] mt-2">
              {activeMembers}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Active team capacity</div>
          </div>

          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Co-Leaders</span>
              <ShieldCheck size={16} className="text-[var(--accent)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--accent)] mt-2">
              {coLeadersCount}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Assigned task managers</div>
          </div>

          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Active Workload</span>
              <ListChecks size={16} className="text-[var(--warning)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-2">
              {totalActiveTasks}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Tasks in progress</div>
          </div>
        </div>

        {/* Filter, Search & View Controls */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pt-2 border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-3 flex-wrap flex-1">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                type="text"
                placeholder="Search member or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg pl-9 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)]">
              {(['ALL', 'ACTIVE', 'CO_LEADERS', 'PENDING'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setFilterRole(r)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    filterRole === r
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {r === 'ALL'
                    ? 'All Members'
                    : r === 'CO_LEADERS'
                    ? 'Co-Leaders'
                    : r.charAt(0) + r.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)]">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md transition-all ${
                viewMode === 'table'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
              }`}
              title="Table View"
            >
              <LayoutList size={16} />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-all ${
                viewMode === 'grid'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
              }`}
              title="Grid Card View"
            >
              <LayoutGrid size={16} />
            </button>
          </div>
        </div>

        {/* Members List Component */}
        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <div className="p-8 text-center text-[var(--danger)] bg-[var(--danger-muted)] border border-red-500/30 rounded-lg text-xs">
            Failed to load team members.
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-lg border border-[var(--border)]">
            <Users className="w-10 h-10 text-[var(--text-tertiary)] mb-3" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No members found</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm">
              {search
                ? `No members matching search "${search}".`
                : 'No members in this filter category.'}
            </p>
          </div>
        ) : viewMode === 'table' ? (
          /* Table View */
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Member Name & Email</th>
                    <th className="py-3 px-4">Workload</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredMembers.map((m: TeamMember) => (
                    <tr
                      key={m.id}
                      onClick={() => {
                        if (!m.isPending) navigate(`/leader/team/${m.id}`);
                      }}
                      className={`transition-colors ${
                        m.isPending
                          ? 'cursor-default opacity-70 bg-[var(--bg-base)]'
                          : 'cursor-pointer hover:bg-[var(--bg-surface-2)]'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar url={m.avatarUrl} name={m.name} isPending={m.isPending} />
                          <div>
                            <div className="font-semibold text-sm text-[var(--text-primary)] flex items-center gap-2">
                              <span>{m.name}</span>
                              {m.isCoLeader && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-muted)] text-[var(--accent)] border border-blue-500/20 uppercase tracking-wide">
                                  <ShieldCheck size={11} /> Co-Leader
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-[var(--text-secondary)] mt-0.5">{m.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {m.isPending ? (
                          <span className="text-xs text-[var(--text-tertiary)]">—</span>
                        ) : (
                          <ActiveTaskBadge count={m.activeTasks ?? 0} />
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <StatusBadge status={m.status} />
                      </td>

                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {m.isPending ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-[var(--text-tertiary)] hover:text-[var(--danger)] hover:bg-[var(--danger-muted)]"
                              title="Cancel Invite"
                              onClick={() => setDeletingMember(m)}
                            >
                              <Trash2 size={15} />
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]"
                                title="Send Direct Message"
                                onClick={() => openDm.mutate(m.id)}
                              >
                                <MessageSquare size={15} />
                              </Button>

                              {m.role === 'TEAM' && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={`h-8 w-8 ${
                                    m.isCoLeader
                                      ? 'text-[var(--accent)] hover:text-[var(--danger)] hover:bg-[var(--danger-muted)]'
                                      : 'text-[var(--text-tertiary)] hover:text-[var(--accent)] hover:bg-[var(--accent-muted)]'
                                  }`}
                                  title={m.isCoLeader ? 'Revoke Co-Leader Role' : 'Assign Co-Leader Role'}
                                  disabled={toggleCoLeaderMutation.isPending && coLeaderPendingId === m.id}
                                  onClick={() => toggleCoLeaderMutation.mutate(m)}
                                >
                                  {m.isCoLeader ? <ShieldOff size={15} /> : <ShieldCheck size={15} />}
                                </Button>
                              )}

                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]"
                                title="Edit Member Name"
                                onClick={() => {
                                  setEditingMember(m);
                                  setEditName(m.name);
                                }}
                              >
                                <Pencil size={15} />
                              </Button>

                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-[var(--text-tertiary)] hover:text-[var(--danger)] hover:bg-[var(--danger-muted)]"
                                title="Remove Member"
                                onClick={() => setDeletingMember(m)}
                              >
                                <Trash2 size={15} />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Card Grid View */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMembers.map((m: TeamMember) => (
              <div
                key={m.id}
                onClick={() => {
                  if (!m.isPending) navigate(`/leader/team/${m.id}`);
                }}
                className={`bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] p-5 space-y-4 transition-all hover:border-[var(--border-bright)] ${
                  m.isPending ? 'cursor-default opacity-80' : 'cursor-pointer'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar url={m.avatarUrl} name={m.name} isPending={m.isPending} />
                    <div>
                      <div className="font-semibold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                        {m.name}
                      </div>
                      <div className="text-xs font-mono text-[var(--text-secondary)] mt-0.5">{m.email}</div>
                    </div>
                  </div>

                  <StatusBadge status={m.status} />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                  <div>
                    {m.isCoLeader ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-muted)] text-[var(--accent)] border border-blue-500/20 uppercase tracking-wide">
                        <ShieldCheck size={11} /> Co-Leader
                      </span>
                    ) : (
                      <ActiveTaskBadge count={m.activeTasks ?? 0} />
                    )}
                  </div>

                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {!m.isPending && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs gap-1"
                        onClick={() => openDm.mutate(m.id)}
                      >
                        <MessageSquare size={13} /> Chat
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-[var(--text-tertiary)] hover:text-[var(--danger)]"
                      onClick={() => setDeletingMember(m)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>

      {/* Invite Team Member Dialog */}
      <Dialog
        open={showModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowModal(false);
            setInviteError('');
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px] bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border)]">
          <DialogHeader>
            <DialogTitle className="text-lg flex items-center gap-2">
              <UserPlus size={18} className="text-[var(--accent)]" />
              <span>Invite Team Member</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">
              Send an email invitation to join your department.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleInviteSubmit} className="space-y-4 pt-3">
            {inviteError && (
              <div className="p-3 text-xs text-[var(--danger)] bg-[var(--danger-muted)] rounded-md border border-red-500/20">
                {inviteError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="invite-name" className="text-xs font-semibold text-[var(--text-secondary)]">Full Name</Label>
              <Input
                id="invite-name"
                placeholder="Jane Smith"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                autoFocus
                className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-email" className="text-xs font-semibold text-[var(--text-secondary)]">Email Address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="jane@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
              />
            </div>

            <DialogFooter className="pt-3 border-t border-[var(--border)]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowModal(false)}
                disabled={inviteMutation.isPending}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={inviteMutation.isPending}
                className="text-xs bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
              >
                {inviteMutation.isPending ? 'Sending Invite...' : 'Send Invite'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Member Name Dialog */}
      <Dialog
        open={!!editingMember}
        onOpenChange={(open) => {
          if (!open) {
            setEditingMember(null);
            setEditName('');
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px] bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border)]">
          <DialogHeader>
            <DialogTitle className="text-lg">Edit Team Member</DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">Update the member's display name.</DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editName.trim()) updateMutation.mutate();
            }}
            className="space-y-4 pt-3"
          >
            <div className="space-y-1.5">
              <Label htmlFor="edit-name" className="text-xs font-semibold text-[var(--text-secondary)]">Full Name</Label>
              <Input
                id="edit-name"
                placeholder="Full Name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                autoFocus
                className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
              />
            </div>

            <DialogFooter className="pt-3 border-t border-[var(--border)]">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingMember(null);
                  setEditName('');
                }}
                disabled={updateMutation.isPending}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending || !editName.trim()}
                className="text-xs bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete / Cancel Confirmation Dialog */}
      <Dialog open={!!deletingMember} onOpenChange={(open) => { if (!open) setDeletingMember(null); }}>
        <DialogContent className="sm:max-w-[400px] bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border)]">
          <DialogHeader>
            <DialogTitle className="text-lg">{deletingMember?.isPending ? 'Cancel Invite' : 'Remove Member'}</DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">
              {deletingMember?.isPending ? (
                <>Are you sure you want to cancel the invitation for <strong>{deletingMember.email}</strong>?</>
              ) : (
                <>Are you sure you want to remove <strong>{deletingMember?.name}</strong> from the department?</>
              )}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-3 border-t border-[var(--border)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingMember(null)}
              disabled={deleteMutation.isPending}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
              className="text-xs bg-[var(--danger)] hover:bg-red-700 text-white"
            >
              {deleteMutation.isPending ? 'Processing...' : deletingMember?.isPending ? 'Cancel Invite' : 'Remove'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
