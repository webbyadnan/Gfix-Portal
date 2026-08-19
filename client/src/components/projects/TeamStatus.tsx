import { useMemo } from 'react';
import { CalendarClock, Scale, AlertTriangle, CheckCircle2, ShieldCheck, Activity } from 'lucide-react';
import type { ProjectContribution } from '../../api/ceoProjects';

interface TeamStatusProps {
  deadline: string | null;
  createdAt: string;
  progress: number;
  overdueCount: number;
  contribution: ProjectContribution;
}

type Tone = 'good' | 'warn' | 'bad' | 'neutral';

export function TeamStatus({
  deadline, createdAt, progress, overdueCount, contribution,
}: TeamStatusProps) {

  // ── Schedule ──────────────────────────────────────────────────────────────
  const schedule = useMemo((): { tone: Tone; label: string; detail: string } => {
    if (overdueCount > 0) {
      return {
        tone: 'bad',
        label: 'Behind Schedule',
        detail: `${overdueCount} task${overdueCount === 1 ? '' : 's'} past due`,
      };
    }
    if (!deadline) {
      return { tone: 'neutral', label: 'No Deadline Set', detail: 'Progress tracking is open-ended' };
    }

    const start = new Date(createdAt).getTime();
    const end = new Date(deadline).getTime();
    const now = Date.now();

    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      return { tone: 'neutral', label: 'No Deadline', detail: 'Target dates unavailable' };
    }

    const daysLeft = Math.ceil((end - now) / 86_400_000);
    if (now > end) {
      return {
        tone: progress >= 100 ? 'good' : 'bad',
        label: progress >= 100 ? 'Delivered' : 'Past Target Date',
        detail: progress >= 100 ? 'Finished successfully' : `${Math.round(progress)}% done, target date passed`,
      };
    }

    const elapsedPct = ((now - start) / (end - start)) * 100;
    const gap = progress - elapsedPct;

    if (gap >= -10) {
      return {
        tone: 'good',
        label: 'On Track',
        detail: `${Math.round(progress)}% complete · ${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`,
      };
    }
    return {
      tone: 'warn',
      label: 'Pace Slipping',
      detail: `${Math.round(progress)}% done, ~${Math.round(elapsedPct)}% of timeframe elapsed`,
    };
  }, [deadline, createdAt, progress, overdueCount]);

  // ── Workload balance ──────────────────────────────────────────────────────
  const balance = useMemo((): { tone: Tone; label: string; detail: string } => {
    const active = contribution.contributors.filter((c) => c.open > 0);
    const { totalOpen } = contribution;

    if (totalOpen === 0) {
      return { tone: 'neutral', label: 'No Open Work', detail: 'All active items delivered' };
    }
    if (active.length <= 1) {
      return {
        tone: active.length === 1 && totalOpen > 2 ? 'warn' : 'neutral',
        label: 'Single Assignee',
        detail: `All ${totalOpen} open task${totalOpen === 1 ? '' : 's'} assigned to one member`,
      };
    }

    const loads = active.map((c) => c.open);
    const max = Math.max(...loads);
    const even = totalOpen / active.length;
    const ratio = max / even;
    const heaviest = active.find((c) => c.open === max)!;

    if (ratio <= 1.3) {
      return {
        tone: 'good',
        label: 'Balanced Load',
        detail: `${totalOpen} open task${totalOpen === 1 ? '' : 's'} evenly distributed`,
      };
    }
    if (ratio <= 1.8) {
      return {
        tone: 'warn',
        label: 'Slight Disparity',
        detail: `${heaviest.name} carrying ${heaviest.open} of ${totalOpen} open tasks`,
      };
    }
    return {
      tone: 'bad',
      label: 'Imbalanced Workload',
      detail: `${heaviest.name} holds ${heaviest.open} of ${totalOpen} open tasks`,
    };
  }, [contribution]);

  const toneStyles: Record<Tone, { badge: string; border: string; bg: string; text: string }> = {
    good: {
      badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
      border: 'border-emerald-500/20',
      bg: 'bg-emerald-500/5',
      text: 'text-emerald-500',
    },
    warn: {
      badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
      border: 'border-amber-500/20',
      bg: 'bg-amber-500/5',
      text: 'text-amber-500',
    },
    bad: {
      badge: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
      border: 'border-red-500/20',
      bg: 'bg-red-500/5',
      text: 'text-red-500',
    },
    neutral: {
      badge: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
      border: 'border-slate-500/20',
      bg: 'bg-slate-500/5',
      text: 'text-slate-400',
    },
  };

  return (
    <div className="p-3.5 sm:p-5 rounded-[16px] sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] relative overflow-hidden">
      {/* Title Header */}
      <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-[var(--border-subtle)] mb-3 sm:mb-4">
        <div className="flex items-center gap-2">
          <div className="p-1.5 sm:p-2 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
            <Activity size={15} />
          </div>
          <div>
            <h3 className="text-[13px] sm:text-[14px] font-semibold text-[var(--text-primary)]">
              Project Health Diagnosis
            </h3>
            <p className="text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
              Schedule momentum & capacity analytics
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
        {/* Schedule Metric Card */}
        <div className={`p-3 sm:p-3.5 rounded-xl border ${toneStyles[schedule.tone].border} ${toneStyles[schedule.tone].bg} transition-all duration-200`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <CalendarClock size={15} className={toneStyles[schedule.tone].text} />
              <span className="text-[12px] font-medium text-[var(--text-primary)]">
                Schedule Pace
              </span>
            </div>
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${toneStyles[schedule.tone].badge}`}>
              {schedule.label}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {schedule.detail}
          </p>
        </div>

        {/* Workload Metric Card */}
        <div className={`p-3.5 rounded-xl border ${toneStyles[balance.tone].border} ${toneStyles[balance.tone].bg} transition-all duration-200`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Scale size={15} className={toneStyles[balance.tone].text} />
              <span className="text-[12px] font-medium text-[var(--text-primary)]">
                Workload Balance
              </span>
            </div>
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${toneStyles[balance.tone].badge}`}>
              {balance.label}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {balance.detail}
          </p>
        </div>
      </div>
    </div>
  );
}
