import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ChevronLeft, ChevronRight, LayoutGrid, List, ClipboardList, Pencil, Trash2 } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderTasksApi, type DeptTask, type TaskStatus } from '../../api/leaderTasks';
import { KanbanBoard } from '../../components/kanban/KanbanBoard';
import { GSpinner } from '../../components/ui/GSpinner';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/ui/dialog';
import { useAppMutation } from '../../hooks/useAppMutation';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_TABS = [
  { label: 'All',              value: ''      },
  { label: 'To Do',            value: 'TODO'  },
  { label: 'In Progress',      value: 'IN_PROGRESS' },
  { label: 'Done',             value: 'DONE'  },
  { label: 'Overdue',          value: 'OVERDUE' },
] as const;

const PAGE_SIZE = 20;

function formatDue(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function isOverdue(task: DeptTask): boolean {
  return !!task.dueDate && task.status !== 'DONE' && new Date(task.dueDate) < new Date();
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
  const qc = useQueryClient();
  const [activeStatus, setActiveStatus] = useState('');
  const [page, setPage]   = useState(1);
  const [view, setView]   = useState<'list' | 'kanban'>('list');
  const [deletingTask, setDeletingTask] = useState<DeptTask | null>(null);

  const deleteMutation = useAppMutation({
    mutationFn: () => leaderTasksApi.deleteTask(deletingTask!.id),
    successMessage: 'Task deleted.',
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
      setDeletingTask(null);
    },
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['leader', 'tasks', activeStatus, page],
    queryFn: () => leaderTasksApi.getDeptTasks({ status: activeStatus || undefined, page, pageSize: PAGE_SIZE }),
    staleTime: 30_000,
  });

  function handleTabChange(val: string) { setActiveStatus(val); setPage(1); }

  const handleTaskMove = async (taskId: string, newStatus: TaskStatus) => {
    try {
      await leaderTasksApi.updateTask(taskId, { status: newStatus });
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
    } catch (err) {
      console.error('Failed to move task:', err);
    }
  };

  const tasks = data?.data  ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Department Tasks" />
        <main className="page-area">
          <div className="tasks-page">

            {/* Header */}
            <div className="tasks-page__header">
              <div className="tasks-page__title-block">
                <h1 className="tasks-page__title">Department Tasks</h1>
                <p className="tasks-page__count">All tasks across your team</p>
              </div>
              <div className="tasks-page__actions">
                <button className="tasks-btn tasks-btn--primary" onClick={() => navigate('/leader/tasks/new')}>
                  <Plus size={15} /> Create Task
                </button>
              </div>
            </div>

            {/* Toolbar */}
            <div className="tasks-toolbar">
              <div className="segmented-control">
                {STATUS_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    className={`segmented-control__segment${activeStatus === tab.value ? ' segmented-control__segment--active' : ''}`}
                    onClick={() => handleTabChange(tab.value)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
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
                {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><GSpinner size="md" /></div>}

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
                        <th>Due Date</th>
                        <th>Points</th>
                        <th style={{ width: 10 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tasks.map((task) => {
                        const overdue = isOverdue(task);
                        return (
                          <tr key={task.id} id={`task-row-${task.id}`} onClick={() => navigate(`/leader/tasks/${task.id}`)}>
                            <td style={{ maxWidth: 280 }}><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{task.title}</span></td>
                            <td><GPriorityBadge priority={task.priority} /></td>
                            <td>
                              <div className="td-assignee">
                                <GAvatar src={(task as any).assignee?.avatarUrl} name={(task as any).assignee?.name} size="xs" />
                                <span>{(task as any).assignee?.name ?? 'Unassigned'}</span>
                              </div>
                            </td>
                            <td><GStatusBadge status={overdue ? 'OVERDUE' : task.status} /></td>
                            <td className={`td-due${overdue ? ' td-due--overdue' : ''}`}>{formatDue(task.dueDate)}</td>
                            <td>{task.points > 0 ? <span className="td-pts">+{task.points}p</span> : '—'}</td>
                            <td>
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button
                                  className="tasks-btn tasks-btn--ghost"
                                  style={{ width: 'auto', padding: '4px 6px' }}
                                  title="Edit task"
                                  onClick={(e) => { e.stopPropagation(); navigate(`/leader/tasks/${task.id}`); }}
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  className="tasks-btn tasks-btn--ghost"
                                  style={{ width: 'auto', padding: '4px 6px', color: 'var(--danger)' }}
                                  title="Delete task"
                                  onClick={(e) => { e.stopPropagation(); setDeletingTask(task); }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {!isLoading && <Pagination page={page} total={total} onPrev={() => setPage(p => p - 1)} onNext={() => setPage(p => p + 1)} />}
              </div>
            )}
          </div>
        </main>
      </div>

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
    </div>
  );
}
