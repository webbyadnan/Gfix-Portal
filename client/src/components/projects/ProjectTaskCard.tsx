import { projectTaskPreview } from '../../lib/projectTaskDescription';
import { motion } from 'framer-motion';
import { Calendar, AlertCircle, Layers } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { isTaskOverdue } from '../../lib/overdue';

export interface ProjectTaskData {
  id: string;
  title: string;
  description?: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: string;
  dueDate?: string | null;
  phaseId?: string | null;
  assignee: {
    id: string;
    name: string;
    avatarUrl?: string | null;
  };
}

interface ProjectTaskCardProps {
  task: ProjectTaskData;
  onClick: (task: ProjectTaskData) => void;
  onEdit?: () => void;
  index?: number;
}

export function ProjectTaskCard({ task, onClick, onEdit, index = 0 }: ProjectTaskCardProps) {
  // Pass an active status deliberately so Pending Approval is also flagged once
  // its deadline passes; completed and cancelled work remains excluded.
  const overdue = !!task.dueDate && !['DONE', 'CANCELLED'].includes(task.status) && isTaskOverdue(task.dueDate, 'TODO');
  const getPriorityColor = (p: string) => {
    switch (p) {
      case 'HIGH':
        return 'text-red-500 bg-red-500/10 border-red-500/20';
      case 'MEDIUM':
        return 'text-amber-500 bg-amber-500/10 border-amber-500/20';
      default:
        return 'text-blue-500 bg-blue-500/10 border-blue-500/20';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.03, ease: 'easeOut' }}
      whileHover={{ y: -2 }}
      onClick={() => onClick(task)}
      className="p-3.5 bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-bright)] rounded-xl shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] cursor-pointer transition-all duration-200 flex flex-col gap-2.5 group relative overflow-hidden"
    >
      <div className="flex items-start justify-between gap-1.5">
        <h4 className={`text-xs font-semibold line-clamp-2 leading-snug transition-colors ${
          task.status === 'CANCELLED'
            ? 'line-through text-[var(--text-tertiary)]'
            : 'text-[var(--text-primary)] group-hover:text-[var(--accent)]'
        }`}>
          {task.title}
        </h4>
        {onEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="shrink-0 text-[9px] text-[var(--text-tertiary)] hover:text-[var(--accent)] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-[var(--border-subtle)] hover:border-[var(--accent)] transition-colors"
          >
            Edit
          </button>
        )}
      </div>

      {task.description && (
        <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
          {projectTaskPreview(task.description)}
        </p>
      )}

      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 mt-0.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border ${getPriorityColor(
              task.priority
            )}`}
          >
            {task.priority}
          </span>
          {task.dueDate && (
            <span className="text-[10px] text-[var(--text-tertiary)] font-mono flex items-center gap-1">
              <Calendar size={10} />
              {new Date(task.dueDate).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            </span>
          )}
          {overdue && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase border text-rose-500 bg-rose-500/10 border-rose-500/30 flex items-center gap-1">
              <AlertCircle size={9} /> Overdue
            </span>
          )}
          {task.status === 'PENDING_APPROVAL' && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase border text-violet-500 bg-violet-500/10 border-violet-500/20 flex items-center gap-1">
              <AlertCircle size={9} /> Review
            </span>
          )}
          {task.status === 'CANCELLED' && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase border text-rose-500 bg-rose-500/10 border-rose-500/20 flex items-center gap-1">
              Cancelled
            </span>
          )}
          {task.phaseId && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase border text-indigo-500 bg-indigo-500/10 border-indigo-500/20 flex items-center gap-0.5">
              <Layers size={9} /> Phase
            </span>
          )}
        </div>

        <div title={`Assignee: ${task.assignee.name}`}>
          <GAvatar size="xs" name={task.assignee.name} src={task.assignee.avatarUrl} />
        </div>
      </div>
    </motion.div>
  );
}
