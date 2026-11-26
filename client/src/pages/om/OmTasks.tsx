import { useState, useMemo, Fragment } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useQuery } from '@tanstack/react-query';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { OmTasksSkeleton } from '../../components/ui/Skeleton';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { apiClient } from '../../api/client';
import { isTaskCompletedLate, isTaskOverdue } from '../../lib/overdue';
import { formatTaskDue, formatSubmittedAt, formatAssignedAt } from '../../lib/taskDates';
import { SectionTransition } from '../../components/tasks/SectionTransition';
import { Building2, CheckSquare, RefreshCw, ChevronDown, ChevronUp, Users, Calendar, Sparkles } from 'lucide-react';
import { RoleBadge } from '../../components/ui/RoleBadge';
import PageShell from '../../components/layout/PageShell';
import { FilterPicker } from '../../components/tasks/FilterPicker';
import { buildMonthFilterOptions } from '../../lib/monthCycle';
import '../tasks.css';

const STATUSES = ['ALL', 'TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE', 'OVERDUE', 'CANCELLED'] as const;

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

const STATUS_COLORS: Record<string, string> = {
  DONE: 'text-emerald-400 bg-emerald-950/20',
  IN_PROGRESS: 'text-blue-400 bg-blue-950/20',
  PENDING_APPROVAL: 'text-amber-400 bg-amber-950/20',
  OVERDUE: 'text-red-400 bg-red-950/20',
  TODO: 'text-[var(--text-secondary)] bg-[var(--bg-surface-3)]',
  CANCELLED: 'text-[var(--text-tertiary)] bg-[var(--bg-surface-3)]',
};

const PRIORITY_LABEL: Record<number, string> = { 3: 'HIGH', 2: 'MEDIUM', 1: 'LOW' };
const PRIORITY_COLOR: Record<number, string> = {
  3: 'text-red-400 bg-red-950/20',
  2: 'text-amber-400 bg-amber-950/20',
  1: 'text-emerald-400 bg-emerald-950/20',
};

interface OmTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: number;
  points: number;
  dueDate: string | null;
  submittedAt: string | null;
  assignedAt?: string | null;
  createdAt: string;
  assignee: {
    id: string;
    name: string;
    avatarUrl: string | null;
    role: string;
    department: { id: string; name: string } | null;
  } | null;
  createdBy: { id: string; name: string };
  isExpoTask?: boolean;
  expoLegacyTaskId?: string | null;
}

