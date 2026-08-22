import { CheckCircle2, Loader2, Award, User, ShieldCheck } from 'lucide-react';
import { GModal } from '../ui/GModal';

interface ApproveTaskDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
  taskTitle?: string;
  assigneeName?: string;
  points?: number;
}

/**
 * Confirmation pop-up modal for task approvals.
 * Prevents accidental approvals and gives leaders/CEOs a clear confirmation step.
 */
export function ApproveTaskDialog({
  open,
  onConfirm,
  onCancel,
  isPending,
  taskTitle,
  assigneeName,
  points,
}: ApproveTaskDialogProps) {
  if (!open) return null;

  return (
    <GModal
      open={open}
      onClose={onCancel}
      title="Approve Task Confirmation"
      maxWidth={460}
      footer={
        <div style={{ display: 'flex', gap: 10, width: '100%', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="tasks-btn tasks-btn--ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="tasks-btn tasks-btn--primary"
            style={{
              background: 'var(--success)',
              borderColor: 'var(--success)',
              color: '#000000',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {isPending ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Approving…
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                Approve Task
              </>
            )}
          </button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header Icon + Description */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-full)',
              background: 'var(--success-muted)',
              color: 'var(--success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              border: '1px solid var(--success)',
            }}
          >
            <ShieldCheck size={24} />
          </div>
          <div>
            <h4 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              Ready to approve this task?
            </h4>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Confirming approval will mark the task as <strong>Completed</strong> and notify the assignee.
            </p>
          </div>
        </div>

        {/* Task Details Card */}
        {(taskTitle || assigneeName) && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            {taskTitle && (
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                {taskTitle}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              {assigneeName && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
                  <User size={13} style={{ color: 'var(--text-tertiary)' }} />
                  <span>Submitted by <strong>{assigneeName}</strong></span>
                </div>
              )}
              {typeof points === 'number' && points > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--warning)' }}>
                  <Award size={13} />
                  <span>+{points} Points</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </GModal>
  );
}

export default ApproveTaskDialog;
