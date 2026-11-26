import { useState, useMemo, Fragment } from 'react';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ChevronLeft, ChevronRight, LayoutGrid, List, ClipboardList, Pencil, Trash2, Users, Calendar } from 'lucide-react';
import { leaderTasksApi, type DeptTask, type TaskStatus } from '../../api/leaderTasks';
import { leaderTeamApi } from '../../api/leaderTeam';
import { isTaskCompletedLate, isTaskOverdue } from '../../lib/overdue';
import { formatTaskDue, formatSubmittedAt, formatAssignedAt } from '../../lib/taskDates';
import { buildMonthFilterOptions } from '../../lib/monthCycle';
import { SectionTransition } from '../../components/tasks/SectionTransition';
import { KanbanBoard } from '../../components/kanban/KanbanBoard';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { RoleBadge } from '../../components/ui/RoleBadge';
import { TasksTableSkeleton } from '../../components/ui/Skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/ui/dialog';
import { useAppMutation } from '../../hooks/useAppMutation';
import PageShell from '../../components/layout/PageShell';
import { FilterPicker } from '../../components/tasks/FilterPicker';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_TABS = [
  { label: 'All',              value: ''      },
  { label: 'To Do',            value: 'TODO'  },
  { label: 'In Progress',      value: 'IN_PROGRESS' },
  { label: 'Pending Approval', value: 'PENDING_APPROVAL' },
  { label: 'Done',             value: 'DONE'  },
  { label: 'Overdue',          value: 'OVERDUE' },
  { label: 'Cancelled',        value: 'CANCELLED' },
] as const;

// Drives the slide direction — must stay in the same order as STATUS_TABS.
const STATUS_TAB_ORDER = STATUS_TABS.map(t => t.value);

const PAGE_SIZE = 200;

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

function isOverdue(task: DeptTask): boolean {
  return isTaskOverdue(task.dueDate, task.status);
}

