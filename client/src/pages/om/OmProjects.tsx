import { useState, useMemo, Fragment } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { FolderKanban, Download, Search, ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';
import PageShell from '../../components/layout/PageShell';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { omProjectsApi, type OmProjectRow } from '../../api/omProjects';
import { useToast } from '../../components/ui/Toast';
import '../tasks.css';

const STATUSES = ['ALL', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] as const;

const STATUS_TONE: Record<string, string> = {
  ACTIVE:    'text-blue-400 bg-blue-500/10 border-blue-500/30',
  COMPLETED: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  ARCHIVED:  'text-slate-400 bg-slate-500/10 border-slate-500/30',
};

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Quotes every field and doubles embedded quotes. Project titles routinely
 * contain commas, and a raw join would silently shift every later column.
 */
function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

function downloadCsv(filename: string, csv: string) {
  // BOM so Excel reads it as UTF-8 — without it, non-ASCII names arrive mangled.
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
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

  // One row per project — the summary view.
  const exportProjects = () => {
    if (projects.length === 0) { toast.error('Nothing to export.'); return; }
    const rows: (string | number)[][] = [
      ['Project', 'Status', 'Leader', 'Deadline', 'Progress %', 'Members',
       'Tasks', 'Done', 'In progress', 'To do', 'Pending approval', 'Overdue'],
      ...projects.map((p) => [
        p.title, p.status, p.leader?.name ?? '—', fmtDate(p.deadline),
        Math.round(p.progress), p.memberCount, p.taskCounts.total, p.taskCounts.done,
        p.taskCounts.inProgress, p.taskCounts.todo, p.taskCounts.pendingApproval,
        p.taskCounts.overdue,
      ]),
    ];
    downloadCsv(`projects-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  };

  // One row per person per project — the contribution view. Kept separate
  // rather than crammed into one file, because the two have different shapes
  // and a merged sheet is awkward to pivot.
  const exportContributions = () => {
    const rows: (string | number)[][] = [
      ['Project', 'Status', 'Member', 'Role', 'Tasks assigned', 'Tasks completed', 'Contribution %'],
    ];
    for (const p of projects) {
      for (const c of p.contributors) {
        rows.push([
          p.title, p.status, c.name, c.role, c.assigned, c.completed,
          c.contributionPct === null ? 'n/a' : c.contributionPct,
        ]);
      }
    }
    if (rows.length === 1) { toast.error('No contributor data to export.'); return; }
    downloadCsv(`project-contributions-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  };

  const summary = useMemo(() => ([
    { label: 'Projects',      value: totals?.projects  ?? 0 },
    { label: 'Active',        value: totals?.active    ?? 0 },
    { label: 'Completed',     value: totals?.completed ?? 0 },
    { label: 'Overdue tasks', value: totals?.overdueTasks ?? 0, danger: true },
  ]), [totals]);

  return (
    <PageShell title="Project Overview">
      <div className="flex flex-col gap-5 max-w-6xl mx-auto w-full">

        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="page-title flex items-center gap-2">
              <FolderKanban size={20} className="text-[var(--accent)]" /> Project Overview
            </h1>
            <p className="page-subtitle">
              Every project across the company, with who delivered what.
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn btn--ghost h-9 px-3 text-xs flex items-center gap-1.5" onClick={exportProjects}>
              <Download size={14} /> Export projects
            </button>
            <button className="btn btn--ghost h-9 px-3 text-xs flex items-center gap-1.5" onClick={exportContributions}>
              <Download size={14} /> Export contributions
            </button>
          </div>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {summary.map((s) => (
            <GCard key={s.label} className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">{s.label}</div>
              <div className={`text-2xl font-bold mt-1 ${s.danger && s.value > 0 ? 'text-red-400' : 'text-[var(--text-primary)]'}`}>
                {s.value}
              </div>
            </GCard>
          ))}
        </div>

        {/* Filters */}
        <GCard className="p-3 flex flex-wrap items-center gap-3">
          <div className="segmented-control">
            {STATUSES.map((s) => (
              <button
                key={s}
                className={`segmented-control__segment${status === s ? ' segmented-control__segment--active' : ''}`}
                onClick={() => setStatus(s)}
              >
                {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[180px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              className="input bg-[var(--bg-base)] text-xs w-full pl-9 h-9"
              placeholder="Search projects…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </GCard>

        {/* List */}
        {isLoading ? (
          <div className="text-sm text-[var(--text-tertiary)] py-10 text-center">Loading projects…</div>
        ) : isError ? (
          <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-sm">
            Failed to load projects.
          </div>
        ) : projects.length === 0 ? (
          <GEmptyState icon={FolderKanban} title="No projects found" description="Try a different status or search term." />
        ) : (
          <GCard className="p-0 overflow-hidden">
            <div className="flex flex-col divide-y divide-[var(--border)]">
              {projects.map((p) => (
                <Fragment key={p.id}>
                  <button
                    className="flex items-center gap-3 p-4 text-left hover:bg-[var(--bg-surface-2)] transition-colors w-full"
                    onClick={() => toggle(p.id)}
                  >
                    {expanded.has(p.id)
                      ? <ChevronDown size={15} className="text-[var(--text-tertiary)] shrink-0" />
                      : <ChevronRight size={15} className="text-[var(--text-tertiary)] shrink-0" />}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">{p.title}</span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide border ${STATUS_TONE[p.status]}`}>
                          {p.status}
                        </span>
                        {p.taskCounts.overdue > 0 && (
                          <span className="text-[10px] text-red-400 font-semibold flex items-center gap-1">
                            <AlertTriangle size={11} /> {p.taskCounts.overdue} overdue
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                        {p.leader?.name ?? 'No leader'} · {p.memberCount} member{p.memberCount === 1 ? '' : 's'} ·
                        {' '}{p.taskCounts.done}/{p.taskCounts.total} tasks done · due {fmtDate(p.deadline)}
                      </div>
                    </div>

                    <div className="w-28 shrink-0 hidden sm:block">
                      <div className="h-1.5 rounded-full bg-[var(--bg-surface-3)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${Math.min(100, Math.max(0, p.progress))}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[var(--text-tertiary)] mt-1 text-right font-mono">
                        {Math.round(p.progress)}%
                      </div>
                    </div>
                  </button>

                  {expanded.has(p.id) && (
                    <div className="px-5 py-4 bg-[var(--bg-surface-2)]/40">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-3">
                        Contribution — share of completed tasks
                      </h4>

                      {p.contributors.length === 0 ? (
                        <p className="text-xs text-[var(--text-tertiary)]">No members on this project.</p>
                      ) : (
                        <div className="flex flex-col gap-2.5">
                          {p.contributors.map((c) => (
                            <div key={c.id} className="flex items-center gap-3">
                              <GAvatar size="xs" name={c.name} src={c.avatarUrl} />
                              <span className="text-xs text-[var(--text-primary)] w-36 truncate">{c.name}</span>
                              <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-surface-3)] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[var(--accent)]"
                                  style={{ width: `${c.contributionPct ?? 0}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-mono text-[var(--text-secondary)] w-14 text-right">
                                {c.contributionPct === null ? '—' : `${c.contributionPct}%`}
                              </span>
                              <span className="text-[10px] text-[var(--text-tertiary)] w-24 text-right">
                                {c.completed}/{c.assigned} done
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {p.taskCounts.done === 0 && p.taskCounts.total > 0 && (
                        <p className="text-[11px] text-[var(--text-tertiary)] mt-3">
                          Nothing delivered yet — contribution can't be split until tasks are completed.
                        </p>
                      )}
                      {p.unattributedCompleted > 0 && (
                        <p className="text-[11px] text-[var(--text-tertiary)] mt-3">
                          {p.unattributedCompleted} completed task{p.unattributedCompleted === 1 ? '' : 's'} unassigned or
                          done by someone no longer on the project — percentages won't total 100%.
                        </p>
                      )}
                    </div>
                  )}
                </Fragment>
              ))}
            </div>
          </GCard>
        )}
      </div>
    </PageShell>
  );
}
