import { CheckCircle2, Loader2, Award, User, ShieldCheck, Clock } from 'lucide-react';
import { GModal } from '../ui/GModal';
import { isTaskOverdue } from '../../lib/overdue';

interface ApproveTaskDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
  taskTitle?: string;
  assigneeName?: string;
  points?: number;
  dueDate?: string | null;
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
  dueDate,
}: ApproveTaskDialogProps) {
  if (!open) return null;

  // Completed late = no points. The server applies the same rule in
  // awardTaskPoints(), so this is display-only — it cannot be relied on to
  // decide. No status is passed on purpose: PENDING_APPROVAL is excluded from
  // the overdue badge, but the points rule still has to fire for it.
  const late = isTaskOverdue(dueDate);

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
              {late && (points ?? 0) > 0
                ? 'This task is past its due date, so it will be marked Completed with no points for the assignee.'
                : 'Confirming approval will mark the task as Completed and notify the assignee.'}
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
              {late && (points ?? 0) > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--danger)' }}>
                  <Clock size={13} />
                  <span>Overdue, 0 Points</span>
                </div>
              )}
              {!late && typeof points === 'number' && points > 0 && (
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
