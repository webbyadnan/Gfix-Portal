import { useMemo } from 'react';
import { CalendarClock, Scale, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ProjectContribution } from '../../api/ceoProjects';

interface TeamStatusProps {
  deadline: string | null;
  createdAt: string;
  progress: number;
  overdueCount: number;
  contribution: ProjectContribution;
}

type Tone = 'good' | 'warn' | 'bad' | 'neutral';

/**
 * Two questions a leader has about a project, answered from data already on
 * the page: are we going to make it, and is the load fairly spread.
 */
export function TeamStatus({
  deadline, createdAt, progress, overdueCount, contribution,
}: TeamStatusProps) {

  // ── Schedule ──────────────────────────────────────────────────────────────
  // Compares work completed against time consumed. A project 30% done with 80%
  // of its window gone is behind regardless of how much is left in absolute
  // terms — which is the thing a leader can still act on.
  const schedule = useMemo((): { tone: Tone; label: string; detail: string } => {
    if (overdueCount > 0) {
      return {
        tone: 'bad',
        label: 'Behind',
        detail: `${overdueCount} task${overdueCount === 1 ? '' : 's'} past due`,
      };
    }
    if (!deadline) {
      return { tone: 'neutral', label: 'No deadline', detail: 'Progress can’t be judged against a date' };
    }

    const start = new Date(createdAt).getTime();
    const end = new Date(deadline).getTime();
    const now = Date.now();

    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      return { tone: 'neutral', label: 'No deadline', detail: 'Dates unavailable' };
    }

    const daysLeft = Math.ceil((end - now) / 86_400_000);
    if (now > end) {
      return {
        tone: progress >= 100 ? 'good' : 'bad',
        label: progress >= 100 ? 'Delivered' : 'Past deadline',
        detail: progress >= 100 ? 'Finished' : `${Math.round(progress)}% done, deadline passed`,
      };
    }

    const elapsedPct = ((now - start) / (end - start)) * 100;
    // 10 points of slack: projects rarely progress linearly, and flagging every
    // small dip trains people to ignore the indicator.
    const gap = progress - elapsedPct;

    if (gap >= -10) {
      return {
        tone: 'good',
        label: 'On track',
        detail: `${Math.round(progress)}% done · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`,
      };
    }
    return {
      tone: 'warn',
      label: 'Slipping',
      detail: `${Math.round(progress)}% done, ~${Math.round(elapsedPct)}% of the time used`,
    };
  }, [deadline, createdAt, progress, overdueCount]);

  // ── Workload balance ──────────────────────────────────────────────────────
  // Measured on OPEN tasks, not completed ones: the question is who is carrying
  // what right now, which is the only part a leader can still rebalance.
  const balance = useMemo((): { tone: Tone; label: string; detail: string } => {
    const active = contribution.contributors.filter((c) => c.open > 0);
    const { totalOpen } = contribution;

    if (totalOpen === 0) {
      return { tone: 'neutral', label: 'No open work', detail: 'Nothing left to balance' };
    }
    if (active.length <= 1) {
      return {
        tone: active.length === 1 && totalOpen > 2 ? 'warn' : 'neutral',
        label: 'Single owner',
        detail: `All ${totalOpen} open task${totalOpen === 1 ? '' : 's'} on one person`,
      };
    }

    const loads = active.map((c) => c.open);
    const max = Math.max(...loads);
    const even = totalOpen / active.length;
    // Ratio of the heaviest load to an even split. 1.0 is perfectly level;
    // an absolute count would call a 3-vs-1 split the same as 30-vs-10.
    const ratio = max / even;
    const heaviest = active.find((c) => c.open === max)!;

    if (ratio <= 1.5) {
      return {
        tone: 'good',
        label: 'Balanced',
        detail: `${totalOpen} open across ${active.length} people`,
      };
    }
    if (ratio <= 2.2) {
      return {
        tone: 'warn',
        label: 'Uneven',
        detail: `${heaviest.name.split(' ')[0]} holds ${max} of ${totalOpen}`,
      };
    }
    return {
      tone: 'bad',
      label: 'Overloaded',
      detail: `${heaviest.name.split(' ')[0]} holds ${max} of ${totalOpen} open tasks`,
    };
  }, [contribution]);

  const cards = [
    { key: 'schedule', icon: schedule.tone === 'good' ? CheckCircle2 : schedule.tone === 'neutral' ? CalendarClock : AlertTriangle, ...schedule },
    { key: 'balance',  icon: Scale, ...balance },
  ];

  return (
    <div className="tstat">
      {cards.map(({ key, icon: Icon, tone, label, detail }) => (
        <div key={key} className={`tstat__card tstat__card--${tone}`}>
          <span className="tstat__icon"><Icon size={15} /></span>
          <div className="tstat__body">
            <span className="tstat__label">{label}</span>
            <span className="tstat__detail">{detail}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
