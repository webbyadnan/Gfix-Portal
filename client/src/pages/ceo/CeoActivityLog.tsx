import { useState } from 'react';
import { withTimeFormat } from '../../lib/timeFormat';
import { UISound } from '../../lib/animatedUi';
import { useQuery, keepPreviousData, useQueryClient } from '@tanstack/react-query';
import {
  History,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  X,
  Search,
  Download,
  RefreshCw,
  Users,
  Activity,
  Eye,
  Award,
  ShieldCheck,
  Calendar,
  Globe,
  Monitor,
  Copy,
  Check,
  UserX,
  Terminal,
  Layers,
  FileText,
} from 'lucide-react';
import { activityApi, type ActivityQuery, type ActivityLogEntry } from '../../api/activity';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { RoleBadge } from '../../components/ui/RoleBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import PageShell from '../../components/layout/PageShell';
import { ceoPeopleApi } from '../../api/ceoPeople';
import { useAppMutation } from '../../hooks/useAppMutation';
import { GModal } from '../../components/ui/GModal';
import { useToast } from '../../components/ui/Toast';

// Categorize actions for styling and semantic badges
type ActionCategory = 'success' | 'danger' | 'accent' | 'warning' | 'mono';

function getActionCategory(action: string): ActionCategory {
  if (
    action.startsWith('TASK_APPROVED') ||
    action === 'USER_ACTIVATED' ||
    action === 'USER_REACTIVATED' ||
    action === 'PROJECT_RESTORED' ||
    action === 'PROJECT_COMPLETED'
  ) {
    return 'success';
  }
  if (
    action.startsWith('TASK_REJECTED') ||
    action === 'TASK_CANCELLED' ||
    action === 'USER_DEACTIVATED' ||
    action === 'USER_SUSPENDED' ||
    action === 'PROJECT_ARCHIVED' ||
    action === 'PROJECT_DELETED' ||
    action.includes('REVOKED')
  ) {
    return 'danger';
  }
  if (action === 'USER_LOGIN') {
    return 'accent';
  }
  if (action.startsWith('PROJECT_') || action.startsWith('TASK_CREATED')) {
    return 'accent';
  }
  if (
    action.startsWith('USER_') ||
    action.startsWith('OM_') ||
    action.startsWith('SUB_OM_') ||
    action.startsWith('CO_LEADER_')
  ) {
    return 'warning';
  }
  return 'mono';
}

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, withTimeFormat({
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }));
}

function fmtRelativeTime(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
}

