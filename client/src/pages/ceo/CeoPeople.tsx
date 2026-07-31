import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Users, Upload, Link, Loader2, Trash2 } from 'lucide-react';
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
import '../phase6.css';
import '../tasks.css';

/** Bucket label for people who have no department set. */
const UNASSIGNED = 'Unassigned';

function StatusDot({ status }: { status: UserListItem['status'] }) {
  const cls = status === 'ACTIVE' ? 'people-card__status-dot--active' : status === 'INVITED' ? 'people-card__status-dot--invited' : 'people-card__status-dot--suspended';
  return <span className={`people-card__status-dot ${cls}`} />;
}

export default function CeoPeople() {
  const queryClient = useQueryClient();
  const navigate    = useNavigate();
  const { user }    = useAuth();
  const openDm      = useOpenDm();
  const toast       = useToast();

  const [filterDept, setFilterDept] = useState('all');
  const [search, setSearch]         = useState('');
  
  // Invite Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'LEADER' | 'TEAM'>('TEAM');
  const [inviteDept, setInviteDept] = useState('');
  const [inviteError, setInviteError] = useState('');

  // Edit User Modal State
  const [editingUser, setEditingUser] = useState<UserListItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editRole, setEditRole] = useState<'CEO' | 'MD' | 'LEADER' | 'TEAM'>('TEAM');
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
    } catch (err) {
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

  const inviteMutation = useAppMutation({
    mutationFn: () => ceoPeopleApi.inviteUser({ name: inviteName.trim(), email: inviteEmail.trim(), role: inviteRole, departmentId: inviteDept }),
    successMessage: () => `Invite sent to ${inviteEmail.trim()}!`,
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'people'] });
      setIsModalOpen(false);
      setInviteName(''); setInviteEmail(''); setInviteRole('TEAM'); setInviteDept(''); setInviteError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setInviteError(err.response?.data?.message ?? 'Failed to send invite');
    },
  });

  const updateMutation = useAppMutation({
    mutationFn: () => ceoPeopleApi.updateUser(editingUser!.id, {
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

  const filtered = useMemo(() => {
    if (!people) return [];
    const q = search.toLowerCase().trim();
    return q ? people.filter(p => (p.name ?? '').toLowerCase().includes(q) || (p.email ?? '').toLowerCase().includes(q)) : people;
  }, [people, search]);

  /**
   * People grouped into one section per department.
   *
   * Ordering is deliberate: departments follow the order returned by the
   * departments query (so it matches every other department list in the app),
   * any department present on a person but missing from that list is appended,
   * and people with no department land in a trailing "Unassigned" group rather
   * than being dropped.
   */
  const grouped = useMemo(() => {
    const byDept = new Map<string, UserListItem[]>();
    for (const p of filtered) {
      const key = p.departmentName ?? UNASSIGNED;
      const list = byDept.get(key);
      if (list) list.push(p);
      else byDept.set(key, [p]);
    }

    const ordered: { name: string; color?: string; people: UserListItem[] }[] = [];
    for (const d of departments ?? []) {
      const list = byDept.get(d.name);
      if (list) {
        ordered.push({ name: d.name, color: d.color, people: list });
        byDept.delete(d.name);
      }
    }
    // Anything left: departments not in the list, then Unassigned last.
    for (const [name, list] of byDept) {
      if (name !== UNASSIGNED) ordered.push({ name, people: list });
    }
    const unassigned = byDept.get(UNASSIGNED);
    if (unassigned) ordered.push({ name: UNASSIGNED, people: unassigned });

    for (const g of ordered) g.people.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
    return ordered;
  }, [filtered, departments]);

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim() || !inviteDept) { setInviteError('All fields are required.'); return; }
    setInviteError(''); inviteMutation.mutate(undefined as any);
  };

  const handleCardClick = (p: UserListItem) => {
    // Allow editing invited users as well
    setEditingUser(p);
    setEditName(p.name);
    setEditEmail(p.email);
    setEditAvatarUrl(p.avatarUrl || '');
    setEditRole(p.role);
    
    const matchedDept = departments?.find(d => d.name === p.departmentName);
    setEditDeptId(matchedDept ? matchedDept.id : '');
    setEditStatus(p.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE');
    setEditPassword('');
    setEditError('');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) { setEditError('Name is required.'); return; }
    if (!editEmail.trim()) { setEditError('Email is required.'); return; }
    setEditError('');
    updateMutation.mutate(undefined as any);
  };

  return (
    <>
      <PageShell title="Team Directory">
        <div className="p6-page p6-page--wide">
          {/* Header */}
          <div className="p6-header" style={{ marginBottom: 24 }}>
            <div className="p6-header__left">
              <h1>Team Directory</h1>
              <p>Manage and view all registered users and pending invitations</p>
            </div>
            <div className="p6-header__actions">
              <button className="tasks-btn tasks-btn--primary" onClick={() => setIsModalOpen(true)}>
                <Plus size={14} /> Invite Member
              </button>
            </div>
          </div>

          {/* Filters */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 24 }}>
            {/* Search */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 6, padding: '0 10px', height: 32 }}>
              <Search size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
              <input
                type="text"
                placeholder="Search members by name or email..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ background: 'none', border: 'none', outline: 'none', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', width: 240 }}
              />
            </div>

            {/* Dept Dropdown */}
            <select
              value={filterDept}
              onChange={e => setFilterDept(e.target.value)}
              style={{ height: 32, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}
            >
              <option value="all">All Departments</option>
              {departments?.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>

            {filterDept !== 'all' && (
              <button
                className="tasks-btn tasks-btn--ghost text-xs"
                style={{ width: 'auto', height: 32 }}
                onClick={() => {
                  navigate(`/om/reports?tab=leave&deptId=${filterDept}`);
                }}
              >
                Leave Report
              </button>
            )}
          </div>

          {/* Error or Loading */}
          {isLoading && <PeopleCardSkeleton count={8} />}
          {error && <div className="p6-error">Error loading people directory.</div>}

          {!isLoading && filtered.length === 0 && (
            <div className="p6-empty"><div className="p6-empty__icon"><Users size={36} /></div><div className="p6-empty__title">No members found</div></div>
          )}

          {filtered.length > 0 && (
            <div className="dept-sections">
              {grouped.map((group) => (
                <section key={group.name} className="dept-section">
                  <header className="dept-section__head">
                    <span
                      className="dept-section__swatch"
                      style={{ background: group.color ?? 'var(--text-tertiary)' }}
                    />
                    <h2 className="dept-section__title">{group.name}</h2>
                    <span className="dept-section__count">{group.people.length}</span>
                  </header>

                  <div className="people-grid">
                    {group.people.map((p: UserListItem) => (
                      <div
                        key={p.id}
                        className={`people-card${p.status === 'SUSPENDED' ? ' people-card--suspended' : ''}`}
                        id={`people-card-${p.id}`}
                        onClick={() => handleCardClick(p)}
                        style={{ cursor: 'pointer' }}
                      >
                        <div className="people-card__avatar-wrap">
                          <GAvatar src={p.avatarUrl} name={p.name} size="xl" />
                          <StatusDot status={p.status} />
                        </div>
                        <div className="people-card__name">{p.name}</div>
                        <div className="people-card__email">{p.email}</div>
                        <div className="people-card__badges">
                          <span className="people-card__badge people-card__badge--role">{p.role}</span>
                          {/* Department badge is redundant inside a department
                              section — the heading already says it. */}
                          {p.status === 'SUSPENDED' && <span className="people-card__badge people-card__badge--susp">Suspended</span>}
                        </div>
                        {p.id !== user?.id && (
                          <button
                            className="people-card__view-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDm.mutate(p.id);
                            }}
                          >
                            Message →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </PageShell>

      {/* Invite modal */}
      {isModalOpen && (
        <div className="p7-modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()}>
            <h3 className="p7-modal__title">Invite New Member</h3>
            <p className="p7-modal__sub">An invite link will be sent to their email.</p>
            {inviteError && <div style={{ color: 'var(--danger)', fontSize: 12, fontFamily: 'var(--font-sans)', padding: '6px 10px', background: 'rgba(255,92,92,0.1)', borderRadius: 'var(--radius-sm)', marginBottom: 10 }}>{inviteError}</div>}
            <form onSubmit={handleInviteSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[['Full Name', 'text', inviteName, setInviteName] as const, ['Email Address', 'email', inviteEmail, setInviteEmail] as const].map(([label, type, val, setter]) => (
                <label key={label} style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {label}
                  <input type={type} required value={val} onChange={e => setter(e.target.value)}
                    style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
                </label>
              ))}
              <label className="p7-modal__select-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Role
                <select className="p7-modal__select" value={inviteRole} onChange={e => setInviteRole(e.target.value as 'LEADER' | 'TEAM')}
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                  <option value="TEAM">Team Member</option>
                  <option value="LEADER">Leader</option>
                </select>
              </label>
              <label className="p7-modal__select-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Department <span style={{ color: 'var(--danger)' }}>*</span>
                <select className="p7-modal__select" value={inviteDept} onChange={e => setInviteDept(e.target.value)}
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                  <option value="">Select department…</option>
                  {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
              <div className="p7-modal__footer">
                <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={inviteMutation.isPending}>
                  {inviteMutation.isPending ? 'Sending…' : 'Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit user modal */}
      {editingUser && (
        <div className="p7-modal-overlay" onClick={() => setEditingUser(null)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <h3 className="p7-modal__title">Edit Member</h3>
            <p className="p7-modal__sub">Modify profile details, credentials, and access role.</p>
            {editError && <div style={{ color: 'var(--danger)', fontSize: 12, fontFamily: 'var(--font-sans)', padding: '6px 10px', background: 'rgba(255,92,92,0.1)', borderRadius: 'var(--radius-sm)', marginBottom: 10 }}>{editError}</div>}
            
            <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
              {/* Name */}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Full Name
                <input type="text" required value={editName} onChange={e => setEditName(e.target.value)}
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
              </label>

              {/* Email */}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Email Address
                <input type="email" required value={editEmail} onChange={e => setEditEmail(e.target.value)}
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
              </label>

              {/* Avatar Photo URL */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Avatar Photo
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 6, padding: 8 }}>
                  <GAvatar src={editAvatarUrl} name={editName} size="lg" />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <label className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', margin: 0, padding: '0 10px' }}>
                        {uploadingAvatar ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                        {uploadingAvatar ? 'Uploading...' : 'Upload Image'}
                        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarUpload} disabled={uploadingAvatar} />
                      </label>
                      {editAvatarUrl && (
                        <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 28, fontSize: 12, padding: '0 10px', color: 'var(--danger)' }} onClick={() => setEditAvatarUrl('')}>
                          Remove
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-surface-3)', border: '1px solid var(--border)', borderRadius: 4, padding: '0 8px', height: 28 }}>
                      <Link size={11} style={{ color: 'var(--text-tertiary)' }} />
                      <input
                        type="text"
                        placeholder="Or paste image URL link..."
                        value={editAvatarUrl}
                        onChange={e => setEditAvatarUrl(e.target.value)}
                        style={{ background: 'none', border: 'none', outline: 'none', fontSize: 12, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', width: '100%' }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Password */}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                New Password
                <input type="password" placeholder="Leave blank to keep current" value={editPassword} onChange={e => setEditPassword(e.target.value)}
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {/* Role */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Role
                  <select value={editRole} onChange={e => setEditRole(e.target.value as any)}
                    style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                    <option value="TEAM">TEAM</option>
                    <option value="LEADER">LEADER</option>
                    <option value="MD">MD</option>
                    <option value="CEO">CEO</option>
                  </select>
                </label>

                {/* Department */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Department
                  <select value={editDeptId} onChange={e => setEditDeptId(e.target.value)}
                    style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                    <option value="">None</option>
                    {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </label>
              </div>

              {/* Status */}
              {editingUser.id !== user?.id && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Account Status
                  <select value={editStatus} onChange={e => setEditStatus(e.target.value as any)}
                    style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                    <option value="ACTIVE">ACTIVE (Enabled)</option>
                    <option value="SUSPENDED">SUSPENDED (Disabled)</option>
                  </select>
                </label>
              )}

              <div className="p7-modal__footer" style={{ marginTop: 10, justifyContent: 'space-between' }}>
                <div>
                  {editingUser.id !== user?.id && (
                    <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', color: 'var(--danger)' }} onClick={() => setShowDeleteConfirm(true)}>
                      <Trash2 size={13} /> Delete
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setEditingUser(null)}>Cancel</button>
                  <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={updateMutation.isPending}>
                    {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {showDeleteConfirm && editingUser && (
        <div className="p7-modal-overlay" onClick={() => setShowDeleteConfirm(false)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <h3 className="p7-modal__title">Delete Member</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)', lineHeight: 1.5, margin: '8px 0 16px' }}>
              Are you sure you want to permanently delete <strong>{editingUser.name}</strong>? They will be removed from the department and lose access. This action cannot be undone.
            </p>
            <div className="p7-modal__footer">
              <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
              <button type="button" className="tasks-btn tasks-btn--primary" style={{ width: 'auto', background: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => deleteMutation.mutate(undefined as any)} disabled={deleteMutation.isPending}>
                {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
