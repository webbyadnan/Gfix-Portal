import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, Building2 } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useToast } from '../../components/ui/Toast';
import { GSpinner } from '../../components/ui/GSpinner';
import '../phase6.css';

export default function CeoDepartments() {
  const queryClient = useQueryClient();
  const navigate    = useNavigate();
  const toast       = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [createError, setCreateError] = useState('');

  const { data: departments, isLoading, error } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn:  ceoDepartmentsApi.getDepartments,
  });

  const createMutation = useAppMutation({
    mutationFn: (name: string) => ceoDepartmentsApi.createDepartment(name),
    successMessage: 'Department created!',
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'departments'] });
      setIsModalOpen(false);
      setNewDeptName('');
      setCreateError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setCreateError(err.response?.data?.message ?? 'Failed to create department.');
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) { setCreateError('Department name is required.'); return; }
    setCreateError('');
    createMutation.mutate(newDeptName.trim());
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Departments" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">

            {/* Header */}
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>Departments</h1>
                <p>Manage all departments in the organisation</p>
              </div>
              <button
                id="btn-create-dept"
                className="tasks-btn tasks-btn--primary"
                style={{ width: 'auto', height: 34, display: 'flex', alignItems: 'center', gap: 6 }}
                onClick={() => setIsModalOpen(true)}
              >
                <Plus size={14} /> New Department
              </button>
            </div>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {error && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load departments.</div>}

            {!isLoading && departments?.length === 0 && (
              <div className="p6-empty">
                <div className="p6-empty__icon"><Building2 size={36} /></div>
                <div className="p6-empty__title">No departments yet</div>
                <div className="p6-empty__sub">Create the first department to get started.</div>
              </div>
            )}

            {departments && departments.length > 0 && (
              <div className="dept-grid">
                {departments.map(dept => (
                  <div key={dept.id} className="dept-card" id={`dept-card-${dept.id}`}>
                    {/* Colored top bar */}
                    <div className="dept-card__top-bar" style={{ background: dept.color ?? 'var(--accent)' }} />
                    <div className="dept-card__body">
                      <div className="dept-card__name">{dept.name}</div>
                      <div className="dept-card__lead">
                        {dept.leadName ? (
                          <span>{dept.leadName}</span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Unassigned</span>
                        )}
                      </div>
                      <div className="dept-card__stats">
                        <span>{dept.memberCount ?? 0} members</span>
                      </div>
                      <button
                        className="dept-card__view-btn"
                        onClick={() => navigate(`/ceo/departments/${dept.id}`)}
                      >
                        View →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Create dept modal */}
      {isModalOpen && (
        <div className="p7-modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()}>
            <h3 className="p7-modal__title">New Department</h3>
            <p className="p7-modal__sub">Enter a name for the new department.</p>
            {createError && <div style={{ color: 'var(--danger)', fontSize: 12, fontFamily: 'var(--font-sans)' }}>{createError}</div>}
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Department Name
                <input
                  id="new-dept-name"
                  type="text"
                  autoFocus
                  required
                  value={newDeptName}
                  onChange={e => setNewDeptName(e.target.value)}
                  placeholder="e.g. Engineering"
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }}
                />
              </label>
              <div className="p7-modal__footer">
                <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating…' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
