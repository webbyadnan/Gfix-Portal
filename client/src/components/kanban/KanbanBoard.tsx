import React from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import type { DropResult } from '@hello-pangea/dnd';
import { useNavigate } from 'react-router-dom';
import type { Task } from '../../types';
import { isTaskOverdue } from '../../lib/overdue';
import { Clock } from 'lucide-react';
import { motion } from 'framer-motion';
import { RoleBadge } from '../ui/RoleBadge';

interface KanbanBoardProps {
  tasks: Task[];
  onTaskMove: (taskId: string, newStatus: Task['status']) => void;
  isLoading: boolean;
  basePath?: string;
}

const COLUMNS = [
  { id: 'TODO', title: 'To Do', color: 'var(--text-secondary)' },
  { id: 'IN_PROGRESS', title: 'In Progress', color: 'var(--accent)' },
  { id: 'DONE', title: 'Done', color: 'var(--success)' },
  { id: 'OVERDUE', title: 'Overdue', color: 'var(--danger)' },
];

export function PriorityBadge({ priority }: { priority?: 'LOW' | 'MEDIUM' | 'HIGH' | number | null }) {
  if (!priority) return null;
  let p = priority;
  if (p === 1) p = 'LOW';
  if (p === 2) p = 'MEDIUM';
  if (p === 3) p = 'HIGH';

  if (p === 'HIGH') {
    return <span style={{ background: 'rgba(255,92,92,0.15)', color: 'var(--danger)' }} className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide">HIGH</span>;
  }
  if (p === 'MEDIUM') {
    return <span style={{ background: 'rgba(255,138,61,0.15)', color: 'var(--accent)' }} className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide">MED</span>;
  }
  if (p === 'LOW') {
    return <span style={{ background: 'rgba(79,209,197,0.15)', color: 'var(--success)' }} className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide">LOW</span>;
  }
  return null;
}

export function AssigneeAvatar({ assignee }: { assignee?: { name: string; avatarUrl?: string | null } | null }) {
  if (!assignee) return <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-medium text-slate-600 dark:text-slate-400 shrink-0">?</div>;
  
  if (assignee.avatarUrl) {
    return <img src={assignee.avatarUrl} alt={assignee.name} className="w-6 h-6 rounded-full object-cover shrink-0 border border-border/50" />;
  }
  
  const initials = assignee.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  return (
    <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-medium text-slate-600 dark:text-slate-400 shrink-0 border border-border/50">
      {initials}
    </div>
  );
}

export function KanbanBoard({ tasks, onTaskMove, isLoading, basePath = '/team/tasks' }: KanbanBoardProps) {
  const navigate = useNavigate();

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const sourceStatus = result.source.droppableId as Task['status'];
    const destinationStatus = result.destination.droppableId as Task['status'];
    if (sourceStatus === destinationStatus) return;
    onTaskMove(result.draggableId, destinationStatus);
  };

  if (isLoading) {
    return <div className="p-8 text-center text-muted-foreground">Loading board...</div>;
  }

  const tasksByStatus = COLUMNS.reduce((acc, col) => {
    acc[col.id] = tasks
      .filter((t) => t.status === col.id)
      .sort((a, b) => {
        const timeA = new Date((a as any).updatedAt || (a as any).createdAt || 0).getTime();
        const timeB = new Date((b as any).updatedAt || (b as any).createdAt || 0).getTime();
        return timeB - timeA;
      });
    return acc;
  }, {} as Record<string, Task[]>);

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="flex gap-4 overflow-x-auto pb-4 h-full">
        {COLUMNS.map((column) => {
          const columnTasks = tasksByStatus[column.id] || [];
          
          return (
            <div 
              key={column.id} 
              className="flex flex-col flex-1 min-w-[280px] max-w-[350px] bg-secondary/30 dark:bg-slate-900/40 rounded-xl border border-border"
              style={{
                borderLeft: `3px solid ${column.color}`,
                backgroundImage: `linear-gradient(to bottom, ${column.color}0A, transparent 150px)`
              }}
            >
              <div className="flex justify-between items-center p-3 mb-1">
                <h3 className="font-semibold text-slate-700 dark:text-slate-300">{column.title}</h3>
                <span 
                  className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                  style={{
                    backgroundColor: `${column.color}26`,
                    color: column.color
                  }}
                >
                  {columnTasks.length}
                </span>
              </div>
              
              <Droppable droppableId={column.id}>
                {(provided) => (
                  <div 
                    className="flex-1 overflow-y-auto space-y-3 px-3 pb-3 min-h-[150px]"
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                  >
                    {columnTasks.length === 0 && (
                      <div className="h-[60px] rounded-lg flex items-center justify-center mt-2" style={{ border: '1.5px dashed var(--border)' }}>
                        <span className="text-xs text-muted-foreground font-medium">No tasks here</span>
                      </div>
                    )}
                    
                    {columnTasks.map((task, index) => (
                      <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={task.status === 'DONE'}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            style={{
                              ...provided.draggableProps.style,
                              opacity: snapshot.isDragging ? 0.8 : 1
                            }}
                            onClick={() => navigate(`${basePath}/${task.id}`)}
                          >
                            <motion.div 
                              whileHover={{ y: -2 }}
                              className="bg-card cursor-pointer transition-colors"
                              style={{
                                borderRadius: '10px',
                                border: '1px solid var(--border)',
                              }}
                            >
                              <div 
                                className="p-3 rounded-[9px] hover:shadow-[0_4px_20px_rgba(0,0,0,0.25)] transition-all duration-200"
                                onMouseEnter={(e) => e.currentTarget.parentElement!.style.borderColor = column.color}
                                onMouseLeave={(e) => e.currentTarget.parentElement!.style.borderColor = 'var(--border)'}
                              >
                                <div className="flex justify-between items-start gap-2 mb-1.5">
                                  <h4 className="font-semibold text-foreground text-sm line-clamp-2 leading-tight">{task.title}</h4>
                                  <div className="shrink-0 pt-0.5">
                                    <PriorityBadge priority={task.priority} />
                                  </div>
                                </div>
                                
                                {task.description && (
                                  <p className="text-muted-foreground text-[13px] line-clamp-1 mb-3">
                                    {task.description}
                                  </p>
                                )}
                                {!task.description && <div className="mb-3" />}
                                
                                <div className="flex items-center justify-between mt-auto pt-1">
                                  <div className="flex items-center gap-1.5 overflow-hidden pr-2">
                                    <AssigneeAvatar assignee={(task as any).assignee} />
                                    <span className="text-muted-foreground text-[12px] truncate">
                                      {(task as any).assignee?.name || 'Unassigned'}
                                    </span>
                                    {(task as any).assignee && <RoleBadge user={(task as any).assignee} className="shrink-0" />}
                                  </div>
                                  
                                  <div className="flex items-center gap-2 shrink-0">
                                    {task.dueDate && (
                                      <div className={`flex items-center gap-1 text-[12px] ${isTaskOverdue(task.dueDate, task.status) ? 'text-[var(--danger)] font-medium' : 'text-muted-foreground'}`}>
                                        <Clock className="w-3 h-3" />
                                        <span>{new Date(task.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                                      </div>
                                    )}
                                    {task.points > 0 && (
                                      <span className="bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-500 px-1.5 py-0.5 rounded text-[11px] font-bold tracking-wide">
                                        +{task.points}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </div>
          );
        })}
      </div>
    </DragDropContext>
  );
}
