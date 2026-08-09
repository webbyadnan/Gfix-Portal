import React from 'react';
import { Calendar, Clock, Layers, CheckCircle2 } from 'lucide-react';
import { GBadge } from '../ui/GBadge';

export interface ProjectPhaseData {
  id: string;
  title: string;
  startDate?: string | null;
  endDate?: string | null;
}

export interface ProjectDetailHeaderProps {
  title: string;
  description?: string | null;
  status: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  progress: number;
  deadline?: string | null;
  createdAt: string;
  phases?: ProjectPhaseData[];
  tasks?: Array<{ phaseId?: string | null; status: string }>;
  actions?: React.ReactNode;
}

export function ProjectDetailHeader({
  title,
  description,
  status,
  progress,
  deadline,
  createdAt,
  phases = [],
  tasks = [],
  actions,
}: ProjectDetailHeaderProps) {
  const roundedProgress = Math.min(100, Math.max(0, Math.round(progress || 0)));

  const formattedDeadline = deadline
    ? new Date(deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Flexible';

  const formattedCreatedAt = new Date(createdAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="p-1 rounded-[22px] bg-gradient-to-b from-[var(--border-bright)]/40 to-[var(--border)]/20 dark:from-white/10 dark:to-white/5 border border-[var(--border-subtle)] shadow-[var(--shadow-md)] relative overflow-hidden">
      {/* Inner Core */}
      <div className="p-6 rounded-[18px] bg-[var(--bg-surface)] flex flex-col gap-6 relative overflow-hidden">
        
        {/* Subtle Background Radial Glow */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-blue-500/10 via-indigo-500/5 to-transparent rounded-bl-full pointer-events-none" />

        {/* Top Header Row */}
        <div className="flex items-start justify-between gap-4 flex-wrap relative z-10">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-bold tracking-widest px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                Project Workspace
              </span>
              <GBadge
                variant={
                  status === 'ACTIVE'
                    ? 'success'
                    : status === 'COMPLETED'
                    ? 'accent'
                    : 'muted'
                }
              >
                {status === 'ACTIVE' ? 'Active' : status === 'COMPLETED' ? 'Completed' : 'Archived'}
              </GBadge>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              {title}
            </h1>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {description ? (
                description
              ) : (
                <span className="italic text-[var(--text-tertiary)]">No description provided for this project.</span>
              )}
            </p>
          </div>

          {/* Action Toolbar Slot */}
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>

        {/* Dual Progress Meter Bar */}
        <div className="flex flex-col gap-2 pt-4 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
              Overall Completion Rate
              {roundedProgress === 100 && (
                <CheckCircle2 size={14} className="text-emerald-500" />
              )}
            </span>
            <span className="font-mono text-sm text-[var(--text-primary)] font-bold">
              {roundedProgress}%
            </span>
          </div>

          <div className="h-3 w-full bg-[var(--bg-surface-2)] rounded-full overflow-hidden p-0.5 border border-[var(--border-subtle)] relative">
            <div
              className={`h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                roundedProgress === 100
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                  : roundedProgress < 30
                  ? 'bg-gradient-to-r from-blue-500 to-sky-400 shadow-[0_0_12px_rgba(59,130,246,0.3)]'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.4)]'
              }`}
              style={{ width: `${roundedProgress}%` }}
            />
          </div>
        </div>

        {/* Phases Milestone Breakdown */}
        {phases.length > 0 && (
          <div className="flex flex-col gap-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
                <Layers size={13} className="text-indigo-500" />
                Project Phases ({phases.length})
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {phases.map((phase, idx) => {
                const phaseTasks = tasks.filter((t) => t.phaseId === phase.id);
                const doneTasks = phaseTasks.filter((t) => t.status === 'DONE');
                const phaseProgress =
                  phaseTasks.length > 0
                    ? Math.round((doneTasks.length / phaseTasks.length) * 100)
                    : 0;

                return (
                  <div
                    key={phase.id}
                    className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {idx + 1}. {phase.title}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-[var(--text-secondary)]">
                        {phaseProgress}%
                      </span>
                    </div>

                    <div className="h-1.5 w-full bg-[var(--bg-surface-3)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full transition-all duration-300"
                        style={{ width: `${phaseProgress}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-[var(--text-tertiary)] font-mono">
                      <span>
                        {doneTasks.length}/{phaseTasks.length} tasks
                      </span>
                      {phase.startDate && phase.endDate && (
                        <span>
                          {new Date(phase.startDate).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          -{' '}
                          {new Date(phase.endDate).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Metadata Tags */}
        <div className="flex items-center gap-6 pt-2 text-[11px] text-[var(--text-tertiary)] font-mono">
          <div className="flex items-center gap-1.5">
            <Calendar size={13} className="text-blue-500" />
            <span>Target Deadline: {formattedDeadline}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock size={13} className="text-indigo-500" />
            <span>Created: {formattedCreatedAt}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
