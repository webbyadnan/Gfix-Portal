import { useState, useEffect } from 'react';
import { Building2, CreditCard, Puzzle, Sun, Moon, Monitor, ShieldCheck, Search, X, Wrench, LifeBuoy, Scale } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../components/ui/Toast';
import { useTheme } from '../../context/ThemeContext';
import { GAvatar } from '../../components/ui/GAvatar';
import { apiClient } from '../../api/client';
import FeatureFlagsPanel from '../../components/settings/FeatureFlagsPanel';
import OverduePenaltiesPanel from '../../components/settings/OverduePenaltiesPanel';
import { SlackSettingsModal } from '../../components/settings/SlackSettingsModal';
import { slackApi } from '../../api/slack';
import PageShell from '../../components/layout/PageShell';
import '../phase6.css';
import '../tasks.css';

// ── Types ──────────────────────────────────────────────────────────────────────
interface OmUser {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  department?: { id: string; name: string; color: string } | null;
}

// ── API helpers ────────────────────────────────────────────────────────────────
const omApi = {
  getCurrent: async (): Promise<OmUser | null> => {
    const { data } = await apiClient.get<OmUser | null>('/api/ceo/om/current');
    return data;
  },
  getAllUsers: async (): Promise<OmUser[]> => {
    const { data } = await apiClient.get<OmUser[]>('/api/ceo/users/all');
    return data;
  },
  assign: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/om/assign', { userId });
    return data;
  },
  revoke: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/om/revoke', { userId });
    return data;
  },
};

// Sub-OMs differ from the OM in one way that matters here: there can be several
// at once, so this lists rather than fetching a single holder.
const subOmApi = {
  list: async (): Promise<OmUser[]> => {
    const { data } = await apiClient.get<OmUser[]>('/api/ceo/sub-om/list');
    return data;
  },
  assign: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/sub-om/assign', { userId });
    return data;
  },
  revoke: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/sub-om/revoke', { userId });
    return data;
  },
};

// Support Agents work the support queue and nothing else. Same shape as the
// Sub-OM API because the appointment flow is identical; the difference is
// entirely in what the flag grants.
const supportAgentApi = {
  list: async (): Promise<OmUser[]> => {
    const { data } = await apiClient.get<OmUser[]>('/api/ceo/support-agent/list');
    return data;
  },
  assign: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/support-agent/assign', { userId });
    return data;
  },
  revoke: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/support-agent/revoke', { userId });
    return data;
  },
};

// Co-Leaders get task-only leader powers (assign, approve/reject, change
// status) scoped to whichever department they already belong to. Same
// appointment shape as Support Agent; the difference is entirely in what the
// flag grants and that a department context rides along with each holder.
const coLeaderApi = {
  list: async (): Promise<OmUser[]> => {
    const { data } = await apiClient.get<OmUser[]>('/api/ceo/co-leader/list');
    return data;
  },
  assign: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/co-leader/assign', { userId });
    return data;
  },
  revoke: async (userId: string) => {
    const { data } = await apiClient.patch('/api/ceo/co-leader/revoke', { userId });
    return data;
  },
};

const maintenanceApi = {
  getStatus: async (): Promise<boolean> => {
    const { data } = await apiClient.get<{ enabled: boolean }>('/api/ceo/settings/maintenance');
    return data.enabled;
  },
  setStatus: async (enabled: boolean): Promise<boolean> => {
    const { data } = await apiClient.post<{ enabled: boolean }>('/api/ceo/settings/maintenance', { enabled });
    return data.enabled;
  },
};

