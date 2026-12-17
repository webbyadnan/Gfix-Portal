import { useEffect } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { GModal } from './GModal';
import { UISound } from '../../lib/animatedUi';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'default';
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Generic confirmation modal replacing native `confirm()` calls.
 * Renders inside GModal so it matches the rest of the portal.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (open) UISound.confirm();
  }, [open]);

  if (!open) return null;

  const isDanger = variant === 'danger';
  const accent = isDanger ? 'var(--danger)' : 'var(--accent)';

  return (
    <GModal
      open={open}
      onClose={onCancel}
      title={title}
      maxWidth={420}
      footer={
        <div style={{ display: 'flex', gap: 10, width: '100%', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="tasks-btn tasks-btn--ghost"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="tasks-btn tasks-btn--primary"
            style={{
              background: accent,
              borderColor: accent,
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {isPending ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Working…
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      }
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 'var(--radius-full)',
            background: isDanger ? 'var(--danger-muted, rgba(220,38,38,0.08))' : 'var(--accent-muted, rgba(37,99,235,0.08))',
            color: accent,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: `1px solid ${accent}`,
          }}
        >
          <AlertTriangle size={22} />
        </div>
        <p
          style={{
            margin: 0,
            fontSize: 14,
            color: 'var(--text-secondary)',
            lineHeight: 1.5,
            paddingTop: 10,
          }}
        >
          {message}
        </p>
      </div>
    </GModal>
  );
}

export default ConfirmDialog;
