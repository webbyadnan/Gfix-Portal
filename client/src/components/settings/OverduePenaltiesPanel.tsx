import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Scale,
  ShieldAlert,
  Coins,
  RefreshCw,
  Bell,
  CheckCircle2,
  DollarSign,
  Info,
  X,
  UserX,
  History,
  Lock,
} from 'lucide-react';
import { penaltiesApi, type PenaltySettings, type TaskPenaltyRecord } from '../../api/penalties';
import { useToast } from '../ui/Toast';
import { GAvatar } from '../ui/GAvatar';

export default function OverduePenaltiesPanel() {
  const qc = useQueryClient();
  const toast = useToast();

  // Settings query
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ['penalty-settings'],
    queryFn: penaltiesApi.getSettings,
    staleTime: 30_000,
  });

  // Local form state for settings
  const [formData, setFormData] = useState<PenaltySettings>({
    tier1Enabled: true,
    tier1ReminderHours: 24,
    tier2Enabled: true,
    tier2PointsPerDay: 5,
    tier2MaxPointsPerTask: 25,
    tier2LateCompletionDecay: true,
    tier3Enabled: true,
    tier3OverdueTaskThreshold: 3,
    tier3StrictLock: false,
    tier4Enabled: false,
    tier4FineAmount: 200,
    tier4Currency: 'PKR',
  });

  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (settings) {
      setFormData(settings);
      setIsDirty(false);
    }
  }, [settings]);

  // Update Settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (data: Partial<PenaltySettings>) => penaltiesApi.updateSettings(data),
    onSuccess: (updated) => {
      setFormData(updated);
      setIsDirty(false);
      qc.invalidateQueries({ queryKey: ['penalty-settings'] });
      toast.success('Penalty policy settings saved successfully.');
    },
    onError: () => {
      toast.error('Failed to update penalty settings.');
    },
  });

  // Manual Sweep mutation
  const [isSweeping, setIsSweeping] = useState(false);
  const sweepMutation = useMutation({
    mutationFn: penaltiesApi.runSweep,
    onMutate: () => setIsSweeping(true),
    onSettled: () => setIsSweeping(false),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['ceo-penalties'] });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
      const { tier1Nudges, tier2Penalties, tier2PointsDeducted, tier3StrikesApplied, tier4FinesApplied } = res.results;
      toast.success(
        `Sweep complete: ${tier1Nudges} nudges sent, ${tier2Penalties} point penalties applied (-${tier2PointsDeducted} pts), ${tier3StrikesApplied} strikes flagged${
          tier4FinesApplied > 0 ? `, ${tier4FinesApplied} fines logged` : ''
        }.`
      );
    },
    onError: () => {
      toast.error('Failed to run overdue sweep.');
    },
  });

  // Penalties list query
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const { data: penaltiesData, isLoading: penaltiesLoading } = useQuery({
    queryKey: ['ceo-penalties', page, statusFilter, typeFilter],
    queryFn: () =>
      penaltiesApi.getPenalties({
        page,
        pageSize: 15,
        status: statusFilter,
        penaltyType: typeFilter,
      }),
  });

  // Waive Penalty modal state
  const [waiveTarget, setWaiveTarget] = useState<TaskPenaltyRecord | null>(null);
  const [waiveReason, setWaiveReason] = useState('');

  const waiveMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => penaltiesApi.waivePenalty(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo-penalties'] });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
      toast.success('Penalty waived and points refunded successfully.');
      setWaiveTarget(null);
      setWaiveReason('');
    },
    onError: () => {
      toast.error('Failed to waive penalty.');
    },
  });

  const handleFieldChange = <K extends keyof PenaltySettings>(key: K, value: PenaltySettings[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettingsMutation.mutate(formData);
  };

  const stats = penaltiesData?.stats || {
    totalDeductedPoints: 0,
    totalFinesAmount: 0,
    activeStrikes: 0,
    waivedCount: 0,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* ── Section Header & Actions ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Scale size={18} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Overdue Tasks & Penalties Policy
            </h2>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '6px 0 0', maxWidth: 600, lineHeight: 1.5 }}>
            Automated multi-tier management for overdue tasks. Enforces pre-overdue nudges, progressive leaderboard point deductions, strike warnings, and an optional executive-controlled fine tier.
          </p>
        </div>

        <button
          type="button"
          className="tasks-btn tasks-btn--primary"
          style={{ width: 'auto', display: 'flex', alignItems: 'center', gap: 7, height: 34, padding: '0 16px' }}
          disabled={isSweeping || sweepMutation.isPending}
          onClick={() => sweepMutation.mutate()}
        >
          <RefreshCw size={13} className={isSweeping ? 'animate-spin' : ''} />
          {isSweeping ? 'Running Overdue Sweep…' : 'Run Overdue Check Now'}
        </button>
      </div>

      {/* ── Stats Summary Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        {/* Total Points Deducted */}
        <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              Points Deducted
            </span>
            <Coins size={15} style={{ color: 'var(--danger)' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--danger)', marginTop: 8 }}>
            -{stats.totalDeductedPoints} pts
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
            Applied via Tier 2 late decay
          </div>
        </div>

        {/* Active Overdue Strikes */}
        <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              Active Strikes
            </span>
            <ShieldAlert size={15} style={{ color: '#f59e0b' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#f59e0b', marginTop: 8 }}>
            {stats.activeStrikes} members
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
            Users with &ge; {formData.tier3OverdueTaskThreshold} overdue tasks
          </div>
        </div>

        {/* Monetary Fines */}
        <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              Tier 4 Fines
            </span>
            <DollarSign size={15} style={{ color: formData.tier4Enabled ? 'var(--danger)' : 'var(--text-tertiary)' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginTop: 8 }}>
            {formData.tier4Currency} {stats.totalFinesAmount}
          </div>
          <div style={{ fontSize: 11, color: formData.tier4Enabled ? 'var(--danger)' : 'var(--text-tertiary)', marginTop: 2 }}>
            {formData.tier4Enabled ? 'Tier 4 Active' : 'Tier 4 Disabled (Default)'}
          </div>
        </div>

        {/* Waived Penalties */}
        <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              Waived Penalties
            </span>
            <CheckCircle2 size={15} style={{ color: 'var(--success)' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginTop: 8 }}>
            {stats.waivedCount}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
            Forgiven & refunded by CEO/OM
          </div>
        </div>
      </div>

      {/* ── Policy Configuration (4 Tiers) ── */}
      <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
            Configurable 4-Tier Policy
          </h3>
          {isDirty && (
            <span style={{ fontSize: 11.5, color: '#f59e0b', fontWeight: 600 }}>
              Unsaved changes
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          {/* ── Tier 1: Prevention & Nudges ── */}
          <div
            style={{
              padding: 18,
              background: 'var(--bg-surface-2)',
              border: `1px solid ${formData.tier1Enabled ? 'var(--border)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bell size={16} style={{ color: 'var(--accent)' }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                    Tier 1: Pre-Overdue Nudges
                  </h4>
                  <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Preventative alerts</span>
                </div>
              </div>
              <label style={{ position: 'relative', display: 'inline-block', width: 38, height: 20, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.tier1Enabled}
                  onChange={(e) => handleFieldChange('tier1Enabled', e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: formData.tier1Enabled ? 'var(--accent)' : 'var(--bg-surface-3)',
                    borderRadius: 20,
                    transition: '0.2s',
                    border: '1px solid var(--border)',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      height: 14,
                      width: 14,
                      left: formData.tier1Enabled ? 20 : 2,
                      bottom: 2,
                      backgroundColor: '#fff',
                      borderRadius: '50%',
                      transition: '0.2s',
                    }}
                  />
                </span>
              </label>
            </div>

            <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
              Sends automatic notifications to assignees before deadlines arrive and daily overdue reminders when a task crosses its deadline.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 }}>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Nudge Before Deadline:
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="number"
                  min="1"
                  max="72"
                  value={formData.tier1ReminderHours}
                  disabled={!formData.tier1Enabled}
                  onChange={(e) => handleFieldChange('tier1ReminderHours', parseInt(e.target.value, 10) || 24)}
                  style={{
                    width: 60,
                    height: 30,
                    textAlign: 'center',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: 12,
                    color: 'var(--text-primary)',
                  }}
                />
                <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>hours</span>
              </div>
            </div>
          </div>

          {/* ── Tier 2: Points Deduction & Late Decay ── */}
          <div
            style={{
              padding: 18,
              background: 'var(--bg-surface-2)',
              border: `1px solid ${formData.tier2Enabled ? 'var(--border)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Coins size={16} style={{ color: 'var(--danger)' }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                    Tier 2: Points Deduction
                  </h4>
                  <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Leaderboard late decay</span>
                </div>
              </div>
              <label style={{ position: 'relative', display: 'inline-block', width: 38, height: 20, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.tier2Enabled}
                  onChange={(e) => handleFieldChange('tier2Enabled', e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: formData.tier2Enabled ? 'var(--accent)' : 'var(--bg-surface-3)',
                    borderRadius: 20,
                    transition: '0.2s',
                    border: '1px solid var(--border)',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      height: 14,
                      width: 14,
                      left: formData.tier2Enabled ? 20 : 2,
                      bottom: 2,
                      backgroundColor: '#fff',
                      borderRadius: '50%',
                      transition: '0.2s',
                    }}
                  />
                </span>
              </label>
            </div>

            <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
              Deducts points for every day a task stays overdue. Recorded in PointsLog to dynamically lower leaderboard score.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Points Deducted Per Day:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={formData.tier2PointsPerDay}
                    disabled={!formData.tier2Enabled}
                    onChange={(e) => handleFieldChange('tier2PointsPerDay', parseInt(e.target.value, 10) || 5)}
                    style={{
                      width: 60,
                      height: 30,
                      textAlign: 'center',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  />
                  <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>pts/day</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Max Deduction Per Task:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    min="5"
                    max="200"
                    value={formData.tier2MaxPointsPerTask}
                    disabled={!formData.tier2Enabled}
                    onChange={(e) => handleFieldChange('tier2MaxPointsPerTask', parseInt(e.target.value, 10) || 25)}
                    style={{
                      width: 60,
                      height: 30,
                      textAlign: 'center',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  />
                  <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>pts cap</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Tier 3: Overdue Strike & Lock ── */}
          <div
            style={{
              padding: 18,
              background: 'var(--bg-surface-2)',
              border: `1px solid ${formData.tier3Enabled ? 'var(--border)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldAlert size={16} style={{ color: '#f59e0b' }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                    Tier 3: Strikes & Workload
                  </h4>
                  <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Overdue task threshold</span>
                </div>
              </div>
              <label style={{ position: 'relative', display: 'inline-block', width: 38, height: 20, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.tier3Enabled}
                  onChange={(e) => handleFieldChange('tier3Enabled', e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: formData.tier3Enabled ? 'var(--accent)' : 'var(--bg-surface-3)',
                    borderRadius: 20,
                    transition: '0.2s',
                    border: '1px solid var(--border)',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      height: 14,
                      width: 14,
                      left: formData.tier3Enabled ? 20 : 2,
                      bottom: 2,
                      backgroundColor: '#fff',
                      borderRadius: '50%',
                      transition: '0.2s',
                    }}
                  />
                </span>
              </label>
            </div>

            <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
              Assigns a strike badge to any team member with excessive overdue tasks, and surfaces prominent warnings to assigners.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Strike Overdue Threshold:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={formData.tier3OverdueTaskThreshold}
                    disabled={!formData.tier3Enabled}
                    onChange={(e) => handleFieldChange('tier3OverdueTaskThreshold', parseInt(e.target.value, 10) || 3)}
                    style={{
                      width: 60,
                      height: 30,
                      textAlign: 'center',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  />
                  <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>tasks</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Strict Assignment Lock:
                </label>
                <label style={{ position: 'relative', display: 'inline-block', width: 34, height: 18, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.tier3StrictLock}
                    disabled={!formData.tier3Enabled}
                    onChange={(e) => handleFieldChange('tier3StrictLock', e.target.checked)}
                    style={{ opacity: 0, width: 0, height: 0 }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundColor: formData.tier3StrictLock ? 'var(--accent)' : 'var(--bg-surface-3)',
                      borderRadius: 18,
                      transition: '0.2s',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        height: 12,
                        width: 12,
                        left: formData.tier3StrictLock ? 18 : 2,
                        bottom: 2,
                        backgroundColor: '#fff',
                        borderRadius: '50%',
                        transition: '0.2s',
                      }}
                    />
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* ── Tier 4: Financial Fine / Monetary Penalty (CEO Restricted) ── */}
          <div
            style={{
              padding: 18,
              background: formData.tier4Enabled ? 'color-mix(in srgb, var(--danger) 5%, var(--bg-surface-2))' : 'var(--bg-surface-2)',
              border: `1px solid ${formData.tier4Enabled ? 'rgba(239, 68, 68, 0.4)' : 'var(--border)'}`,
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              position: 'relative',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <DollarSign size={16} style={{ color: formData.tier4Enabled ? 'var(--danger)' : 'var(--text-tertiary)' }} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                      Tier 4: Monetary Fines
                    </h4>
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: formData.tier4Enabled ? 'rgba(239, 68, 68, 0.15)' : 'var(--bg-surface-3)',
                        color: formData.tier4Enabled ? 'var(--danger)' : 'var(--text-tertiary)',
                        border: `1px solid ${formData.tier4Enabled ? 'rgba(239, 68, 68, 0.3)' : 'var(--border)'}`,
                      }}
                    >
                      {formData.tier4Enabled ? 'Active' : 'Turned Off (Default)'}
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>CEO manual control</span>
                </div>
              </div>

              {/* CEO Toggle */}
              <label style={{ position: 'relative', display: 'inline-block', width: 38, height: 20, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.tier4Enabled}
                  onChange={(e) => handleFieldChange('tier4Enabled', e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: formData.tier4Enabled ? 'var(--danger)' : 'var(--bg-surface-3)',
                    borderRadius: 20,
                    transition: '0.2s',
                    border: '1px solid var(--border)',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      height: 14,
                      width: 14,
                      left: formData.tier4Enabled ? 20 : 2,
                      bottom: 2,
                      backgroundColor: '#fff',
                      borderRadius: '50%',
                      transition: '0.2s',
                    }}
                  />
                </span>
              </label>
            </div>

            <div
              style={{
                fontSize: 11.5,
                color: formData.tier4Enabled ? 'var(--text-primary)' : 'var(--text-tertiary)',
                margin: 0,
                lineHeight: 1.45,
                padding: '8px 10px',
                background: 'var(--bg-surface)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 6,
              }}
            >
              <Info size={14} style={{ flexShrink: 0, marginTop: 1, color: formData.tier4Enabled ? 'var(--danger)' : 'var(--text-tertiary)' }} />
              <span>
                {formData.tier4Enabled
                  ? 'Financial fines are ACTIVE. Breaching strike thresholds will log monetary penalties against assignees.'
                  : 'Turned off by default. Can be reviewed and manually switched on after executive CEO alignment.'}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Fine Amount:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    min="10"
                    max="10000"
                    step="10"
                    value={formData.tier4FineAmount}
                    onChange={(e) => handleFieldChange('tier4FineAmount', parseInt(e.target.value, 10) || 200)}
                    style={{
                      width: 80,
                      height: 30,
                      textAlign: 'center',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Currency:
                </label>
                <select
                  value={formData.tier4Currency}
                  onChange={(e) => handleFieldChange('tier4Currency', e.target.value)}
                  style={{
                    height: 30,
                    padding: '0 8px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: 12,
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                  }}
                >
                  <option value="PKR">PKR (Pakistani Rupee)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AED">AED (Dirham)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Save button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
          <button
            type="submit"
            disabled={!isDirty || updateSettingsMutation.isPending}
            className="tasks-btn tasks-btn--primary"
            style={{ width: 'auto', padding: '0 24px', height: 34 }}
          >
            {updateSettingsMutation.isPending ? 'Saving Policy…' : 'Save Policy Settings'}
          </button>
        </div>
      </form>

      {/* ── Penalties Audit Log & Waivers Table ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={16} style={{ color: 'var(--accent)' }} />
            <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
              Penalties History & Waivers
            </h3>
          </div>

          {/* Filters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              style={{
                height: 30,
                padding: '0 8px',
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: 12,
                color: 'var(--text-primary)',
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="APPLIED">Applied</option>
              <option value="WAIVED">Waived</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              style={{
                height: 30,
                padding: '0 8px',
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: 12,
                color: 'var(--text-primary)',
              }}
            >
              <option value="ALL">All Penalty Types</option>
              <option value="POINTS_DEDUCTION">Points Deduction</option>
              <option value="OVERDUE_STRIKE">Overdue Strike</option>
              <option value="MONETARY_FINE">Monetary Fine</option>
            </select>
          </div>
        </div>

        {/* Table Container */}
        <div style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflowX: 'auto' }}>
          {penaltiesLoading ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13 }}>
              Loading penalty records…
            </div>
          ) : !penaltiesData?.penalties || penaltiesData.penalties.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-tertiary)' }}>
              <Scale size={24} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
              <p style={{ fontSize: 13, margin: 0 }}>No penalty records found matching the filter criteria.</p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-tertiary)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <th style={{ padding: '10px 14px' }}>Date</th>
                  <th style={{ padding: '10px 14px' }}>Team Member</th>
                  <th style={{ padding: '10px 14px' }}>Type & Details</th>
                  <th style={{ padding: '10px 14px' }}>Task & Overdue</th>
                  <th style={{ padding: '10px 14px' }}>Status</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {penaltiesData.penalties.map((p) => {
                  const isWaived = p.status === 'WAIVED';
                  return (
                    <tr
                      key={p.id}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        transition: 'background 0.15s',
                        opacity: isWaived ? 0.65 : 1,
                      }}
                    >
                      {/* Date */}
                      <td style={{ padding: '10px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {new Date(p.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      {/* User */}
                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <GAvatar size="sm" name={p.user?.name || 'User'} src={p.user?.avatarUrl} />
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.user?.name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{p.user?.email}</div>
                          </div>
                        </div>
                      </td>

                      {/* Type & Amount */}
                      <td style={{ padding: '10px 14px' }}>
                        {p.penaltyType === 'POINTS_DEDUCTION' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontWeight: 700, color: 'var(--danger)' }}>
                              -{p.amount} pts
                            </span>
                            <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>Leaderboard</span>
                          </div>
                        )}
                        {p.penaltyType === 'OVERDUE_STRIKE' && (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: '#f59e0b',
                              background: 'rgba(245, 158, 11, 0.12)',
                              border: '1px solid rgba(245, 158, 11, 0.3)',
                              borderRadius: 4,
                              padding: '2px 6px',
                            }}
                          >
                            Strike Flag
                          </span>
                        )}
                        {p.penaltyType === 'MONETARY_FINE' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontWeight: 700, color: 'var(--danger)' }}>
                              {p.currency} {p.amount}
                            </span>
                            <span style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>Fine</span>
                          </div>
                        )}
                      </td>

                      {/* Task info */}
                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ color: 'var(--text-primary)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.taskTitle || 'Multiple / Profile Strike'}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                          {p.daysOverdue > 0 ? `${p.daysOverdue} days past due` : p.reason}
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: isWaived ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                            color: isWaived ? 'var(--success)' : 'var(--danger)',
                            border: `1px solid ${isWaived ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)'}`,
                          }}
                        >
                          {p.status}
                        </span>
                        {isWaived && p.waivedReason && (
                          <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)', marginTop: 2 }}>
                            "{p.waivedReason}"
                          </div>
                        )}
                      </td>

                      {/* Action */}
                      <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                        {!isWaived ? (
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--ghost"
                            style={{ height: 26, fontSize: 11, padding: '0 10px', width: 'auto' }}
                            onClick={() => {
                              setWaiveTarget(p);
                              setWaiveReason('');
                            }}
                          >
                            Waive
                          </button>
                        ) : (
                          <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Forgiven</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {/* Pagination */}
          {penaltiesData && penaltiesData.pagination.totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderTop: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                Page {penaltiesData.pagination.page} of {penaltiesData.pagination.totalPages} ({penaltiesData.pagination.total} records)
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="tasks-btn tasks-btn--ghost"
                  style={{ height: 28, fontSize: 11, padding: '0 10px', width: 'auto' }}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= penaltiesData.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="tasks-btn tasks-btn--ghost"
                  style={{ height: 28, fontSize: 11, padding: '0 10px', width: 'auto' }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Waive Penalty Confirmation Modal ── */}
      {waiveTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            backdropFilter: 'blur(3px)',
          }}
          onClick={() => setWaiveTarget(null)}
        >
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-bright)',
              borderRadius: 'var(--radius-lg)',
              padding: 24,
              width: '100%',
              maxWidth: 440,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Scale size={18} style={{ color: 'var(--accent)' }} />
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Waive Penalty</h3>
              </div>
              <button
                type="button"
                onClick={() => setWaiveTarget(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
              Are you sure you want to waive this penalty for{' '}
              <strong>{waiveTarget.user?.name}</strong>?
              {waiveTarget.penaltyType === 'POINTS_DEDUCTION' && (
                <span style={{ display: 'block', marginTop: 6, color: 'var(--success)', fontWeight: 600 }}>
                  &bull; This will automatically refund {waiveTarget.amount} points to the user's monthly leaderboard score.
                </span>
              )}
            </p>

            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 6 }}>
                Reason for Waiver (Optional)
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Valid medical emergency, client delay out of assignee control..."
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: 10,
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: 12.5,
                  color: 'var(--text-primary)',
                  outline: 'none',
                  boxSizing: 'border-box',
                  resize: 'vertical',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="tasks-btn tasks-btn--ghost"
                style={{ width: 'auto', padding: '0 16px', height: 32 }}
                onClick={() => setWaiveTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="tasks-btn tasks-btn--primary"
                style={{ width: 'auto', padding: '0 18px', height: 32 }}
                disabled={waiveMutation.isPending}
                onClick={() => waiveMutation.mutate({ id: waiveTarget.id, reason: waiveReason })}
              >
                {waiveMutation.isPending ? 'Waiving…' : 'Confirm Waiver'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
