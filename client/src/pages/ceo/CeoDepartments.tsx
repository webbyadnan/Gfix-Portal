import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Building2,
  Check,
  ChevronDown,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { ceoDepartmentsApi, type CeoDepartmentListItem } from '../../api/ceoDepartments';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useAuth } from '../../hooks/useAuth';
import PageShell from '../../components/layout/PageShell';
import { DepartmentCard, DepartmentCardSkeleton } from '../../components/departments/DepartmentCard';
import {
  DEPARTMENT_ACCENTS,
  getNextDepartmentAccent,
  resolveDepartmentAccents,
} from '../../lib/departmentAccents';
import '../phase6.css';
import '../tasks.css';
import './CeoDepartments.css';

type SortKey = 'name' | 'members';

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
}

function ColorPicker({ value, onChange }: ColorPickerProps) {
  return (
    <div className="dpr-swatches" role="radiogroup" aria-label="Accent color">
      {DEPARTMENT_ACCENTS.map((accent) => {
        const selected = value === accent.value;
        return (
          <button
            key={accent.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={accent.label}
            title={accent.label}
            className={`dpr-swatch${selected ? ' dpr-swatch--selected' : ''}`}
            style={{ background: accent.value }}
            onClick={() => onChange(accent.value)}
          >
            {selected && <Check size={14} strokeWidth={3} color="#0B0D10" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

export default function CeoDepartments() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Only CEO / MD (admin) manage departments; everyone else who can open this
  // page only gets the card's open action.
  const canManage = user?.role === 'CEO' || user?.role === 'MD';

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('name');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptColor, setNewDeptColor] = useState(DEPARTMENT_ACCENTS[0].value);
  const [createError, setCreateError] = useState('');

  const [editingDept, setEditingDept] = useState<CeoDepartmentListItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editError, setEditError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<CeoDepartmentListItem | null>(null);

  const {
    data: departments,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
  });

  const accentById = useMemo(
    () => resolveDepartmentAccents(departments ?? []),
    [departments],
  );

  const totalMembers = useMemo(
    () => (departments ?? []).reduce((sum, dept) => sum + (dept.memberCount ?? 0), 0),
    [departments],
  );

  const visibleDepartments = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = (departments ?? []).filter((dept) =>
      !needle || dept.name.toLowerCase().includes(needle),
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'members') {
        return b.memberCount - a.memberCount || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  }, [departments, query, sortBy]);

  // Close any open dialog with Escape.
  useEffect(() => {
    if (!isModalOpen && !editingDept && !deleteTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsModalOpen(false);
      setEditingDept(null);
      setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, editingDept, deleteTarget]);

  const createMutation = useAppMutation({
    mutationFn: () => ceoDepartmentsApi.createDepartment(newDeptName.trim(), newDeptColor),
    successMessage: 'Department created!',
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'departments'] });
      setIsModalOpen(false);
      setNewDeptName('');
      setNewDeptColor(DEPARTMENT_ACCENTS[0].value);
      setCreateError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setCreateError(err.response?.data?.message ?? 'Failed to create department.');
    },
  });

  const updateMutation = useAppMutation({
    mutationFn: () =>
      ceoDepartmentsApi.updateDepartment(editingDept!.id, {
        name: editName.trim(),
        color: editColor,
      }),
    successMessage: 'Department updated!',
    showErrorToast: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ceo', 'departments'] });
      setEditingDept(null);
      setEditError('');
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
      queryClient.invalidateQueries({ queryKey: ['ceo', 'people'] });
      setDeleteTarget(null);
    },
  });

  const openCreateModal = () => {
    const usedColors = (departments ?? []).map((dept) => accentById[dept.id] ?? dept.color);
    setNewDeptName('');
    setNewDeptColor(getNextDepartmentAccent(usedColors));
    setCreateError('');
    setIsModalOpen(true);
  };

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newDeptName.trim()) {
      setCreateError('Department name is required.');
      return;
    }
    setCreateError('');
    createMutation.mutate(undefined as never);
  };

  const handleEditOpen = (dept: CeoDepartmentListItem) => {
    setEditingDept(dept);
    setEditName(dept.name);
    setEditColor(accentById[dept.id] ?? dept.color);
    setEditError('');
  };

  const handleEditSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editName.trim()) {
      setEditError('Department name is required.');
      return;
    }
    setEditError('');
    updateMutation.mutate(undefined as never);
  };

  const handleDeleteOpen = (dept: CeoDepartmentListItem) => {
    setDeleteTarget(dept);
  };

  const handleOpen = (dept: CeoDepartmentListItem) => {
    navigate(`/ceo/departments/${dept.id}`);
  };

  const handleAddMembers = (dept: CeoDepartmentListItem) => {
    navigate('/ceo/people', { state: { inviteDepartmentId: dept.id } });
  };

  const hasDepartments = Boolean(departments && departments.length > 0);

  return (
    <>
      <PageShell title="Departments">
        <div className="p6-page p6-page--wide dpr-page">
          {/* Header */}
          <div className="p6-header">
            <div className="p6-header__left">
              <h1>Departments</h1>
              <p>Manage all departments in the organisation</p>
              {!isLoading && !error && departments && (
                <div className="dpr-summary" aria-live="polite">
                  <strong>{departments.length}</strong>{' '}
                  {departments.length === 1 ? 'department' : 'departments'}
                  <span className="dpr-summary__dot" aria-hidden="true">·</span>
                  <strong>{totalMembers}</strong>{' '}
                  {totalMembers === 1 ? 'member' : 'members'}
                </div>
              )}
            </div>
            <button
              id="btn-create-dept"
              type="button"
              className="tasks-btn tasks-btn--primary dpr-new-btn"
              onClick={openCreateModal}
            >
              <Plus size={14} /> New Department
            </button>
          </div>

          {/* Search + sort toolbar */}
          {hasDepartments && !error && (
            <div className="dpr-toolbar">
              <div className="dpr-search">
                <Search size={14} className="dpr-search__icon" aria-hidden="true" />
                <div className="fw"><input
                  type="search"
                  className="dpr-search__input"
                  placeholder="Search departments..."
                  aria-label="Search departments by name"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                /></div>
                {query && (
                  <button
                    type="button"
                    className="dpr-search__clear"
                    aria-label="Clear search"
                    title="Clear search"
                    onClick={() => setQuery('')}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <label className="dpr-sort">
                <span className="dpr-sort__label">Sort by</span>
                <span className="dpr-sort__control">
                  <ArrowUpDown size={13} className="dpr-sort__icon" aria-hidden="true" />
                  <div className="fw fw--auto">
                    <select
                      className="dpr-sort__select"
                      value={sortBy}
                      onChange={(event) => setSortBy(event.target.value as SortKey)}
                      aria-label="Sort departments"
                    >
                      <option value="name">Name</option>
                      <option value="members">Members</option>
                    </select>
                  </div>
                  <ChevronDown size={13} className="dpr-sort__chevron" aria-hidden="true" />
                </span>
              </label>
            </div>
          )}

          {/* Loading state */}
          {isLoading && <DepartmentCardSkeleton count={6} />}

          {/* Error state */}
          {!isLoading && error && (
            <div className="dpr-error" role="alert">
              <AlertCircle size={20} className="dpr-error__icon" aria-hidden="true" />
              <div className="dpr-error__body">
                <div className="dpr-error__title">Couldn&apos;t load departments</div>
                <div className="dpr-error__sub">Check your connection and try again.</div>
              </div>
              <button
                type="button"
                className="tasks-btn tasks-btn--ghost dpr-btn-auto"
                onClick={() => refetch()}
                disabled={isFetching}
              >
                <RefreshCw size={13} /> {isFetching ? 'Retrying…' : 'Retry'}
              </button>
            </div>
          )}

          {/* Completely empty state */}
          {!isLoading && !error && departments?.length === 0 && (
            <div className="p6-empty">
              <div className="p6-empty__icon"><Building2 size={36} /></div>
              <div className="p6-empty__title">No departments yet</div>
              <div className="p6-empty__sub">Create the first department to get started.</div>
            </div>
          )}

          {/* Cards */}
          {!isLoading && !error && hasDepartments && visibleDepartments.length > 0 && (
            <div className="dpr-grid">
              {visibleDepartments.map((dept) => (
                <DepartmentCard
                  key={dept.id}
                  department={dept}
                  accent={accentById[dept.id] ?? DEPARTMENT_ACCENTS[0].value}
                  canManage={canManage}
                  onOpen={handleOpen}
                  onAddMembers={handleAddMembers}
                  onEdit={handleEditOpen}
                  onDelete={handleDeleteOpen}
                />
              ))}
            </div>
          )}

          {/* Search with no matches */}
          {!isLoading && !error && hasDepartments && visibleDepartments.length === 0 && (
            <div className="dpr-no-results">
              <Search size={22} color="var(--text-secondary)" aria-hidden="true" />
              <div className="dpr-no-results__text">
                No departments match &ldquo;{query.trim()}&rdquo;.
              </div>
              <button
                type="button"
                className="tasks-btn tasks-btn--ghost dpr-btn-auto"
                onClick={() => setQuery('')}
              >
                Clear search
              </button>
            </div>
          )}
        </div>
      </PageShell>

      {/* Create department modal */}
      {isModalOpen && (
        <div className="p7-modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div
            className="p7-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dept-create-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="dept-create-title" className="p7-modal__title">New Department</h3>
            <p className="p7-modal__sub">Enter a name and pick an accent color for the new department.</p>
            {createError && <div className="dpr-form-error" role="alert">{createError}</div>}
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label className="dpr-field">
                <span className="dpr-field__label">Department name</span>
                <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                  type="text"
                  autoFocus
                  required
                  className="dpr-input"
                  value={newDeptName}
                  onChange={(event) => setNewDeptName(event.target.value)}
                  placeholder="e.g. Engineering"
                /></div>
              </label>
              <div className="dpr-field">
                <span className="dpr-field__label">Accent color</span>
                <ColorPicker value={newDeptColor} onChange={setNewDeptColor} />
              </div>
              <div className="p7-modal__footer">
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost dpr-btn-auto"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tasks-btn tasks-btn--primary dpr-btn-auto"
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? 'Creating…' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit department modal */}
      {editingDept && (
        <div className="p7-modal-overlay" onClick={() => setEditingDept(null)}>
          <div
            className="p7-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dept-edit-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="dept-edit-title" className="p7-modal__title">Edit Department</h3>
            {editError && <div className="dpr-form-error" role="alert">{editError}</div>}
            <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label className="dpr-field">
                <span className="dpr-field__label">Department name</span>
                <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input
                  type="text"
                  autoFocus
                  required
                  className="dpr-input"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                /></div>
              </label>
              <div className="dpr-field">
                <span className="dpr-field__label">Accent color</span>
                <ColorPicker value={editColor} onChange={setEditColor} />
              </div>
              <div className="p7-modal__footer">
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost dpr-btn-auto"
                  onClick={() => setEditingDept(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tasks-btn tasks-btn--primary dpr-btn-auto"
                  disabled={updateMutation.isPending}
                >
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
          <div
            className="p7-modal dpr-modal--confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dept-delete-title"
            aria-describedby="dept-delete-desc"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="dept-delete-title" className="p7-modal__title">
              Delete {deleteTarget.name}?
            </h3>
            <p id="dept-delete-desc" className="dpr-confirm__text">
              {deleteTarget.memberCount > 0 ? (
                <>
                  Its <strong>{deleteTarget.memberCount}</strong>{' '}
                  {deleteTarget.memberCount === 1 ? 'member' : 'members'} will become unassigned.
                </>
              ) : (
                'This department has no members.'
              )}
            </p>
            {deleteTarget.activeProjectCount > 0 && (
              <div className="dpr-confirm__warn" role="note">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>
                  This department is linked to <strong>{deleteTarget.activeProjectCount}</strong>{' '}
                  active {deleteTarget.activeProjectCount === 1 ? 'project' : 'projects'}. Projects
                  will not be deleted, but their leaders will no longer belong to a department.
                </span>
              </div>
            )}
            <div className="p7-modal__footer">
              <button
                type="button"
                autoFocus
                className="tasks-btn tasks-btn--ghost dpr-btn-auto"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteMutation.isPending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="tasks-btn tasks-btn--danger dpr-btn-auto"
                onClick={() => deleteMutation.mutate(undefined as never)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
