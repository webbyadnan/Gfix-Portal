import { motion } from 'framer-motion';
import { Calendar, Clock, AlertCircle, Layers, Inbox } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { isTaskOverdue } from '../../lib/overdue';
import { type StatusFilter } from '../../lib/taskStatusFilter';
import type { ProjectTask } from '../../api/ceoProjects';

const STATUS_CHIP: Record<string, string> = {
  TODO: 'text-slate-400 bg-slate-500/10 border-slate-500/30',
  IN_PROGRESS: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  PENDING_APPROVAL: 'text-violet-400 bg-violet-500/10 border-violet-500/30',
  DONE: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  CANCELLED: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
};

const STATUS_LABEL: Record<string, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Pending',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
};

const PRIORITY_CHIP: Record<string, string> = {
  HIGH: 'text-red-400 bg-red-500/10 border-red-500/30',
  MEDIUM: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  LOW: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.03 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 6 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] as const } },
};

const TAB_LABEL: Record<StatusFilter, string> = {
  ALL: 'all',
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  DONE: 'Done',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled',
};

interface ProjectTaskListProps {
  tasks: ProjectTask[];
  onTaskClick: (taskId: string) => void;
  onEdit?: (task: ProjectTask) => void;
  /** Active status tab — used to word the empty state distinctly from a
   *  genuinely empty project, so a filter that matches nothing doesn't read
   *  as "this project has no tasks". */
  activeTab?: StatusFilter;
}

export function ProjectTaskList({ tasks, onTaskClick, onEdit, activeTab }: ProjectTaskListProps) {
  if (tasks.length === 0) {
    const filtered = activeTab !== undefined && activeTab !== 'ALL';
    return (
      <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)]">
        <Inbox size={28} className="text-[var(--text-tertiary)] mb-3" />
        <p className="text-sm font-semibold text-[var(--text-secondary)]">
          {filtered
            ? `No tasks matching "${TAB_LABEL[activeTab]}".`
            : 'No tasks to show'}
        </p>
        {filtered && (
          <p className="text-xs text-[var(--text-tertiary)] mt-1">
            Try another status, or select All to see every task.
          </p>
        )}
      </div>
    );
  }

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="visible" className="flex flex-col gap-2">
      {/* Column headers — widths must match every data row below */}
      <div className="flex items-center px-4 py-2 text-[11px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">
        <div className="flex-1 pl-1">Task</div>
        <div className="w-28 hidden md:block">Status</div>
        <div className="w-24 hidden sm:block">Priority</div>
        <div className="w-32 hidden md:block">Due</div>
        <div className="w-28 hidden lg:block">Assignee</div>
        <div className="w-16" />
      </div>

      {tasks.map((task) => {
        const overdue = isTaskOverdue(task.dueDate, task.status);
        const cancelled = task.status === 'CANCELLED';
        const formattedDue = task.dueDate
          ? new Date(task.dueDate).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })
          : null;

        return (
          <motion.div
            key={task.id}
            variants={itemVariants}
            onClick={() => onTaskClick(task.id)}
            className={`group relative flex items-center p-3.5 rounded-xl border transition-all cursor-pointer ${
              overdue
                ? 'bg-red-500/5 border-red-500/20 hover:border-red-500/40'
                : 'bg-[var(--bg-surface)] border-[var(--border)] hover:border-[var(--accent)] hover:shadow-md'
            }`}
          >
            {/* Overdue accent stripe — mirrors ProjectList */}
            {overdue && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 h-7 w-1 rounded-r-full bg-red-500" />
            )}

            {/* Title + description + mobile meta */}
            <div className="flex-1 min-w-0 pl-1 pr-3">
              <div className="flex items-center gap-2">
                <h4
                  className={`text-[13px] font-semibold truncate leading-snug transition-colors ${
                    cancelled
                      ? 'line-through text-[var(--text-tertiary)]'
                      : overdue
                        ? 'text-red-400'
                        : 'text-[var(--text-primary)] group-hover:text-[var(--accent)]'
                  }`}
                >
                  {task.title}
                </h4>
                {overdue && (
                  <span className="shrink-0 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-red-400 bg-red-500/10 border border-red-500/30 rounded-full px-2 py-0.5">
                    <Clock size={10} className="animate-pulse" /> Overdue
                  </span>
                )}
              </div>

              {task.description && (
                <p className="text-[11px] text-[var(--text-secondary)] truncate leading-relaxed mt-0.5">
                  {task.description}
                </p>
              )}

              {/* Mobile-only meta chips (columns above are hidden below sm/md) */}
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5 md:hidden">
                <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border ${STATUS_CHIP[task.status] || ''}`}>
                  {STATUS_LABEL[task.status] || task.status}
                </span>
                <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border ${PRIORITY_CHIP[task.priority] || ''}`}>
                  {task.priority}
                </span>
                {formattedDue && (
                  <span className="text-[10px] text-[var(--text-tertiary)] font-mono flex items-center gap-1">
                    <Calendar size={10} /> {formattedDue}
                  </span>
                )}
              </div>
            </div>

            {/* Desktop columns — widths aligned with the header row */}
            <div className="w-28 hidden md:block shrink-0">
              <span className={`inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border ${STATUS_CHIP[task.status] || ''}`}>
                {task.status === 'PENDING_APPROVAL' && <AlertCircle size={9} />}
                {STATUS_LABEL[task.status] || task.status}
              </span>
            </div>

            <div className="w-24 hidden sm:block shrink-0">
              <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border ${PRIORITY_CHIP[task.priority] || ''}`}>
                {task.priority}
              </span>
            </div>

            <div className="w-32 hidden md:block shrink-0">
              {formattedDue ? (
                <span className={`text-[11px] font-mono flex items-center gap-1 ${overdue ? 'text-red-400' : 'text-[var(--text-tertiary)]'}`}>
                  <Calendar size={11} /> {formattedDue}
                </span>
              ) : (
                <span className="text-[11px] text-[var(--text-tertiary)]">—</span>
              )}
            </div>

            <div className="w-28 hidden lg:block shrink-0" title={`Assignee: ${task.assignee?.name || ''}`}>
              <div className="flex items-center gap-1.5 min-w-0">
                <GAvatar size="xs" name={task.assignee?.name || ''} src={task.assignee?.avatarUrl} />
                <span className="text-[11px] text-[var(--text-secondary)] truncate">
                  {(task.assignee?.name || '').split(' ')[0]}
                </span>
              </div>
            </div>

            <div className="w-16 shrink-0 flex items-center justify-end gap-1">
              {onEdit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(task);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-[9px] text-[var(--text-tertiary)] hover:text-[var(--accent)] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-[var(--border-subtle)] hover:border-[var(--accent)] transition-all"
                >
                  Edit
                </button>
              )}
              {task.phaseId && (
                <span title="Has phase" className="text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Layers size={12} />
                </span>
              )}
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
