import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ClipboardList, LayoutGrid, List, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { GModal } from '../../components/ui/GModal';
import { ceoTasksApi, type CeoTaskItem } from '../../api/ceoTasks';
import { isTaskOverdue } from '../../lib/overdue';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { ceoPeopleApi } from '../../api/ceoPeople';
import { TasksTableSkeleton } from '../../components/ui/Skeleton';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import { KanbanBoard } from '../../components/kanban/KanbanBoard';
import { useToast } from '../../components/ui/Toast';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_FILTERS = ['ALL', 'TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE', 'OVERDUE'] as const;
type StatusFilter = typeof STATUS_FILTERS[number];
const PAGE_SIZE = 20;

const LABEL: Record<StatusFilter, string> = {
  ALL: 'All', TODO: 'To Do', IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Pending Approval', DONE: 'Done', OVERDUE: 'Overdue',
};

const STATUS_PRIORITY: Record<string, number> = {
  TODO: 0,
  IN_PROGRESS: 1,
  OVERDUE: 2,
  PENDING_APPROVAL: 3,
  DONE: 4,
};

export default function CeoTasks() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const qc = useQueryClient();
  const filterStatus = (searchParams.get('status') as StatusFilter) || 'ALL';
  const filterDept = searchParams.get('dept') || 'all';
  const filterAssignee = searchParams.get('assignee') || 'all';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const view = (searchParams.get('view') as 'list' | 'kanban') || 'list';
  // Task pending deletion — drives the confirmation dialog.
  const [deleteTarget, setDeleteTarget] = useState<CeoTaskItem | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ceoTasksApi.deleteTask(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'tasks'] });
      toast.success('Task deleted.');
      setDeleteTarget(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to delete task.');
    },
  });

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
  });

  const { data: people } = useQuery({
    queryKey: ['ceo', 'people', filterDept],
    queryFn: () => ceoPeopleApi.getPeople(filterDept),
  });

  const { data: tasksResp, isLoading, error } = useQuery({
    queryKey: ['ceo', 'tasks', filterStatus, filterDept, filterAssignee, page],
    queryFn: () => ceoTasksApi.getTasks({ status: filterStatus, departmentId: filterDept, assigneeId: filterAssignee, page, pageSize: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  });

  function handleStatusClick(s: StatusFilter) { 
    setSearchParams(prev => { prev.set('status', s); prev.set('page', '1'); return prev; }); 
  }
  function handleDeptChange(d: string) { 
    setSearchParams(prev => { prev.set('dept', d); prev.set('assignee', 'all'); prev.set('page', '1'); return prev; }); 
  }
  function handleAssigneeChange(a: string) { 
    setSearchParams(prev => { prev.set('assignee', a); prev.set('page', '1'); return prev; }); 
  }
  const setPage = (newPage: number | ((p: number) => number)) => {
    setSearchParams(prev => {
      const p = typeof newPage === 'function' ? newPage(page) : newPage;
      prev.set('page', p.toString());
      return prev;
    });
  };
  const setView = (newView: 'list' | 'kanban') => {
    setSearchParams(prev => {
      prev.set('view', newView);
      return prev;
    });
  };

  const tasks          = tasksResp?.data         ?? [];
  const total          = tasksResp?.total        ?? 0;
  const completedCount = tasksResp?.completedCount;
  const doneCount      = tasksResp?.doneCount    ?? 0;

  const sortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      const oa = STATUS_PRIORITY[a.status] ?? 5;
      const ob = STATUS_PRIORITY[b.status] ?? 5;
      return oa - ob;
    });
  }, [tasks]);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="All Tasks" />
        <main className="page-area">
          <div className="tasks-page">

            {/* Header */}
            <div className="tasks-page__header">
              <div className="tasks-page__title-block">
                <h1 className="tasks-page__title">All Tasks</h1>
                <p className="tasks-page__count">
                  {filterAssignee !== 'all'
                    ? <>{people?.find(u => u.id === filterAssignee)?.name ?? 'User'}'s tasks{completedCount !== undefined && <> · <strong style={{ color: '#22c55e' }}>{completedCount} completed</strong></>}</>
                    : 'Org-wide task overview across all departments'}
                </p>
              </div>
              <div className="tasks-page__actions" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {/* Dept filter */}
                <select
                  style={{ height: 32, padding: '0 28px 0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none', cursor: 'pointer', appearance: 'none' }}
                  value={filterDept}
                  onChange={(e) => handleDeptChange(e.target.value)}
                >
                  <option value="all">All Departments</option>
                  {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>

                {/* Assignee (user) filter */}
                <select
                  style={{ height: 32, padding: '0 28px 0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none', cursor: 'pointer', appearance: 'none' }}
                  value={filterAssignee}
                  onChange={(e) => handleAssigneeChange(e.target.value)}
                >
                  <option value="all">All Users</option>
                  {people?.filter(u => u.status === 'ACTIVE').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>

                <button
                  className="tasks-btn tasks-btn--primary"
                  style={{ width: 'auto', padding: '0 14px', height: 32, fontSize: 12 }}
                  onClick={() => navigate('/ceo/tasks/new')}
                >
                  Create Task
                </button>
              </div>

            </div>

            {/* Status tabs */}
            <div className="tasks-toolbar">
              <div className="segmented-control">
                {STATUS_FILTERS.map((s) => (
                  <button
                    key={s}
                    className={`segmented-control__segment${filterStatus === s ? ' segmented-control__segment--active' : ''}`}
                    onClick={() => handleStatusClick(s)}
                  >
                    {LABEL[s]}
                    {s === 'DONE' && doneCount > 0 && (
                      <span className="done-count-badge">{doneCount}</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="view-toggle" role="group" aria-label="View mode">
                <button
                  type="button"
                  className={`view-toggle__btn${view === 'list' ? ' view-toggle__btn--active' : ''}`}
                  onClick={() => setView('list')}
                  aria-pressed={view === 'list'}
                  title="List view"
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  className={`view-toggle__btn${view === 'kanban' ? ' view-toggle__btn--active' : ''}`}
                  onClick={() => setView('kanban')}
                  aria-pressed={view === 'kanban'}
                  title="Kanban view"
                >
                  <LayoutGrid size={15} />
                </button>
              </div>
            </div>

            {/* Kanban — CEO view is observational: dragging shows a toast rather
                than mutating other people's tasks. */}
            {view === 'kanban' && (
              <div style={{ height: 'calc(100vh - 300px)', minHeight: 500 }}>
                <KanbanBoard
                  tasks={sortedTasks as any}
                  isLoading={isLoading}
                  basePath="/ceo/tasks"
                  onTaskMove={() => toast.info('CEO view is read-only — task owners can move their own tasks.')}
                />
              </div>
            )}

            {/* Table */}
            {view === 'list' && <div className="tasks-table-wrap">
              {isLoading && <TasksTableSkeleton rows={5} cols={7} />}
              {error    && <div style={{ padding: 20, color: 'var(--danger)', fontSize: 13 }}>Failed to load tasks.</div>}

              {!isLoading && !error && tasks.length === 0 && (
                <div className="tasks-empty">
                  <div className="tasks-empty__icon"><ClipboardList size={22} /></div>
                  <div className="tasks-empty__title">No tasks found</div>
                  <div className="tasks-empty__sub">Try adjusting the filters.</div>
                </div>
              )}

              {!isLoading && tasks.length > 0 && (
                <table className="tasks-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Priority</th>
                      <th>Department</th>
                      <th>Assignee</th>
                      <th>Status</th>
                      <th>Due Date</th>
                      <th style={{ width: 44, textAlign: 'center' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedTasks.map((task) => {
                      const overdue = isTaskOverdue(task.dueDate, task.status);
                      return (
                        <tr key={task.id} id={`task-row-${task.id}`} onClick={() => navigate(`/ceo/tasks/${task.id}`)}>
                          <td style={{ maxWidth: 260 }}><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{task.title}</span></td>
                          <td><GPriorityBadge priority={(task as any).priority} /></td>
                          <td>
                            {task.department ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>
                                <DepartmentIcon name={task.department.name} size={12} className="" />
                                {task.department.name}
                              </span>
                            ) : <span style={{ fontSize: 12, color: 'var(--text-tertiary)', fontStyle: 'italic' }}>—</span>}
                          </td>
                          <td>
                            <div className="td-assignee">
                              <GAvatar src={task.assignee?.avatarUrl} name={task.assignee?.name} size="xs" />
                              <span>{task.assignee?.name ?? <span style={{ fontStyle: 'italic', color: 'var(--text-tertiary)', fontSize: 12 }}>Unassigned</span>}</span>
                            </div>
                          </td>
                          <td><GStatusBadge status={overdue ? 'OVERDUE' : task.status} /></td>
                          <td className={`td-due${overdue ? ' td-due--overdue' : ''}`}>{task.dueDate ? format(new Date(task.dueDate), 'MMM d, yyyy') : '—'}</td>
                          <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                            <button
                              className="td-delete-btn"
                              title="Delete task"
                              aria-label={`Delete task ${task.title}`}
                              onClick={() => setDeleteTarget(task)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {/* Pagination */}
              {!isLoading && total > PAGE_SIZE && (
                <div className="tasks-pagination">
                  <span>Showing <strong>{(page - 1) * PAGE_SIZE + 1}</strong>–<strong>{Math.min(page * PAGE_SIZE, total)}</strong> of <strong>{total}</strong></span>
                  <div className="tasks-pagination__controls">
                    <button className="tasks-pagination__btn" onClick={() => setPage(p => p - 1)} disabled={page === 1}><ChevronLeft size={13} /> Prev</button>
                    <button className="tasks-pagination__btn" onClick={() => setPage(p => p + 1)} disabled={page * PAGE_SIZE >= total}>Next <ChevronRight size={13} /></button>
                  </div>
                </div>
              )}
            </div>}

          </div>
        </main>
      </div>

      <GModal
        open={!!deleteTarget}
        onClose={() => { if (!deleteMutation.isPending) setDeleteTarget(null); }}
        title="Delete task?"
        maxWidth={440}
        footer={
          <>
            <button
              className="tasks-btn tasks-btn--ghost"
              style={{ width: 'auto' }}
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </button>
            <button
              className="tasks-btn"
              style={{ width: 'auto', background: 'var(--danger)', color: '#fff', border: '1px solid var(--danger)' }}
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete task'}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
          This will permanently delete{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget?.title}</strong>{' '}
          along with its comments and attachments. This action cannot be undone.
        </p>
      </GModal>
    </div>
  );
}