// ── Pagination ────────────────────────────────────────────────────────────────
function Pagination({ page, total, onPrev, onNext }: { page: number; total: number; onPrev: () => void; onNext: () => void }) {
  const totalPages = Math.ceil(total / PAGE_SIZE);
  if (totalPages <= 1) return null;
  return (
    <div className="tasks-pagination">
      <span>Page <strong>{page}</strong> of <strong>{totalPages}</strong></span>
      <div className="tasks-pagination__controls">
        <button className="tasks-pagination__btn" onClick={onPrev} disabled={page === 1}><ChevronLeft size={13} /> Prev</button>
        <button className="tasks-pagination__btn" onClick={onNext} disabled={page >= totalPages}>Next <ChevronRight size={13} /></button>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function LeaderTaskList() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const qc = useQueryClient();
  const activeStatus = searchParams.get('status') || '';
  const assignee = searchParams.get('assignee') || 'all';
  const month = searchParams.get('month') || 'all';
  const expoOnly = searchParams.get('scope') === 'expo';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const view = (searchParams.get('view') as 'list' | 'kanban') || 'list';
  const [deletingTask, setDeletingTask] = useState<DeptTask | null>(null);

  const deleteMutation = useAppMutation({
    mutationFn: () => leaderTasksApi.deleteTask(deletingTask!.id),
    successMessage: 'Task deleted.',
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
      setDeletingTask(null);
    },
  });

  const { data: members } = useQuery({
    queryKey: ['leader', 'team', 'members'],
    queryFn: leaderTeamApi.getMembers,
    staleTime: 60_000,
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['leader', 'tasks', activeStatus, assignee, month, expoOnly, page],
    queryFn: () => leaderTasksApi.getDeptTasks({
      status: activeStatus || undefined,
      assigneeId: assignee,
      page,
      pageSize: PAGE_SIZE,
      month,
      scope: expoOnly ? 'expo' : undefined,
    }),
    staleTime: 30_000,
  });

  const completedCount = data?.completedCount;
  const counts         = data?.counts;
  const monthOptions = useMemo(
    () => buildMonthFilterOptions(data?.availableMonths ?? [], { includeAll: true }),
    [data?.availableMonths],
  );

  const tabCount = (val: string): number => {
    if (!counts) return 0;
    switch (val) {
      case '':                 return counts.all;
      case 'TODO':             return counts.todo;
      case 'IN_PROGRESS':      return counts.inProgress;
      case 'PENDING_APPROVAL': return counts.pendingApproval;
      case 'DONE':             return counts.done;
      case 'OVERDUE':          return counts.overdue;
      case 'CANCELLED':        return counts.cancelled ?? 0;
    }
    return 0;
  };

  function handleTabChange(val: string) { 
    setSearchParams(prev => {
      prev.set('status', val);
      prev.set('page', '1');
      return prev;
    });
  }
  function handleAssigneeChange(val: string) { 
    setSearchParams(prev => {
      prev.set('assignee', val);
      prev.set('page', '1');
      return prev;
    });
  }
  function handleMonthChange(val: string) {
    setSearchParams(prev => {
      if (val === 'all') prev.delete('month');
      else prev.set('month', val);
      prev.set('page', '1');
      return prev;
    });
  }
  function toggleExpoFilter() {
    setSearchParams(prev => {
      if (expoOnly) prev.delete('scope'); else prev.set('scope', 'expo');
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

  // Optimistic — card moves instantly; API in background; rollback on error.
  const handleTaskMove = async (taskId: string, newStatus: TaskStatus) => {
    const key = ['leader', 'tasks', activeStatus, assignee, month, expoOnly, page] as const;
    const prev = qc.getQueryData<typeof data>(key);
    qc.setQueryData(key, (old: typeof data) => {
      if (!old) return old;
      return {
        ...old,
        data: old.data.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)),
      };
    });
    try {
      await leaderTasksApi.updateTask(taskId, { status: newStatus });
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
    } catch (err) {
      if (prev) qc.setQueryData(key, prev);
      console.error('Failed to move task:', err);
    }
  };

  const tasks = data?.data  ?? [];
  const total = data?.total ?? 0;

  const groupedTasks = useMemo(() => {
    return GROUP_ORDER
      .map((group) => ({
        ...group,
        tasks: tasks
          .filter((t) => {
            if (activeStatus === 'OVERDUE') return group.status === 'OVERDUE';
            if (activeStatus === '') {
              return (isOverdue(t) ? 'OVERDUE' : t.status) === group.status;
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
  }, [tasks, activeStatus]);

  return (
    <>
      <PageShell title="Department Tasks">
        <div className="tasks-page">

          {/* Header */}
          <div className="tasks-page__header">
            <div className="tasks-page__title-block">
              <h1 className="tasks-page__title">Department Tasks</h1>
              <p className="tasks-page__count">
                {assignee !== 'all'
                  ? <>{members?.find(m => m.id === assignee)?.name ?? 'Member'}'s tasks{completedCount !== undefined && <> · <strong style={{ color: '#22c55e' }}>{completedCount} completed</strong></>}</>
                  : 'All tasks across your team'}
              </p>
            </div>
            <div className="tasks-page__actions">
              <FilterPicker
                value={month}
                allValue="all"
                allLabel="All Months"
                allIcon={Calendar}
                allVariant="tinted"
                searchable={false}
                options={monthOptions.filter((o) => o.value !== 'all').map((o) => ({ id: o.value, name: o.label }))}
                onChange={handleMonthChange}
              />
              <FilterPicker
                value={assignee}
                allValue="all"
                allLabel="All Members"
                allIcon={Users}
                allVariant="tinted"
                searchable={false}
                options={(members ?? []).filter(m => !m.isPending).map(m => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl }))}
                onChange={handleAssigneeChange}
              />
              <button type="button" className={`tasks-btn ${expoOnly ? 'tasks-btn--primary' : 'tasks-btn--ghost'}`} onClick={toggleExpoFilter}>Expo{data?.expoCount ? ` · ${data.expoCount}` : ''}</button>
              <button className="tasks-btn tasks-btn--primary" onClick={() => navigate('/leader/tasks/new')}>
                <Plus size={15} /> Create Task
              </button>
            </div>
          </div>

          {/* Toolbar */}
          <div className="tasks-toolbar">
            <SegmentedControl
              segments={STATUS_TABS.map((tab) => ({
                value: tab.value,
                label: tab.label,
                badge: tabCount(tab.value) > 0
                  ? <span className="tab-count-badge">{tabCount(tab.value)}</span>
                  : undefined,
              }))}
              value={activeStatus}
              onChange={handleTabChange}
            />
            {/* <div className="view-toggle">
              <button className={`view-toggle__btn${view === 'list' ? ' view-toggle__btn--active' : ''}`} onClick={() => setView('list')} title="List view"><List size={15} /></button>
              <button className={`view-toggle__btn${view === 'kanban' ? ' view-toggle__btn--active' : ''}`} onClick={() => setView('kanban')} title="Kanban view"><LayoutGrid size={15} /></button>
            </div> */}
          </div>

          {/* Kanban
          {view === 'kanban' && (
            <div style={{ height: 'calc(100vh - 280px)', minHeight: 500 }}>
              <KanbanBoard tasks={tasks as any} onTaskMove={handleTaskMove} isLoading={isLoading} basePath="/leader/tasks" />
            </div>
          )} */}

          {/* List */}
          {view === 'list' && (
            <div className="tasks-table-wrap">
              <SectionTransition sectionKey={activeStatus} order={STATUS_TAB_ORDER}>
              {isLoading && <TasksTableSkeleton rows={5} cols={8} />}

              {isError && (
                <div style={{ padding: 20, color: 'var(--danger)', fontSize: 13 }}>Failed to load tasks.</div>
              )}

              {!isLoading && !isError && tasks.length === 0 && (
                <div className="tasks-empty">
                  <div className="tasks-empty__icon"><ClipboardList size={22} /></div>
                  <div className="tasks-empty__title">No tasks yet</div>
                  <div className="tasks-empty__sub">{activeStatus ? `No tasks with the selected status.` : 'Create a task to get started.'}</div>
                </div>
              )}

              {!isLoading && tasks.length > 0 && (
                  <table className="tasks-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Priority</th>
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
                          <td colSpan={9}>
                            <div className="task-group-head__inner">
                              <span className="task-group-head__dot" style={{ background: STATUS_DOT[group.status] ?? '#94a3b8' }} />
                              <span className="task-group-head__label">{group.label}</span>
                              <span className="task-group-head__count">{group.tasks.length}</span>
                            </div>
                          </td>
                        </tr>
                        {group.tasks.map((task) => {
                          const overdue = isOverdue(task);
                          return (
                        <tr key={task.id} id={`task-row-${task.id}`} onClick={() => navigate(`/leader/tasks/${task.id}`)}>
                          <td style={{ maxWidth: 280 }}><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: task.status === 'CANCELLED' ? 'line-through' : undefined, color: task.status === 'CANCELLED' ? 'var(--text-tertiary)' : undefined }}>{task.title}</span>{task.isExpoTask && <span style={{ display: 'inline-block', marginTop: 5, padding: '2px 7px', borderRadius: 999, background: '#dcfce7', color: '#166534', fontSize: 10, fontWeight: 800, letterSpacing: '.04em' }}>MALAKAND EXPO</span>}</td>
                          <td><GPriorityBadge priority={task.priority} /></td>
                          <td>
                            <div className="td-assignee" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <GAvatar src={(task as any).assignee?.avatarUrl} name={(task as any).assignee?.name} size="xs" />
                              <span>{(task as any).assignee?.name ?? 'Unassigned'}</span>
                              {(task as any).assignee && <RoleBadge user={(task as any).assignee} />}
                            </div>
                          </td>
                          <td><GStatusBadge status={overdue ? 'OVERDUE' : task.status} /></td>
                          <td className="td-due">{formatAssignedAt((task as any).assignedAt)}</td>
                          <td className={`td-due${overdue ? ' td-due--overdue' : ''}`}>{formatTaskDue(task.dueDate)}</td>
                          <td className="td-due">{formatSubmittedAt(task.submittedAt)}</td>
                          <td>
                            {(() => {
                              const completedLate = isTaskCompletedLate(task.dueDate, (task as any).submittedAt, task.status);
                              if (completedLate) return <span className="td-pts" style={{ color: 'var(--text-tertiary)', opacity: 0.75 }} title="Completed late - no points awarded">0p</span>;
                              return task.points > 0 ? <span className="td-pts">+{task.points}p</span> : '—';
                            })()}
                          </td>
                          <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                            <button
                              className="td-delete-btn"
                              title="Delete task"
                              aria-label={`Delete task ${task.title}`}
                              onClick={() => setDeletingTask(task)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                          );
                        })}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              )}

              {!isLoading && <Pagination page={page} total={total} onPrev={() => setPage(p => p - 1)} onNext={() => setPage(p => p + 1)} />}
              </SectionTransition>
            </div>
          )}
        </div>
      </PageShell>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deletingTask} onOpenChange={(open) => { if (!open) setDeletingTask(null); }}>
        <DialogContent className="sm:max-w-[400px] bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="text-xl">Delete Task</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Are you sure you want to delete <strong>{deletingTask?.title}</strong>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-4">
            <button
              type="button"
              className="tasks-btn tasks-btn--ghost"
              style={{ width: 'auto' }}
              onClick={() => setDeletingTask(null)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </button>
            <button
              type="button"
              className="tasks-btn tasks-btn--primary"
              style={{ width: 'auto', background: 'var(--danger)', borderColor: 'var(--danger)' }}
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
