import { useState, useMemo, Fragment } from 'react';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, ChevronLeft, ChevronRight, ClipboardList, LayoutGrid, List, Trash2, Users, Calendar, Sparkles } from 'lucide-react';
import { GModal } from '../../components/ui/GModal';
import { ceoTasksApi, type CeoTaskItem } from '../../api/ceoTasks';
import { isTaskCompletedLate, isTaskOverdue } from '../../lib/overdue';
import { formatTaskDue, formatSubmittedAt, formatAssignedAt } from '../../lib/taskDates';
import { buildMonthFilterOptions } from '../../lib/monthCycle';
import { SectionTransition } from '../../components/tasks/SectionTransition';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { ceoPeopleApi } from '../../api/ceoPeople';
import { TasksTableSkeleton } from '../../components/ui/Skeleton';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { RoleBadge } from '../../components/ui/RoleBadge';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import { KanbanBoard } from '../../components/kanban/KanbanBoard';
import { useToast } from '../../components/ui/Toast';
import PageShell from '../../components/layout/PageShell';
import { FilterPicker } from '../../components/tasks/FilterPicker';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_FILTERS = ['ALL', 'TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE', 'OVERDUE', 'CANCELLED'] as const;
type StatusFilter = typeof STATUS_FILTERS[number];
const PAGE_SIZE = 200;

const LABEL: Record<StatusFilter, string> = {
  ALL: 'All', TODO: 'To Do', IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Pending Approval', DONE: 'Done', OVERDUE: 'Overdue', CANCELLED: 'Cancelled',
};

