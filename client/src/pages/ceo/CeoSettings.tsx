import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoPeopleApi, type UserListItem } from '../../api/ceoPeople';
import { useAuth } from '../../hooks/useAuth';
import { useAppMutation } from '../../hooks/useAppMutation';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import '../phase6.css';

export default function CeoSettings() {
  const queryClient = useQueryClient();
  const { user }    = useAuth();

  const [suspendTarget, setSuspendTarget] = useState<{ id: string; name: string } | null>(null);

  const { data: people, isLoading, error } = useQuery({
    queryKey: ['ceo', 'people', 'all'],
    queryFn:  () => ceoPeopleApi.getPeople('all'),
  });

  const statusMutation = useAppMutation({
    mutationFn: ({ userId, status }: { userId: string; status: 'ACTIVE' | 'SUSPENDED' }) =>
      ceoPeopleApi.updateUserStatus(userId, status),
    successMessage: ({ status }: { status: string }) =>
      status === 'SUSPENDED' ? 'User suspended.' : 'User reactivated.',
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'people'] });
      setSuspendTarget(null);
    },
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Settings" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">

            {/* Header */}
            <div className="p6-header">
              <div className="p6-header__left"><h1>Settings</h1><p>Organisation-wide management</p></div>
            </div>

            <div className="settings-layout">
              {/* Left nav */}
              <nav className="settings-nav">
                <div className="settings-nav__item settings-nav__item--active">
                  <Users size={13} /> User Management
                </div>
                <div className="settings-nav__item settings-nav__item--dim">Billing</div>
                <div className="settings-nav__item settings-nav__item--dim">Integrations</div>
              </nav>

              {/* Right content */}
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                {/* Content header */}
                <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)' }}>All Members</span>
                  {people && <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>{people.length} total</span>}
                </div>

                {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><GSpinner size="md" /></div>}
                {error     && <div style={{ color: 'var(--danger)', fontSize: 13, padding: 16 }}>Failed to load members.</div>}

                {people && people.length === 0 && (
                  <div className="p6-empty">
                    <div className="p6-empty__icon"><Users size={32} /></div>
                    <div className="p6-empty__title">No members found</div>
                  </div>
                )}

                {people && people.map((p: UserListItem) => (
                  <div
                    key={p.id}
                    className={`settings-member-row${p.status === 'SUSPENDED' ? ' settings-member-row--suspended' : ''}`}
                    id={`settings-row-${p.id}`}
                  >
                    {/* Avatar + status dot */}
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <GAvatar src={p.avatarUrl} name={p.name} size="md" />
                      <span
                        style={{ position: 'absolute', bottom: 1, right: 1, width: 8, height: 8, borderRadius: '50%', border: '2px solid var(--bg-surface)', background: p.status === 'ACTIVE' ? 'var(--success)' : p.status === 'INVITED' ? 'var(--accent)' : 'var(--danger)' }}
                      />
                    </div>

                    <div className="settings-member-row__info">
                      <div className="settings-member-row__name">{p.name}</div>
                      <div className="settings-member-row__meta">
                        <span className="people-card__badge people-card__badge--role" style={{ marginRight: 5 }}>{p.role}</span>
                        {p.departmentName && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)' }}>
                            <DepartmentIcon name={p.departmentName} size={10} className="" />
                            {p.departmentName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="settings-member-row__actions">
                      {p.status === 'SUSPENDED' ? (
                        <button
                          id={`btn-reactivate-${p.id}`}
                          className="btn-success-ghost"
                          onClick={() => statusMutation.mutate({ userId: p.id, status: 'ACTIVE' })}
                          disabled={statusMutation.isPending}
                        >
                          Reactivate
                        </button>
                      ) : p.id !== user?.id && p.role !== 'CEO' && p.role !== 'MD' ? (
                        <button
                          id={`btn-suspend-${p.id}`}
                          className="btn-danger-ghost"
                          onClick={() => setSuspendTarget({ id: p.id, name: p.name })}
                        >
                          Suspend
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Suspend confirm modal */}
      {suspendTarget && (
        <div className="p7-modal-overlay" onClick={() => setSuspendTarget(null)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()}>
            <h3 className="p7-modal__title">Suspend Member</h3>
            <p className="p7-modal__sub">
              Are you sure you want to suspend <strong style={{ color: 'var(--text-primary)' }}>{suspendTarget.name}</strong>?
              They will lose access to the portal immediately.
            </p>
            <div className="p7-modal__footer">
              <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setSuspendTarget(null)}>Cancel</button>
              <button
                type="button"
                className="btn-danger-ghost"
                style={{ height: 34, padding: '0 16px', fontSize: 13 }}
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate({ userId: suspendTarget.id, status: 'SUSPENDED' })}
              >
                {statusMutation.isPending ? 'Suspending…' : 'Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
