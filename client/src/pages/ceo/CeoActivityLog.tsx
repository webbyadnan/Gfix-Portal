import { useState } from 'react';
import { useQuery, keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { History, ShieldAlert, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { activityApi, type ActivityQuery } from '../../api/activity';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GEmptyState } from '../../components/ui/GEmptyState';
import PageShell from '../../components/layout/PageShell';
import { ceoPeopleApi } from '../../api/ceoPeople';
import { useAppMutation } from '../../hooks/useAppMutation';
import { GModal } from '../../components/ui/GModal';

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
  const qc = useQueryClient();
  const [actorId, setActorId] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  // Access is its own view rather than just another value in the action filter:
  // sign-ins are high-volume and would drown out everything else in the main
  // list, and they carry IP/device detail nothing else has.
  const [view, setView] = useState<'all' | 'access'>('all');

  const query: ActivityQuery = {
    actorId: actorId || undefined,
    // The access view pins the action; the dropdown is hidden there.
    action: view === 'access' ? 'USER_LOGIN' : (action || undefined),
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

  // Sign-in rows carry the IP and user agent in metadata. Only the browser and
  // OS are worth showing — a full UA string is unreadable in a list row.
  const accessDetail = (entry: { metadata?: unknown }) => {
    const meta = entry.metadata as { ip?: string | null; userAgent?: string | null } | undefined;
    if (!meta) return '';
    const ua = meta.userAgent ?? '';
    const browser =
      /Edg\//.test(ua) ? 'Edge'
      : /Chrome\//.test(ua) ? 'Chrome'
      : /Safari\//.test(ua) ? 'Safari'
      : /Firefox\//.test(ua) ? 'Firefox'
      : '';
    const os =
      /Windows/.test(ua) ? 'Windows'
      : /Android/.test(ua) ? 'Android'
      : /iPhone|iPad/.test(ua) ? 'iOS'
      : /Mac OS/.test(ua) ? 'macOS'
      : /Linux/.test(ua) ? 'Linux'
      : '';
    return [meta.ip, [browser, os].filter(Boolean).join(' · ')].filter(Boolean).join('  •  ');
  };

  const [suspendTarget, setSuspendTarget] = useState<{ id: string; name: string } | null>(null);

  const statusMutation = useAppMutation({
    mutationFn: (userId: string) => ceoPeopleApi.updateUserStatus(userId, 'SUSPENDED'),
    successMessage: 'User suspended. They have been emailed and signed out.',
    onSuccess: () => {
      setSuspendTarget(null);
      qc.invalidateQueries({ queryKey: ['activity'] });
    },
    onError: () => setSuspendTarget(null),
  });

  const hasFilters = !!(actorId || action || from || to);
  const resetFilters = () => { setActorId(''); setAction(''); setFrom(''); setTo(''); setPage(1); };

  // Any filter change resets to the first page.
  const onFilter = (setter: (v: string) => void) => (v: string) => { setter(v); setPage(1); };

  return (
    <PageShell title="Activity Log">
      <div className="flex flex-col gap-6">

        {/* Header */}
        <div>
          <h1 className="page-title flex items-center gap-2"><History size={20} /> Activity Log</h1>
          <p className="page-subtitle">
            {view === 'all'
              ? 'A record of who did what and when across the portal.'
              : 'Every sign-in, with the device and address it came from.'}
          </p>
        </div>

        {/* View switcher */}
        <div className="segmented-control" style={{ alignSelf: 'flex-start' }}>
          {([['all', 'All activity'], ['access', 'Access log']] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              className={`segmented-control__segment${view === v ? ' segmented-control__segment--active' : ''}`}
              onClick={() => { setView(v); setAction(''); setPage(1); }}
            >
              {label}
            </button>
          ))}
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
                      {view === 'access' && accessDetail(entry) && (
                        <span className="text-[10px] text-[var(--text-tertiary)] font-mono truncate">
                          {accessDetail(entry)}
                        </span>
                      )}
                    </div>

                    {view === 'access' && entry.actor?.id && (
                      <button
                        type="button"
                        className="btn btn--ghost h-7 px-2 text-[11px] shrink-0"
                        style={{ color: 'var(--danger)' }}
                        disabled={statusMutation.isPending}
                        onClick={() => setSuspendTarget({ id: entry.actor!.id, name: entry.actor!.name ?? 'this user' })}
                      >
                        Suspend
                      </button>
                    )}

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
      {suspendTarget && (
        <GModal open onClose={() => setSuspendTarget(null)} title="Suspend user">
          <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0 }}>
            Suspend <strong style={{ color: "var(--text-primary)" }}>{suspendTarget.name}</strong>? They are
            emailed immediately and signed out of any active session on their next request.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <button className="btn btn--ghost" onClick={() => setSuspendTarget(null)} disabled={statusMutation.isPending}>Keep active</button>
            <button
              className="btn"
              style={{ background: "var(--danger)", borderColor: "var(--danger)", color: "#fff" }}
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate(suspendTarget.id)}
            >
              {statusMutation.isPending ? "Suspending…" : "Suspend"}
            </button>
          </div>
        </GModal>
      )}
    </PageShell>
  );
}
