import { useState, useMemo, Fragment } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { FolderKanban, Download, Search, ChevronDown, ChevronRight, AlertTriangle, CheckCircle2, Crown, Users } from 'lucide-react';
import PageShell from '../../components/layout/PageShell';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { omProjectsApi, type OmProjectRow } from '../../api/omProjects';
import { useToast } from '../../components/ui/Toast';
import { ProjectKpiStats } from '../../components/projects/ProjectKpiStats';

const STATUSES = ['ALL', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] as const;

const STATUS_TONE: Record<string, string> = {
  ACTIVE: 'text-blue-500 bg-blue-500/10 border-blue-500/20',
  COMPLETED: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
  ARCHIVED: 'text-slate-400 bg-slate-500/10 border-slate-500/20',
};

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function OmProjects() {
  const toast = useToast();
  const [status, setStatus] = useState<string>('ALL');
  const [q, setQ] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const { data, isLoading, isError } = useQuery({
    queryKey: ['om', 'projects', status, q],
    queryFn: () => omProjectsApi.list({ status, q: q.trim() || undefined }),
    placeholderData: keepPreviousData,
  });

  const projects = data?.projects ?? [];
  const totals = data?.totals;

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const exportProjects = () => {
    if (projects.length === 0) {
      toast.error('Nothing to export.');
      return;
    }
    const rows: (string | number)[][] = [
      [
        'Project',
        'Status',
        'Leader',
        'Deadline',
        'Progress %',
        'Members',
        'Tasks',
        'Done',
        'In progress',
        'To do',
        'Pending approval',
        'Overdue',
      ],
      ...projects.map((p) => [
        p.title,
        p.status,
        p.leader?.name ?? '—',
        fmtDate(p.deadline),
        Math.round(p.progress),
        p.memberCount,
        p.taskCounts.total,
        p.taskCounts.done,
        p.taskCounts.inProgress,
        p.taskCounts.todo,
        p.taskCounts.pendingApproval,
        p.taskCounts.overdue,
      ]),
    ];
    downloadCsv(`projects-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  };

  const exportContributions = () => {
    const rows: (string | number)[][] = [
      ['Project', 'Status', 'Member', 'Role', 'Tasks assigned', 'Tasks completed', 'Contribution %'],
    ];
    for (const p of projects) {
      for (const c of p.contributors) {
        rows.push([
          p.title,
          p.status,
          c.name,
          c.role,
          c.assigned,
          c.completed,
          c.contributionPct === null ? 'n/a' : c.contributionPct,
        ]);
      }
    }
    if (rows.length === 1) {
      toast.error('No contributor data to export.');
      return;
    }
    downloadCsv(`project-contributions-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  };

  const kpiStats = useMemo(() => ({
    total: totals?.projects ?? 0,
    active: totals?.active ?? 0,
    completed: totals?.completed ?? 0,
    overdueTasks: totals?.overdueTasks ?? 0,
  }), [totals]);

  return (
    <PageShell title="Project Overview">
      <div className="flex flex-col gap-6 max-w-6xl mx-auto w-full">
        {/* Header Bar */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="page-title flex items-center gap-2">
              <FolderKanban size={22} className="text-[var(--accent)]" /> Project Overview
            </h1>
            <p className="page-subtitle">
              Organization-wide project matrix and team contribution breakdown
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn--ghost h-9 px-3.5 text-xs flex items-center gap-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)]"
              onClick={exportProjects}
            >
              <Download size={14} /> Export Projects
            </button>
            <button
              className="btn btn--ghost h-9 px-3.5 text-xs flex items-center gap-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)]"
              onClick={exportContributions}
            >
              <Download size={14} /> Export Contributions
            </button>
          </div>
        </div>

        {/* Top KPI Metrics Banner */}
        <ProjectKpiStats stats={kpiStats} />

        {/* Filter Controls Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)]">
          <div className="tab-bar border-0 bg-transparent p-0 w-full sm:w-auto min-w-0">
            {STATUSES.map((s) => (
              <button
                key={s}
                className={`tab-btn ${status === s ? 'tab-btn--active' : ''}`}
                onClick={() => setStatus(s)}
              >
                {s === 'ALL' ? 'All Statuses' : s.charAt(0) + s.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
            />
            <div className="fw"><input
              className="input search-input"
              placeholder="Search projects..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            /></div>
          </div>
        </div>

        {/* Matrix Project List */}
        {isLoading ? (
          <div className="text-sm text-[var(--text-tertiary)] py-12 text-center">Loading projects...</div>
        ) : isError ? (
          <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-xl text-sm">
            Failed to load project matrix.
          </div>
        ) : projects.length === 0 ? (
          <GEmptyState
            icon={FolderKanban}
            title="No projects found"
            description="Try a different status filter or search query."
          />
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)] overflow-hidden">
            <div className="divide-y divide-[var(--border-subtle)]">
              {projects.map((p) => {
                const isExpanded = expanded.has(p.id);
                const roundedProgress = Math.round(p.progress);

                return (
                  <Fragment key={p.id}>
                    <button
                      className="flex items-center gap-3 sm:gap-4 p-3 sm:p-4 text-left hover:bg-[var(--bg-surface-2)]/60 transition-colors w-full group min-w-0"
                      onClick={() => toggle(p.id)}
                    >
                      <div className="p-1 rounded-md text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)] transition-colors">
                        {isExpanded ? (
                          <ChevronDown size={16} />
                        ) : (
                          <ChevronRight size={16} />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-[14px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors truncate">
                            {p.title}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border ${STATUS_TONE[p.status]}`}
                          >
                            {p.status}
                          </span>
                          {p.taskCounts.overdue > 0 && (
                            <span className="text-[11px] text-red-500 font-medium flex items-center gap-1 bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/20">
                              <AlertTriangle size={12} /> {p.taskCounts.overdue} overdue
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                          <span className="flex items-center gap-1 font-medium text-[var(--text-primary)]">
                            <Crown size={11} className="text-amber-500" />
                            {p.leader?.name ?? 'No leader'}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Users size={11} /> {p.memberCount} member{p.memberCount === 1 ? '' : 's'}
                          </span>
                          <span>•</span>
                          <span>
                            {p.taskCounts.done}/{p.taskCounts.total} tasks delivered
                          </span>
                          <span>•</span>
                          <span>Due {fmtDate(p.deadline)}</span>
                        </div>

                        {/* Mobile-only compact progress bar */}
                        <div className="sm:hidden mt-2 w-full">
                          <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-tertiary)] mb-1">
                            <span>Progress</span>
                            <span className="font-semibold text-[var(--text-primary)]">{roundedProgress}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300"
                              style={{ width: `${roundedProgress}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right Progress Meter (Desktop/Tablet) */}
                      <div className="w-32 shrink-0 hidden sm:block">
                        <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-tertiary)] mb-1">
                          <span>Progress</span>
                          <span className="font-semibold text-[var(--text-primary)]">{roundedProgress}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300"
                            style={{ width: `${roundedProgress}%` }}
                          />
                        </div>
                      </div>
                    </button>

                    {/* Contributor Expansion Panel */}
                    {isExpanded && (
                      <div className="px-3.5 sm:px-6 py-4 sm:py-5 bg-[var(--bg-surface-2)]/40 border-t border-[var(--border-subtle)] space-y-4">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h4 className="text-[12px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <CheckCircle2 size={14} className="text-blue-500" />
                            Team Contribution Breakdown
                          </h4>
                          <span className="text-[11px] text-[var(--text-tertiary)] font-mono">
                            {p.contributors.length} contributors
                          </span>
                        </div>

                        {p.contributors.length === 0 ? (
                          <p className="text-xs text-[var(--text-tertiary)]">No members on this project.</p>
                        ) : (
                          <div className="space-y-3">
                            {p.contributors.map((c) => (
                              <div key={c.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5">
                                <GAvatar size="xs" name={c.name} src={c.avatarUrl} />
                                <div className="flex-1 min-w-0 sm:flex-none sm:w-40">
                                  <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                                    {c.name}
                                  </div>
                                  <div className="text-[10px] text-[var(--text-tertiary)] truncate">
                                    {c.role}
                                  </div>
                                </div>

                                <div className="w-full sm:w-auto sm:flex-1 order-last sm:order-none h-2 rounded-full bg-[var(--bg-surface-3)] overflow-hidden border border-[var(--border-subtle)]">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-500"
                                    style={{ width: `${c.contributionPct ?? 0}%` }}
                                  />
                                </div>

                                <span className="text-[11px] font-mono font-bold text-[var(--text-primary)] shrink-0 sm:w-12 text-right">
                                  {c.contributionPct === null ? '—' : `${c.contributionPct}%`}
                                </span>
                                <span className="text-[11px] text-[var(--text-tertiary)] font-mono shrink-0 sm:w-24 text-right">
                                  {c.completed}/{c.assigned} tasks
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {p.taskCounts.done === 0 && p.taskCounts.total > 0 && (
                          <p className="text-[11px] text-[var(--text-tertiary)] pt-2 border-t border-[var(--border-subtle)]">
                            Nothing delivered yet — contribution percentages unlock as tasks are completed.
                          </p>
                        )}
                        {p.unattributedCompleted > 0 && (
                          <p className="text-[11px] text-[var(--text-tertiary)] pt-2 border-t border-[var(--border-subtle)]">
                            {p.unattributedCompleted} completed task{p.unattributedCompleted === 1 ? '' : 's'} unassigned or done by previous members.
                          </p>
                        )}
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}
