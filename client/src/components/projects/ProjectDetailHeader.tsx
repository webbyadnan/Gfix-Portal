import React, { useState } from 'react';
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
  const [descExpanded, setDescExpanded] = useState(false);
  const roundedProgress = Math.min(100, Math.max(0, Math.round(progress || 0)));
  const totalTasks = tasks.length;
  const doneTasksCount = tasks.filter((t) => t.status === 'DONE').length;

  const formattedDeadline = deadline
    ? new Date(deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Flexible';

  const formattedCreatedAt = new Date(createdAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const isLongDescription = (description?.length || 0) > 140;

  return (
    <div className="p-0.5 sm:p-1 rounded-[16px] sm:rounded-[22px] bg-gradient-to-b from-[var(--border-bright)]/40 to-[var(--border)]/20 dark:from-white/10 dark:to-white/5 border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] sm:shadow-[var(--shadow-md)] relative overflow-hidden">
      {/* Inner Core */}
      <div className="p-3.5 sm:p-5 md:p-6 rounded-[14px] sm:rounded-[18px] bg-[var(--bg-surface)] flex flex-col gap-3 sm:gap-4 md:gap-5 relative overflow-hidden">
        
        {/* Subtle Background Radial Glow */}
        <div className="absolute top-0 right-0 w-64 h-64 sm:w-80 sm:h-80 bg-gradient-to-bl from-blue-500/10 via-indigo-500/5 to-transparent rounded-bl-full pointer-events-none" />

        {/* Top Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-3 relative z-10">
          <div className="flex flex-col gap-1.5 sm:gap-2 flex-1 min-w-0 max-w-2xl">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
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

            <h1 className="text-lg sm:text-2xl md:text-3xl font-bold text-[var(--text-primary)] tracking-tight leading-snug">
              {title}
            </h1>

            {description ? (
              <div className="text-[12px] sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                <p className={!descExpanded && isLongDescription ? 'line-clamp-2 sm:line-clamp-none' : ''}>
                  {description}
                </p>
                {isLongDescription && (
                  <button
                    type="button"
                    onClick={() => setDescExpanded(!descExpanded)}
                    className="sm:hidden text-[11px] font-semibold text-blue-500 hover:text-blue-600 dark:text-blue-400 mt-0.5"
                  >
                    {descExpanded ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[11px] sm:text-xs italic text-[var(--text-tertiary)]">
                No description provided for this project.
              </p>
            )}
          </div>

          {/* Action Toolbar Slot */}
          {actions && <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap shrink-0 max-w-full">{actions}</div>}
        </div>

        {/* Dual Progress Meter Bar */}
        <div className="flex flex-col gap-1.5 sm:gap-2 pt-3 sm:pt-4 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[var(--text-secondary)] flex items-center gap-1.5 text-[11px] sm:text-xs">
              Overall Progress
              {totalTasks > 0 && (
                <span className="text-[10px] font-mono text-[var(--text-tertiary)] font-normal">
                  ({doneTasksCount}/{totalTasks} tasks)
                </span>
              )}
              {roundedProgress === 100 && (
                <CheckCircle2 size={13} className="text-emerald-500" />
              )}
            </span>
            <span className="font-mono text-xs sm:text-sm text-[var(--text-primary)] font-bold">
              {roundedProgress}%
            </span>
          </div>

          <div className="h-2 sm:h-2.5 w-full bg-[var(--bg-surface-2)] rounded-full overflow-hidden p-0.5 border border-[var(--border-subtle)] relative">
            <div
              className={`h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                roundedProgress === 100
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                  : roundedProgress < 30
                  ? 'bg-gradient-to-r from-blue-500 to-sky-400 shadow-[0_0_10px_rgba(59,130,246,0.3)]'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.4)]'
              }`}
              style={{ width: `${roundedProgress}%` }}
            />
          </div>
        </div>

        {/* Phases Milestone Breakdown */}
        {phases.length > 0 && (
          <div className="flex flex-col gap-2 sm:gap-3 pt-3 sm:pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] sm:text-[11px] font-bold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
                <Layers size={13} className="text-indigo-500" />
                Project Phases ({phases.length})
              </h3>
              <span className="text-[10px] text-[var(--text-tertiary)] font-mono sm:hidden">
                Swipe to view →
              </span>
            </div>

            {/* Responsive grid / mobile-scroll container */}
            <div className="flex sm:grid overflow-x-auto sm:overflow-visible gap-2 sm:gap-3 pb-1 -mx-0.5 px-0.5 sm:mx-0 sm:px-0 sm:grid-cols-2 lg:grid-cols-3 snap-x snap-mandatory [-webkit-overflow-scrolling:touch]">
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
                    className="w-[200px] sm:w-auto shrink-0 snap-start p-2.5 sm:p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] flex flex-col justify-between gap-1.5 sm:gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-[var(--text-primary)] truncate text-[11px] sm:text-xs">
                          {idx + 1}. {phase.title}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[var(--text-secondary)] shrink-0 ml-1">
                          {phaseProgress}%
                        </span>
                      </div>

                      <div className="h-1.5 w-full bg-[var(--bg-surface-3)] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full transition-all duration-300"
                          style={{ width: `${phaseProgress}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[9px] sm:text-[10px] text-[var(--text-tertiary)] font-mono mt-0.5">
                      <span>
                        {doneTasks.length}/{phaseTasks.length} tasks
                      </span>
                      {phase.startDate && phase.endDate && (
                        <span className="truncate ml-1">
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[10px] sm:text-[11px] text-[var(--text-tertiary)] font-mono">
          <div className="flex items-center gap-1.5">
            <Calendar size={12} className="text-blue-500" />
            <span>Deadline: {formattedDeadline}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock size={12} className="text-indigo-500" />
            <span>Created: {formattedCreatedAt}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
