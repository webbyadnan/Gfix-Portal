import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { History, ShieldAlert, ChevronLeft, ChevronRight, X } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { activityApi, type ActivityQuery } from '../../api/activity';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GEmptyState } from '../../components/ui/GEmptyState';

// Colour each action category so the log scans quickly.
function actionStyle(action: string): string {
  if (action.startsWith('TASK_APPROVED') || action === 'USER_ACTIVATED' || action === 'PROJECT_RESTORED')
    return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
  if (action.startsWith('TASK_REJECTED') || action === 'USER_DEACTIVATED' || action === 'PROJECT_ARCHIVED' || action === 'OM_REVOKED')
    return 'text-red-400 bg-red-500/10 border-red-500/30';
  if (action.startsWith('USER_') || action.startsWith('OM_'))
    return 'text-violet-400 bg-violet-500/10 border-violet-500/30';
  if (action.startsWith('PROJECT_'))
    return 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30';
  return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
}

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function CeoActivityLog() {
  const [actorId, setActorId] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const query: ActivityQuery = {
    actorId: actorId || undefined,
    action: action || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
    pageSize: 30,
  };

  const { data: filters } = useQuery({
    queryKey: ['activity', 'filters'],
    queryFn: activityApi.getFilters,
    staleTime: 60_000,
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['activity', 'log', query],
    queryFn: () => activityApi.getLog(query),
    placeholderData: keepPreviousData,
  });

  const actionLabel = (value: string) =>
    filters?.actionTypes.find((a) => a.value === value)?.label ?? value.replace(/_/g, ' ');

  const hasFilters = !!(actorId || action || from || to);
  const resetFilters = () => { setActorId(''); setAction(''); setFrom(''); setTo(''); setPage(1); };

  // Any filter change resets to the first page.
  const onFilter = (setter: (v: string) => void) => (v: string) => { setter(v); setPage(1); };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Activity Log" />
        <main className="page-area">
          <div className="flex flex-col gap-6">

            {/* Header */}
            <div>
              <h1 className="page-title flex items-center gap-2"><History size={20} /> Activity Log</h1>
              <p className="page-subtitle">A record of who did what and when across the portal.</p>
            </div>

            {/* Filters */}
            <GCard className="p-4 flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">User</label>
                <select
                  className="input bg-[var(--bg-base)] text-xs min-w-[160px]"
                  value={actorId}
                  onChange={(e) => onFilter(setActorId)(e.target.value)}
                >
                  <option value="">All users</option>
                  {filters?.actors.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">Action type</label>
                <select
                  className="input bg-[var(--bg-base)] text-xs min-w-[180px]"
                  value={action}
                  onChange={(e) => onFilter(setAction)(e.target.value)}
                >
                  <option value="">All actions</option>
                  {filters?.actionTypes.map((a) => (
                    <option key={a.value} value={a.value}>{a.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">From</label>
                <input type="date" className="input bg-[var(--bg-base)] text-xs" value={from} onChange={(e) => onFilter(setFrom)(e.target.value)} />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">To</label>
                <input type="date" className="input bg-[var(--bg-base)] text-xs" value={to} onChange={(e) => onFilter(setTo)(e.target.value)} />
              </div>

              {hasFilters && (
                <button onClick={resetFilters} className="btn btn--ghost h-9 px-3 text-xs flex items-center gap-1">
                  <X size={13} /> Clear
                </button>
              )}
            </GCard>

            {/* Log list */}
            {isLoading ? (
              <div className="text-sm text-[var(--text-tertiary)] py-10 text-center">Loading activity…</div>
            ) : error ? (
              <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-sm flex items-center gap-2">
                <ShieldAlert size={16} />
                <span>Failed to load the activity log. Please try again.</span>
              </div>
            ) : !data || data.items.length === 0 ? (
              <GEmptyState
                icon={History}
                title="No activity found"
                description={hasFilters ? 'No entries match these filters. Try widening your search.' : 'Activity will appear here as people work in the portal.'}
              />
            ) : (
              <>
                <GCard className="p-0 overflow-hidden">
                  <div className="flex flex-col divide-y divide-[var(--border)]">
                    {data.items.map((entry) => (
                      <div key={entry.id} className="flex items-center gap-3 p-3.5 hover:bg-[var(--bg-surface-2)] transition-colors">
                        <GAvatar size="sm" name={entry.actor?.name ?? 'Unknown'} src={entry.actor?.avatarUrl ?? null} />
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">{entry.actor?.name ?? 'Unknown user'}</span>
                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide border ${actionStyle(entry.action)}`}>
                              {actionLabel(entry.action)}
                            </span>
                          </div>
                          <span className="text-xs text-[var(--text-secondary)] truncate">{entry.summary}</span>
                        </div>
                        <span className="text-[10px] text-[var(--text-tertiary)] font-mono whitespace-nowrap shrink-0">
                          {fmtDateTime(entry.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </GCard>

                {/* Pagination */}
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>
                    {data.total} {data.total === 1 ? 'entry' : 'entries'} · Page {data.page} of {data.totalPages || 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      className="btn btn--ghost h-8 px-2 text-xs flex items-center gap-1 disabled:opacity-40"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={data.page <= 1}
                    >
                      <ChevronLeft size={14} /> Prev
                    </button>
                    <button
                      className="btn btn--ghost h-8 px-2 text-xs flex items-center gap-1 disabled:opacity-40"
                      onClick={() => setPage((p) => p + 1)}
                      disabled={data.page >= data.totalPages}
                    >
                      Next <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
