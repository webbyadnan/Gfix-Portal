import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, LayoutGrid, List, Trophy, X, Clock, Calendar, CheckSquare, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { RoleBadge } from '../../components/ui/RoleBadge';
import PageShell from '../../components/layout/PageShell';
import { tasksApi } from '../../api/tasks';
import type { Task, TaskStatus } from '../../types';
import { isTaskCompletedLate, isTaskOverdue } from '../../lib/overdue';
import { formatTaskDue, formatAssignedAt } from '../../lib/taskDates';
import { SectionTransition } from '../../components/tasks/SectionTransition';
import { KanbanBoard } from '../../components/kanban/KanbanBoard';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { useToast } from '../../components/ui/Toast';
import { TasksTableSkeleton } from '../../components/ui/Skeleton';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
type StatusFilter = 'ALL' | 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE' | 'CANCELLED';
const TABS: { label: string; value: StatusFilter }[] = [
  { label: 'All',              value: 'ALL'              },
  { label: 'To Do',            value: 'TODO'             },
  { label: 'In Progress',      value: 'IN_PROGRESS'      },
  { label: 'Done',             value: 'DONE'             },
  { label: 'Overdue',          value: 'OVERDUE'          },
  { label: 'Cancelled',        value: 'CANCELLED'        },
];
const PAGE_SIZE = 200;

// ── Helpers ───────────────────────────────────────────────────────────────────
const GROUP_ORDER: { status: TaskStatus; label: string }[] = [
  { status: 'TODO',            label: 'To Do' },
  { status: 'IN_PROGRESS',     label: 'In Progress' },
  { status: 'OVERDUE',         label: 'Overdue' },
  { status: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { status: 'DONE',            label: 'Done' },
  { status: 'CANCELLED',       label: 'Cancelled' },
];

const STATUS_DOT: Record<string, string> = {
  TODO: 'bg-slate-400',
  IN_PROGRESS: 'bg-blue-500',
  OVERDUE: 'bg-red-500',
  PENDING_APPROVAL: 'bg-amber-500',
  DONE: 'bg-emerald-500',
  CANCELLED: 'bg-slate-500',
};

const getPriorityColor = (p: number) => {
  switch (p) {
    case 4:
    case 3: return 'text-red-400 bg-red-500/10 border-red-500/30';
    case 2: return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
    default: return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
  }
};

const getPriorityText = (p: number) => {
  switch (p) {
    case 4: return 'URGENT';
    case 3: return 'HIGH';
    case 2: return 'MEDIUM';
    default: return 'LOW';
  }
};

const getStatusColor = (status: string) => {
  switch (status) {
    case 'IN_PROGRESS': return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
    case 'PENDING_APPROVAL': return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
    case 'DONE': return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
    case 'OVERDUE': return 'text-red-400 bg-red-500/10 border-red-500/30';
    default: return 'text-slate-400 bg-slate-500/10 border-slate-500/30';
  }
};

// ── Animation Variants ───────────────────────────────────────────────────────
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 }
  }
};

const itemVariants: any = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 300, damping: 24 }
  }
};

// Drives the slide direction — must stay in the same order as TABS.
const TAB_ORDER = TABS.map(t => t.value);

