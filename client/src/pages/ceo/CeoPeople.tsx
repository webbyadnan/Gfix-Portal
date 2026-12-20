import { useState, useMemo, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Search, UserPlus, Users, Upload, Loader2, Trash2, Building2, UserCheck,
  Clock, Shield, MessageSquare, Pencil, CheckCircle2, AlertCircle, UserX
} from 'lucide-react';
import { ceoPeopleApi, type UserListItem } from '../../api/ceoPeople';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { useOpenDm } from '../../hooks/useOpenDm';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../../components/ui/GAvatar';
import { PeopleCardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { apiClient } from '../../api/client';
import PageShell from '../../components/layout/PageShell';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '../../components/ui/dialog';
import '../phase6.css';
import '../tasks.css';

const UNASSIGNED = 'Unassigned';

function StatusDot({ status }: { status: UserListItem['status'] }) {
  const isOk = status === 'ACTIVE';
  const isInv = status === 'INVITED';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
        isOk
          ? 'bg-[var(--success-muted)] text-[var(--success)] border border-emerald-500/20'
          : isInv
          ? 'bg-[var(--warning-muted)] text-[var(--warning)] border border-amber-500/20'
          : 'bg-[var(--danger-muted)] text-[var(--danger)] border border-red-500/20'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          isOk ? 'bg-[var(--success)]' : isInv ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'
        }`}
      />
      {status.toLowerCase()}
    </span>
  );
}

/**
 * Co-Leader is stored as `role: TEAM` + `isCoLeader: true`, but the directory
 * presents it as its own role. Single source of truth for that projection.
 */
function displayRole(p: Pick<UserListItem, 'role' | 'isCoLeader'>): UserListItem['role'] | 'CO-LEADER' {
  return p.isCoLeader && p.role === 'TEAM' ? 'CO-LEADER' : p.role;
}

function RoleBadge({ role }: { role: UserListItem['role'] | 'CO-LEADER' }) {
  const config = {
    CEO: { label: 'CEO', bg: 'bg-purple-500/10 text-purple-600 border-purple-500/20' },
    MD: { label: 'MD', bg: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20' },
    LEADER: { label: 'Leader', bg: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
    'CO-LEADER': { label: 'Co-Leader', bg: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20' },
    TEAM: { label: 'Team', bg: 'bg-slate-500/10 text-slate-600 border-slate-500/20' },
  };
  const cfg = config[role] || config.TEAM;

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${cfg.bg}`}>
      {cfg.label}
    </span>
  );
}

