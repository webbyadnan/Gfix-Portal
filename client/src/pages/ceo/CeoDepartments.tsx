import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, Building2, Pencil, Trash2 } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useToast } from '../../components/ui/Toast';
import { GSpinner } from '../../components/ui/GSpinner';
import '../phase6.css';
import '../tasks.css';

const DEPT_COLORS = ['#FF8A3D','#4FD1C5','#F6C90E','#FF5C5C','#4F46E5','#A855F7','#06B6D4','#84CC16','#EC4899','#F97316'];

export default function CeoDepartments() {
  const queryClient = useQueryClient();
  const navigate    = useNavigate();
  const toast       = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptColor, setNewDeptColor] = useState(DEPT_COLORS[0]);
  const [createError, setCreateError] = useState('');

  const [editingDept, setEditingDept] = useState<{ id: string; name: string; color: string } | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editError, setEditError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const { data: departments, isLoading, error } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn:  ceoDepartmentsApi.getDepartments,
  });

  const createMutation = useAppMutation({
    mutationFn: () => ceoDepartmentsApi.createDepartment(newDeptName.trim(), newDeptColor),
    successMessage: 'Department created!',
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'departments'] });
      setIsModalOpen(false);
      setNewDeptName('');
      setNewDeptColor(DEPT_COLORS[0]);
      setCreateError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setCreateError(err.response?.data?.message ?? 'Failed to create department.');
    },
  });

  const updateMutation = useAppMutation({
    mutationFn: () => ceoDepartmentsApi.updateDepartment(editingDept!.id, { name: editName.trim(), color: editColor }),
    successMessage: 'Department updated!',
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'departments'] });
      setEditingDept(null);
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setEditError(err.response?.data?.message ?? 'Failed to update department.');
    },
  });

  const deleteMutation = useAppMutation({
    mutationFn: () => ceoDepartmentsApi.deleteDepartment(deleteTarget!.id),
    successMessage: 'Department deleted.',
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'departments'] });
      setDeleteTarget(null);
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) { setCreateError('Department name is required.'); return; }
    setCreateError('');
    createMutation.mutate(undefined as any);
  };

  const handleEditOpen = (e: React.MouseEvent, dept: { id: string; name: string; color: string }) => {
    e.stopPropagation();
    setEditingDept(dept);
    setEditName(dept.name);
    setEditColor(dept.color);
    setEditError('');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) { setEditError('Department name is required.'); return; }
    setEditError('');
    updateMutation.mutate(undefined as any);
  };

  const handleDeleteOpen = (e: React.MouseEvent, dept: { id: string; name: string }) => {
    e.stopPropagation();
    setDeleteTarget(dept);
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
                  <div key={dept.id} className="dept-card" id={`dept-card-${dept.id}`} style={{ cursor: 'pointer', background: dept.color ?? 'var(--accent)' }} onClick={() => navigate(`/ceo/departments/${dept.id}`)}>
                    <div className="dept-card__body">
                      <div className="dept-card__name">{dept.name}</div>
                      <div className="dept-card__lead">
                        {dept.leadName ? (
                          <span>{dept.leadName}</span>
                        ) : (
                          <span style={{ color: 'rgba(255,255,255,0.5)', fontStyle: 'italic' }}>Unassigned</span>
                        )}
                      </div>
                      <div className="dept-card__stats">
                        <span>{dept.memberCount ?? 0} members</span>
                      </div>
                      <div className="dept-card__actions">
                        <button className="dept-card__view-btn" onClick={(e) => { e.stopPropagation(); navigate(`/ceo/departments/${dept.id}`); }}>
                          View →
                        </button>
                        <button className="dept-card__action-btn" onClick={(e) => handleEditOpen(e, dept)} title="Edit">
                          <Pencil size={13} />
                        </button>
                        <button className="dept-card__action-btn dept-card__action-btn--danger" onClick={(e) => handleDeleteOpen(e, dept)} title="Delete">
                          <Trash2 size={13} />
                        </button>
                      </div>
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
            <p className="p7-modal__sub">Enter a name and pick a color for the new department.</p>
            {createError && <div style={{ color: 'var(--danger)', fontSize: 12, fontFamily: 'var(--font-sans)' }}>{createError}</div>}
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Department Name
                <input type="text" autoFocus required value={newDeptName} onChange={e => setNewDeptName(e.target.value)}
                  placeholder="e.g. Engineering"
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Color
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {DEPT_COLORS.map(c => (
                    <button key={c} type="button" onClick={() => setNewDeptColor(c)}
                      style={{ width: 28, height: 28, borderRadius: '50%', background: c, border: c === newDeptColor ? '2px solid var(--text-primary)' : '2px solid transparent', cursor: 'pointer', outline: 'none' }} />
                  ))}
                </div>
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

      {/* Edit dept modal */}
      {editingDept && (
        <div className="p7-modal-overlay" onClick={() => setEditingDept(null)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()}>
            <h3 className="p7-modal__title">Edit Department</h3>
            {editError && <div style={{ color: 'var(--danger)', fontSize: 12, fontFamily: 'var(--font-sans)' }}>{editError}</div>}
            <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Department Name
                <input type="text" autoFocus required value={editName} onChange={e => setEditName(e.target.value)}
                  style={{ height: 34, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Color
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {DEPT_COLORS.map(c => (
                    <button key={c} type="button" onClick={() => setEditColor(c)}
                      style={{ width: 28, height: 28, borderRadius: '50%', background: c, border: c === editColor ? '2px solid var(--text-primary)' : '2px solid transparent', cursor: 'pointer', outline: 'none' }} />
                  ))}
                </div>
              </label>
              <div className="p7-modal__footer">
                <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setEditingDept(null)}>Cancel</button>
                <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="p7-modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="p7-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <h3 className="p7-modal__title">Delete Department</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)', lineHeight: 1.5, margin: '8px 0 16px' }}>
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>? Members will be unassigned from this department. This action cannot be undone.
            </p>
            <div className="p7-modal__footer">
              <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="tasks-btn tasks-btn--primary" style={{ width: 'auto', background: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => deleteMutation.mutate(undefined as any)} disabled={deleteMutation.isPending}>
                {deleteMutation.isPending ? 'Deleting…' : 'Delete Department'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
