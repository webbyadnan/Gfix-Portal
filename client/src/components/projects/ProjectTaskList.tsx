import { Fragment, useMemo } from 'react';
import { Inbox, Pencil, Trash2 } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { GPriorityBadge, GStatusBadge } from '../ui/GStatusBadge';
import { RoleBadge } from '../ui/RoleBadge';
import { isTaskOverdue } from '../../lib/overdue';
import { formatTaskDue } from '../../lib/taskDates';
import { type StatusFilter } from '../../lib/taskStatusFilter';
import type { ProjectTask } from '../../api/ceoProjects';
import '../../pages/tasks.css';

const GROUP_ORDER: { status: string; label: string }[] = [
  { status: 'TODO',             label: 'To Do' },
  { status: 'IN_PROGRESS',      label: 'In Progress' },
  { status: 'OVERDUE',          label: 'Overdue' },
  { status: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { status: 'DONE',             label: 'Done' },
  { status: 'CANCELLED',        label: 'Cancelled' },
];

const STATUS_DOT: Record<string, string> = {
  TODO: '#94a3b8',
  IN_PROGRESS: '#3b82f6',
  OVERDUE: '#ef4444',
  PENDING_APPROVAL: '#f59e0b',
  DONE: '#10b981',
  CANCELLED: '#64748b',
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
  onDelete?: (task: ProjectTask) => void;
  /** Active status tab — used to word the empty state distinctly from a
   *  genuinely empty project, so a filter that matches nothing doesn't read
   *  as "this project has no tasks". */
  activeTab?: StatusFilter;
}

export function ProjectTaskList({ tasks, onTaskClick, onEdit, onDelete, activeTab }: ProjectTaskListProps) {
  const showActions = Boolean(onEdit || onDelete);

  const groupedTasks = useMemo(() => {
    return GROUP_ORDER
      .map((group) => ({
        ...group,
        tasks: tasks
          .filter((t) => {
            if (activeTab === 'OVERDUE') return group.status === 'OVERDUE';
            if (activeTab === 'ALL' || !activeTab) {
              return (isTaskOverdue(t.dueDate, t.status) ? 'OVERDUE' : t.status) === group.status;
            }
            return t.status === group.status;
          })
          .sort((a, b) => {
            const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
            const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
            return timeB - timeA;
          }),
      }))
      .filter((group) => group.tasks.length > 0);
  }, [tasks, activeTab]);

  if (tasks.length === 0) {
    const filtered = activeTab !== undefined && activeTab !== 'ALL';
    return (
      <div className="tasks-table-wrap">
        <div className="tasks-empty">
          <div className="tasks-empty__icon"><Inbox size={22} /></div>
          <div className="tasks-empty__title">
            {filtered ? `No tasks matching "${TAB_LABEL[activeTab]}".` : 'No tasks to show'}
          </div>
          {filtered && (
            <div className="tasks-empty__sub">
              Try another status, or select All to see every task.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="tasks-table-wrap">
      <table className="tasks-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Priority</th>
            <th>Assignee</th>
            <th>Status</th>
            <th>Due Date</th>
            {showActions && <th style={{ textAlign: 'center' }}>Action</th>}
          </tr>
        </thead>
        <tbody>
          {groupedTasks.map((group) => (
            <Fragment key={group.status}>
              <tr className="task-group-head">
                <td colSpan={showActions ? 6 : 5}>
                  <div className="task-group-head__inner">
                    <span className="task-group-head__dot" style={{ background: STATUS_DOT[group.status] ?? '#94a3b8' }} />
                    <span className="task-group-head__label">{group.label}</span>
                    <span className="task-group-head__count">{group.tasks.length}</span>
                  </div>
                </td>
              </tr>
              {group.tasks.map((task) => {
                const overdue = isTaskOverdue(task.dueDate, task.status);
                const cancelled = task.status === 'CANCELLED';

                return (
                  <tr key={task.id} onClick={() => onTaskClick(task.id)}>
                    <td style={{ maxWidth: 280 }}>
                      <span
                        title={task.title}
                        style={{
                          display: 'block',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          textDecoration: cancelled ? 'line-through' : undefined,
                          color: cancelled ? 'var(--text-tertiary)' : undefined,
                        }}
                      >
                        {task.title}
                      </span>
                    </td>
                    <td>
                      <GPriorityBadge priority={task.priority} />
                    </td>
                    <td>
                      <div className="td-assignee" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <GAvatar size="xs" name={task.assignee?.name} src={task.assignee?.avatarUrl} />
                        <span>{task.assignee?.name ?? 'Unassigned'}</span>
                        {task.assignee && <RoleBadge user={task.assignee} />}
                      </div>
                    </td>
                    <td>
                      <GStatusBadge status={overdue ? 'OVERDUE' : task.status} />
                    </td>
                    <td className={`td-due${overdue ? ' td-due--overdue' : ''}`}>
                      {formatTaskDue(task.dueDate)}
                    </td>
                    {showActions && (
                      <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                          {onEdit && (
                            <button
                              type="button"
                              className="td-edit-btn"
                              title="Edit task"
                              aria-label={`Edit task ${task.title}`}
                              onClick={() => onEdit(task)}
                            >
                              <Pencil size={14} />
                            </button>
                          )}
                          {onDelete && (
                            <button
                              type="button"
                              className="td-delete-btn"
                              title="Delete task"
                              aria-label={`Delete task ${task.title}`}
                              onClick={() => onDelete(task)}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
