import { useState } from 'react';
import { Loader2, X } from 'lucide-react';

interface CancelTaskDialogProps {
  open: boolean;
  onConfirm: (reason: string) => void;
  onCancel?: () => void;
  onClose?: () => void;
  isPending?: boolean;
  loading?: boolean;
  taskTitle?: string;
}

export function CancelTaskDialog({
  open,
  onConfirm,
  onCancel,
  onClose,
  isPending,
  loading,
  taskTitle,
}: CancelTaskDialogProps) {
  const [reason, setReason] = useState('');
  const close = onCancel || onClose || (() => {});
  const pending = Boolean(isPending || loading);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm" 
        onClick={pending ? undefined : close} 
      />
      <div className="relative bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl shadow-2xl p-5 w-full max-w-md z-10 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Cancel Task
          </h3>
          <button
            type="button"
            onClick={close}
            disabled={pending}
            className="p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors rounded-md"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          {taskTitle ? (
            <>Are you sure you want to cancel <strong className="text-[var(--text-primary)]">{taskTitle}</strong>? Please provide a reason for the assignee.</>
          ) : (
            'Please provide a reason so the assignee understands why this task is being cancelled.'
          )}
        </p>

        <div className="fw fw--surface2">
          <textarea
            className="w-full bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] resize-none focus:outline-none"
            rows={4}
            maxLength={500}
            placeholder="Reason for cancellation (e.g. Scope changed, obsolete requirement)..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[10px] text-[var(--text-tertiary)]">
            {reason.length}/500
          </span>
          <div className="flex items-center gap-2">
            <button 
              type="button" 
              onClick={onCancel} 
              className="tasks-btn tasks-btn--ghost text-xs h-8 px-3" 
              disabled={isPending}
            >
              Keep Task
            </button>
            <button
              type="button"
              onClick={() => onConfirm(reason)}
              disabled={isPending || !reason.trim()}
              className="tasks-btn tasks-btn--danger text-xs h-8 px-3.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-lg flex items-center gap-1.5"
            >
              {isPending ? <Loader2 size={13} className="animate-spin" /> : null}
              {isPending ? 'Cancelling…' : 'Cancel Task'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
