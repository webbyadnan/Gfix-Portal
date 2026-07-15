import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ToggleRight, Loader2 } from 'lucide-react';
import { flagsApi, type FlagMeta } from '../../api/flags';
import { useToast } from '../ui/Toast';

// Kill-switch panel for admins. Sits inside the CEO Settings page.
// Renders each flag as a two-state pill (On / Off) with the description
// underneath so operators know what they're turning off.
export default function FeatureFlagsPanel() {
  const qc = useQueryClient();
  const toast = useToast();

  const { data, isLoading, error } = useQuery({
    queryKey: ['flags', 'admin'],
    queryFn: flagsApi.getAdmin,
    staleTime: 60_000,
  });

  const setMutation = useMutation({
    mutationFn: (v: { key: string; value: boolean }) => flagsApi.set(v.key, v.value),
    onMutate: async ({ key, value }) => {
      // Optimistic — the toggle animates instantly, rolls back on error.
      await qc.cancelQueries({ queryKey: ['flags'] });
      const prevAdmin = qc.getQueryData<{ items: FlagMeta[] }>(['flags', 'admin']);
      const prevPublic = qc.getQueryData<Record<string, boolean>>(['flags']);
      if (prevAdmin) {
        qc.setQueryData(['flags', 'admin'], {
          items: prevAdmin.items.map((f) => (f.key === key ? { ...f, value } : f)),
        });
      }
      if (prevPublic) {
        qc.setQueryData(['flags'], { ...prevPublic, [key]: value });
      }
      return { prevAdmin, prevPublic };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prevAdmin) qc.setQueryData(['flags', 'admin'], ctx.prevAdmin);
      if (ctx?.prevPublic) qc.setQueryData(['flags'], ctx.prevPublic);
      toast.error('Failed to update feature flag.');
    },
    onSuccess: (_v, { key, value }) => {
      toast.success(`${key} → ${value ? 'On' : 'Off'}`);
    },
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ToggleRight size={16} color="var(--accent)" />
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
          Feature Flags
        </h3>
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
        Turn features on or off instantly — no deploy required. Changes take effect within a minute for all users.
      </p>

      {isLoading && (
        <div style={{ padding: 16, color: 'var(--text-tertiary)', fontSize: 12 }}>Loading flags…</div>
      )}
      {error && (
        <div style={{ padding: 12, background: 'var(--danger-muted)', color: 'var(--danger)', borderRadius: 'var(--radius-md)', fontSize: 12 }}>
          Failed to load feature flags.
        </div>
      )}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {data.items.map((f) => (
            <div
              key={f.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: 14,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{f.label}</div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 3, lineHeight: 1.5 }}>
                  {f.description}
                </div>
              </div>
              <ToggleSwitch
                on={f.value}
                pending={setMutation.isPending && setMutation.variables?.key === f.key}
                onChange={(next) => setMutation.mutate({ key: f.key, value: next })}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Small self-contained switch — kept inline because it's used only here.
function ToggleSwitch({ on, pending, onChange }: { on: boolean; pending: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      disabled={pending}
      onClick={() => onChange(!on)}
      style={{
        position: 'relative',
        width: 44,
        height: 24,
        borderRadius: 999,
        border: 'none',
        cursor: pending ? 'wait' : 'pointer',
        background: on ? 'var(--accent)' : 'var(--bg-surface-3)',
        transition: 'background var(--dur-med) var(--ease-out)',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: on ? 22 : 3,
          width: 18,
          height: 18,
          borderRadius: 999,
          background: '#fff',
          boxShadow: 'var(--shadow-sm)',
          transition: 'left var(--dur-med) var(--ease-out)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {pending && <Loader2 size={10} className="animate-spin" color="var(--text-tertiary)" />}
      </span>
    </button>
  );
}