export default function CeoPeople() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const openDm = useOpenDm();
  const toast = useToast();

  const [filterDept, setFilterDept] = useState('all');
  const [search, setSearch] = useState('');

  // Invite Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'LEADER' | 'TEAM'>('TEAM');
  const [inviteDept, setInviteDept] = useState('');
  const [inviteError, setInviteError] = useState('');

  // Deep link from an empty department card's "Add members" action: open the
  // invite dialog with that department preselected.
  useEffect(() => {
    const state = location.state as { inviteDepartmentId?: string } | null;
    if (!state?.inviteDepartmentId) return;
    setInviteDept(state.inviteDepartmentId);
    setInviteRole('TEAM');
    setInviteError('');
    setIsModalOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  // Edit User Modal State
  const [editingUser, setEditingUser] = useState<UserListItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editRole, setEditRole] = useState<'CEO' | 'MD' | 'LEADER' | 'TEAM' | 'CO-LEADER'>('TEAM');
  const [editDeptId, setEditDeptId] = useState('');
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'SUSPENDED'>('ACTIVE');
  const [editPassword, setEditPassword] = useState('');
  const [editError, setEditError] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await apiClient.post<{ url: string }>('/api/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setEditAvatarUrl(data.url);
      toast.success('Avatar uploaded successfully!');
    } catch {
      toast.error('Failed to upload image.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const { data: people, isLoading, error } = useQuery({
    queryKey: ['ceo', 'people', filterDept],
    queryFn: () => ceoPeopleApi.getPeople(filterDept),
  });

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
  });

  // Calculate Metrics
  const metrics = useMemo(() => {
    if (!people) return { total: 0, active: 0, invited: 0, suspended: 0, deptCount: departments?.length || 0 };
    let act = 0;
    let inv = 0;
    let sus = 0;
    for (const p of people) {
      if (p.status === 'ACTIVE') act++;
      if (p.status === 'INVITED') inv++;
      if (p.status === 'SUSPENDED') sus++;
    }
    return {
      total: people.length,
      active: act,
      invited: inv,
      suspended: sus,
      deptCount: departments?.length || 0,
    };
  }, [people, departments]);

  const inviteMutation = useAppMutation({
    mutationFn: () =>
      ceoPeopleApi.inviteUser({
        name: inviteName.trim(),
        email: inviteEmail.trim(),
        role: inviteRole,
        departmentId: inviteDept,
      }),
    successMessage: () => `Invite sent to ${inviteEmail.trim()}!`,
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'people'] });
      setIsModalOpen(false);
      setInviteName('');
      setInviteEmail('');
      setInviteRole('TEAM');
      setInviteDept('');
      setInviteError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setInviteError(err.response?.data?.message ?? 'Failed to send invite');
    },
  });

  const updateMutation = useAppMutation({
    mutationFn: () =>
      ceoPeopleApi.updateUser(editingUser!.id, {
        name: editName.trim(),
        email: editEmail.trim(),
        avatarUrl: editAvatarUrl.trim() || null,
        password: editPassword.trim() || undefined,
        role: editRole,
        departmentId: editDeptId || null,
        status: editStatus,
      }),
    successMessage: () => 'User updated successfully.',
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'people'] });
      setEditingUser(null);
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setEditError(err.response?.data?.message ?? 'Failed to update user');
    },
  });

  const deleteMutation = useAppMutation({
    mutationFn: () => ceoPeopleApi.deleteUser(editingUser!.id),
    successMessage: () => 'User deleted successfully.',
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'people'] });
      setEditingUser(null);
      setShowDeleteConfirm(false);
    },
  });

  // Quick Active/Suspend toggle from each member card's dropdown
  const statusToggleMutation = useAppMutation({
    mutationFn: ({ userId, status }: { userId: string; status: 'ACTIVE' | 'SUSPENDED' }) =>
      ceoPeopleApi.updateUserStatus(userId, status),
    successMessage: (_data, vars) =>
      vars.status === 'SUSPENDED'
        ? 'User suspended. They have been emailed and signed out.'
        : 'User reactivated successfully.',
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'people'] });
    },
  });

  const filtered = useMemo(() => {
    if (!people) return [];
    const q = search.toLowerCase().trim();
    return q
      ? people.filter(
          (p) =>
            (p.name ?? '').toLowerCase().includes(q) ||
            (p.email ?? '').toLowerCase().includes(q)
        )
      : people;
  }, [people, search]);

  const grouped = useMemo(() => {
    const byDept = new Map<string, UserListItem[]>();
    for (const p of filtered) {
      const key = p.departmentName ?? UNASSIGNED;
      const list = byDept.get(key);
      if (list) list.push(p);
      else byDept.set(key, [p]);
    }

    const order: string[] = [];
    if (departments) {
      for (const d of departments) order.push(d.name);
    }
    for (const key of byDept.keys()) {
      if (key !== UNASSIGNED && !order.includes(key)) order.push(key);
    }
    if (byDept.has(UNASSIGNED)) order.push(UNASSIGNED);

    return order
      .filter((deptName) => byDept.has(deptName))
      .map((deptName) => {
        const deptObj = departments?.find((d) => d.name === deptName);
        return {
          name: deptName,
          color: deptObj?.color ?? '#8892AA',
          leadName: deptObj?.leadName ?? null,
          members: byDept.get(deptName)!,
        };
      });
  }, [filtered, departments]);

  const handleOpenEdit = (p: UserListItem) => {
    setEditingUser(p);
    setEditName(p.name ?? '');
    setEditEmail(p.email ?? '');
    setEditAvatarUrl(p.avatarUrl ?? '');
    setEditRole(displayRole(p) as any);
    setEditDeptId(p.departmentId ?? departments?.find((d) => d.name === p.departmentName)?.id ?? '');
    setEditStatus((p.status as any) === 'INVITED' ? 'ACTIVE' : (p.status as any));
    setEditPassword('');
    setEditError('');
  };

  return (
    <PageShell title="People & Organization Directory">
      <div className="max-w-[1280px] mx-auto w-full space-y-6">

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              People Directory
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Organization-wide member roster, department assignments, and access permissions.
            </p>
          </div>

          <Button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs"
          >
            <UserPlus size={15} /> Invite Member
          </Button>
        </div>

        {/* Metric Overview Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Total Members</span>
              <Users size={16} className="text-[var(--text-tertiary)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-2">
              {metrics.total}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Company-wide roster</div>
          </div>

          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Active Accounts</span>
              <UserCheck size={16} className="text-[var(--success)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--success)] mt-2">
              {metrics.active}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Active logged-in staff</div>
          </div>

          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Suspended Accounts</span>
              <UserX size={16} className={metrics.suspended > 0 ? 'text-[var(--danger)]' : 'text-[var(--text-tertiary)]'} />
            </div>
            <div className={`text-2xl font-bold font-mono mt-2 ${metrics.suspended > 0 ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]'}`}>
              {metrics.suspended}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Blocked from signing in</div>
          </div>

          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Departments</span>
              <Building2 size={16} className="text-[var(--accent)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--accent)] mt-2">
              {metrics.deptCount}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Registered teams</div>
          </div>

          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] flex flex-col justify-between min-h-[96px]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Pending Invites</span>
              <Clock size={16} className="text-[var(--warning)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--warning)] mt-2">
              {metrics.invited}
            </div>
            <div className="text-xs text-[var(--text-tertiary)] mt-1">Awaiting registration</div>
          </div>
        </div>

        {/* Search & Department Filters */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-2 border-b border-[var(--border)] pb-4">
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <div className="fw"><input
              type="text"
              placeholder="Search member by name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg pl-9 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
            /></div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Dept:</span>
            <div className="fw" style={{ '--dl': '-2s', minWidth: 160 } as React.CSSProperties}>
              <select
                data-dropdown
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
              >
                <option value="all">All Departments</option>
                {departments?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Grouped Department Roster */}
        {isLoading ? (
          <PeopleCardSkeleton />
        ) : error ? (
          <div className="p-4 bg-[var(--danger-muted)] text-[var(--danger)] border border-red-500/20 rounded-md text-xs">
            Failed to load people directory.
          </div>
        ) : grouped.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-lg border border-[var(--border)]">
            <Users className="w-10 h-10 text-[var(--text-tertiary)] mb-3" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No members found</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              No directory entries matching search criteria.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map((group) => (
              <div key={group.name} className="space-y-4">
                
                {/* Department Section Header */}
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: group.color }} />
                    <h2 className="text-base font-bold text-[var(--text-primary)]">{group.name}</h2>
                    {group.leadName && (
                      <span className="text-xs text-[var(--text-secondary)] font-medium">
                        · Lead: <strong className="text-[var(--text-primary)]">{group.leadName}</strong>
                      </span>
                    )}
                  </div>

                  <span className="text-xs font-mono text-[var(--text-tertiary)]">
                    {group.members.length} member{group.members.length === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Member Card Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {group.members.map((p) => {
                    const isSelf = p.id === user?.id;

                    return (
                      <div
                        key={p.id}
                        className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-bright)] transition-all"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <GAvatar size="md" name={p.name} src={p.avatarUrl} />
                            <div>
                              <div className="font-semibold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                                <span>{p.name}</span>
                                {isSelf && (
                                  <span className="text-[10px] text-[var(--accent)] font-mono font-semibold">(You)</span>
                                )}
                              </div>
                              <div className="text-xs font-mono text-[var(--text-secondary)] mt-0.5">
                                {p.email}
                              </div>
                            </div>
                          </div>

                          <StatusDot status={p.status} />
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                          <RoleBadge role={displayRole(p)} />

                          <div className="flex items-center gap-1.5">
                            {!isSelf && p.status !== 'INVITED' && (
                              <div className="fw fw--auto fw--surface2">
                              <select
                                value={p.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE'}
                                disabled={statusToggleMutation.isPending}
                                onChange={(e) => {
                                  const next = e.target.value as 'ACTIVE' | 'SUSPENDED';
                                  if (next !== p.status) {
                                    statusToggleMutation.mutate({ userId: p.id, status: next });
                                  }
                                }}
                                className="h-7 rounded-md border border-[var(--border)] bg-[var(--bg-surface-2)] px-1.5 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                title="Set account status"
                                aria-label={`Account status for ${p.name}`}
                              >
                                <option value="ACTIVE">Active</option>
                                <option value="SUSPENDED">Suspended</option>
                              </select>
                              </div>
                            )}

                            {!isSelf && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs gap-1"
                                onClick={() => openDm.mutate(p.id)}
                              >
                                <MessageSquare size={12} /> Chat
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                              onClick={() => handleOpenEdit(p)}
                              title="Edit User"
                            >
                              <Pencil size={13} />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

              </div>
            ))}
          </div>
        )}

      </div>

      {/* Invite Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[440px] bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border)]">
          <DialogHeader>
            <DialogTitle className="text-lg flex items-center gap-2">
              <UserPlus size={18} className="text-[var(--accent)]" />
              <span>Invite New Team Member</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">
              Send an invitation email to add a staff member to the portal.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (inviteName.trim() && inviteEmail.trim()) inviteMutation.mutate();
            }}
            className="space-y-4 pt-3"
          >
            {inviteError && (
              <div className="p-3 text-xs text-[var(--danger)] bg-[var(--danger-muted)] border border-red-500/20 rounded-md">
                {inviteError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--text-secondary)]">Full Name</Label>
              <Input
                placeholder="Jane Smith"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--text-secondary)]">Email Address</Label>
              <Input
                type="email"
                placeholder="jane@agency.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--text-secondary)]">Role</Label>
                <div className="fw">
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as any)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="TEAM">Team Member</option>
                  <option value="LEADER">Leader</option>
                </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--text-secondary)]">Department</Label>
                <div className="fw">
                <select
                  value={inviteDept}
                  onChange={(e) => setInviteDept(e.target.value)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="">None / Unassigned</option>
                  {departments?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-3 border-t border-[var(--border)]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={inviteMutation.isPending}
                className="text-xs bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
              >
                {inviteMutation.isPending ? 'Sending...' : 'Send Invitation'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={!!editingUser} onOpenChange={(open) => { if (!open) setEditingUser(null); }}>
        <DialogContent className="sm:max-w-[480px] bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border)]">
          <DialogHeader>
            <DialogTitle className="text-lg">Edit User Details</DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">
              Modify account attributes, role, department, or password.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editingUser) updateMutation.mutate();
            }}
            className="space-y-4 pt-3"
          >
            {editError && (
              <div className="p-3 text-xs text-[var(--danger)] bg-[var(--danger-muted)] border border-red-500/20 rounded-md">
                {editError}
              </div>
            )}

            <div className="flex items-center gap-4 p-3 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg">
              <GAvatar size="md" name={editName || 'User'} src={editAvatarUrl} />
              <div className="flex-1">
                <Label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                  Avatar Image
                </Label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  disabled={uploadingAvatar}
                  className="text-xs text-[var(--text-secondary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--text-secondary)]">Full Name</Label>
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--text-secondary)]">Email Address</Label>
                <Input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--text-secondary)]">Role</Label>
                <div className="fw">
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as any)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="TEAM">Team Member</option>
                  {editingUser?.status !== 'INVITED' && (
                    <option value="CO-LEADER">Co-Leader (department tasks)</option>
                  )}
                  <option value="LEADER">Leader</option>
                  <option value="MD">Managing Director (MD)</option>
                  <option value="CEO">CEO</option>
                </select>
                </div>
                {editingUser?.status !== 'INVITED' && (
                  <p className="text-[10px] text-[var(--text-tertiary)] leading-snug">
                    Co-Leaders get task-level powers scoped to their department — no team management, reviews, or projects.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--text-secondary)]">Department</Label>
                <div className="fw">
                <select
                  value={editDeptId}
                  onChange={(e) => setEditDeptId(e.target.value)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="">Unassigned</option>
                  {departments?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--text-secondary)]">
                Reset Password (Optional)
              </Label>
              <Input
                type="password"
                placeholder="Leave blank to keep unchanged..."
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                className="bg-[var(--bg-surface)] text-xs border-[var(--border)]"
              />
            </div>

            <DialogFooter className="pt-3 border-t border-[var(--border)] flex justify-between items-center">
              <Button
                type="button"
                variant="destructive"
                className="text-xs bg-[var(--danger)] hover:bg-red-700 text-white"
                onClick={() => setShowDeleteConfirm(true)}
              >
                Delete Account
              </Button>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingUser(null)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="text-xs bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white"
                >
                  {updateMutation.isPending ? 'Saving...' : 'Save User'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete User Confirmation */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="sm:max-w-[400px] bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border)]">
          <DialogHeader>
            <DialogTitle className="text-lg">Confirm Account Deletion</DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-secondary)]">
              Are you sure you want to permanently delete <strong>{editingUser?.name}</strong>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-3 border-t border-[var(--border)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowDeleteConfirm(false)}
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
              {deleteMutation.isPending ? 'Deleting...' : 'Permanently Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </PageShell>
  );
}
