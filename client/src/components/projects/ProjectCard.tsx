import { motion } from 'framer-motion';
import { Calendar, Crown, CheckCircle2, ChevronRight, Layers, Clock } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { GBadge } from '../ui/GBadge';

export interface ProjectCardData {
  id: string;
  title: string;
  description?: string | null;
  status: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  progress: number;
  deadline?: string | null;
  leader?: {
    id: string;
    name: string;
    avatarUrl?: string | null;
  } | null;
  members?: Array<{
    id: string;
    name: string;
    avatarUrl?: string | null;
  }>;
  phases?: Array<{
    id: string;
    title: string;
  }>;
  taskCounts?: {
    total: number;
    done: number;
    overdue?: number;
  };
}

interface ProjectCardProps {
  project: ProjectCardData;
  onClick?: () => void;
  index?: number;
  roleBadgeText?: string;
}

export function ProjectCard({ project, onClick, index = 0, roleBadgeText }: ProjectCardProps) {
  const roundedProgress = Math.min(100, Math.max(0, Math.round(project.progress || 0)));

  const isOverdue = project.deadline && new Date(project.deadline) < new Date() && project.status === 'ACTIVE';
  
  const formattedDeadline = project.deadline
    ? new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : null;

  const displayMembers = (project.members || []).slice(0, 4);
  const extraMembersCount = (project.members || []).length - displayMembers.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -3 }}
      onClick={onClick}
      className="group relative cursor-pointer"
    >
      {/* Outer Shell (Double-Bezel Architecture) */}
      <div className="p-0.5 sm:p-1 rounded-[16px] sm:rounded-[20px] bg-gradient-to-b from-[var(--border-bright)]/40 to-[var(--border)]/20 dark:from-white/10 dark:to-white/5 border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] transition-all duration-300">
        
        {/* Inner Core Surface */}
        <div className="p-3.5 sm:p-5 rounded-[14px] sm:rounded-[16px] bg-[var(--bg-surface)] flex flex-col justify-between min-h-[170px] sm:min-h-[220px] relative overflow-hidden">

          {/* Top Row: Title, Role/Status Badges */}
          <div>
            <div className="flex items-start justify-between gap-2.5 mb-1.5 sm:mb-2">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 mb-1">
                  {roleBadgeText && (
                    <span className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      {roleBadgeText}
                    </span>
                  )}
                  {project.phases && project.phases.length > 0 && (
                    <span className="text-[10px] text-[var(--text-tertiary)] flex items-center gap-1">
                      <Layers size={11} /> {project.phases.length} phase{project.phases.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                <h3 className="font-semibold text-sm sm:text-[15px] text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors duration-200 line-clamp-1">
                  {project.title}
                </h3>
              </div>

              <GBadge
                variant={
                  project.status === 'ACTIVE'
                    ? 'success'
                    : project.status === 'COMPLETED'
                    ? 'accent'
                    : 'muted'
                }
              >
                {project.status === 'ACTIVE' ? 'Active' : project.status === 'COMPLETED' ? 'Completed' : 'Archived'}
              </GBadge>
            </div>

            {project.description && (
              <p className="text-[11px] sm:text-[12px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed mb-2.5 sm:mb-4">
                {project.description}
              </p>
            )}
          </div>

          {/* Middle Row: Progress Meter & Health */}
          <div className="my-2 sm:my-3">
            <div className="flex items-center justify-between text-[11px] font-medium mb-1 sm:mb-1.5">
              <span className="text-[var(--text-secondary)] flex items-center gap-1.5 text-[10px] sm:text-[11px]">
                Progress
                {roundedProgress === 100 && (
                  <CheckCircle2 size={12} className="text-emerald-500" />
                )}
              </span>
              <span className="font-mono text-xs sm:text-[13px] text-[var(--text-primary)] font-semibold">
                {roundedProgress}%
              </span>
            </div>

            {/* Glowing Dual Progress Track */}
            <div className="h-1.5 sm:h-2 w-full bg-[var(--bg-surface-2)] rounded-full overflow-hidden p-0.5 border border-[var(--border-subtle)] relative">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  roundedProgress === 100
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_8px_rgba(16,185,129,0.4)]'
                    : roundedProgress < 25
                    ? 'bg-gradient-to-r from-blue-500 to-sky-400 shadow-[0_0_8px_rgba(59,130,246,0.3)]'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.4)]'
                }`}
                style={{ width: `${roundedProgress}%` }}
              />
            </div>
          </div>

          {/* Bottom Footer: Leader, Members Stack, Deadline & Trailing Arrow */}
          <div className="pt-2.5 sm:pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2.5">
            {/* Leader & Member Stack */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {project.leader && (
                <div className="relative" title={`Leader: ${project.leader.name}`}>
                  <GAvatar size="xs" name={project.leader.name} src={project.leader.avatarUrl} />
                  <div className="absolute -bottom-1 -right-1 bg-amber-500 text-white rounded-full p-0.5 shadow-sm border border-[var(--bg-surface)]">
                    <Crown size={8} />
                  </div>
                </div>
              )}

              {/* Members Avatar Overlap Stack */}
              {displayMembers.length > 0 && (
                <div className="flex items-center -space-x-1.5">
                  {displayMembers.map((m) => (
                    <div key={m.id} title={m.name} className="ring-2 ring-[var(--bg-surface)] rounded-full">
                      <GAvatar size="xs" name={m.name} src={m.avatarUrl} />
                    </div>
                  ))}
                  {extraMembersCount > 0 && (
                    <div className="w-5 h-5 rounded-full bg-[var(--bg-surface-2)] text-[10px] font-semibold text-[var(--text-secondary)] flex items-center justify-center ring-2 ring-[var(--bg-surface)]">
                      +{extraMembersCount}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Deadline & Arrow */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {formattedDeadline && (
                <span
                  className={`text-[10px] sm:text-[11px] font-medium flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border ${
                    isOverdue
                      ? 'text-red-500 bg-red-500/10 border-red-500/20'
                      : 'text-[var(--text-secondary)] bg-[var(--bg-surface-2)] border-[var(--border-subtle)]'
                  }`}
                >
                  {isOverdue ? <Clock size={11} className="animate-pulse" /> : <Calendar size={11} />}
                  {formattedDeadline}
                </span>
              )}

              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-secondary)] group-hover:bg-[var(--accent)] group-hover:text-white flex items-center justify-center transition-all duration-200 shadow-sm shrink-0">
                <ChevronRight size={13} className="group-hover:translate-x-0.5 transition-transform duration-200" />
              </div>
            </div>

          </div>

        </div>
      </div>
    </motion.div>
  );
}
