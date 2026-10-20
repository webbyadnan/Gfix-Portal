import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, ChevronRight, Clock, Crown, AlertCircle, FolderOpen } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { isProjectOverdue } from '../../lib/overdue';
import type { ProjectCardData } from './ProjectCard';

const STATUS_CHIP: Record<string, string> = {
  ACTIVE: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  COMPLETED: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  ARCHIVED: 'text-slate-400 bg-slate-500/10 border-slate-500/30',
  OVERDUE: 'text-red-400 bg-red-500/10 border-red-500/30',
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.04 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const } },
};

interface ProjectListProps {
  projects: ProjectCardData[];
  /** Route prefix the row navigates to, e.g. "/team/projects". */
  basePath: string;
}

export function ProjectList({ projects, basePath }: ProjectListProps) {
  const navigate = useNavigate();

  if (projects.length === 0) {
    return (
      <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)]">
        <FolderOpen size={28} className="text-[var(--text-tertiary)] mb-3" />
        <p className="text-sm font-semibold text-[var(--text-secondary)]">No projects to show</p>
      </div>
    );
  }

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="visible" className="flex flex-col gap-2">
      {/* Column headers — widths must match every data row below */}
      <div className="flex items-center px-4 py-2 text-[11px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">
        <div className="flex-1 pl-1">Project</div>
        <div className="w-28 hidden md:block">Status</div>
        <div className="w-36 hidden md:block">Progress</div>
        <div className="w-32 hidden sm:block">Deadline</div>
        <div className="w-28 hidden lg:block">Team</div>
        <div className="w-6" />
      </div>

      {projects.map((project) => {
        const overdue = isProjectOverdue(project);
        const roundedProgress = Math.min(100, Math.max(0, Math.round(project.progress || 0)));
        const members = project.members || [];
        const displayMembers = members.slice(0, 4);
        const extraMembers = members.length - displayMembers.length;

        const formattedDeadline = project.deadline
          ? new Date(project.deadline).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })
          : null;

        return (
          <motion.div
            key={project.id}
            variants={itemVariants}
            onClick={() => navigate(`${basePath}/${project.id}`)}
            className={`group relative flex items-center p-4 rounded-xl border transition-all cursor-pointer ${
              overdue
                ? 'bg-red-500/5 border-red-500/20 hover:border-red-500/40'
                : 'bg-[var(--bg-surface)] border-[var(--border)] hover:border-[var(--accent)] hover:shadow-md'
            }`}
          >
            {/* Project details */}
            <div className="flex-1 flex items-start gap-3 pl-1 min-w-0">
              <div
                className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center border ${
                  overdue
                    ? 'bg-red-500/10 border-red-500/30 text-red-400'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] text-[var(--text-tertiary)]'
                }`}
              >
                {overdue ? <AlertCircle size={16} /> : <FolderOpen size={16} />}
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-[13px] font-bold line-clamp-1 ${
                    overdue ? 'text-red-400' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {project.title}
                </p>
                {project.leader && (
                  <p className="text-[11px] text-[var(--text-tertiary)] flex items-center gap-1 mt-0.5 truncate">
                    <Crown size={10} className="text-amber-500 shrink-0" />
                    <span className="truncate">{project.leader.name}</span>
                  </p>
                )}

                {/* Mobile block — the columns to the right collapse into this under md */}
                <div className="flex flex-wrap items-center gap-2 mt-1.5 md:hidden">
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border ${
                      STATUS_CHIP[overdue ? 'OVERDUE' : project.status] || STATUS_CHIP.ARCHIVED
                    }`}
                  >
                    {overdue ? 'Overdue' : project.status.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[10px] font-mono font-semibold text-[var(--text-secondary)]">
                    {roundedProgress}%
                  </span>
                  {formattedDeadline && (
                    <span
                      className={`text-[10px] flex items-center gap-1 ${
                        overdue ? 'text-red-400' : 'text-[var(--text-tertiary)]'
                      }`}
                    >
                      {overdue ? <Clock size={10} /> : <Calendar size={10} />}
                      {formattedDeadline}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Status */}
            <div className="w-28 hidden md:block shrink-0">
              <span
                className={`text-[10px] font-mono px-2 py-1 rounded-md font-bold uppercase tracking-wider border ${
                  STATUS_CHIP[overdue ? 'OVERDUE' : project.status] || STATUS_CHIP.ARCHIVED
                }`}
              >
                {overdue ? 'Overdue' : project.status.replace(/_/g, ' ')}
              </span>
            </div>

            {/* Progress */}
            <div className="w-36 hidden md:block shrink-0 pr-2">
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-[var(--text-tertiary)] font-medium">Progress</span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {roundedProgress}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-[var(--bg-surface-2)] rounded-full overflow-hidden p-0.5 border border-[var(--border-subtle)]">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    roundedProgress === 100
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                      : roundedProgress < 25
                      ? 'bg-gradient-to-r from-blue-500 to-sky-400'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-500'
                  }`}
                  style={{ width: `${roundedProgress}%` }}
                />
              </div>
            </div>

            {/* Deadline */}
            <div className="w-32 hidden sm:block shrink-0">
              {formattedDeadline ? (
                <span
                  className={`inline-flex items-center gap-1.5 text-[12px] font-mono font-semibold px-2.5 py-1.5 rounded-lg border ${
                    overdue
                      ? 'text-red-400 bg-red-500/10 border-red-500/20'
                      : 'text-[var(--text-tertiary)] bg-[var(--bg-surface-2)] border-[var(--border-subtle)]'
                  }`}
                >
                  {overdue ? <Clock size={13} className="animate-pulse" /> : <Calendar size={13} />}
                  {formattedDeadline}
                </span>
              ) : (
                <span className="text-[12px] text-[var(--text-tertiary)]">—</span>
              )}
            </div>

            {/* Team */}
            <div className="w-28 hidden lg:block shrink-0">
              {members.length > 0 ? (
                <div className="flex items-center -space-x-1.5">
                  {displayMembers.map((m) => (
                    <div key={m.id} title={m.name} className="ring-2 ring-[var(--bg-surface)] rounded-full">
                      <GAvatar size="xs" name={m.name} src={m.avatarUrl} />
                    </div>
                  ))}
                  {extraMembers > 0 && (
                    <div className="w-5 h-5 rounded-full bg-[var(--bg-surface-2)] text-[10px] font-semibold text-[var(--text-secondary)] flex items-center justify-center ring-2 ring-[var(--bg-surface)]">
                      +{extraMembers}
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-[12px] text-[var(--text-tertiary)]">—</span>
              )}
            </div>

            <div className="w-6 shrink-0 flex justify-end">
              <ChevronRight
                size={14}
                className="text-[var(--text-tertiary)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition-all"
              />
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
