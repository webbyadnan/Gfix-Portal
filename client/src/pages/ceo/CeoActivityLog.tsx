import { useState, useEffect } from 'react';
import { useQuery, keepPreviousData, useQueryClient } from '@tanstack/react-query';
import {
  History, ShieldAlert, ChevronLeft, ChevronRight, X, Search,
  Download, RefreshCw, Users, Activity, LogIn, Eye, Info,
  Filter, Award, Shield, UserCheck
} from 'lucide-react';
import { activityApi, type ActivityQuery, type ActivityLogEntry } from '../../api/activity';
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
  if (action.startsWith('USER_') || action.startsWith('OM_') || action.startsWith('SUB_OM_'))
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

function fmtRelativeTime(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default function CeoActivityLog() {
  const qc = useQueryClient();
  const [actorId, setActorId] = useState('');
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [autoRefresh, setAutoRefresh] = useState(false);

  // Access is its own view rather than just another value in the action filter:
  // sign-ins are high-volume and carry device details.
  const [view, setView] = useState<'all' | 'access'>('all');

  // Modal for detail inspection
  const [selectedEntry, setSelectedEntry] = useState<ActivityLogEntry | null>(null);

  const query: ActivityQuery = {
    actorId: actorId || undefined,
    action: view === 'access' ? 'USER_LOGIN' : (action || undefined),
    search: search || undefined,
    role: role || undefined,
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

  const { data: stats } = useQuery({
    queryKey: ['activity', 'stats'],
    queryFn: activityApi.getStats,
    staleTime: 30_000,
  });

  const { data, isLoading, error, isRefetching, refetch } = useQuery({
    queryKey: ['activity', 'log', query],
    queryFn: () => activityApi.getLog(query),
    placeholderData: keepPreviousData,
    refetchInterval: autoRefresh ? 15_000 : false,
  });

  const actionLabel = (value: string) =>
    filters?.actionTypes.find((a) => a.value === value)?.label ?? value.replace(/_/g, ' ');

  // Sign-in metadata parser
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

  const hasFilters = !!(actorId || action || search || role || from || to);
  const resetFilters = () => {
    setActorId('');
    setAction('');
    setSearch('');
    setRole('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const onFilter = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setPage(1);
  };

  const setDatePreset = (days: number) => {
    if (days === 0) {
      const todayStr = new Date().toISOString().split('T')[0];
      setFrom(todayStr);
      setTo(todayStr);
    } else {
      const now = new Date();
      const past = new Date();
      past.setDate(now.getDate() - days);
      setFrom(past.toISOString().split('T')[0]);
      setTo(now.toISOString().split('T')[0]);
    }
    setPage(1);
  };

  // CSV Export feature
  const exportToCSV = () => {
    if (!data || !data.items.length) return;
    const headers = ['Timestamp', 'Actor Name', 'Actor Role', 'Action', 'Summary', 'Target Type', 'Target ID', 'Metadata'];
    const rows = data.items.map((entry) => [
      `"${fmtDateTime(entry.createdAt)}"`,
      `"${entry.actor?.name || 'Unknown'}"`,
      `"${entry.actor?.role || ''}"`,
      `"${entry.action}"`,
      `"${entry.summary.replace(/"/g, '""')}"`,
      `"${entry.targetType || ''}"`,
      `"${entry.targetId || ''}"`,
      `"${JSON.stringify(entry.metadata || {}).replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `gfix_activity_log_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <PageShell title="Activity Log">
      <div className="flex flex-col gap-6">

        {/* Header & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="page-title flex items-center gap-2">
              <History size={22} className="text-[var(--color-primary)]" /> Activity Log & User Analytics
            </h1>
            <p className="page-subtitle">
              {view === 'all'
                ? 'Track real-time user operations, security updates, and activity logs across the portal.'
                : 'Monitor active user sign-ins, IP addresses, and device signatures.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="btn btn--ghost text-xs flex items-center gap-1.5 h-9 px-3"
              title="Refresh log entries"
            >
              <RefreshCw size={14} className={isRefetching ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>

            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`btn text-xs flex items-center gap-1.5 h-9 px-3 ${
                autoRefresh ? 'btn--primary' : 'btn--ghost'
              }`}
              title="Toggle 15s auto refresh"
            >
              <Activity size={14} />
              <span>{autoRefresh ? 'Live ON (15s)' : 'Live OFF'}</span>
            </button>

            <button
              onClick={exportToCSV}
              disabled={!data || data.items.length === 0}
              className="btn btn--outline text-xs flex items-center gap-1.5 h-9 px-3 disabled:opacity-40"
              title="Export current page to CSV"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Overview Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <GCard className="p-4 flex items-center gap-3 bg-[var(--bg-surface)] border border-[var(--border)]">
            <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400">
              <Activity size={20} />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wide">Today's Events</p>
              <h3 className="text-xl font-bold text-[var(--text-primary)]">{stats?.totalToday ?? 0}</h3>
              <span className="text-[10px] text-[var(--text-secondary)]">{stats?.totalCount ?? 0} total logged</span>
            </div>
          </GCard>

          <GCard className="p-4 flex items-center gap-3 bg-[var(--bg-surface)] border border-[var(--border)]">
            <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400">
              <Users size={20} />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wide">Active Users Today</p>
              <h3 className="text-xl font-bold text-[var(--text-primary)]">{stats?.activeUsersCount ?? 0}</h3>
              <span className="text-[10px] text-[var(--text-secondary)]">Distinct team members</span>
            </div>
          </GCard>

          <GCard className="p-4 flex items-center gap-3 bg-[var(--bg-surface)] border border-[var(--border)]">
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400">
              <LogIn size={20} />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wide">Sign-Ins Today</p>
              <h3 className="text-xl font-bold text-[var(--text-primary)]">{stats?.loginToday ?? 0}</h3>
              <span className="text-[10px] text-[var(--text-secondary)]">Authenticated access</span>
            </div>
          </GCard>

          <GCard className="p-4 flex items-center gap-3 bg-[var(--bg-surface)] border border-[var(--border)]">
            <div className="p-3 rounded-xl bg-amber-500/10 text-amber-400">
              <Award size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wide">Top Active Member</p>
              <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                {stats?.topActors?.[0]?.user?.name ?? 'N/A'}
              </h3>
              <span className="text-[10px] text-[var(--text-secondary)]">
                {stats?.topActors?.[0] ? `${stats.topActors[0].count} actions (7d)` : 'No recent actions'}
              </span>
            </div>
          </GCard>
        </div>

        {/* View Switcher & Date Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="segmented-control">
            {([['all', 'All Activity Log'], ['access', 'Access & Security Log']] as const).map(([v, label]) => (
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

          {/* Quick Date Presets */}
          <div className="flex items-center gap-1.5 bg-[var(--bg-surface-2)] p-1 rounded-lg border border-[var(--border)]">
            <span className="text-[11px] font-semibold text-[var(--text-tertiary)] px-2 uppercase">Presets:</span>
            <button
              onClick={() => setDatePreset(0)}
              className="px-2 py-1 text-[11px] font-medium rounded hover:bg-[var(--bg-base)] text-[var(--text-secondary)] transition-colors"
            >
              Today
            </button>
            <button
              onClick={() => setDatePreset(7)}
              className="px-2 py-1 text-[11px] font-medium rounded hover:bg-[var(--bg-base)] text-[var(--text-secondary)] transition-colors"
            >
              Last 7d
            </button>
            <button
              onClick={() => setDatePreset(30)}
              className="px-2 py-1 text-[11px] font-medium rounded hover:bg-[var(--bg-base)] text-[var(--text-secondary)] transition-colors"
            >
              Last 30d
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <GCard className="p-4 flex flex-wrap items-end gap-3 bg-[var(--bg-surface)]">
          {/* Keyword Search */}
          <div className="flex flex-col gap-1 flex-1 min-w-[200px]">
            <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase flex items-center gap-1">
              <Search size={12} /> Search Keyword
            </label>
            <input
              type="text"
              placeholder="Search user, action, target..."
              className="input bg-[var(--bg-base)] text-xs h-9"
              value={search}
              onChange={(e) => onFilter(setSearch)(e.target.value)}
            />
          </div>

          {/* User Filter */}
          <div className="flex flex-col gap-1 min-w-[150px]">
            <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">User</label>
            <select
              className="input bg-[var(--bg-base)] text-xs h-9"
              value={actorId}
              onChange={(e) => onFilter(setActorId)(e.target.value)}
            >
              <option value="">All users</option>
              {filters?.actors.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.role})</option>
              ))}
            </select>
          </div>

          {/* Role Filter */}
          {filters?.roles && filters.roles.length > 0 && (
            <div className="flex flex-col gap-1 min-w-[130px]">
              <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">Role</label>
              <select
                className="input bg-[var(--bg-base)] text-xs h-9"
                value={role}
                onChange={(e) => onFilter(setRole)(e.target.value)}
              >
                <option value="">All roles</option>
                {filters.roles.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          )}

          {/* Action Filter */}
          {view === 'all' && (
            <div className="flex flex-col gap-1 min-w-[170px]">
              <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">Action Type</label>
              <select
                className="input bg-[var(--bg-base)] text-xs h-9"
                value={action}
                onChange={(e) => onFilter(setAction)(e.target.value)}
              >
                <option value="">All actions</option>
                {filters?.actionTypes.map((a) => (
                  <option key={a.value} value={a.value}>{a.label}</option>
                ))}
              </select>
            </div>
          )}

          {/* From Date */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">From</label>
            <input
              type="date"
              className="input bg-[var(--bg-base)] text-xs h-9"
              value={from}
              onChange={(e) => onFilter(setFrom)(e.target.value)}
            />
          </div>

          {/* To Date */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase">To</label>
            <input
              type="date"
              className="input bg-[var(--bg-base)] text-xs h-9"
              value={to}
              onChange={(e) => onFilter(setTo)(e.target.value)}
            />
          </div>

          {hasFilters && (
            <button onClick={resetFilters} className="btn btn--ghost h-9 px-3 text-xs flex items-center gap-1">
              <X size={14} /> Clear
            </button>
          )}
        </GCard>

        {/* Log List Table/Card */}
        {isLoading ? (
          <div className="text-sm text-[var(--text-tertiary)] py-12 text-center flex flex-col items-center gap-2">
            <RefreshCw size={20} className="animate-spin text-[var(--color-primary)]" />
            <span>Loading user activity log…</span>
          </div>
        ) : error ? (
          <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-sm flex items-center gap-2">
            <ShieldAlert size={16} />
            <span>Failed to load the activity log. Please check server connection and retry.</span>
          </div>
        ) : !data || data.items.length === 0 ? (
          <GEmptyState
            icon={History}
            title="No activity recorded"
            description={hasFilters ? 'No entries match your search criteria or date filters.' : 'User activity entries will automatically record here.'}
          />
        ) : (
          <>
            <GCard className="p-0 overflow-hidden border border-[var(--border)]">
              <div className="flex flex-col divide-y divide-[var(--border)]">
                {data.items.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center gap-3 p-3.5 hover:bg-[var(--bg-surface-2)] transition-colors group cursor-pointer"
                    onClick={() => setSelectedEntry(entry)}
                  >
                    <GAvatar size="sm" name={entry.actor?.name ?? 'Unknown'} src={entry.actor?.avatarUrl ?? null} />
                    
                    <div className="flex flex-col gap-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {entry.actor?.name ?? 'Unknown user'}
                        </span>
                        {entry.actor?.role && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--bg-surface-2)] font-mono text-[var(--text-tertiary)] border border-[var(--border)]">
                            {entry.actor.role}
                          </span>
                        )}
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide border ${actionStyle(entry.action)}`}>
                          {actionLabel(entry.action)}
                        </span>
                      </div>

                      <span className="text-xs text-[var(--text-secondary)] truncate">
                        {entry.summary}
                      </span>

                      {view === 'access' && accessDetail(entry) && (
                        <span className="text-[10px] text-[var(--text-tertiary)] font-mono truncate">
                          {accessDetail(entry)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {view === 'access' && entry.actor?.id && (
                        <button
                          type="button"
                          className="btn btn--ghost h-7 px-2 text-[11px]"
                          style={{ color: 'var(--danger)' }}
                          disabled={statusMutation.isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSuspendTarget({ id: entry.actor!.id, name: entry.actor!.name ?? 'this user' });
                          }}
                        >
                          Suspend
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn--ghost h-7 w-7 p-0 text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)] transition-colors"
                        title="View details"
                      >
                        <Eye size={14} />
                      </button>

                      <div className="flex flex-col items-end">
                        <span className="text-[10px] text-[var(--text-tertiary)] font-mono whitespace-nowrap">
                          {fmtRelativeTime(entry.createdAt)}
                        </span>
                        <span className="text-[9px] text-[var(--text-tertiary)] font-mono opacity-60">
                          {fmtDateTime(entry.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </GCard>

            {/* Pagination Controls */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
              <span>
                Showing <strong>{data.items.length}</strong> of <strong>{data.total}</strong> entries · Page <strong>{data.page}</strong> of <strong>{data.totalPages || 1}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  className="btn btn--ghost h-8 px-3 text-xs flex items-center gap-1 disabled:opacity-40"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={data.page <= 1}
                >
                  <ChevronLeft size={14} /> Previous
                </button>
                <button
                  className="btn btn--ghost h-8 px-3 text-xs flex items-center gap-1 disabled:opacity-40"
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

      {/* Activity Details Inspector Modal */}
      {selectedEntry && (
        <GModal
          open={!!selectedEntry}
          onClose={() => setSelectedEntry(null)}
          title="Activity Log Inspector"
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)]">
              <GAvatar size="md" name={selectedEntry.actor?.name ?? 'Unknown'} src={selectedEntry.actor?.avatarUrl ?? null} />
              <div>
                <h4 className="text-sm font-bold text-[var(--text-primary)]">{selectedEntry.actor?.name ?? 'Unknown User'}</h4>
                <p className="text-xs text-[var(--text-secondary)] flex items-center gap-2">
                  <span>Role: <strong>{selectedEntry.actor?.role || 'N/A'}</strong></span>
                  <span>•</span>
                  <span>ID: <code className="text-[10px]">{selectedEntry.actorId}</code></span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-md bg-[var(--bg-base)] border border-[var(--border)]">
                <span className="text-[10px] text-[var(--text-tertiary)] uppercase font-semibold block">Action Type</span>
                <span className="font-mono font-bold text-[var(--text-primary)]">{selectedEntry.action}</span>
              </div>
              <div className="p-2.5 rounded-md bg-[var(--bg-base)] border border-[var(--border)]">
                <span className="text-[10px] text-[var(--text-tertiary)] uppercase font-semibold block">Timestamp</span>
                <span className="font-mono text-[var(--text-primary)]">{fmtDateTime(selectedEntry.createdAt)}</span>
              </div>
            </div>

            <div className="p-3 rounded-md bg-[var(--bg-base)] border border-[var(--border)] text-xs flex flex-col gap-1">
              <span className="text-[10px] text-[var(--text-tertiary)] uppercase font-semibold">Summary</span>
              <p className="text-[var(--text-primary)]">{selectedEntry.summary}</p>
            </div>

            {(selectedEntry.targetType || selectedEntry.targetId) && (
              <div className="p-3 rounded-md bg-[var(--bg-base)] border border-[var(--border)] text-xs flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-[var(--text-tertiary)] uppercase font-semibold block">Target Entity</span>
                  <span className="font-medium text-[var(--text-primary)]">{selectedEntry.targetType || 'N/A'}</span>
                </div>
                {selectedEntry.targetId && (
                  <code className="text-[11px] bg-[var(--bg-surface)] px-2 py-1 rounded border border-[var(--border)]">
                    {selectedEntry.targetId}
                  </code>
                )}
              </div>
            )}

            {/* Metadata JSON Inspector */}
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase flex items-center gap-1">
                <Info size={12} /> Extended Technical Metadata
              </span>
              <pre className="p-3 rounded-md bg-[#121316] text-[#e1e4ed] text-[11px] font-mono overflow-x-auto max-h-[180px] border border-[var(--border)]">
                {selectedEntry.metadata ? JSON.stringify(selectedEntry.metadata, null, 2) : '// No additional metadata payload'}
              </pre>
            </div>

            <div className="flex justify-end gap-2 mt-2">
              <button className="btn btn--ghost text-xs" onClick={() => setSelectedEntry(null)}>
                Close
              </button>
            </div>
          </div>
        </GModal>
      )}

      {/* Suspend Confirmation Modal */}
      {suspendTarget && (
        <GModal open onClose={() => setSuspendTarget(null)} title="Suspend User Access">
          <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0 }}>
            Suspend <strong style={{ color: "var(--text-primary)" }}>{suspendTarget.name}</strong>? They will be
            emailed immediately and signed out of all active sessions on their next request.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <button className="btn btn--ghost" onClick={() => setSuspendTarget(null)} disabled={statusMutation.isPending}>
              Cancel
            </button>
            <button
              className="btn"
              style={{ background: "var(--danger)", borderColor: "var(--danger)", color: "#fff" }}
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate(suspendTarget.id)}
            >
              {statusMutation.isPending ? "Suspending…" : "Suspend Account"}
            </button>
          </div>
        </GModal>
      )}
    </PageShell>
  );
}