export default function OmTasks() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedDept = searchParams.get('dept') || '';
  const selectedStatus = searchParams.get('status') || 'ALL';
  const selectedAssignee = searchParams.get('assignee') || '';
  const selectedMonth = searchParams.get('month') || 'all';
  const page = parseInt(searchParams.get('page') || '1', 10);
  const expoOnly = searchParams.get('scope') === 'expo';
  const [sortBy, setSortBy] = useState<'dueDate' | 'status' | 'priority'>('dueDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const PAGE_SIZE = 200;

  const { data: departments = [] } = useQuery({
    queryKey: ['om', 'tasks', 'departments'],
    queryFn: async () => {
      const { data } = await apiClient.get<any[]>('/api/om/departments');
      return data;
    },
  });

  const { data: users = [] } = useQuery({
    queryKey: ['om', 'tasks', 'users'],
    queryFn: async () => {
      const { data } = await apiClient.get<any[]>('/api/om/users');
      return data;
    },
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['om', 'tasks', 'list', selectedDept, selectedStatus, selectedAssignee, selectedMonth, expoOnly, page],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: OmTask[];
        total: number;
        page: number;
        pageSize: number;
        availableMonths?: string[];
        counts?: { all: number; todo: number; inProgress: number; pendingApproval: number; done: number; overdue: number };
        expoCount?: number;
      }>('/api/om/tasks', {
        params: {
          departmentId: selectedDept || undefined,
          status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
          assigneeId: selectedAssignee || undefined,
          month: selectedMonth !== 'all' ? selectedMonth : undefined,
          page,
          pageSize: PAGE_SIZE,
          scope: expoOnly ? 'expo' : undefined,
        },
      });
      return data;
    },
  });

  const tasks = data?.data ?? [];
  const total = data?.total ?? 0;
  const counts = data?.counts;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const monthOptions = useMemo(
    () => buildMonthFilterOptions(data?.availableMonths ?? [], { includeAll: true }),
    [data?.availableMonths],
  );

  const tabCount = (s: string): number => {
    if (!counts) return 0;
    switch (s) {
      case 'ALL':              return counts.all;
      case 'TODO':             return counts.todo;
      case 'IN_PROGRESS':      return counts.inProgress;
      case 'PENDING_APPROVAL': return counts.pendingApproval;
      case 'DONE':             return counts.done;
      case 'OVERDUE':          return counts.overdue;
      default:                 return 0;
    }
  };

  const filteredUsers = useMemo(() => {
    if (!selectedDept) return users;
    return users.filter((u: any) => u.department?.name === departments.find((d: any) => d.id === selectedDept)?.name);
  }, [users, departments, selectedDept]);

  const sortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      let va: any, vb: any;
      if (sortBy === 'dueDate') {
        va = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
        vb = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
      } else if (sortBy === 'priority') {
        va = a.priority; vb = b.priority;
      } else {
        va = a.status; vb = b.status;
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [tasks, sortBy, sortDir]);

  const groupedTasks = useMemo(() => {
    return GROUP_ORDER
      .map((group) => ({
        ...group,
        tasks: sortedTasks.filter((t) => {
          if (selectedStatus === 'OVERDUE') return group.status === 'OVERDUE';
          if (selectedStatus === 'ALL') {
            return (isTaskOverdue(t.dueDate, t.status) ? 'OVERDUE' : t.status) === group.status;
          }
          return t.status === group.status;
        }),
      }))
      .filter((group) => group.tasks.length > 0);
  }, [sortedTasks, selectedStatus]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortBy(col); setSortDir('asc'); }
  };

  const SortIcon = ({ col }: { col: typeof sortBy }) => {
    if (sortBy !== col) return null;
    return sortDir === 'asc' ? <ChevronUp size={12} className="inline ml-0.5" /> : <ChevronDown size={12} className="inline ml-0.5" />;
  };

  const handleReset = () => {
    setSearchParams(new URLSearchParams());
  };

  const setSelectedDept = (d: string) => {
    setSearchParams(prev => { prev.set('dept', d); prev.delete('assignee'); prev.set('page', '1'); return prev; });
  };
  const setSelectedAssignee = (a: string) => {
    setSearchParams(prev => { prev.set('assignee', a); prev.set('page', '1'); return prev; });
  };
  const setSelectedStatus = (s: string) => {
    setSearchParams(prev => { prev.set('status', s); prev.set('page', '1'); return prev; });
  };
  const setSelectedMonth = (m: string) => {
    setSearchParams(prev => {
      if (m === 'all') prev.delete('month');
      else prev.set('month', m);
      prev.set('page', '1');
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
  const setPage = (newPage: number | ((p: number) => number)) => {
    setSearchParams(prev => {
      const p = typeof newPage === 'function' ? newPage(page) : newPage;
      prev.set('page', p.toString());
      return prev;
    });
  };

  return (
    <PageShell title="OM Task Tracker">
      <div className="flex flex-col gap-6 max-w-6xl mx-auto w-full">

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="page-title text-2xl font-bold tracking-tight flex items-center gap-2">
              <CheckSquare className="text-[var(--accent)]" size={22} />
              Task Tracker
            </h1>
            <p className="page-subtitle text-sm text-[var(--text-secondary)] mt-1">
              Monitor all department task assignments and track member performance.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleExpo}
            aria-pressed={expoOnly}
            className={`tasks-btn ${expoOnly ? 'tasks-btn--primary' : 'tasks-btn--ghost'}`}
            style={{ width: 'auto', padding: '0 12px', height: 34, fontSize: 12, gap: 6 }}
          >
            <Sparkles size={14} /> Expo {data?.expoCount ? `(${data.expoCount})` : ''}
          </button>
        </div>

        {/* Stats row — full-filter counts from the API, not just the current page */}
        {!isLoading && counts && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total', value: counts.all },
              { label: 'To Do', value: counts.todo, color: 'text-slate-400' },
              { label: 'In Progress', value: counts.inProgress, color: 'text-blue-400' },
              { label: 'Pending', value: counts.pendingApproval, color: 'text-amber-400' },
              { label: 'Done', value: counts.done, color: 'text-emerald-400' },
              { label: 'Overdue', value: counts.overdue, color: 'text-red-400' },
            ].map((s) => (
              <GCard key={s.label} className="p-3 flex flex-col gap-0.5">
                <span className={`text-2xl font-extrabold ${s.color ?? 'text-[var(--text-primary)]'}`}>{s.value}</span>
                <span className="text-xs text-[var(--text-secondary)]">{s.label}</span>
              </GCard>
            ))}
          </div>
        )}

        {/* Filters */}
        <GCard className="p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
            <span className="text-sm font-bold">Filters</span>
            <button onClick={handleReset} className="flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition">
              <RefreshCw size={11} /> Reset
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Month</label>
              <FilterPicker
                value={selectedMonth}
                allValue="all"
                allLabel="All Months"
                allIcon={Calendar}
                allVariant="tinted"
                fill
                searchable={false}
                options={monthOptions.filter((o) => o.value !== 'all').map((o) => ({ id: o.value, name: o.label }))}
                onChange={setSelectedMonth}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Department</label>
              <FilterPicker
                value={selectedDept}
                allValue=""
                allLabel="All Departments"
                allIcon={Building2}
                allVariant="tinted"
                fill
                searchable={false}
                options={departments.map((d: any) => ({ id: d.id, name: d.name }))}
                onChange={setSelectedDept}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Member</label>
              <FilterPicker
                value={selectedAssignee}
                allValue=""
                allLabel="All Members"
                allIcon={Users}
                allVariant="tinted"
                fill
                searchable={false}
                options={filteredUsers.map((u: any) => ({ id: u.id, name: u.name, avatarUrl: u.avatarUrl, role: u.role }))}
                onChange={setSelectedAssignee}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Status</label>
            <SegmentedControl
              className="self-start max-w-full"
              segments={STATUSES.map((s) => ({
                value: s,
                label: s === 'ALL' ? 'All' : s.replace(/_/g, ' '),
                badge: tabCount(s) > 0
                  ? <span className="tab-count-badge">{tabCount(s)}</span>
                  : undefined,
              }))}
              value={selectedStatus}
              onChange={setSelectedStatus}
            />
          </div>
        </GCard>

        {/* Table */}
        <GCard className="p-0 overflow-hidden">
        {isLoading ? (
          <OmTasksSkeleton />
        ) : isError ? (
            <div className="p-6 text-sm text-[var(--danger)]">Failed to load tasks. Please try again.</div>
          ) : sortedTasks.length === 0 ? (
            <GEmptyState icon={CheckSquare} title="No tasks found" description="Try adjusting your filters to see tasks." />
          ) : (
            <SectionTransition sectionKey={selectedStatus} order={STATUSES}>
              <div className="overflow-auto max-h-[min(68vh,720px)]">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--bg-surface-2)]/50 text-[var(--text-secondary)]">
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Assignee</th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Task</th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Status <SortIcon col="status" /><button onClick={() => toggleSort('status')} className="cursor-pointer ml-0.5 hover:text-[var(--text-primary)] transition text-[10px]">↕</button></th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Priority <button onClick={() => toggleSort('priority')} className="cursor-pointer ml-0.5 hover:text-[var(--text-primary)] transition text-[10px]">↕</button><SortIcon col="priority" /></th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold text-center shadow-[inset_0_-1px_0_var(--border)]">Pts</th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Assigned</th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Due Date <button onClick={() => toggleSort('dueDate')} className="cursor-pointer ml-0.5 hover:text-[var(--text-primary)] transition text-[10px]">↕</button><SortIcon col="dueDate" /></th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Submitted</th>
                      <th className="sticky top-0 z-10 bg-[var(--bg-surface-2)] px-4 py-3 font-semibold shadow-[inset_0_-1px_0_var(--border)]">Created By</th>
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
                          const isOverdue = isTaskOverdue(task.dueDate, task.status);
                          return (
                        <tr key={task.id} onClick={() => task.expoLegacyTaskId && navigate(`/malakand-expo?tab=tasks&task=${encodeURIComponent(task.expoLegacyTaskId)}`)} className={`border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-surface-2)]/50 transition ${task.expoLegacyTaskId ? 'cursor-pointer' : ''}`}>
                          <td className="px-4 py-3">
                            {task.assignee ? (
                              <div className="flex items-center gap-2 min-w-0">
                                <GAvatar size="xs" name={task.assignee.name} src={task.assignee.avatarUrl} />
                                <div className="flex flex-col min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="font-semibold text-[var(--text-primary)] truncate text-xs">{task.assignee.name}</span>
                                    <RoleBadge user={task.assignee} />
                                  </div>
                                  <span className="text-[10px] text-[var(--text-tertiary)] truncate">{task.assignee.department?.name ?? 'No dept'}</span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-[var(--text-tertiary)] italic text-xs">Unassigned</span>
                            )}
                          </td>
                          <td className="px-4 py-3 max-w-[200px]">
                            <span className={`font-medium line-clamp-2 text-xs ${task.status === 'CANCELLED' ? 'line-through text-[var(--text-tertiary)]' : 'text-[var(--text-primary)]'}`}>{task.title}</span>
                            {task.isExpoTask && <span className="mt-1 inline-flex rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-extrabold tracking-[0.08em] text-emerald-600 dark:text-emerald-400">MALAKAND EXPO</span>}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${STATUS_COLORS[task.status] ?? ''}`}>
                              {task.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${PRIORITY_COLOR[task.priority] ?? ''}`}>
                              {PRIORITY_LABEL[task.priority]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center font-semibold">
                            {(() => {
                              const completedLate = isTaskCompletedLate(task.dueDate, (task as any).submittedAt, task.status);
                              if (completedLate) return <span className="text-[var(--text-tertiary)]" title="Completed late - no points awarded">0</span>;
                              return <span className="text-[var(--text-primary)]">{task.points}</span>;
                            })()}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">{formatAssignedAt(task.assignedAt)}</td>
                          <td className="px-4 py-3">
                            {task.dueDate ? (
                              <span className={`text-xs ${isOverdue ? 'text-red-400 font-semibold' : 'text-[var(--text-secondary)]'}`}>
                                {formatTaskDue(task.dueDate)}
                                {isOverdue && ' ⚠'}
                              </span>
                            ) : (
                              <span className="text-[var(--text-tertiary)] text-xs">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">{formatSubmittedAt(task.submittedAt)}</td>
                          <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">{task.createdBy?.name}</td>
                        </tr>
                          );
                        })}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border)] bg-[var(--bg-surface-2)]/30">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Page {page} of {totalPages} · {total} total tasks
                  </span>
                  <div className="flex gap-2">
                    <button disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1.5 border border-[var(--border)] text-xs font-semibold rounded-lg bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition">
                      Previous
                    </button>
                    <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 border border-[var(--border)] text-xs font-semibold rounded-lg bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition">
                      Next
                    </button>
                  </div>
                </div>
              )}
            </SectionTransition>
          )}
        </GCard>

      </div>
    </PageShell>
  );
}
