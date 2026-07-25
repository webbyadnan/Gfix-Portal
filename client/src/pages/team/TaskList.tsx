import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, LayoutGrid, List, Trophy, X } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { tasksApi } from '../../api/tasks';
import type { Task, TaskStatus } from '../../types';
import { isTaskOverdue } from '../../lib/overdue';
import { KanbanBoard } from '../../components/kanban/KanbanBoard';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { TasksTableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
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
  TODO: 0,
  IN_PROGRESS: 1,
  OVERDUE: 2,
  PENDING_APPROVAL: 3,
  DONE: 4,
};

function formatDue(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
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
  const [searchParams, setSearchParams] = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();
  
  const activeTab = (searchParams.get('tab') as StatusFilter) || 'ALL';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const view = (searchParams.get('view') as 'list' | 'kanban') || 'list';

  // Selection is a Set for O(1) has/delete and stable ordering by insertion.
  const [selected, setSelected]   = useState<Set<string>>(() => new Set());
  const [bulkPending, setBulkPending] = useState(false);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['tasks', 'list', activeTab, page],
    queryFn: () => tasksApi.getMyTasks({ status: activeTab, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  function handleTabChange(tab: StatusFilter) {
    if (tab === activeTab) return;
    setSearchParams(prev => {
      prev.set('tab', tab);
      prev.set('page', '1');
      return prev;
    });
  }

  const handlePageChange = (newPage: number | ((p: number) => number)) => {
    setSearchParams(prev => {
      const p = typeof newPage === 'function' ? newPage(page) : newPage;
      prev.set('page', p.toString());
      return prev;
    });
  };

  const handleViewChange = (newView: 'list' | 'kanban') => {
    setSearchParams(prev => {
      prev.set('view', newView);
      return prev;
    });
  };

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

  const tasks     = data?.data      ?? [];
  const total     = data?.total     ?? 0;
  const doneCount = data?.doneCount ?? 0;

  // Clear selection whenever the visible page changes so users never act on
  // stale off-screen selections after paginating or switching tabs.
  useEffect(() => { setSelected(new Set()); }, [activeTab, page]);

  const toggleSelect = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const toggleSelectAll = () => setSelected((prev) => {
    if (prev.size === tasks.length) return new Set();
    return new Set(tasks.map((t) => t.id));
  });

  // Bulk action — server returns per-task results so we can toast an accurate
  // "N moved, M skipped" and skip the noise for rows that never applied.
  const handleBulk = async (status: Task['status']) => {
    if (selected.size === 0 || bulkPending) return;
    setBulkPending(true);
    const ids = [...selected];
    try {
      const res = await tasksApi.bulkUpdateStatus(ids, status);
      qc.invalidateQueries({ queryKey: ['tasks', 'list'] });
      setSelected(new Set());
      if (res.updated > 0 && res.skipped === 0) {
        toast.success(`${res.updated} task${res.updated === 1 ? '' : 's'} moved to ${status.replace(/_/g, ' ')}.`);
      } else if (res.updated > 0) {
        toast.success(`${res.updated} moved · ${res.skipped} skipped (not eligible).`);
      } else {
        toast.error(`No tasks moved — ${res.skipped} skipped.`);
      }
    } catch {
      toast.error('Bulk update failed. Please try again.');
    } finally {
      setBulkPending(false);
    }
  };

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
                    {tab.value === 'DONE' && doneCount > 0 && (
                      <span className="done-count-badge">{doneCount}</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="view-toggle" role="group" aria-label="View mode">
                <button
                  type="button"
                  className={`view-toggle__btn${view === 'list' ? ' view-toggle__btn--active' : ''}`}
                  onClick={() => handleViewChange('list')}
                  aria-pressed={view === 'list'}
                  title="List view"
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  className={`view-toggle__btn${view === 'kanban' ? ' view-toggle__btn--active' : ''}`}
                  onClick={() => handleViewChange('kanban')}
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
                  <>
                    {/* Bulk action bar — only when at least one task is selected */}
                    {selected.size > 0 && (
                      <div className="bulk-bar">
                        <div className="bulk-bar__label">
                          <CheckCircle2 size={14} /> {selected.size} selected
                        </div>
                        <div className="bulk-bar__actions">
                          <button className="btn btn--ghost" disabled={bulkPending} onClick={() => handleBulk('IN_PROGRESS')}>Move to In Progress</button>
                          <button className="btn btn--ghost" disabled={bulkPending} onClick={() => handleBulk('PENDING_APPROVAL')}>Submit for Approval</button>
                          <button className="btn btn--ghost" onClick={() => setSelected(new Set())} title="Clear selection">
                            <X size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                    <table className="tasks-table">
                      <thead>
                        <tr>
                          <th style={{ width: 32, paddingRight: 0 }}>
                            <input
                              type="checkbox"
                              aria-label="Select all"
                              checked={tasks.length > 0 && selected.size === tasks.length}
                              onChange={toggleSelectAll}
                            />
                          </th>
                          <th>Task</th>
                          <th>Priority</th>
                          <th>Status</th>
                          <th>Due Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedTasks.map((task) => {
                          const overdue = isTaskOverdue(task.dueDate, task.status);
                          const isSelected = selected.has(task.id);
                          return (
                            <tr
                              key={task.id}
                              id={`task-row-${task.id}`}
                              className={isSelected ? 'is-selected' : ''}
                              onClick={() => navigate(`/team/tasks/${task.id}`)}
                              tabIndex={0}
                              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && navigate(`/team/tasks/${task.id}`)}
                            >
                              <td onClick={(e) => e.stopPropagation()} style={{ paddingRight: 0 }}>
                                <input
                                  type="checkbox"
                                  aria-label={`Select task ${task.title}`}
                                  checked={isSelected}
                                  onChange={() => toggleSelect(task.id)}
                                />
                              </td>
                              <td>{task.title}</td>
                              <td><GPriorityBadge priority={task.priority} /></td>
                              <td><GStatusBadge status={overdue ? 'OVERDUE' : task.status} /></td>
                              <td className={`td-due${overdue ? ' td-due--overdue' : ''}`}>{formatDue(task.dueDate)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </>
                )}

                {!isLoading && (
                  <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPrev={() => handlePageChange(p => p - 1)} onNext={() => handlePageChange(p => p + 1)} />
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
