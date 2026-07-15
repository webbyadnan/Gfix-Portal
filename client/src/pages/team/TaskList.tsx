import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, LayoutGrid, List, Trophy } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { tasksApi } from '../../api/tasks';
import type { Task, TaskStatus } from '../../types';
import { KanbanBoard } from '../../components/kanban/KanbanBoard';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { TasksTableSkeleton } from '../../components/ui/Skeleton';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
type StatusFilter = 'ALL' | 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE';
const TABS: { label: string; value: StatusFilter }[] = [
  { label: 'All',              value: 'ALL'              },
  { label: 'To Do',            value: 'TODO'             },
  { label: 'In Progress',      value: 'IN_PROGRESS'      },
  { label: 'Done',             value: 'DONE'             },
  { label: 'Overdue',          value: 'OVERDUE'          },
];
const PAGE_SIZE = 20;

// ── Helpers ───────────────────────────────────────────────────────────────────
const STATUS_PRIORITY: Record<TaskStatus, number> = {
  IN_PROGRESS: 0,
  TODO: 1,
  OVERDUE: 2,
  PENDING_APPROVAL: 3,
  DONE: 4,
};

function formatDue(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function isOverdue(iso: string | null | undefined, status: Task['status']): boolean {
  if (!iso || status === 'DONE') return false;
  return new Date(iso) < new Date();
}

// ── Pagination ────────────────────────────────────────────────────────────────
function Pagination({ page, pageSize, total, onPrev, onNext }: {
  page: number; pageSize: number; total: number; onPrev: () => void; onNext: () => void;
}) {
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;
  return (
    <div className="tasks-pagination">
      <span>
        Showing <strong>{(page - 1) * pageSize + 1}</strong>–<strong>{Math.min(page * pageSize, total)}</strong> of <strong>{total}</strong>
      </span>
      <div className="tasks-pagination__controls">
        <button id="btn-prev-page" className="tasks-pagination__btn" onClick={onPrev} disabled={page === 1}>
          <ChevronLeft size={13} /> Prev
        </button>
        <span className="tasks-pagination__page">Page {page} of {totalPages}</span>
        <button id="btn-next-page" className="tasks-pagination__btn" onClick={onNext} disabled={page === totalPages}>
          Next <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function TeamTaskList() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<StatusFilter>('ALL');
  const [page, setPage]           = useState(1);
  const [view, setView]           = useState<'list' | 'kanban'>('list');

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['tasks', 'list', activeTab, page],
    queryFn: () => tasksApi.getMyTasks({ status: activeTab, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  function handleTabChange(tab: StatusFilter) {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setPage(1);
  }

  // Optimistic: card jumps to the new column instantly; the API call runs in
  // the background. If it fails, we roll the cache back — the card visually
  // returns to its original column and a toast surfaces the reason.
  const handleTaskMove = async (taskId: string, newStatus: Task['status']) => {
    const key = ['tasks', 'list', activeTab, page] as const;
    const prev = qc.getQueryData<typeof data>(key);
    qc.setQueryData(key, (old: typeof data) => {
      if (!old) return old;
      return {
        ...old,
        data: old.data.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)),
      };
    });
    try {
      await tasksApi.updateStatus(taskId, newStatus);
      // Re-fetch quietly to reconcile derived fields (updatedAt, etc.) — no
      // visible loading state because the UI is already correct.
      qc.invalidateQueries({ queryKey: ['tasks', 'list'] });
    } catch (err) {
      if (prev) qc.setQueryData(key, prev);
      console.error('Failed to move task:', err);
    }
  };

  const tasks = data?.data  ?? [];
  const total = data?.total ?? 0;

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
        <Topbar title="My Tasks" />
        <main className="page-area">
          <div className="tasks-page">

            {/* Header */}
            <div className="tasks-page__header">
              <div className="tasks-page__title-block">
                <h1 className="tasks-page__title">My Tasks</h1>
                <p className="tasks-page__count">
                  {isLoading ? 'Loading…' : `${total} task${total !== 1 ? 's' : ''} total`}
                </p>
              </div>
            </div>

            {/* Toolbar */}
            <div className="tasks-toolbar">
              <div className="segmented-control" role="tablist" aria-label="Filter tasks">
                {TABS.map((tab) => (
                  <button
                    key={tab.value}
                    id={`tab-${tab.value.toLowerCase()}`}
                    role="tab"
                    aria-selected={activeTab === tab.value}
                    className={`segmented-control__segment${activeTab === tab.value ? ' segmented-control__segment--active' : ''}`}
                    onClick={() => handleTabChange(tab.value)}
                  >
                    {tab.label}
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

            {/* Kanban */}
            {view === 'kanban' && (
              <div style={{ height: 'calc(100vh - 280px)', minHeight: 500 }}>
                <KanbanBoard tasks={tasks} onTaskMove={handleTaskMove} isLoading={isLoading} basePath="/team/tasks" />
              </div>
            )}

            {/* List */}
            {view === 'list' && (
              <div className="tasks-table-wrap">
                {isFetching && !isLoading && <div className="tasks-table-wrap__shimmer" />}

                {isLoading ? (
                  <TasksTableSkeleton rows={5} cols={4} />
                ) : sortedTasks.length === 0 ? (
                  <div className="tasks-empty">
                    <div className="tasks-empty__icon"><Trophy size={22} /></div>
                    <div className="tasks-empty__title">No tasks here</div>
                    <div className="tasks-empty__sub">You've caught up with all your work!</div>
                  </div>
                ) : (
                  <table className="tasks-table">
                    <thead>
                      <tr>
                        <th>Task</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Due Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedTasks.map((task) => {
                        const overdue = isOverdue(task.dueDate, task.status);
                        return (
                          <tr
                            key={task.id}
                            id={`task-row-${task.id}`}
                            onClick={() => navigate(`/team/tasks/${task.id}`)}
                            tabIndex={0}
                            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && navigate(`/team/tasks/${task.id}`)}
                          >
                            <td>{task.title}</td>
                            <td><GPriorityBadge priority={task.priority} /></td>
                            <td><GStatusBadge status={overdue ? 'OVERDUE' : task.status} /></td>
                            <td className={`td-due${overdue ? ' td-due--overdue' : ''}`}>{formatDue(task.dueDate)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {!isLoading && (
                  <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPrev={() => setPage(p => p - 1)} onNext={() => setPage(p => p + 1)} />
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
