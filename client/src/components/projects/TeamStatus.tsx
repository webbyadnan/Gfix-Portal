import { useMemo } from 'react';
import { CalendarClock, Scale, Activity } from 'lucide-react';
import { GBadge } from '../ui/GBadge';
import type { ProjectContribution } from '../../api/ceoProjects';

interface TeamStatusProps {
  deadline: string | null;
  createdAt: string;
  progress: number;
  overdueCount: number;
  contribution?: ProjectContribution | null;
}

type Tone = 'good' | 'warn' | 'bad' | 'neutral';

const toneToBadgeVariant: Record<Tone, 'success' | 'warning' | 'danger' | 'muted'> = {
  good: 'success',
  warn: 'warning',
  bad: 'danger',
  neutral: 'muted',
};

const toneCardStyles: Record<
  Tone,
  {
    border: string;
    bg: string;
    iconBox: string;
  }
> = {
  good: {
    border: 'border-emerald-500/20 hover:border-emerald-500/35',
    bg: 'bg-emerald-500/5',
    iconBox: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
  warn: {
    border: 'border-amber-500/20 hover:border-amber-500/35',
    bg: 'bg-amber-500/5',
    iconBox: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  },
  bad: {
    border: 'border-red-500/20 hover:border-red-500/35',
    bg: 'bg-red-500/5',
    iconBox: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
  },
  neutral: {
    border: 'border-[var(--border-subtle)] hover:border-[var(--border)]',
    bg: 'bg-[var(--bg-surface-2)]/40',
    iconBox: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20',
  },
};

export function TeamStatus({
  deadline,
  createdAt,
  progress,
  overdueCount,
  contribution,
}: TeamStatusProps) {
  // ── Schedule ──────────────────────────────────────────────────────────────
  const schedule = useMemo((): { tone: Tone; label: string; detail: string } => {
    const roundedProgress = Math.min(100, Math.max(0, Math.round(progress || 0)));

    if (roundedProgress >= 100) {
      return {
        tone: 'good',
        label: 'Delivered',
        detail: 'All project deliverables completed',
      };
    }

    if (overdueCount > 0) {
      return {
        tone: 'bad',
        label: 'Behind Schedule',
        detail: `${overdueCount} task${overdueCount === 1 ? '' : 's'} past due date`,
      };
    }

    if (!deadline) {
      return {
        tone: 'neutral',
        label: 'No Deadline',
        detail: 'Progress tracking is open-ended',
      };
    }

    const start = new Date(createdAt).getTime();
    const end = new Date(deadline).getTime();
    const now = Date.now();

    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      return {
        tone: 'neutral',
        label: 'No Deadline',
        detail: 'Target dates unavailable',
      };
    }

    const daysLeft = Math.ceil((end - now) / 86_400_000);

    if (now > end) {
      return {
        tone: 'bad',
        label: 'Past Deadline',
        detail: `${roundedProgress}% done · target deadline passed`,
      };
    }

    if (daysLeft === 0) {
      return {
        tone: roundedProgress >= 80 ? 'good' : 'warn',
        label: 'Due Today',
        detail: `${roundedProgress}% completed · due today`,
      };
    }

    const elapsedPct = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
    const gap = roundedProgress - elapsedPct;

    if (gap >= -10) {
      return {
        tone: 'good',
        label: 'On Track',
        detail: `${roundedProgress}% done · ${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`,
      };
    }

    return {
      tone: 'warn',
      label: 'Pace Slipping',
      detail: `${roundedProgress}% done · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left (~${Math.round(elapsedPct)}% elapsed)`,
    };
  }, [deadline, createdAt, progress, overdueCount]);

  // ── Workload balance ──────────────────────────────────────────────────────
  const balance = useMemo((): { tone: Tone; label: string; detail: string } => {
    if (!contribution || !contribution.contributors || contribution.contributors.length === 0) {
      return {
        tone: 'neutral',
        label: 'No Data',
        detail: 'No contributor metrics available',
      };
    }

    const { totalOpen, contributors } = contribution;

    if (totalOpen === 0) {
      return {
        tone: 'good',
        label: 'No Open Work',
        detail: 'All tasks delivered across the team',
      };
    }

    const active = contributors.filter((c) => (c.open ?? 0) > 0);

    if (active.length === 0) {
      return {
        tone: 'warn',
        label: 'Unassigned',
        detail: `${totalOpen} open task${totalOpen === 1 ? '' : 's'} currently unassigned`,
      };
    }

    if (active.length === 1) {
      const member = active[0];
      return {
        tone: totalOpen > 2 ? 'warn' : 'neutral',
        label: 'Single Assignee',
        detail: `${member.name} holds all ${totalOpen} open task${totalOpen === 1 ? '' : 's'}`,
      };
    }

    const loads = active.map((c) => c.open ?? 0);
    const max = Math.max(...loads);
    const even = totalOpen / active.length;
    const ratio = even > 0 ? max / even : 1;
    const heaviest = active.find((c) => (c.open ?? 0) === max);
    const memberName = heaviest?.name || 'Top member';

    if (ratio <= 1.3) {
      return {
        tone: 'good',
        label: 'Balanced Load',
        detail: `${totalOpen} open tasks evenly split across ${active.length} members`,
      };
    }

    if (ratio <= 1.8) {
      return {
        tone: 'warn',
        label: 'Mild Disparity',
        detail: `${memberName} carries ${heaviest?.open ?? max} of ${totalOpen} open tasks`,
      };
    }

    return {
      tone: 'bad',
      label: 'Imbalanced',
      detail: `${memberName} carries ${heaviest?.open ?? max} of ${totalOpen} open tasks`,
    };
  }, [contribution]);

  return (
    <div className="p-4 sm:p-5 rounded-[16px] sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] relative overflow-hidden flex flex-col gap-3.5 sm:gap-4">
      {/* Title Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 sm:p-2 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 flex-shrink-0">
            <Activity size={15} />
          </div>
          <div>
            <h3 className="text-[13px] sm:text-[14px] font-semibold text-[var(--text-primary)] leading-tight">
              Project Health Diagnosis
            </h3>
            <p className="text-[10px] sm:text-[11px] text-[var(--text-secondary)] mt-0.5">
              Schedule momentum & capacity analytics
            </p>
          </div>
        </div>
      </div>

      {/* Metrics Stack */}
      <div className="flex flex-col gap-2.5 sm:gap-3">
        {/* Schedule Metric Card */}
        <div
          className={`p-3 sm:p-3.5 rounded-xl border ${toneCardStyles[schedule.tone].border} ${toneCardStyles[schedule.tone].bg} transition-all duration-200 flex flex-col gap-1.5 relative overflow-hidden`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-1.5 rounded-lg border flex-shrink-0 ${toneCardStyles[schedule.tone].iconBox}`}>
                <CalendarClock size={13} />
              </div>
              <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                Schedule Pace
              </span>
            </div>
            <GBadge variant={toneToBadgeVariant[schedule.tone]} size="sm">
              {schedule.label}
            </GBadge>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {schedule.detail}
          </p>
        </div>

        {/* Workload Metric Card */}
        <div
          className={`p-3 sm:p-3.5 rounded-xl border ${toneCardStyles[balance.tone].border} ${toneCardStyles[balance.tone].bg} transition-all duration-200 flex flex-col gap-1.5 relative overflow-hidden`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-1.5 rounded-lg border flex-shrink-0 ${toneCardStyles[balance.tone].iconBox}`}>
                <Scale size={13} />
              </div>
              <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                Workload Balance
              </span>
            </div>
            <GBadge variant={toneToBadgeVariant[balance.tone]} size="sm">
              {balance.label}
            </GBadge>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {balance.detail}
          </p>
        </div>
      </div>
    </div>
  );
}