// ── Pagination ────────────────────────────────────────────────────────────────
function Pagination({ page, pageSize, total, onPrev, onNext }: {
  page: number; pageSize: number; total: number; onPrev: () => void; onNext: () => void;
}) {
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between mt-6 pt-4 border-t border-[var(--border-subtle)]">
      <span className="text-[13px] text-[var(--text-secondary)] font-medium">
        Showing <strong className="text-[var(--text-primary)]">{(page - 1) * pageSize + 1}</strong>–<strong className="text-[var(--text-primary)]">{Math.min(page * pageSize, total)}</strong> of <strong className="text-[var(--text-primary)]">{total}</strong>
      </span>
      <div className="flex items-center gap-2">
        <button 
          onClick={onPrev} 
          disabled={page === 1}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft size={14} /> Prev
        </button>
        <span className="text-[12px] font-bold text-[var(--text-tertiary)] px-2">Page {page} of {totalPages}</span>
        <button 
          onClick={onNext} 
          disabled={page === totalPages}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border)] text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Next <ChevronRight size={14} />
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
  const expoOnly = searchParams.get('scope') === 'expo';

  // Only the All and Done tabs carry submitted work; on To-do or Overdue the
  // column would be an empty dash on every row.
  const showSubmitted = activeTab === 'ALL' || activeTab === 'DONE';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const view = (searchParams.get('view') as 'list' | 'kanban') || 'list';

  const [selected, setSelected]   = useState<Set<string>>(() => new Set());
  const [bulkPending, setBulkPending] = useState(false);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['tasks', 'list', activeTab, expoOnly, page],
    queryFn: () => tasksApi.getMyTasks({ status: activeTab, scope: expoOnly ? 'expo' : undefined, page, pageSize: PAGE_SIZE }),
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
  function toggleExpoFilter() {
    setSearchParams(prev => {
      if (expoOnly) prev.delete('scope'); else prev.set('scope', 'expo');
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

  const handleTaskMove = async (taskId: string, newStatus: Task['status']) => {
    const key = ['tasks', 'list', activeTab, expoOnly, page] as const;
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
      qc.invalidateQueries({ queryKey: ['tasks', 'list'] });
    } catch (err) {
      if (prev) qc.setQueryData(key, prev);
      console.error('Failed to move task:', err);
    }
  };

  const tasks     = data?.data      ?? [];
  const total     = data?.total     ?? 0;
  const counts    = data?.counts;

  const tabCount = (tab: StatusFilter): number => {
    if (!counts) return 0;
    switch (tab) {
      case 'ALL':        return counts.all;
      case 'TODO':       return counts.todo;
      case 'IN_PROGRESS': return counts.inProgress;
      case 'DONE':       return counts.done;
      case 'OVERDUE':    return counts.overdue;
      case 'CANCELLED':  return counts.cancelled ?? 0;
    }
  };

  useEffect(() => { setSelected(new Set()); }, [activeTab, expoOnly, page]);

  const toggleSelect = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => setSelected((prev) => {
    if (prev.size === tasks.length) return new Set();
    return new Set(tasks.map((t) => t.id));
  });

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

  const groupedTasks = useMemo(() => {
    return GROUP_ORDER
      .map((group) => ({
        ...group,
        tasks: tasks
          .filter((t) => {
            if (activeTab === 'OVERDUE') return group.status === 'OVERDUE';
            if (activeTab === 'ALL') {
              return (isTaskOverdue(t.dueDate, t.status) ? 'OVERDUE' : t.status) === group.status;
            }
            return t.status === group.status;
          })
          .sort((a, b) => {
            const timeA = new Date(a.updatedAt || a.createdAt).getTime();
            const timeB = new Date(b.updatedAt || b.createdAt).getTime();
            return timeB - timeA;
          }),
      }))
      .filter((group) => group.tasks.length > 0);
  }, [tasks, activeTab]);

  return (
    <PageShell title="My Tasks" mainClassName="overflow-x-hidden pb-32">
          <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto">

            {/* 1. Hero Header */}
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative overflow-hidden rounded-3xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-sm p-6 sm:p-8 flex flex-col justify-center gap-2"
            >
              <div className="absolute -right-32 -bottom-32 w-96 h-96 bg-gradient-to-tl from-[var(--accent)]/10 to-transparent rounded-full blur-3xl pointer-events-none" />
              
              <h1 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight">
                My Tasks
              </h1>
              <p className="text-[13px] font-bold text-[var(--text-tertiary)] uppercase tracking-widest flex items-center gap-2">
                {isLoading ? 'Loading...' : (
                  <>
                    <CheckSquare size={14} className="text-[var(--accent)]" />
                    <span>{total} Tasks in Pipeline</span>
                  </>
                )}
              </p>
            </motion.div>

            {/* 2. Toolbar */}
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)]"
            >
              {/* Tabs */}
              <div className="tasks-tab-track min-w-0 flex-1">
                {TABS.map((tab) => {
                  const isActive = activeTab === tab.value;
                  return (
                    <button
                      key={tab.value}
                      onClick={() => handleTabChange(tab.value)}
                      className={`tasks-tab relative px-[18px] py-2 text-[13px] font-bold rounded-full transition-colors overflow-hidden ${isActive ? 'is-active' : ''}`}
                      style={{ color: isActive ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="active-tab"
                          className="absolute inset-0 rounded-full bg-[color-mix(in_srgb,var(--accent)_15%,transparent)]"
                          transition={{ type: "spring", stiffness: 400, damping: 30 }}
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2">
                        {tab.label}
                        {tabCount(tab.value) > 0 && (
                          <span className={`px-1.5 py-0.5 text-[10px] rounded-full ${isActive ? 'bg-[var(--accent)]/20 text-[var(--accent)]' : 'bg-[var(--bg-surface-3)] text-[var(--text-tertiary)]'}`}>
                            {tabCount(tab.value)}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button type="button" onClick={toggleExpoFilter} className={`mx-1 rounded-xl border px-3 py-2 text-[11px] font-extrabold tracking-[0.06em] transition-colors ${expoOnly ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'}`}>
                EXPO {data?.expoCount ? `· ${data.expoCount}` : ''}
              </button>

              {/* View Toggle */}
              <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-2)] rounded-xl border border-[var(--border-subtle)] mr-1">
                <button
                  onClick={() => handleViewChange('list')}
                  className={`p-2 rounded-lg transition-colors ${view === 'list' ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                  title="List View"
                >
                  <List size={18} />
                </button>
                <button
                  onClick={() => handleViewChange('kanban')}
                  className={`p-2 rounded-lg transition-colors ${view === 'kanban' ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                  title="Kanban View"
                >
                  <LayoutGrid size={18} />
                </button>
              </div>
            </motion.div>

            {/* 3. Main Content Area */}
            {view === 'kanban' && (
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                style={{ height: 'calc(100vh - 350px)', minHeight: 500 }}
              >
                <KanbanBoard tasks={tasks} onTaskMove={handleTaskMove} isLoading={isLoading} basePath="/team/tasks" />
              </motion.div>
            )}

            {view === 'list' && (
              <div className="relative">
                {isFetching && !isLoading && (
                  <div className="absolute inset-0 bg-[var(--bg-surface)]/30 backdrop-blur-[1px] z-10 rounded-xl" />
                )}

                <SectionTransition sectionKey={activeTab} order={TAB_ORDER}>
                {isLoading ? (
                  <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] p-4">
                    <TasksTableSkeleton rows={5} cols={4} />
                  </div>
                ) : tasks.length === 0 ? (
                  <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] p-12">
                    <GEmptyState
                      icon={Trophy}
                      title="No tasks found"
                      description="You have no tasks matching this criteria. Enjoy your free time!"
                    />
                  </div>
                ) : (
                  <motion.div
                    variants={containerVariants}
                    initial="hidden"
                    animate="visible"
                    className="flex flex-col gap-2"
                  >
                    {/* Header Row for Select All */}
                    <div className="sticky top-0 z-20 flex items-center px-4 py-2 text-[11px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider pl-[60px] bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
                      <div className="absolute left-6">
                        <input
                          type="checkbox"
                          className="w-4 h-4 rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)]"
                          checked={tasks.length > 0 && selected.size === tasks.length}
                          onChange={toggleSelectAll}
                        />
                      </div>
                      <div className="flex-1">Task Details</div>
                      <div className="w-32 hidden md:block">Priority</div>
                      <div className="w-32 hidden md:block">Status</div>
                      <div className="w-32 text-right hidden xl:block pr-4">Assigned</div>
                      <div className="w-32 text-right hidden sm:block pr-4">Due Date</div>
                      {showSubmitted && (
                        <div className="w-32 text-right hidden lg:block pr-4">Submitted</div>
                      )}
                    </div>

                    {groupedTasks.map((group) => (
                      <div key={group.status} className="flex flex-col gap-2">
                        {/* Status group header */}
                        <div className="flex items-center gap-2 pt-3 pb-1">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_DOT[group.status] ?? 'bg-slate-400'}`} />
                          <span className="tasks-section-title text-[12px] font-black uppercase tracking-wider text-[var(--text-primary)]">
                            {group.label}
                          </span>
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                            {group.tasks.length}
                          </span>
                        </div>

                        {group.tasks.map((task) => {
                          const overdue = isTaskOverdue(task.dueDate, task.status);
                          // Completed late = submitted after the due deadline. Using submittedAt
                          // avoids flagging old on-time completions whose due date is now past.
                          const completedLate = isTaskCompletedLate(task.dueDate, (task as any).submittedAt, task.status);
                          const isSelected = selected.has(task.id);
                          
                          return (
                            <motion.div
                              variants={itemVariants}
                              key={task.id}
                              onClick={() => navigate(`/team/tasks/${task.id}`)}
                              className={`group relative flex items-center p-4 rounded-xl border transition-all cursor-pointer ${
                                isSelected 
                                  ? 'bg-[var(--accent)]/5 border-[var(--accent)] shadow-sm'
                                  : overdue 
                                    ? 'bg-red-500/5 border-red-500/20 hover:border-red-500/40' 
                                    : 'bg-[var(--bg-surface)] border-[var(--border)] hover:border-[var(--accent)] hover:shadow-md'
                              }`}
                            >
                              <div className="absolute left-4 z-10" onClick={(e) => toggleSelect(task.id, e)}>
                                <input
                                  type="checkbox"
                                  className={`w-4 h-4 rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)] transition-all cursor-pointer ${
                                    isSelected ? 'border-[var(--accent)] bg-[var(--accent)]' : ''
                                  }`}
                                  checked={isSelected}
                                  readOnly
                                />
                              </div>

                              <div className="flex-1 flex items-center gap-3 pl-[36px]">
                                <div className={`p-2 rounded-lg shrink-0 ${overdue ? 'bg-red-500/20 text-red-500' : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] group-hover:text-[var(--accent)] group-hover:bg-[var(--accent)]/10 transition-colors'}`}>
                                  {overdue ? <AlertCircle size={18} /> : <CheckSquare size={18} />}
                                </div>
                                <div className="flex flex-col">
                                  {/* A cancelled task is struck through and
                                      muted — the row still has to be findable,
                                      but it should never read as live work. */}
                                  <span className={`text-[15px] font-bold line-clamp-1 ${
                                    task.status === 'CANCELLED'
                                      ? 'line-through text-[var(--text-tertiary)]'
                                      : overdue
                                        ? 'text-red-400'
                                        : 'text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors'
                                  }`}>
                                    {task.title}
                                  </span>
                                  {(task as any).isExpoTask && <span className="mt-1 inline-flex w-fit rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-extrabold tracking-[0.08em] text-emerald-600 dark:text-emerald-400">MALAKAND EXPO</span>}
                                  {(task.createdBy || task.assignee) && (
                                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-tertiary)]">
                                      {task.createdBy ? (
                                        <>
                                          <span>By: <strong className="font-semibold text-[var(--text-secondary)]">{task.createdBy.name}</strong></span>
                                          <RoleBadge user={task.createdBy} />
                                        </>
                                      ) : task.assignee ? (
                                        <>
                                          <span>For: <strong className="font-semibold text-[var(--text-secondary)]">{task.assignee.name}</strong></span>
                                          <RoleBadge user={task.assignee} />
                                        </>
                                      ) : null}
                                    </div>
                                  )}
                                  {/* Mobile Only Metadata */}
                                  <div className="flex items-center gap-2 mt-1.5 md:hidden">
                                    {task.priority !== undefined && task.priority !== null && (
                                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border ${getPriorityColor(task.priority)}`}>
                                        {getPriorityText(task.priority)}
                                      </span>
                                    )}
                                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border ${getStatusColor(overdue ? 'OVERDUE' : task.status)}`}>
                                      {task.status.replace(/_/g, ' ')}
                                    </span>
                                    {completedLate && (
                                      <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border text-amber-400 bg-amber-500/10 border-amber-500/30" title="Completed late, no points earned">
                                        Late
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="w-32 hidden md:block">
                                {task.priority !== undefined && task.priority !== null && (
                                  <span className={`text-[10px] px-2 py-1 rounded-md font-bold uppercase border tracking-wider ${getPriorityColor(task.priority)}`}>
                                    {getPriorityText(task.priority)}
                                  </span>
                                )}
                              </div>

                              <div className="w-32 hidden md:block">
                                <span className={`text-[10px] font-mono px-2 py-1 rounded-md font-bold uppercase tracking-wider border ${getStatusColor(overdue ? 'OVERDUE' : task.status)}`}>
                                  {task.status.replace(/_/g, ' ')}
                                </span>
                                {completedLate && (
                                  <span className="mt-1 inline-block text-[9px] font-mono px-2 py-0.5 rounded-md font-bold uppercase tracking-wider border text-amber-400 bg-amber-500/10 border-amber-500/30" title="Completed late, no points earned">
                                    Late
                                  </span>
                                )}
                              </div>

                              <div className="w-32 text-right hidden xl:block">
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-mono font-semibold px-2.5 py-1.5 rounded-lg border text-[var(--text-tertiary)] bg-[var(--bg-surface-2)] border-[var(--border-subtle)]">
                                  <Calendar size={13} />
                                  {formatAssignedAt((task as any).assignedAt)}
                                </span>
                              </div>

                              <div className="w-32 text-right hidden sm:block">
                                <span className={`inline-flex items-center gap-1.5 text-[12px] font-mono font-semibold px-2.5 py-1.5 rounded-lg border ${overdue ? 'text-red-400 bg-red-500/10 border-red-500/20' : 'text-[var(--text-tertiary)] bg-[var(--bg-surface-2)] border-[var(--border-subtle)]'}`}>
                                  <Calendar size={13} />
                                  {formatTaskDue(task.dueDate)}
                                </span>
                              </div>

                              {showSubmitted && (
                                <div className="w-32 text-right hidden lg:block">
                                  <span className="inline-flex items-center gap-1.5 text-[12px] font-mono font-semibold px-2.5 py-1.5 rounded-lg border text-[var(--text-tertiary)] bg-[var(--bg-surface-2)] border-[var(--border-subtle)]">
                                    <CheckCircle2 size={13} />
                                    {task.submittedAt ? new Date(task.submittedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                                  </span>
                                </div>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                    ))}

                    {!isLoading && (
                      <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPrev={() => handlePageChange(p => p - 1)} onNext={() => handlePageChange(p => p + 1)} />
                    )}
                  </motion.div>
                )}
                </SectionTransition>
              </div>
            )}
          </div>

        {/* Floating Bulk Action Bar — position: fixed, so its place in the
            tree is immaterial; kept inside the shell for simpler nesting. */}
        <AnimatePresence>
          {selected.size > 0 && view === 'list' && (
            <motion.div 
              initial={{ y: 100, opacity: 0, x: '-50%' }}
              animate={{ y: 0, opacity: 1, x: '-50%' }}
              exit={{ y: 100, opacity: 0, x: '-50%' }}
              className="fixed bottom-8 left-1/2 z-50 flex items-center gap-4 px-6 py-4 rounded-2xl bg-[var(--bg-surface)]/80 backdrop-blur-xl border border-[var(--border)] shadow-2xl"
            >
              <div className="flex items-center gap-3 border-r border-[var(--border-strong)] pr-6">
                <div className="w-8 h-8 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] flex items-center justify-center">
                  <CheckCircle2 size={16} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[14px] font-black text-[var(--text-primary)] leading-tight">{selected.size}</span>
                  <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">Selected</span>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <button 
                  disabled={bulkPending} 
                  onClick={() => handleBulk('IN_PROGRESS')}
                  className="px-4 py-2 rounded-xl text-[12px] font-bold text-[var(--text-primary)] bg-[var(--bg-surface-2)] border border-[var(--border)] hover:bg-[var(--bg-surface-3)] hover:border-[var(--border-bright)] transition-all"
                >
                  Move to In Progress
                </button>
                <button 
                  disabled={bulkPending} 
                  onClick={() => handleBulk('PENDING_APPROVAL')}
                  className="px-4 py-2 rounded-xl text-[12px] font-bold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-all shadow-md shadow-[var(--accent)]/20"
                >
                  Submit for Approval
                </button>
                <button 
                  onClick={() => setSelected(new Set())}
                  className="w-8 h-8 ml-2 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)] transition-all"
                  title="Clear Selection"
                >
                  <X size={16} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
    </PageShell>
  );
}