// ── Role badge helper ──────────────────────────────────────────────────────────
function RoleBadge({ role }: { role: string }) {
  const colors: Record<string, string> = {
    CEO: 'var(--accent)', MD: '#818cf8', LEADER: 'var(--warning)', TEAM: 'var(--text-tertiary)',
  };
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
      color: colors[role] ?? 'var(--text-tertiary)',
      background: 'var(--bg-surface-2)', border: `1px solid ${colors[role] ?? 'var(--border)'}`,
      borderRadius: 4, padding: '1px 6px',
    }}>
      {role}
    </span>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function CeoSettings() {
  const toast = useToast();
  const qc = useQueryClient();
  const [orgName, setOrgName] = useState('GFix Digital');
  const [domain, setDomain] = useState('gfixdigital.com');
  const [timezone, setTimezone] = useState('UTC+5 (Pakistan Standard Time)');
  const [activeTab, setActiveTab] = useState<'org' | 'billing' | 'integrations' | 'penalties'>('org');
  const [isSaving, setIsSaving] = useState(false);
  const { theme, setTheme } = useTheme();

  // OM state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<OmUser | null>(null);
  const [showConfirmAssign, setShowConfirmAssign] = useState(false);
  const [showConfirmRevoke, setShowConfirmRevoke] = useState(false);
  const [showConfirmMaintenance, setShowConfirmMaintenance] = useState(false);
  const [showSubOmModal, setShowSubOmModal] = useState(false);
  const [subOmSearch, setSubOmSearch] = useState('');
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [agentSearch, setAgentSearch] = useState('');
  const [showCoLeaderModal, setShowCoLeaderModal] = useState(false);
  const [coLeaderSearch, setCoLeaderSearch] = useState('');
  const [showSlackModal, setShowSlackModal] = useState(false);

  // Slack settings query
  const { data: slackSettings } = useQuery({
    queryKey: ['slack-settings'],
    queryFn: slackApi.getSettings,
    enabled: activeTab === 'integrations',
  });

  // OM queries
  const { data: currentOM, isLoading: omLoading } = useQuery({
    queryKey: ['ceo-om-current'],
    queryFn: omApi.getCurrent,
  });
  const { data: allUsers = [] } = useQuery({
    queryKey: ['ceo-all-users'],
    queryFn: omApi.getAllUsers,
    enabled: showAssignModal || showSubOmModal || showAgentModal || showCoLeaderModal,
  });

  const { data: maintenanceEnabled = false, isLoading: maintenanceLoading } = useQuery({
    queryKey: ['ceo-maintenance-status'],
    queryFn: maintenanceApi.getStatus,
  });

  const maintenanceMutation = useMutation({
    mutationFn: (enabled: boolean) => maintenanceApi.setStatus(enabled),
    onSuccess: (enabled) => {
      qc.setQueryData(['ceo-maintenance-status'], enabled);
      toast.success(enabled ? 'Maintenance Mode turned ON. App is frozen.' : 'Maintenance Mode turned OFF. App is live.');
    },
    onError: () => {
      toast.error('Failed to update maintenance settings.');
    },
  });

  const assignMutation = useMutation({
    mutationFn: (userId: string) => omApi.assign(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-om-current'] });
      setShowConfirmAssign(false);
      setShowAssignModal(false);
      setSelectedUser(null);
      setSearch('');
      toast.success('Operations Manager assigned successfully.');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message ?? 'Failed to assign OM.';
      toast.error(msg);
      setShowConfirmAssign(false);
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (userId: string) => omApi.revoke(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-om-current'] });
      setShowConfirmRevoke(false);
      toast.success('Operations Manager role revoked.');
    },
    onError: () => {
      toast.error('Failed to revoke OM role.');
      setShowConfirmRevoke(false);
    },
  });

  // ── Sub-OM ───────────────────────────────────────────────────────────────
  const { data: subOMs = [] } = useQuery({
    queryKey: ['ceo-sub-oms'],
    queryFn: subOmApi.list,
  });

  const assignSubOmMutation = useMutation({
    mutationFn: (userId: string) => subOmApi.assign(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-sub-oms'] });
      setShowSubOmModal(false);
      setSubOmSearch('');
      toast.success('Sub Operations Manager appointed.');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message ?? 'Failed to appoint Sub-OM.');
    },
  });

  const revokeSubOmMutation = useMutation({
    mutationFn: (userId: string) => subOmApi.revoke(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-sub-oms'] });
      toast.success('Sub Operations Manager role revoked.');
    },
    onError: () => toast.error('Failed to revoke Sub-OM role.'),
  });

  // ── Support Agents ───────────────────────────────────────────────────────
  const { data: supportAgents = [] } = useQuery({
    queryKey: ['ceo-support-agents'],
    queryFn: supportAgentApi.list,
  });

  const assignAgentMutation = useMutation({
    mutationFn: (userId: string) => supportAgentApi.assign(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-support-agents'] });
      setShowAgentModal(false);
      setAgentSearch('');
      toast.success('Support Agent appointed.');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message ?? 'Failed to appoint Support Agent.');
    },
  });

  const revokeAgentMutation = useMutation({
    mutationFn: (userId: string) => supportAgentApi.revoke(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-support-agents'] });
      toast.success('Support Agent role revoked.');
    },
    onError: () => toast.error('Failed to revoke Support Agent role.'),
  });

  // OM and Sub-OM already reach the queue, and the server rejects both, so
  // offering them here would only produce an error toast.
  const agentCandidates = allUsers.filter((u) => {
    if (supportAgents.some((a) => a.id === u.id)) return false;
    if (subOMs.some((s) => s.id === u.id)) return false;
    if (currentOM?.id === u.id) return false;
    const q = agentSearch.toLowerCase();
    return (u.name ?? '').toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q);
  });

  // ── Co-Leaders ───────────────────────────────────────────────────────────
  const { data: coLeaders = [] } = useQuery({
    queryKey: ['ceo-co-leaders'],
    queryFn: coLeaderApi.list,
  });

  const assignCoLeaderMutation = useMutation({
    mutationFn: (userId: string) => coLeaderApi.assign(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-co-leaders'] });
      setShowCoLeaderModal(false);
      setCoLeaderSearch('');
      toast.success('Co-Leader appointed.');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message ?? 'Failed to appoint Co-Leader.');
    },
  });

  const revokeCoLeaderMutation = useMutation({
    mutationFn: (userId: string) => coLeaderApi.revoke(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-co-leaders'] });
      toast.success('Co-Leader role revoked.');
    },
    onError: () => toast.error('Failed to revoke Co-Leader role.'),
  });

  // Only TEAM members with a department can be appointed — a Co-Leader is
  // scoped to the department they already belong to, not a new assignment.
  // OM/Sub-OM already carry broader access, so they're excluded like elsewhere.
  const coLeaderCandidates = allUsers.filter((u) => {
    if (u.role !== 'TEAM') return false;
    if (!u.department) return false;
    if (coLeaders.some((c) => c.id === u.id)) return false;
    if (subOMs.some((s) => s.id === u.id)) return false;
    if (currentOM?.id === u.id) return false;
    const q = coLeaderSearch.toLowerCase();
    return (u.name ?? '').toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q);
  });

  // Theme is owned by ThemeProvider — this picker just reads and sets it, so it
  // stays in sync with the Topbar toggle (previously these two drifted apart).
  const applyTheme = setTheme;

  const themeOptions = [
    { value: 'light' as const, label: 'White Theme', icon: Sun },
    { value: 'dark' as const, label: 'Black Theme', icon: Moon },
    { value: 'system' as const, label: 'System Default', icon: Monitor },
  ];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      toast.success('Organization settings updated successfully.');
    }, 800);
  };

  const filteredUsers = allUsers.filter(u =>
    (u.name ?? '').toLowerCase().includes(search.toLowerCase()) ||
    (u.email ?? '').toLowerCase().includes(search.toLowerCase())
  );

  // Anyone already holding a Sub-OM seat, or the sitting OM, is filtered out —
  // the server rejects both, so offering them would only produce an error toast.
  const subOmCandidates = allUsers.filter(u => {
    if (subOMs.some(s => s.id === u.id)) return false;
    if (currentOM?.id === u.id) return false;
    const q = subOmSearch.toLowerCase();
    return (u.name ?? '').toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q);
  });

  // Overlay style
  const overlayStyle: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 9000, backdropFilter: 'blur(2px)',
  };
  const modalStyle: React.CSSProperties = {
    background: 'var(--bg-surface)', border: '1px solid var(--border-bright)',
    borderRadius: 'var(--radius-lg)', padding: 28, width: '100%', maxWidth: 480,
    display: 'flex', flexDirection: 'column', gap: 20, boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
  };

  return (
    <>
      <PageShell title="Settings">
        <div className="p6-page p6-page--wide">
          <div className="p6-header">
            <div className="p6-header__left">
              <h1>Settings</h1>
              <p>Organisation-wide management and preferences</p>
            </div>
          </div>

          <div className="settings-layout">
            {/* Left nav */}
            <nav className="settings-nav">
              <button type="button"
                className={`settings-nav__item ${activeTab === 'org' ? 'settings-nav__item--active' : 'settings-nav__item--dim'}`}
                style={{ border: 'none', background: 'none', textAlign: 'left', width: '100%' }}
                onClick={() => setActiveTab('org')}>
                <Building2 size={13} /> Organization
              </button>
              <button type="button"
                className={`settings-nav__item ${activeTab === 'billing' ? 'settings-nav__item--active' : 'settings-nav__item--dim'}`}
                style={{ border: 'none', background: 'none', textAlign: 'left', width: '100%' }}
                onClick={() => setActiveTab('billing')}>
                <CreditCard size={13} /> Billing
              </button>
              <button type="button"
                className={`settings-nav__item ${activeTab === 'integrations' ? 'settings-nav__item--active' : 'settings-nav__item--dim'}`}
                style={{ border: 'none', background: 'none', textAlign: 'left', width: '100%' }}
                onClick={() => setActiveTab('integrations')}>
                <Puzzle size={13} /> Integrations
              </button>
              <button type="button"
                className={`settings-nav__item ${activeTab === 'penalties' ? 'settings-nav__item--active' : 'settings-nav__item--dim'}`}
                style={{ border: 'none', background: 'none', textAlign: 'left', width: '100%' }}
                onClick={() => setActiveTab('penalties')}>
                <Scale size={13} /> Overdue & Penalties
              </button>
            </nav>

            {/* Right content */}
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden', padding: 24, flex: 1, display: 'flex', flexDirection: 'column', gap: 32 }}>

              {activeTab === 'org' && (
                <>
                  {/* ── Operations Manager section ─────────────────────── */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <ShieldCheck size={15} style={{ color: 'var(--accent)' }} />
                      <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                        Operations Manager
                      </h3>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, maxWidth: 480 }}>
                      The Operations Manager flag grants OM capabilities on top of a user's existing role. Only one OM can be active at a time.
                    </p>

                    <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                      {omLoading ? (
                        <p style={{ fontSize: 13, color: 'var(--text-tertiary)', margin: 0 }}>Loading…</p>
                      ) : currentOM ? (
                        /* Current OM card */
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                          <GAvatar size="lg" name={currentOM.name} src={currentOM.avatarUrl} />
                          <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{currentOM.name}</span>
                              <RoleBadge role={currentOM.role} />
                              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)', borderRadius: 4, padding: '1px 6px' }}>OM</span>
                            </div>
                            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{currentOM.email}</span>
                          </div>
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--ghost"
                            style={{ height: 30, fontSize: 12, color: 'var(--danger)', borderColor: 'var(--danger)', width: 'auto', padding: '0 14px', flexShrink: 0 }}
                            onClick={() => setShowConfirmRevoke(true)}
                          >
                            Revoke OM Role
                          </button>
                        </div>
                      ) : (
                        /* No OM empty state */
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                          <div>
                            <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', margin: '0 0 2px' }}>No Operations Manager assigned</p>
                            <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: 0 }}>Assign a team member to enable OM capabilities.</p>
                          </div>
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--primary"
                            style={{ height: 30, fontSize: 12, width: 'auto', padding: '0 16px', flexShrink: 0 }}
                            onClick={() => setShowAssignModal(true)}
                          >
                            Assign OM Role
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── Sub Operations Managers ───────────────────────── */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ShieldCheck size={16} style={{ color: 'var(--accent)' }} />
                        <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                          Sub Operations Managers
                        </h2>
                      </div>
                      <p style={{ fontSize: 12.5, color: 'var(--text-tertiary)', margin: '6px 0 0' }}>
                        A Sub-OM gets the same Operations section as the OM, without Leave Requests.
                        Unlike the OM, you can appoint more than one.
                      </p>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {subOMs.length === 0 ? (
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                          No Sub Operations Managers appointed.
                        </p>
                      ) : (
                        subOMs.map((u) => (
                          <div
                            key={u.id}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                              background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
                              borderRadius: 'var(--radius-sm)',
                            }}
                          >
                            <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{u.name}</span>
                                <RoleBadge role={u.role} />
                              </div>
                              <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{u.email}</span>
                            </div>
                            <button
                              className="tasks-btn tasks-btn--ghost"
                              style={{ width: 'auto' }}
                              disabled={revokeSubOmMutation.isPending}
                              onClick={() => revokeSubOmMutation.mutate(u.id)}
                            >
                              Revoke
                            </button>
                          </div>
                        ))
                      )}

                      <button
                        className="tasks-btn"
                        style={{ width: 'auto', alignSelf: 'flex-start' }}
                        onClick={() => setShowSubOmModal(true)}
                      >
                        Appoint Sub-OM
                      </button>
                    </div>
                  </div>

                  {/* ── Support Agents ────────────────────────────────── */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <LifeBuoy size={16} style={{ color: 'var(--accent)' }} />
                        <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                          Support Agents
                        </h2>
                      </div>
                      <p style={{ fontSize: 12.5, color: 'var(--text-tertiary)', margin: '6px 0 0' }}>
                        A Support Agent gets the support queue and nothing else, no Operations
                        section, no leave, no reports. Appoint one so tickets are still answered
                        when the OM and Sub-OM are both away.
                      </p>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {supportAgents.length === 0 ? (
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                          No Support Agents appointed.
                        </p>
                      ) : (
                        supportAgents.map((u) => (
                          <div
                            key={u.id}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                              background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
                              borderRadius: 'var(--radius-sm)',
                            }}
                          >
                            <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{u.name}</span>
                                <RoleBadge role={u.role} />
                              </div>
                              <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{u.email}</span>
                            </div>
                            <button
                              className="tasks-btn tasks-btn--ghost"
                              style={{ width: 'auto' }}
                              disabled={revokeAgentMutation.isPending}
                              onClick={() => revokeAgentMutation.mutate(u.id)}
                            >
                              Revoke
                            </button>
                          </div>
                        ))
                      )}

                      <button
                        className="tasks-btn"
                        style={{ width: 'auto', alignSelf: 'flex-start' }}
                        onClick={() => setShowAgentModal(true)}
                      >
                        Appoint Support Agent
                      </button>
                    </div>
                  </div>

                  {/* ── Co-Leaders ────────────────────────────────────── */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ShieldCheck size={16} style={{ color: 'var(--accent)' }} />
                        <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                          Co-Leaders
                        </h2>
                      </div>
                      <p style={{ fontSize: 12.5, color: 'var(--text-tertiary)', margin: '6px 0 0' }}>
                        A Co-Leader gets task-only leader powers — assign tasks, approve or reject
                        submissions, and change task status — scoped to their own department. No
                        team management, reviews, projects, or leave access. A department's own
                        Leader can also appoint Co-Leaders from their team.
                      </p>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {coLeaders.length === 0 ? (
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                          No Co-Leaders appointed.
                        </p>
                      ) : (
                        coLeaders.map((u) => (
                          <div
                            key={u.id}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                              background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
                              borderRadius: 'var(--radius-sm)',
                            }}
                          >
                            <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{u.name}</span>
                                <RoleBadge role={u.role} />
                                {u.department && (
                                  <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)', border: '1px solid var(--border)', borderRadius: 4, padding: '1px 6px' }}>
                                    {u.department.name}
                                  </span>
                                )}
                              </div>
                              <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{u.email}</span>
                            </div>
                            <button
                              className="tasks-btn tasks-btn--ghost"
                              style={{ width: 'auto' }}
                              disabled={revokeCoLeaderMutation.isPending}
                              onClick={() => revokeCoLeaderMutation.mutate(u.id)}
                            >
                              Revoke
                            </button>
                          </div>
                        ))
                      )}

                      <button
                        className="tasks-btn"
                        style={{ width: 'auto', alignSelf: 'flex-start' }}
                        onClick={() => setShowCoLeaderModal(true)}
                      >
                        Appoint Co-Leader
                      </button>
                    </div>
                  </div>

                  {/* ── Maintenance Mode section ─────────────────────── */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Wrench size={15} style={{ color: 'var(--accent)' }} />
                      <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                        System Maintenance Mode
                      </h3>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, maxWidth: 480 }}>
                      Toggling maintenance mode will freeze all write operations for all team members during database migrations. Only CEO and MD users will bypass this block.
                    </p>

                    <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      {maintenanceLoading ? (
                        <p style={{ fontSize: 13, color: 'var(--text-tertiary)', margin: 0 }}>Loading…</p>
                      ) : (
                        <>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: maintenanceEnabled ? 'var(--danger)' : 'var(--success)' }} />
                              {maintenanceEnabled ? 'Maintenance Active (Locked)' : 'System Operational (Live)'}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
                              {maintenanceEnabled ? 'All non-CEO users are blocked from making changes.' : 'Normal user traffic is permitted.'}
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`tasks-btn ${maintenanceEnabled ? 'tasks-btn--primary' : 'tasks-btn--danger'}`}
                            style={{ width: 'auto', padding: '0 16px', height: 32, flexShrink: 0 }}
                            onClick={() => setShowConfirmMaintenance(true)}
                            disabled={maintenanceMutation.isPending}
                          >
                            {maintenanceEnabled ? 'Stop Maintenance' : 'Start Maintenance'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* ── Org details form ───────────────────────────────── */}
                  <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 480 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Organization Details</h3>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Organization Name
                      <input type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)} required
                        style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none' }} />
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Primary Domain
                      <input type="text" value={domain} onChange={(e) => setDomain(e.target.value)} required
                        style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none' }} />
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      System Timezone
                      <select value={timezone} onChange={(e) => setTimezone(e.target.value)}
                        style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}>
                        <option value="UTC+5 (Pakistan Standard Time)">UTC+5 (Pakistan Standard Time)</option>
                        <option value="UTC+0 (GMT)">UTC+0 (GMT)</option>
                        <option value="UTC-5 (EST)">UTC-5 (EST)</option>
                      </select>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Theme
                      <div style={{ display: 'flex', gap: 8 }}>
                        {themeOptions.map(opt => {
                          const Icon = opt.icon;
                          const active = theme === opt.value;
                          return (
                            <button key={opt.value} type="button" onClick={() => applyTheme(opt.value)} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: active ? 'var(--accent)' : 'var(--bg-surface-2)', color: active ? '#fff' : 'var(--text-primary)', border: active ? '1px solid var(--accent)' : '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 12, fontWeight: active ? 600 : 500, cursor: 'pointer', transition: 'all 120ms', fontFamily: 'var(--font-sans)' }}>
                              <Icon size={16} />{opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </label>

                    <button type="submit" disabled={isSaving} className="tasks-btn tasks-btn--primary"
                      style={{ width: 'fit-content', padding: '0 20px', height: 36, marginTop: 10 }}>
                      {isSaving ? 'Saving Changes…' : 'Save Changes'}
                    </button>
                  </form>

                  {/* ── Feature flags — enterprise kill-switch panel ─── */}
                  <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
                    <FeatureFlagsPanel />
                  </div>
                </>
              )}

              {activeTab === 'billing' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Billing Overview</h3>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>Your account is currently on the <strong>GFix Enterprise Plan</strong>.</p>
                  <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Next invoice: July 15, 2026</div>
                      <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Auto-renew is active via Visa ending in 4242</div>
                    </div>
                    <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 32 }}>Manage Billing</button>
                  </div>
                </div>
              )}

              {activeTab === 'integrations' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Third-Party Integrations</h3>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                      Connect external communication tools and workspaces to sync portal events in real-time.
                    </p>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 4 }}>
                    {/* Slack Card */}
                    <div style={{ padding: 18, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{
                              width: 9,
                              height: 9,
                              borderRadius: '50%',
                              background: slackSettings?.enabled && (slackSettings?.hasWebhook || slackSettings?.hasBotToken)
                                ? 'var(--success)'
                                : 'var(--text-tertiary)',
                              boxShadow: slackSettings?.enabled && (slackSettings?.hasWebhook || slackSettings?.hasBotToken)
                                ? '0 0 8px rgba(16, 185, 129, 0.4)'
                                : 'none',
                            }} />
                            <span>Slack Integration</span>
                          </div>
                          <span style={{
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: slackSettings?.enabled && (slackSettings?.hasWebhook || slackSettings?.hasBotToken)
                              ? 'rgba(16, 185, 129, 0.12)'
                              : 'var(--bg-surface-3)',
                            color: slackSettings?.enabled && (slackSettings?.hasWebhook || slackSettings?.hasBotToken)
                              ? 'var(--success)'
                              : 'var(--text-tertiary)',
                            border: `1px solid ${slackSettings?.enabled && (slackSettings?.hasWebhook || slackSettings?.hasBotToken) ? 'rgba(16, 185, 129, 0.25)' : 'var(--border)'}`,
                          }}>
                            {slackSettings?.enabled && (slackSettings?.hasWebhook || slackSettings?.hasBotToken)
                              ? 'Connected'
                              : 'Not Configured'}
                          </span>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                          Stream real-time task alerts, announcements, leaves, support tickets, and operations directly into your Slack workspace channels.
                        </p>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                        <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                          {slackSettings?.maskedWebhookUrl || (slackSettings?.hasBotToken ? 'Bot Token Configured' : 'No Webhook Set')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSlackModal(true)}
                          className="tasks-btn tasks-btn--primary"
                          style={{ width: 'auto', height: 30, fontSize: 11, padding: '0 14px' }}
                        >
                          Configure
                        </button>
                      </div>
                    </div>

                    {/* Google Workspace Placeholder */}
                    <div style={{ padding: 18, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14, opacity: 0.6 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--text-tertiary)' }} />
                            <span>Google Workspace</span>
                          </div>
                          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', padding: '2px 8px', borderRadius: '999px', background: 'var(--bg-surface-3)', color: 'var(--text-tertiary)' }}>
                            Coming Soon
                          </span>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                          Sync company calendar meetings and Drive attachments directly with Google Workspace accounts.
                        </p>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                        <button type="button" disabled className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 30, fontSize: 11, opacity: 0.5, cursor: 'not-allowed' }}>
                          Configure
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'penalties' && <OverduePenaltiesPanel />}
            </div>
          </div>
        </div>
      </PageShell>

      {/* ── Assign OM Modal ─────────────────────────────────────────────────── */}
      {showAssignModal && (
        <div style={overlayStyle} onClick={() => setShowAssignModal(false)}>
          <div style={{ ...modalStyle, maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Assign Operations Manager</h3>
              <button type="button" onClick={() => setShowAssignModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 4 }}>
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
              Select an active team member to assign the Operations Manager role.
            </p>

            {/* Search */}
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                autoFocus
                type="text"
                placeholder="Search by name or email…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ width: '100%', height: 36, paddingLeft: 30, paddingRight: 12, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* User list */}
            <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {filteredUsers.length === 0 && (
                <p style={{ fontSize: 13, color: 'var(--text-tertiary)', textAlign: 'center', padding: '20px 0', margin: 0 }}>No users found</p>
              )}
              {filteredUsers.map(u => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => { setSelectedUser(u); setShowConfirmAssign(true); setShowAssignModal(false); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid transparent', background: 'var(--bg-surface-2)', cursor: 'pointer', textAlign: 'left', transition: 'border-color 100ms' }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}
                >
                  <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{u.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{u.email}</div>
                  </div>
                  <RoleBadge role={u.role} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Appoint Sub-OM Modal ────────────────────────────────────────────── */}
      {showSubOmModal && (
        <div style={overlayStyle} onClick={() => setShowSubOmModal(false)}>
          <div style={{ ...modalStyle, maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Appoint Sub Operations Manager</h3>
              <button type="button" onClick={() => setShowSubOmModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 4 }}>
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
              They gain the Operations section without Leave Requests. Takes effect on their next sign-in.
            </p>

            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                autoFocus
                type="text"
                placeholder="Search by name or email…"
                value={subOmSearch}
                onChange={e => setSubOmSearch(e.target.value)}
                style={{ width: '100%', height: 36, paddingLeft: 30, paddingRight: 12, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {subOmCandidates.length === 0 && (
                <p style={{ fontSize: 13, color: 'var(--text-tertiary)', textAlign: 'center', padding: '20px 0', margin: 0 }}>No users found</p>
              )}
              {subOmCandidates.map(u => (
                <button
                  key={u.id}
                  type="button"
                  disabled={assignSubOmMutation.isPending}
                  onClick={() => assignSubOmMutation.mutate(u.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid transparent', background: 'var(--bg-surface-2)', cursor: 'pointer', textAlign: 'left', transition: 'border-color 100ms' }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}
                >
                  <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{u.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{u.email}</div>
                  </div>
                  <RoleBadge role={u.role} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Appoint Support Agent modal ─────────────────────────────────────── */}
      {showAgentModal && (
        <div style={overlayStyle} onClick={() => setShowAgentModal(false)}>
          <div style={{ ...modalStyle, maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Appoint Support Agent</h3>
              <button type="button" onClick={() => setShowAgentModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 4 }}>
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
              They gain the support queue only. Takes effect on their next sign-in.
            </p>

            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                autoFocus
                type="text"
                placeholder="Search by name or email…"
                value={agentSearch}
                onChange={e => setAgentSearch(e.target.value)}
                style={{ width: '100%', height: 36, paddingLeft: 30, paddingRight: 12, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {agentCandidates.length === 0 && (
                <p style={{ fontSize: 13, color: 'var(--text-tertiary)', textAlign: 'center', padding: '20px 0', margin: 0 }}>No users found</p>
              )}
              {agentCandidates.map(u => (
                <button
                  key={u.id}
                  type="button"
                  disabled={assignAgentMutation.isPending}
                  onClick={() => assignAgentMutation.mutate(u.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid transparent', background: 'var(--bg-surface-2)', cursor: 'pointer', textAlign: 'left', transition: 'border-color 100ms' }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}
                >
                  <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{u.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{u.email}</div>
                  </div>
                  <RoleBadge role={u.role} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Appoint Co-Leader modal ──────────────────────────────────────────── */}
      {showCoLeaderModal && (
        <div style={overlayStyle} onClick={() => setShowCoLeaderModal(false)}>
          <div style={{ ...modalStyle, maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Appoint Co-Leader</h3>
              <button type="button" onClick={() => setShowCoLeaderModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 4 }}>
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
              They gain task-only leader powers in their own department. Takes effect on their next sign-in.
            </p>

            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                autoFocus
                type="text"
                placeholder="Search by name or email…"
                value={coLeaderSearch}
                onChange={e => setCoLeaderSearch(e.target.value)}
                style={{ width: '100%', height: 36, paddingLeft: 30, paddingRight: 12, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {coLeaderCandidates.length === 0 && (
                <p style={{ fontSize: 13, color: 'var(--text-tertiary)', textAlign: 'center', padding: '20px 0', margin: 0 }}>
                  No eligible Team members found. Co-Leaders must be a Team member with a department.
                </p>
              )}
              {coLeaderCandidates.map(u => (
                <button
                  key={u.id}
                  type="button"
                  disabled={assignCoLeaderMutation.isPending}
                  onClick={() => assignCoLeaderMutation.mutate(u.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid transparent', background: 'var(--bg-surface-2)', cursor: 'pointer', textAlign: 'left', transition: 'border-color 100ms' }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}
                >
                  <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{u.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{u.email}</div>
                  </div>
                  {u.department && (
                    <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)', border: '1px solid var(--border)', borderRadius: 4, padding: '1px 6px' }}>
                      {u.department.name}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Confirm Assign modal ────────────────────────────────────────────── */}
      {showConfirmAssign && selectedUser && (
        <div style={overlayStyle}>
          <div style={modalStyle}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Confirm Assignment</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, background: 'var(--bg-surface-2)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
              <GAvatar size="md" name={selectedUser.name} src={selectedUser.avatarUrl} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{selectedUser.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{selectedUser.email}</div>
              </div>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              Assign <strong>{selectedUser.name}</strong> as Operations Manager? They will gain OM capabilities on top of their existing <strong>{selectedUser.role}</strong> role.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 34 }}
                onClick={() => { setShowConfirmAssign(false); setSelectedUser(null); }}>
                Cancel
              </button>
              <button type="button" className="tasks-btn tasks-btn--primary" style={{ width: 'auto', height: 34, padding: '0 18px' }}
                disabled={assignMutation.isPending}
                onClick={() => assignMutation.mutate(selectedUser.id)}>
                {assignMutation.isPending ? 'Assigning…' : 'Confirm Assign'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Confirm Revoke modal ────────────────────────────────────────────── */}
      {showConfirmRevoke && currentOM && (
        <div style={overlayStyle}>
          <div style={modalStyle}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Remove Operations Manager</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, background: 'var(--bg-surface-2)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
              <GAvatar size="md" name={currentOM.name} src={currentOM.avatarUrl} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{currentOM.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{currentOM.email}</div>
              </div>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              Remove <strong>{currentOM.name}</strong> as Operations Manager? They will lose OM capabilities but keep their <strong>{currentOM.role}</strong> role.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 34 }}
                onClick={() => setShowConfirmRevoke(false)}>
                Cancel
              </button>
              <button type="button" style={{ width: 'auto', height: 34, padding: '0 18px', background: 'var(--danger)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-sans)' }}
                disabled={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate(currentOM.id)}>
                {revokeMutation.isPending ? 'Revoking…' : 'Revoke OM Role'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Confirm Maintenance modal ────────────────────────────────────────── */}
      {showConfirmMaintenance && (
        <div style={overlayStyle}>
          <div style={modalStyle}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
              {maintenanceEnabled ? 'Deactivate Maintenance Mode?' : 'Activate Maintenance Mode?'}
            </h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {maintenanceEnabled 
                ? 'This will restore full portal access to all users immediately. Are you sure you want to make the website live?'
                : 'This will lock the portal and block all non-CEO/MD users. All active tasks, chats, and check-ins will be frozen to allow database maintenance. Are you sure?'}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 34 }}
                onClick={() => setShowConfirmMaintenance(false)}>
                Cancel
              </button>
              <button type="button" 
                className={`tasks-btn ${maintenanceEnabled ? 'tasks-btn--primary' : 'tasks-btn--danger'}`}
                style={{ width: 'auto', height: 34, padding: '0 18px', border: 'none', color: '#fff' }}
                disabled={maintenanceMutation.isPending}
                onClick={async () => {
                  await maintenanceMutation.mutateAsync(!maintenanceEnabled);
                  setShowConfirmMaintenance(false);
                }}>
                {maintenanceMutation.isPending 
                  ? (maintenanceEnabled ? 'Deactivating…' : 'Activating…') 
                  : (maintenanceEnabled ? 'Make Website Live' : 'Confirm Lock')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Slack Settings Modal ────────────────────────────────────────── */}
      <SlackSettingsModal
        open={showSlackModal}
        onClose={() => setShowSlackModal(false)}
        onSaved={() => qc.invalidateQueries({ queryKey: ['slack-settings'] })}
      />
    </>
  );
}
