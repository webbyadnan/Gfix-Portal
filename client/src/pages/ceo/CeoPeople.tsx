import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Users } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoPeopleApi, type UserListItem } from '../../api/ceoPeople';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { useOpenDm } from '../../hooks/useOpenDm';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import '../phase6.css';

function StatusDot({ status }: { status: UserListItem['status'] }) {
  const cls = status === 'ACTIVE' ? 'people-card__status-dot--active' : status === 'INVITED' ? 'people-card__status-dot--invited' : 'people-card__status-dot--suspended';
  return <span className={`people-card__status-dot ${cls}`} />;
}

export default function CeoPeople() {
  const queryClient = useQueryClient();
  const navigate    = useNavigate();
  const { user }    = useAuth();
  const openDm      = useOpenDm();

  const [filterDept, setFilterDept] = useState('all');
  const [search, setSearch]         = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'LEADER' | 'TEAM'>('TEAM');
  const [inviteDept, setInviteDept] = useState('');
  const [inviteError, setInviteError] = useState('');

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

  const filtered = useMemo(() => {
    if (!people) return [];
    const q = search.toLowerCase().trim();
    return q ? people.filter(p => p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)) : people;
  }, [people, search]);

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim() || !inviteDept) { setInviteError('All fields are required.'); return; }
    setInviteError(''); inviteMutation.mutate(undefined as any);
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="People Directory" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">
            {/* Header */}
            <div className="p6-header">
              <div className="p6-header__left"><h1>People Directory</h1><p>All members across your organisation</p></div>
              <button id="btn-invite-user" className="tasks-btn tasks-btn--primary" style={{ width: 'auto', height: 34, display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => setIsModalOpen(true)}>
                <Plus size={14} /> Invite User
              </button>
            </div>

            {/* Toolbar */}
            <div className="people-toolbar">
              <div className="people-search">
                <Search size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                <input placeholder="Search members…" value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <select value={filterDept} onChange={e => setFilterDept(e.target.value)}
                style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                <option value="all">All Departments</option>
                {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {error     && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load people.</div>}

            {!isLoading && filtered.length === 0 && (
              <div className="p6-empty"><div className="p6-empty__icon"><Users size={36} /></div><div className="p6-empty__title">No members found</div></div>
            )}

            {filtered.length > 0 && (
              <div className="people-grid">
                {filtered.map((p: UserListItem) => (
                  <div key={p.id} className={`people-card${p.status === 'SUSPENDED' ? ' people-card--suspended' : ''}`} id={`people-card-${p.id}`}>
                    <div className="people-card__avatar-wrap">
                      <GAvatar src={p.avatarUrl} name={p.name} size="xl" />
                      <StatusDot status={p.status} />
                    </div>
                    <div className="people-card__name">{p.name}</div>
                    <div className="people-card__email">{p.email}</div>
                    <div className="people-card__badges">
                      <span className="people-card__badge people-card__badge--role">{p.role}</span>
                      {p.departmentName && <span className="people-card__badge people-card__badge--dept">{p.departmentName}</span>}
                      {p.status === 'SUSPENDED' && <span className="people-card__badge people-card__badge--susp">Suspended</span>}
                    </div>
                    {p.id !== user?.id && (
                      <button className="people-card__view-btn" onClick={() => openDm(p.id, p.name)}>Message →</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Invite modal */}
      {isModalOpen && (
        <div className="p7-modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()}>
            <h3 className="p7-modal__title">Invite New Member</h3>
            <p className="p7-modal__sub">An invite link will be sent to their email.</p>
            {inviteError && <div style={{ color: 'var(--danger)', fontSize: 12, fontFamily: 'var(--font-sans)' }}>{inviteError}</div>}
            <form onSubmit={handleInviteSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[['Full Name', 'text', inviteName, setInviteName] as const, ['Email Address', 'email', inviteEmail, setInviteEmail] as const].map(([label, type, val, setter]) => (
                <label key={label} style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {label}
                  <input type={type} required value={val} onChange={e => setter(e.target.value)}
                    style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
                </label>
              ))}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Role
                <select value={inviteRole} onChange={e => setInviteRole(e.target.value as 'LEADER' | 'TEAM')}
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}>
                  <option value="TEAM">Team Member</option>
                  <option value="LEADER">Leader</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Department <span style={{ color: 'var(--danger)' }}>*</span>
                <select value={inviteDept} onChange={e => setInviteDept(e.target.value)}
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
    </div>
  );
}
