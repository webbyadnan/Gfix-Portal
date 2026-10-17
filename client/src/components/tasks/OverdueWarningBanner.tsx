import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ShieldAlert, Lock } from 'lucide-react';
import { penaltiesApi } from '../../api/penalties';

interface OverdueWarningBannerProps {
  userId?: string | null;
  className?: string;
  onLockStatusChange?: (isLocked: boolean) => void;
}

export function OverdueWarningBanner({ userId, className, onLockStatusChange }: OverdueWarningBannerProps) {
  const { data: status } = useQuery({
    queryKey: ['user-overdue-status', userId],
    queryFn: () => penaltiesApi.getUserOverdueStatus(userId!),
    enabled: !!userId,
    staleTime: 30_000,
  });

  React.useEffect(() => {
    if (status && onLockStatusChange) {
      onLockStatusChange(status.strictLock && !status.canBeAssigned);
    }
  }, [status, onLockStatusChange]);

  if (!userId || !status || status.overdueCount === 0) {
    return null;
  }

  const isStrike = status.hasActiveStrike || status.overdueCount >= status.threshold;
  const isLocked = status.strictLock && !status.canBeAssigned;

  if (isLocked) {
    return (
      <div
        className={`p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 flex items-start gap-2.5 text-xs ${className || ''}`}
      >
        <Lock size={16} className="shrink-0 mt-0.5 text-red-500" />
        <div className="flex-1">
          <div className="font-bold text-red-500 flex items-center gap-1.5">
            Assignment Locked: {status.overdueCount} Overdue Tasks
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
            This team member has reached {status.overdueCount} overdue tasks and is on an active strike. Strict lock is enabled by CEO policy — you cannot assign new tasks to this member until their overdue tasks are submitted or resolved.
          </p>
        </div>
      </div>
    );
  }

  if (isStrike) {
    return (
      <div
        className={`p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-500 flex items-start gap-2.5 text-xs ${className || ''}`}
      >
        <ShieldAlert size={16} className="shrink-0 mt-0.5 text-amber-500" />
        <div className="flex-1">
          <div className="font-bold text-amber-500 flex items-center gap-1.5">
            Overdue Workload Warning: {status.overdueCount} Overdue Tasks
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
            This member exceeds the overdue threshold ({status.threshold} tasks) and currently has an active strike badge. Assigning additional tasks may compromise deadlines and lead to further late-point penalties.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`p-2.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-secondary)] flex items-center gap-2 text-xs ${className || ''}`}
    >
      <AlertTriangle size={14} className="shrink-0 text-amber-500/80" />
      <span className="text-[11px]">
        Note: Assignee currently has <strong>{status.overdueCount}</strong> overdue task{status.overdueCount > 1 ? 's' : ''}.
      </span>
    </div>
  );
}