const GROUP_ORDER: { status: string; label: string }[] = [
  { status: 'TODO',             label: 'To Do' },
  { status: 'IN_PROGRESS',      label: 'In Progress' },
  { status: 'OVERDUE',          label: 'Overdue' },
  { status: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { status: 'DONE',             label: 'Done' },
  { status: 'CANCELLED',        label: 'Cancelled' },
];

const STATUS_DOT: Record<string, string> = {
  TODO: '#94a3b8',
  IN_PROGRESS: '#3b82f6',
  OVERDUE: '#ef4444',
  PENDING_APPROVAL: '#f59e0b',
  DONE: '#10b981',
  CANCELLED: '#64748b',
};

export default function CeoTasks() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const qc = useQueryClient();
  const filterStatus = (searchParams.get('status') as StatusFilter) || 'ALL';
  const filterDept = searchParams.get('dept') || 'all';
  const filterAssignee = searchParams.get('assignee') || 'all';
  const filterMonth = searchParams.get('month') || 'all';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const view = (searchParams.get('view') as 'list' | 'kanban') || 'list';
  const expoOnly = searchParams.get('scope') === 'expo';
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
    queryKey: ['ceo', 'tasks', filterStatus, filterDept, filterAssignee, filterMonth, expoOnly, page],
    queryFn: () => ceoTasksApi.getTasks({
      status: filterStatus,
      departmentId: filterDept,
      assigneeId: filterAssignee,
      page,
      pageSize: PAGE_SIZE,
      month: filterMonth,
      scope: expoOnly ? 'expo' : undefined,
    }),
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
  function handleMonthChange(m: string) {
    setSearchParams(prev => {
      if (m === 'all') prev.delete('month');
      else prev.set('month', m);
      prev.set('page', '1');
      return prev;
    });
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
  const toggleExpo = () => {
    setSearchParams(prev => {
      if (expoOnly) prev.delete('scope');
      else prev.set('scope', 'expo');
      prev.set('page', '1');
      return prev;
    });
  };

  const tasks          = tasksResp?.data         ?? [];
  const total          = tasksResp?.total        ?? 0;
  const completedCount = tasksResp?.completedCount;
  const counts         = tasksResp?.counts;
  const monthOptions = useMemo(
    () => buildMonthFilterOptions(tasksResp?.availableMonths ?? [], { includeAll: true }),
    [tasksResp?.availableMonths],
  );

  const tabCount = (s: StatusFilter): number => {
    if (!counts) return 0;
    switch (s) {
      case 'ALL':            return counts.all;
      case 'TODO':           return counts.todo;
      case 'IN_PROGRESS':    return counts.inProgress;
      case 'PENDING_APPROVAL': return counts.pendingApproval;
      case 'DONE':           return counts.done;
      case 'OVERDUE':        return counts.overdue;
      case 'CANCELLED':      return counts.cancelled ?? 0;
    }
    return 0;
  };

  const groupedTasks = useMemo(() => {
    return GROUP_ORDER
      .map((group) => ({
        ...group,
        tasks: tasks
          .filter((t) => {
            if (filterStatus === 'OVERDUE') return group.status === 'OVERDUE';
            if (filterStatus === 'ALL') {
              return (isTaskOverdue(t.dueDate, t.status) ? 'OVERDUE' : t.status) === group.status;
            }
            return t.status === group.status;
          })
          .sort((a, b) => {
            const timeA = new Date((a as any).updatedAt || (a as any).createdAt || 0).getTime();
            const timeB = new Date((b as any).updatedAt || (b as any).createdAt || 0).getTime();
            return timeB - timeA;
          }),
      }))
      .filter((group) => group.tasks.length > 0);
  }, [tasks, filterStatus]);

  return (
    <>
      <PageShell title="All Tasks">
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
            <div className="tasks-page__actions">
              <button
                type="button"
                className={`tasks-btn ${expoOnly ? 'tasks-btn--primary' : 'tasks-btn--ghost'}`}
                style={{ width: 'auto', padding: '0 12px', height: 32, fontSize: 12, gap: 6 }}
                onClick={toggleExpo}
                aria-pressed={expoOnly}
              >
                <Sparkles size={14} /> Expo {tasksResp?.expoCount ? `(${tasksResp.expoCount})` : ''}
              </button>
              {/* Month cycle filter */}
              <FilterPicker
                value={filterMonth}
                allValue="all"
                allLabel="All Months"
                allIcon={Calendar}
                allVariant="tinted"
                searchable={false}
                options={monthOptions.filter((o) => o.value !== 'all').map((o) => ({ id: o.value, name: o.label }))}
                onChange={handleMonthChange}
              />

              {/* Dept filter */}
              <FilterPicker
                value={filterDept}
                allValue="all"
                allLabel="All Departments"
                allIcon={Building2}
                allVariant="tinted"
                searchable={false}
                options={(departments ?? []).map(d => ({ id: d.id, name: d.name }))}
                onChange={handleDeptChange}
              />

              {/* Assignee (user) filter */}
              <FilterPicker
                value={filterAssignee}
                allValue="all"
                allLabel="All Users"
                allIcon={Users}
                allVariant="tinted"
                searchable={false}
                options={(people ?? []).filter(u => u.status === 'ACTIVE').map(u => ({ id: u.id, name: u.name, avatarUrl: u.avatarUrl, role: u.role }))}
                onChange={handleAssigneeChange}
              />

              <button
                className="tasks-btn tasks-btn--primary"
                style={{ width: 'auto', padding: '0 14px', height: 32, fontSize: 12 }}
                onClick={() => navigate(expoOnly ? '/ceo/tasks/new?scope=expo' : '/ceo/tasks/new')}
              >
                Create Task
              </button>
            </div>

          </div>

          {/* Status tabs */}
          <div className="tasks-toolbar">
            <SegmentedControl
              segments={STATUS_FILTERS.map((s) => ({
                value: s,
                label: LABEL[s],
                badge: tabCount(s) > 0
                  ? <span className="tab-count-badge">{tabCount(s)}</span>
                  : undefined,
              }))}
              value={filterStatus}
              onChange={(v) => handleStatusClick(v as StatusFilter)}
            />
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
                tasks={tasks as any}
                isLoading={isLoading}
                basePath="/ceo/tasks"
                onTaskMove={() => toast.info('CEO view is read-only — task owners can move their own tasks.')}
              />
            </div>
          )}

          {/* Table */}
          {view === 'list' && <div className="tasks-table-wrap">
            <SectionTransition sectionKey={filterStatus} order={STATUS_FILTERS}>
            {isLoading && <TasksTableSkeleton rows={5} cols={8} />}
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
                    <th>Assigned</th>
                    <th>Due Date</th>
                    <th>Submitted</th>
                    <th>Points</th>
                    <th style={{ width: 44, textAlign: 'center' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {groupedTasks.map((group) => (
                    <Fragment key={group.status}>
                      <tr className="task-group-head">
                        <td colSpan={10}>
                          <div className="task-group-head__inner">
                            <span className="task-group-head__dot" style={{ background: STATUS_DOT[group.status] ?? '#94a3b8' }} />
                            <span className="task-group-head__label">{group.label}</span>
                            <span className="task-group-head__count">{group.tasks.length}</span>
                          </div>
                        </td>
                      </tr>
                      {group.tasks.map((task) => {
                        const overdue = isTaskOverdue(task.dueDate, task.status);
                        return (
                      <tr key={task.id} id={`task-row-${task.id}`} onClick={() => navigate(task.expoLegacyTaskId ? `/malakand-expo?tab=tasks&task=${encodeURIComponent(task.expoLegacyTaskId)}` : `/ceo/tasks/${task.id}`)}>
                        <td style={{ maxWidth: 260 }}><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: task.status === 'CANCELLED' ? 'line-through' : undefined, color: task.status === 'CANCELLED' ? 'var(--text-tertiary)' : undefined }}>{task.title}</span>{task.isExpoTask && <span style={{ display: 'inline-block', marginTop: 5, padding: '2px 7px', borderRadius: 999, background: '#dcfce7', color: '#166534', fontSize: 10, fontWeight: 800, letterSpacing: '.04em' }}>MALAKAND EXPO</span>}</td>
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
                          <div className="td-assignee" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <GAvatar src={task.assignee?.avatarUrl} name={task.assignee?.name} size="xs" />
                            <span>{task.assignee?.name ?? <span style={{ fontStyle: 'italic', color: 'var(--text-tertiary)', fontSize: 12 }}>Unassigned</span>}</span>
                            {task.assignee && <RoleBadge user={task.assignee} />}
                          </div>
                        </td>
                        <td><GStatusBadge status={overdue ? 'OVERDUE' : task.status} /></td>
                        <td className="td-due">{formatAssignedAt((task as any).assignedAt)}</td>
                        <td className={`td-due${overdue ? ' td-due--overdue' : ''}`}>{formatTaskDue(task.dueDate)}</td>
                        <td className="td-due">{formatSubmittedAt((task as any).submittedAt)}</td>
                        <td>
                          {(() => {
                            const completedLate = isTaskCompletedLate(task.dueDate, (task as any).submittedAt, task.status);
                            if (completedLate) return <span className="td-pts" style={{ color: 'var(--text-tertiary)', opacity: 0.75 }} title="Completed late - no points awarded">0p</span>;
                            return task.points > 0 ? <span className="td-pts">+{(task as any).points}p</span> : '—';
                          })()}
                        </td>
                        <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                          {!task.expoLegacyTaskId && <button
                            className="td-delete-btn"
                            title="Delete task"
                            aria-label={`Delete task ${task.title}`}
                            onClick={() => setDeleteTarget(task)}
                          >
                            <Trash2 size={15} />
                          </button>}
                        </td>
                      </tr>
                        );
                      })}
                    </Fragment>
                  ))}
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
            </SectionTransition>
          </div>}

        </div>
      </PageShell>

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
    </>
  );
}