export default function CeoActivityLog() {
  const qc = useQueryClient();
  const toast = useToast();

  const [actorId, setActorId] = useState('');
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // View mode: 'all' = All operational logs, 'access' = Sign-in & security logs
  const [view, setView] = useState<'all' | 'access'>('all');

  // Modal for detail inspection
  const [selectedEntry, setSelectedEntry] = useState<ActivityLogEntry | null>(null);

  const query: ActivityQuery = {
    actorId: actorId || undefined,
    action: view === 'access' ? 'USER_LOGIN' : action || undefined,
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

  const { data: stats, isLoading: statsLoading } = useQuery({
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
    filters?.actionTypes.find((a) => a.value === value)?.label ??
    value
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());

  // Sign-in metadata parser
  const parseAccessDetail = (entry: { metadata?: unknown }) => {
    const meta = entry.metadata as { ip?: string | null; userAgent?: string | null } | undefined;
    if (!meta) return { ip: null, browser: null, os: null, summary: '' };
    const ua = meta.userAgent ?? '';
    const browser =
      /Edg\//.test(ua)
        ? 'Edge'
        : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
        ? 'Safari'
        : /Firefox\//.test(ua)
        ? 'Firefox'
        : null;
    const os =
      /Windows/.test(ua)
        ? 'Windows'
        : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS/.test(ua)
        ? 'macOS'
        : /Linux/.test(ua)
        ? 'Linux'
        : null;

    const deviceText = [browser, os].filter(Boolean).join(' · ');
    const summary = [meta.ip, deviceText].filter(Boolean).join('  •  ');
    return { ip: meta.ip || null, browser, os, summary };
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

  const hasFilters = !!(actorId || (view === 'all' && action) || search || role || from || to);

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

  const setDatePreset = (days: number | 'all') => {
    if (days === 'all') {
      setFrom('');
      setTo('');
    } else if (days === 0) {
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

  const isCurrentPreset = (days: number | 'all') => {
    if (days === 'all') return !from && !to;
    if (days === 0) {
      const todayStr = new Date().toISOString().split('T')[0];
      return from === todayStr && to === todayStr;
    }
    const now = new Date();
    const past = new Date();
    past.setDate(now.getDate() - days);
    return from === past.toISOString().split('T')[0] && to === now.toISOString().split('T')[0];
  };

  const handleCopyId = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    navigator.clipboard.writeText(id);
    UISound.copy();
    setCopiedId(id);
    toast.success('Event ID copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // CSV Export feature
  const exportToCSV = () => {
    if (!data || !data.items.length) return;
    const headers = [
      'Timestamp',
      'Actor Name',
      'Actor Role',
      'Actor ID',
      'Action',
      'Summary',
      'Target Type',
      'Target ID',
      'Metadata',
    ];
    const rows = data.items.map((entry) => [
      `"${fmtDateTime(entry.createdAt)}"`,
      `"${entry.actor?.name || 'Unknown'}"`,
      `"${entry.actor?.role || ''}"`,
      `"${entry.actorId}"`,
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
    link.setAttribute('download', `gfix_audit_ledger_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Audit log CSV exported successfully');
  };

  return (
    <PageShell title="Audit Trail & System Telemetry">
      <div className="flex flex-col gap-6 max-w-[1600px] mx-auto pb-12">
        {/* ============================================================
            1. Executive Header & Control Hub
            ============================================================ */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 sm:p-6 rounded-[20px] bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-surface)] to-[var(--bg-surface-2)] border border-[var(--border)] shadow-[var(--shadow-sm)] relative overflow-hidden">
          {/* Subtle Ambient Orb */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none -translate-y-1/2 translate-x-1/3" />

          <div className="flex flex-col gap-1.5 relative z-10">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                Audit Intelligence
              </span>
              <span className="text-[11px] font-mono text-[var(--text-tertiary)]">
                Immutable Operation Ledger
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2.5">
              <History className="text-[var(--accent)]" size={24} />
              Audit Log & System Telemetry
            </h1>
            <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              {view === 'all'
                ? 'Comprehensive immutable ledger of operations, status changes, privilege assignments, and project actions across the portal.'
                : 'Real-time security telemetry tracking authenticated user logins, client IP addresses, and device signatures.'}
            </p>
          </div>

          {/* Action Bar */}
          <div className="flex items-center gap-2.5 flex-wrap relative z-10">
            {/* Live Mode Toggle */}
            <button
              onClick={() => {
                setAutoRefresh(!autoRefresh);
                toast.success(
                  !autoRefresh ? 'Live telemetry stream active (15s)' : 'Live telemetry stream paused'
                );
              }}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all border ${
                autoRefresh
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 shadow-sm shadow-emerald-500/10'
                  : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-secondary)] border-[var(--border)]'
              }`}
              title="Toggle 15-second automatic telemetry updates"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  autoRefresh ? 'bg-emerald-500 animate-ping' : 'bg-slate-400 opacity-60'
                }`}
              />
              <span>{autoRefresh ? 'Live Stream: 15s' : 'Live Stream: Off'}</span>
            </button>

            {/* Manual Refresh */}
            <button
              onClick={() => {
                refetch();
                toast.success('Telemetry refetched');
              }}
              className="h-9 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-primary)] border border-[var(--border)] text-xs font-medium flex items-center gap-1.5 transition-colors"
              title="Refresh log stream"
            >
              <RefreshCw size={14} className={isRefetching ? 'animate-spin text-[var(--accent)]' : ''} />
              <span>Refresh</span>
            </button>

            {/* Export CSV */}
            <button
              onClick={exportToCSV}
              disabled={!data || data.items.length === 0}
              className="h-9 px-3.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-[var(--shadow-sm)] disabled:opacity-40 disabled:pointer-events-none"
              title="Download filtered records as CSV"
            >
              <Download size={14} />
              <span>Export Ledger</span>
            </button>
          </div>
        </div>

        {/* ============================================================
            2. Executive Telemetry Bento Grid (Top KPI Cards)
            ============================================================ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {/* Card 1: Today's Events */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] relative overflow-hidden flex flex-col justify-between gap-3 group hover:border-[var(--border-bright)] transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Today's Operations
              </span>
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20 group-hover:scale-105 transition-transform">
                <Activity size={16} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h3 className="text-2xl sm:text-3xl font-bold font-mono text-[var(--text-primary)] tracking-tight">
                  {statsLoading ? '—' : stats?.totalToday?.toLocaleString() ?? 0}
                </h3>
                <span className="text-[11px] font-medium text-blue-500">events logged</span>
              </div>
              <p className="text-[11px] text-[var(--text-tertiary)] mt-1 font-mono">
                {statsLoading ? 'Loading totals…' : `${stats?.totalCount?.toLocaleString() ?? 0} lifetime entries`}
              </p>
            </div>
          </div>

          {/* Card 2: Active Operators */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] relative overflow-hidden flex flex-col justify-between gap-3 group hover:border-[var(--border-bright)] transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Active Operators
              </span>
              <div className="p-2 rounded-xl bg-violet-500/10 text-violet-500 border border-violet-500/20 group-hover:scale-105 transition-transform">
                <Users size={16} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h3 className="text-2xl sm:text-3xl font-bold font-mono text-[var(--text-primary)] tracking-tight">
                  {statsLoading ? '—' : stats?.activeUsersCount?.toLocaleString() ?? 0}
                </h3>
                <span className="text-[11px] font-medium text-violet-500">members active</span>
              </div>
              <p className="text-[11px] text-[var(--text-tertiary)] mt-1">
                Distinct team operators active today
              </p>
            </div>
          </div>

          {/* Card 3: Sign-Ins Today */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] relative overflow-hidden flex flex-col justify-between gap-3 group hover:border-[var(--border-bright)] transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Access & Sign-Ins
              </span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 group-hover:scale-105 transition-transform">
                <ShieldCheck size={16} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h3 className="text-2xl sm:text-3xl font-bold font-mono text-[var(--text-primary)] tracking-tight">
                  {statsLoading ? '—' : stats?.loginToday?.toLocaleString() ?? 0}
                </h3>
                <span className="text-[11px] font-medium text-emerald-500">sign-ins today</span>
              </div>
              <p className="text-[11px] text-[var(--text-tertiary)] mt-1">
                Authenticated session events
              </p>
            </div>
          </div>

          {/* Card 4: Top Active Member */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] relative overflow-hidden flex flex-col justify-between gap-3 group hover:border-[var(--border-bright)] transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Leading Operator
              </span>
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 group-hover:scale-105 transition-transform">
                <Award size={16} />
              </div>
            </div>
            <div className="min-w-0">
              {stats?.topActors?.[0] ? (
                <div className="flex items-center gap-2.5">
                  <GAvatar
                    size="sm"
                    name={stats.topActors[0].user.name}
                    src={stats.topActors[0].user.avatarUrl}
                  />
                  <div className="min-w-0">
                    <h4 className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                      {stats.topActors[0].user.name}
                    </h4>
                    <span className="text-[11px] font-mono text-amber-500 font-semibold">
                      {stats.topActors[0].count} operations (7d)
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <h4 className="text-[13px] font-semibold text-[var(--text-secondary)]">No actions recorded</h4>
                  <span className="text-[11px] text-[var(--text-tertiary)]">Past 7 days</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ============================================================
            3. Mode Selector & Date Presets
            ============================================================ */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          {/* Stream Switcher */}
          <div className="p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setView('all');
                setAction('');
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                view === 'all'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)] font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers size={13} />
              <span>All Activity Streams</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setView('access');
                setAction('USER_LOGIN');
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 ${
                view === 'access'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)] font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ShieldCheck size={13} />
              <span>Access & Security Log</span>
            </button>
          </div>

          {/* Quick Date Presets */}
          <div className="flex items-center gap-1.5 bg-[var(--bg-surface)] p-1 rounded-xl border border-[var(--border)] overflow-x-auto max-w-full">
            <span className="text-[10px] font-bold text-[var(--text-tertiary)] px-2 uppercase tracking-wider flex items-center gap-1">
              <Calendar size={11} /> Time:
            </span>
            <button
              onClick={() => setDatePreset(0)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                isCurrentPreset(0)
                  ? 'bg-[var(--accent-muted)] text-[var(--accent)] border border-[var(--accent)]/30'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setDatePreset(7)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                isCurrentPreset(7)
                  ? 'bg-[var(--accent-muted)] text-[var(--accent)] border border-[var(--accent)]/30'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
              }`}
            >
              Last 7d
            </button>
            <button
              onClick={() => setDatePreset(30)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                isCurrentPreset(30)
                  ? 'bg-[var(--accent-muted)] text-[var(--accent)] border border-[var(--accent)]/30'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
              }`}
            >
              Last 30d
            </button>
            <button
              onClick={() => setDatePreset('all')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                isCurrentPreset('all')
                  ? 'bg-[var(--accent-muted)] text-[var(--accent)] border border-[var(--accent)]/30'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
              }`}
            >
              All Time
            </button>
          </div>
        </div>

        {/* ============================================================
            4. Command & Filter Hub
            ============================================================ */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            {/* Search Input */}
            <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-1.5">
              <label className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider flex items-center gap-1">
                <Search size={11} /> Search Keyword
              </label>
              <div className="relative">
                <div className="fw"><input
                  type="text"
                  placeholder="Search user, action, summary, target ID…"
                  className="w-full h-9 pl-8 pr-8 text-xs rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none transition-colors"
                  value={search}
                  onChange={(e) => onFilter(setSearch)(e.target.value)}
                /></div>
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] pointer-events-none" />
                {search && (
                  <button
                    onClick={() => onFilter(setSearch)('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* User Filter */}
            <div className="lg:col-span-2 flex flex-col gap-1.5">
              <label className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider flex items-center gap-1">
                <Users size={11} /> Actor
              </label>
              <div className="fw fw--surface2">
              <select
                className="w-full h-9 px-2.5 text-xs rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] focus:outline-none transition-colors"
                value={actorId}
                onChange={(e) => onFilter(setActorId)(e.target.value)}
              >
                <option value="">All Actors</option>
                {filters?.actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
              </div>
            </div>

            {/* Role Filter */}
            {filters?.roles && filters.roles.length > 0 && (
              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider flex items-center gap-1">
                  <ShieldCheck size={11} /> Role
                </label>
                <div className="fw fw--surface2">
                <select
                  className="w-full h-9 px-2.5 text-xs rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] focus:outline-none transition-colors"
                  value={role}
                  onChange={(e) => onFilter(setRole)(e.target.value)}
                >
                  <option value="">All Roles</option>
                  {filters.roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                </div>
              </div>
            )}

            {/* Action Type (Only in 'all' view) */}
            {view === 'all' && (
              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider flex items-center gap-1">
                  <Activity size={11} /> Action Type
                </label>
                <div className="fw fw--surface2">
                <select
                  className="w-full h-9 px-2.5 text-xs rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] focus:outline-none transition-colors"
                  value={action}
                  onChange={(e) => onFilter(setAction)(e.target.value)}
                >
                  <option value="">All Actions</option>
                  {filters?.actionTypes.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
                </div>
              </div>
            )}

            {/* Date Inputs */}
            <div className="lg:col-span-2 flex items-center gap-2">
              <div className="flex-1 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">
                  From
                </label>
                <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                  type="date"
                  className="w-full h-9 px-2 text-xs rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] focus:outline-none transition-colors"
                  value={from}
                  onChange={(e) => onFilter(setFrom)(e.target.value)}
                /></div>
              </div>
              <div className="flex-1 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">
                  To
                </label>
                <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input
                  type="date"
                  className="w-full h-9 px-2 text-xs rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] focus:outline-none transition-colors"
                  value={to}
                  onChange={(e) => onFilter(setTo)(e.target.value)}
                /></div>
              </div>
            </div>
          </div>

          {/* Active Filter Badges */}
          {hasFilters && (
            <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-[var(--border-subtle)] text-xs">
              <span className="text-[11px] font-medium text-[var(--text-tertiary)]">Active filters:</span>
              {search && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--accent-muted)] text-[var(--accent)] text-[11px] font-medium border border-[var(--accent)]/20">
                  Search: "{search}"
                  <button onClick={() => onFilter(setSearch)('')} className="hover:opacity-75">
                    <X size={11} />
                  </button>
                </span>
              )}
              {actorId && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-primary)] text-[11px] font-medium border border-[var(--border)]">
                  Actor: {filters?.actors.find((a) => a.id === actorId)?.name || actorId}
                  <button onClick={() => onFilter(setActorId)('')} className="hover:opacity-75">
                    <X size={11} />
                  </button>
                </span>
              )}
              {role && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-primary)] text-[11px] font-medium border border-[var(--border)]">
                  Role: {role}
                  <button onClick={() => onFilter(setRole)('')} className="hover:opacity-75">
                    <X size={11} />
                  </button>
                </span>
              )}
              {action && view === 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-primary)] text-[11px] font-medium border border-[var(--border)]">
                  Action: {actionLabel(action)}
                  <button onClick={() => onFilter(setAction)('')} className="hover:opacity-75">
                    <X size={11} />
                  </button>
                </span>
              )}
              {(from || to) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-primary)] text-[11px] font-medium border border-[var(--border)]">
                  Date: {from || 'Start'} → {to || 'Now'}
                  <button
                    onClick={() => {
                      setFrom('');
                      setTo('');
                      setPage(1);
                    }}
                    className="hover:opacity-75"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}
              <button
                onClick={resetFilters}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline ml-1"
              >
                Reset all
              </button>
            </div>
          )}
        </div>

        {/* ============================================================
            5. Precision Audit Stream Feed
            ============================================================ */}
        {isLoading ? (
          <div className="p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] flex flex-col gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 animate-pulse p-3 rounded-xl bg-[var(--bg-surface-2)]/50">
                <div className="w-8 h-8 rounded-full bg-[var(--border)]" />
                <div className="flex-1 flex flex-col gap-2">
                  <div className="w-1/3 h-3.5 rounded bg-[var(--border)]" />
                  <div className="w-2/3 h-3 rounded bg-[var(--border-subtle)]" />
                </div>
                <div className="w-20 h-4 rounded bg-[var(--border)]" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 flex items-center gap-3">
            <ShieldAlert size={24} className="flex-shrink-0" />
            <div>
              <h4 className="text-sm font-bold">Failed to load audit stream</h4>
              <p className="text-xs text-red-400 mt-0.5">
                Could not establish telemetry link with the server. Please check your network connection and retry.
              </p>
            </div>
          </div>
        ) : !data || data.items.length === 0 ? (
          <GCard className="p-8">
            <GEmptyState
              icon={History}
              title="No audit entries found"
              description={
                hasFilters
                  ? 'No activity records match your filter criteria. Try adjusting your search keyword or date range.'
                  : 'New organizational activity records will automatically stream into this immutable log.'
              }
              action={
                hasFilters ? (
                  <button
                    onClick={resetFilters}
                    className="mt-2 px-3 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-xs font-semibold text-[var(--accent)] border border-[var(--border)] transition-colors"
                  >
                    Clear All Filters
                  </button>
                ) : undefined
              }
            />
          </GCard>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Stream Header & Count */}
            <div className="flex items-center justify-between px-1 text-xs text-[var(--text-secondary)]">
              <span>
                Displaying <strong>{data.items.length}</strong> of <strong>{data.total.toLocaleString()}</strong> immutable records
              </span>
              <span className="font-mono text-[11px] text-[var(--text-tertiary)]">
                Page {data.page} of {data.totalPages || 1}
              </span>
            </div>

            {/* List Container */}
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] overflow-hidden divide-y divide-[var(--border-subtle)]">
              {data.items.map((entry) => {
                const category = getActionCategory(entry.action);
                const accessInfo = view === 'access' ? parseAccessDetail(entry) : null;

                return (
                  <div
                    key={entry.id}
                    onClick={() => setSelectedEntry(entry)}
                    className="p-3.5 sm:p-4 hover:bg-[var(--bg-surface-2)]/60 transition-all duration-150 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3 group"
                  >
                    {/* Left: Actor + Action + Summary */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {/* Avatar */}
                      <div className="mt-0.5 flex-shrink-0">
                        <GAvatar
                          size="sm"
                          name={entry.actor?.name ?? 'Unknown'}
                          src={entry.actor?.avatarUrl ?? null}
                        />
                      </div>

                      {/* Main Details */}
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        {/* Top Meta Line: Name + Role + Action Badge */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                            {entry.actor?.name ?? 'System / Anonymous'}
                          </span>

                          {entry.actor?.role && (
                            <RoleBadge user={{ role: entry.actor.role }} />
                          )}

                          <GBadge variant={category} size="sm">
                            {actionLabel(entry.action)}
                          </GBadge>

                          {entry.targetType && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                              {entry.targetType}
                              {entry.targetId ? ` #${entry.targetId.slice(-6)}` : ''}
                            </span>
                          )}
                        </div>

                        {/* Summary Sentence */}
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2 md:line-clamp-1">
                          {entry.summary}
                        </p>

                        {/* Access & Device Telemetry (In Access view) */}
                        {view === 'access' && accessInfo?.summary && (
                          <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-tertiary)] mt-0.5">
                            {accessInfo.ip && (
                              <span className="inline-flex items-center gap-1 bg-[var(--bg-surface-2)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)]">
                                <Globe size={10} />
                                {accessInfo.ip}
                              </span>
                            )}
                            {(accessInfo.browser || accessInfo.os) && (
                              <span className="inline-flex items-center gap-1">
                                <Monitor size={10} />
                                {[accessInfo.browser, accessInfo.os].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Timestamp + Controls */}
                    <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[var(--border-subtle)]">
                      {/* Security Suspend Option for logins */}
                      {view === 'access' && entry.actor?.id && (
                        <button
                          type="button"
                          className="h-7 px-2 text-[11px] font-semibold text-red-500 hover:bg-red-500/10 rounded-lg border border-red-500/20 transition-colors opacity-80 hover:opacity-100 flex items-center gap-1"
                          disabled={statusMutation.isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSuspendTarget({
                              id: entry.actor!.id,
                              name: entry.actor!.name ?? 'this user',
                            });
                          }}
                          title="Immediately suspend user access"
                        >
                          <UserX size={12} />
                          <span>Suspend</span>
                        </button>
                      )}

                      {/* Copy Event ID */}
                      <button
                        type="button"
                        onClick={(e) => handleCopyId(entry.id, e)}
                        className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)] transition-colors opacity-0 group-hover:opacity-100"
                        title="Copy event UUID"
                      >
                        {copiedId === entry.id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                      </button>

                      {/* View Details Eye */}
                      <button
                        type="button"
                        className="h-7 px-2 text-[11px] font-medium rounded-lg text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)] transition-colors flex items-center gap-1"
                        title="Inspect full audit record"
                      >
                        <Eye size={13} />
                        <span className="hidden sm:inline">Inspect</span>
                      </button>

                      {/* Timestamp Column */}
                      <div className="flex flex-col items-end text-right min-w-[110px]">
                        <span className="text-[11px] font-semibold text-[var(--text-primary)] font-mono">
                          {fmtRelativeTime(entry.createdAt)}
                        </span>
                        <span className="text-[10px] text-[var(--text-tertiary)] font-mono">
                          {fmtDateTime(entry.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ============================================================
                6. Pagination Controls
                ============================================================ */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] text-xs text-[var(--text-secondary)]">
              <span>
                Page <strong>{data.page}</strong> of <strong>{data.totalPages || 1}</strong> ·{' '}
                <strong>{data.total.toLocaleString()}</strong> total events
              </span>

              <div className="flex items-center gap-2">
                <button
                  className="h-8 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-primary)] border border-[var(--border)] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={data.page <= 1}
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, data.totalPages || 1) }).map((_, idx) => {
                    const pageNum = idx + 1;
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setPage(pageNum)}
                        className={`w-8 h-8 rounded-xl text-xs font-mono font-semibold transition-colors ${
                          data.page === pageNum
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-primary)]'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  className="h-8 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-primary)] border border-[var(--border)] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={data.page >= data.totalPages}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================
          7. Audit Inspector Modal / Drawer
          ============================================================ */}
      {selectedEntry && (
        <GModal
          open={!!selectedEntry}
          onClose={() => setSelectedEntry(null)}
          title="Audit Record Inspector"
        >
          <div className="flex flex-col gap-4 max-w-2xl">
            {/* Header / Actor Dossier */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <GAvatar
                  size="md"
                  name={selectedEntry.actor?.name ?? 'Unknown'}
                  src={selectedEntry.actor?.avatarUrl ?? null}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {selectedEntry.actor?.name ?? 'System / Anonymous'}
                    </h4>
                    {selectedEntry.actor?.role && (
                      <RoleBadge user={{ role: selectedEntry.actor.role }} />
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-[var(--text-tertiary)] mt-0.5">
                    Actor ID: {selectedEntry.actorId}
                  </p>
                </div>
              </div>

              <GBadge variant={getActionCategory(selectedEntry.action)} size="sm">
                {actionLabel(selectedEntry.action)}
              </GBadge>
            </div>

            {/* Key Value Overview Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/50 border border-[var(--border-subtle)] flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Action Type
                </span>
                <span className="font-mono font-bold text-[var(--text-primary)] truncate">
                  {selectedEntry.action}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/50 border border-[var(--border-subtle)] flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Timestamp (ISO)
                </span>
                <span className="font-mono text-[var(--text-primary)] text-[11px] truncate">
                  {fmtDateTime(selectedEntry.createdAt)}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/50 border border-[var(--border-subtle)] flex flex-col gap-1 col-span-2 sm:col-span-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Event UUID
                </span>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                    {selectedEntry.id}
                  </span>
                  <button
                    onClick={() => handleCopyId(selectedEntry.id)}
                    className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                    title="Copy UUID"
                  >
                    <Copy size={12} />
                  </button>
                </div>
              </div>
            </div>

            {/* Summary Block */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)]/50 border border-[var(--border-subtle)] flex flex-col gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] flex items-center gap-1">
                <FileText size={11} /> Human-Readable Event Summary
              </span>
              <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                {selectedEntry.summary}
              </p>
            </div>

            {/* Target Entity details */}
            {(selectedEntry.targetType || selectedEntry.targetId) && (
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)]/50 border border-[var(--border-subtle)] flex items-center justify-between text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] block">
                    Target Entity
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {selectedEntry.targetType || 'Generic Entity'}
                  </span>
                </div>
                {selectedEntry.targetId && (
                  <code className="text-[11px] font-mono bg-[var(--bg-surface)] px-2.5 py-1 rounded-lg border border-[var(--border)] text-[var(--text-primary)]">
                    {selectedEntry.targetId}
                  </code>
                )}
              </div>
            )}

            {/* JSON Metadata Payload Viewer */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] flex items-center gap-1.5">
                  <Terminal size={11} /> Extended Event Metadata Payload
                </span>
                {selectedEntry.metadata && (
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(selectedEntry.metadata, null, 2));
                      UISound.copy();
                      toast.success('Metadata JSON copied');
                    }}
                    className="text-[11px] font-semibold text-[var(--accent)] hover:underline flex items-center gap-1"
                  >
                    <Copy size={11} /> Copy JSON
                  </button>
                )}
              </div>

              <pre className="p-3.5 rounded-xl bg-[#0f1117] text-[#e2e8f0] text-[11px] font-mono overflow-x-auto max-h-[220px] border border-[var(--border)] leading-relaxed shadow-inner">
                {selectedEntry.metadata
                  ? JSON.stringify(selectedEntry.metadata, null, 2)
                  : '// No additional payload parameters'}
              </pre>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
              {view === 'access' && selectedEntry.actor?.id ? (
                <button
                  type="button"
                  onClick={() => {
                    setSuspendTarget({
                      id: selectedEntry.actor!.id,
                      name: selectedEntry.actor!.name ?? 'this user',
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <UserX size={13} />
                  <span>Suspend Account</span>
                </button>
              ) : (
                <div />
              )}

              <button
                className="px-4 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-primary)] text-xs font-semibold transition-colors"
                onClick={() => setSelectedEntry(null)}
              >
                Close
              </button>
            </div>
          </div>
        </GModal>
      )}

      {/* ============================================================
          8. Suspend User Confirmation Modal
          ============================================================ */}
      {suspendTarget && (
        <GModal
          open={!!suspendTarget}
          onClose={() => setSuspendTarget(null)}
          title="Suspend User Access"
        >
          <div className="flex flex-col gap-4">
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 flex items-start gap-3 text-red-500">
              <ShieldAlert size={20} className="flex-shrink-0 mt-0.5" />
              <div className="text-xs text-[var(--text-primary)] leading-relaxed">
                <p>
                  Are you sure you want to suspend access for{' '}
                  <strong className="text-red-500">{suspendTarget.name}</strong>?
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  They will be immediately logged out of all active sessions and prevented from signing into the portal.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                className="px-3.5 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-xs font-semibold"
                onClick={() => setSuspendTarget(null)}
                disabled={statusMutation.isPending}
              >
                Cancel
              </button>
              <button
                className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate(suspendTarget.id)}
              >
                {statusMutation.isPending ? 'Suspending…' : 'Confirm Suspension'}
              </button>
            </div>
          </div>
        </GModal>
      )}
    </PageShell>
  );
}
