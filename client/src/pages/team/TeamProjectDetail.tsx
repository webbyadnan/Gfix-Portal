import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  ArrowLeft, 
  Calendar, 
  ShieldAlert, 
  Crown, 
  Clock,
  Play,
  CheckCircle2,
  AlertCircle,
  Plus,
  X,
} from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAuth } from '../../hooks/useAuth';
import { teamProjectsApi } from '../../api/teamProjects';
import { type Project, type ProjectTask } from '../../api/ceoProjects';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { ProjectDetailSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { GSpinner } from '../../components/ui/GSpinner';
import { motion, AnimatePresence } from 'framer-motion';
import { ProjectTaskDrawer } from '../../components/projects/ProjectTaskDrawer';

export default function TeamProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserId = user?.id || '';
  const currentUserRole = user?.role || 'TEAM';

  const projectId = id || '';

  // Detail Drawer state
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Form Drawer state
  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null); // null = Creating

  // Form states - Task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPriority, setTaskPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskStatus, setTaskStatus] = useState<'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE'>('TODO');
  const [taskPhaseId, setTaskPhaseId] = useState<string>('');
  const [submittingTask, setSubmittingTask] = useState(false);

  const { data: project, isLoading: projectLoading, error: projectError } = useQuery({
    queryKey: ['team', 'project', projectId],
    queryFn: () => teamProjectsApi.getProjectDetail(projectId),
    enabled: !!projectId,
    retry: false,
  });

  const isArchived = project?.status === 'ARCHIVED' || project?.status === 'COMPLETED';
  const isProjectManager = project?.leader?.id === currentUserId;

  const handleOpenDetails = (taskId: string) => {
    navigate(`/team/projects/${projectId}/tasks/${taskId}`);
  };

  const handleOpenCreateTask = () => {
    if (isArchived || !project) return;
    setSelectedTask(null);
    setTaskTitle('');
    setTaskDescription('');
    setTaskPriority('MEDIUM');
    setTaskAssigneeId(project.members[0]?.userId || '');
    setTaskDueDate('');
    setTaskPhaseId('');
    setTaskStatus('TODO');
    setFormDrawerOpen(true);
  };

  const handleOpenEditTask = (task: ProjectTask) => {
    if (!isProjectManager && task.assigneeId !== currentUserId) {
      toast.error('You do not have permission to edit this task.');
      return;
    }
    setSelectedTask(task);
    setTaskTitle(task.title);
    setTaskDescription(task.description || '');
    setTaskPriority(task.priority);
    setTaskAssigneeId(task.assigneeId);
    setTaskDueDate(task.dueDate ? task.dueDate.split('T')[0] : '');
    setTaskPhaseId(task.phaseId || '');
    setTaskStatus(task.status as any);
    setFormDrawerOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isArchived) return;

    if (!taskTitle.trim()) {
      toast.error('Task title is required.');
      return;
    }
    if (!taskAssigneeId) {
      toast.error('Task assignee is required.');
      return;
    }

    try {
      setSubmittingTask(true);
      if (selectedTask === null) {
        await teamProjectsApi.createTask(projectId, {
          title: taskTitle.trim(),
          description: taskDescription.trim() || undefined,
          priority: taskPriority,
          dueDate: taskDueDate || null,
          assigneeId: taskAssigneeId,
          phaseId: taskPhaseId || null,
        });
        toast.success('Task created successfully.');
      } else {
        await teamProjectsApi.updateTask(projectId, selectedTask.id, {
          title: taskTitle.trim(),
          description: taskDescription.trim() || null,
          priority: taskPriority,
          dueDate: taskDueDate || null,
          assigneeId: taskAssigneeId,
          status: taskStatus,
          phaseId: taskPhaseId || null,
        });
        toast.success('Task updated successfully.');
      }
      qc.invalidateQueries({ queryKey: ['team', 'project', projectId] });
      setFormDrawerOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save task.');
    } finally {
      setSubmittingTask(false);
    }
  };

  // Group tasks by status
  const todoTasks = project?.tasks.filter((t) => t.status === 'TODO') || [];
  const inProgressTasks = project?.tasks.filter((t) => t.status === 'IN_PROGRESS') || [];
  const pendingTasks = project?.tasks.filter((t) => t.status === 'PENDING_APPROVAL') || [];
  const doneTasks = project?.tasks.filter((t) => t.status === 'DONE') || [];

  const invalidateKeys = [['team', 'project', projectId]];

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Project Detail" />
        <main className="page-area">
          <div className="flex flex-col gap-6">
            
            {/* Breadcrumb */}
            <div className="flex items-center gap-2">
              <button 
                onClick={() => navigate('/team/projects')}
                className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors font-medium"
              >
                <ArrowLeft size={14} /> Back to Projects
              </button>
            </div>

            {projectLoading ? (
              <ProjectDetailSkeleton />
            ) : projectError || !project ? (
              <div className="p-5 flex flex-col items-center justify-center py-20 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-sm gap-3 max-w-xl mx-auto">
                <ShieldAlert size={32} className="text-red-500" />
                <div className="text-center">
                  <h3 className="font-bold text-sm">Access Denied / Not Found</h3>
                  <p className="text-xs text-red-400 mt-1">
                    {(projectError as any)?.response?.data?.message || "You don't have access to this project."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                
                {/* Left: Header + Kanban */}
                <div className="lg:col-span-2 flex flex-col gap-6">
                  
                  {/* Project Header Card */}
                  <GCard className="flex flex-col gap-5 p-6 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--accent)]/[0.03] rounded-full blur-3xl pointer-events-none" />
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-3">
                          <h1 className="text-xl font-bold text-[var(--text-primary)] leading-tight">
                            {project.title}
                          </h1>
                          <GBadge variant={project.status === 'ACTIVE' ? 'success' : project.status === 'COMPLETED' ? 'accent' : 'muted'}>
                            {project.status === 'ACTIVE' ? 'Active' : project.status === 'COMPLETED' ? 'Completed' : 'Archived'}
                          </GBadge>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {project.description ? (
                            project.description
                          ) : (
                            <span className="italic text-[var(--text-tertiary)]">No description provided.</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--text-secondary)]">Overall Progress</span>
                        <span className="text-[var(--accent)] font-mono">{Math.round(project.progress)}% Complete</span>
                      </div>
                      <div className="w-full h-2.5 bg-[var(--bg-surface-3)] rounded-full overflow-hidden">
                        <div 
                          className="h-full rounded-full transition-all duration-300"
                          style={{ 
                            width: `${Math.min(100, Math.max(0, project.progress))}%`,
                            backgroundColor: 'var(--accent)'
                          }}
                        />
                      </div>
                    </div>

                    {/* Phases Progress */}
                    {project.phases && project.phases.length > 0 && (
                      <div className="flex flex-col gap-3 pt-4 border-t border-[var(--border)]">
                        <h3 className="text-[11px] font-bold text-[var(--text-primary)] uppercase tracking-wider">Project Phases</h3>
                        <div className="flex flex-col gap-3">
                          {project.phases.map((phase, idx) => {
                            const phaseTasks = project.tasks.filter(t => t.phaseId === phase.id);
                            const doneTasks = phaseTasks.filter(t => t.status === 'DONE');
                            const progress = phaseTasks.length > 0 ? Math.round((doneTasks.length / phaseTasks.length) * 100) : 0;
                            
                            return (
                              <div key={phase.id} className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {idx + 1}. {phase.title}
                                  </span>
                                  <span className="text-[var(--text-tertiary)] font-mono">{progress}%</span>
                                </div>
                                <div className="w-full h-1.5 bg-[var(--bg-surface-3)] rounded-full overflow-hidden">
                                  <div 
                                    className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                                    style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-[9px] text-[var(--text-tertiary)] font-mono mt-0.5">
                                  <span>{doneTasks.length} of {phaseTasks.length} tasks</span>
                                  {phase.startDate && phase.endDate && (
                                    <span>
                                      {new Date(phase.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} 
                                      {' - '} 
                                      {new Date(phase.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Timeline */}
                    <div className="flex items-center gap-6 text-[11px] text-[var(--text-tertiary)] font-mono">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={13} />
                        <span>Deadline: {project.deadline ? new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Flexible'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock size={13} />
                        <span>Created: {new Date(project.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      </div>
                    </div>
                  </GCard>

                  {/* Kanban Board */}
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider">
                        Task Board
                      </h2>
                      {!isArchived && isProjectManager && (
                        <button 
                          onClick={handleOpenCreateTask} 
                          className="btn btn--primary btn--sm h-8 px-3 text-xs"
                        >
                          <Plus size={13} /> Add Task
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-start">
                      
                      {/* TO DO */}
                      <KanbanColumn title="To Do" color="bg-slate-500" count={todoTasks.length}>
                        {todoTasks.map((t) => (
                          <TaskCard 
                            key={t.id} task={t} myUserId={currentUserId} isProjectManager={isProjectManager}
                            onViewDetails={() => handleOpenDetails(t.id)}
                            onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined}
                          />
                        ))}
                      </KanbanColumn>

                      {/* IN PROGRESS */}
                      <KanbanColumn title="In Progress" color="bg-amber-500" count={inProgressTasks.length}>
                        {inProgressTasks.map((t) => (
                          <TaskCard 
                            key={t.id} task={t} myUserId={currentUserId} isProjectManager={isProjectManager}
                            onViewDetails={() => handleOpenDetails(t.id)}
                            onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined}
                          />
                        ))}
                      </KanbanColumn>

                      {/* PENDING APPROVAL */}
                      <KanbanColumn title="Pending" color="bg-violet-500" count={pendingTasks.length}>
                        {pendingTasks.map((t) => (
                          <TaskCard 
                            key={t.id} task={t} myUserId={currentUserId} isProjectManager={isProjectManager}
                            onViewDetails={() => handleOpenDetails(t.id)}
                            onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined}
                          />
                        ))}
                      </KanbanColumn>

                      {/* DONE */}
                      <KanbanColumn title="Done" color="bg-emerald-500" count={doneTasks.length}>
                        {doneTasks.map((t) => (
                          <TaskCard 
                            key={t.id} task={t} myUserId={currentUserId} isProjectManager={isProjectManager}
                            onViewDetails={() => handleOpenDetails(t.id)}
                            onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined}
                          />
                        ))}
                      </KanbanColumn>

                    </div>
                  </div>
                </div>

                {/* Right: Members */}
                <div className="flex flex-col gap-6">
                  <GCard className="p-5 flex flex-col gap-4">
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                      <h2 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                        Project Members
                      </h2>
                    </div>
                    <div className="flex flex-col gap-3 max-h-[400px] overflow-y-auto pr-1">
                      {project.members.map((member) => {
                        const isLeader = project.leaderId === member.userId;
                        return (
                          <div key={member.id} className="flex items-center justify-between p-2 hover:bg-[var(--bg-surface-2)] rounded-lg transition-colors">
                            <div className="flex items-center gap-2.5">
                              <div className="relative">
                                <GAvatar size="sm" name={member.user.name} src={member.user.avatarUrl} />
                                {isLeader && (
                                  <div className="absolute -top-1 -right-1 bg-amber-500 text-black p-0.5 rounded-full border border-[var(--bg-surface)]">
                                    <Crown size={8} />
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col">
                                <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1">
                                  {member.user.name}
                                  {isLeader && (
                                    <span className="text-[9px] px-1 py-0.2 bg-amber-500/15 text-amber-500 border border-amber-500/25 rounded font-bold uppercase tracking-wide">Lead</span>
                                  )}
                                </span>
                                <span className="text-[10px] text-[var(--text-tertiary)]">{member.user.role}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </GCard>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Form Drawer */}
      <AnimatePresence>
        {formDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 0.4 }} exit={{ opacity: 0 }}
              onClick={() => setFormDrawerOpen(false)}
              className="fixed inset-0 bg-black z-[9990]"
            />
            <motion.div
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.22, ease: 'easeOut' }}
              className="fixed right-0 top-0 bottom-0 w-[450px] bg-[var(--bg-surface)] border-l border-[var(--border)] shadow-2xl z-[9991] flex flex-col"
            >
              <form onSubmit={handleSaveTask} className="flex flex-col h-full">
                <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider">
                    {selectedTask ? 'Edit Project Task' : 'Add Project Task'}
                  </h3>
                  <button 
                    type="button" 
                    onClick={() => setFormDrawerOpen(false)}
                    className="p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors rounded-md"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Task Title <span className="text-red-400">*</span>
                    </label>
                    <input 
                      type="text" 
                      required
                      disabled={isArchived || (!isProjectManager && selectedTask?.assigneeId !== currentUserId)}
                      placeholder="e.g. Design landing page wireframes"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="input bg-[var(--bg-base)]"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Description
                    </label>
                    <textarea 
                      placeholder="Describe what needs to be done..."
                      disabled={isArchived || (!isProjectManager && selectedTask?.assigneeId !== currentUserId)}
                      value={taskDescription}
                      onChange={(e) => setTaskDescription(e.target.value)}
                      rows={4}
                      className="input bg-[var(--bg-base)] min-h-[90px] py-2 resize-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1 w-1/2">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Priority
                    </label>
                    <select 
                      className="input bg-[var(--bg-base)]" 
                      value={taskPriority}
                      disabled={isArchived || (!isProjectManager && selectedTask?.assigneeId !== currentUserId)}
                      onChange={(e) => setTaskPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Assignee
                    </label>
                    <select 
                      className="input bg-[var(--bg-base)] text-xs" 
                      value={taskAssigneeId}
                      disabled={isArchived || !isProjectManager}
                      onChange={(e) => setTaskAssigneeId(e.target.value)}
                    >
                      <option value="" disabled>Select project member...</option>
                      {project?.members.map((m) => (
                        <option key={m.user.id} value={m.user.id}>
                          {m.user.name} ({m.user.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Due Date (Optional)
                    </label>
                    <GDatePicker 
                      value={taskDueDate}
                      onChange={setTaskDueDate}
                      placeholder="Select due date"
                      disabled={isArchived || (!isProjectManager && selectedTask?.assigneeId !== currentUserId)}
                    />
                  </div>

                  {/* Phase (Optional) */}
                  {project?.phases && project.phases.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                        Project Phase
                      </label>
                      <select 
                        value={taskPhaseId}
                        disabled={isArchived || (!isProjectManager && selectedTask?.assigneeId !== currentUserId)}
                        onChange={(e) => setTaskPhaseId(e.target.value)}
                        className="input bg-[var(--bg-base)] text-xs"
                      >
                        <option value="">No phase assigned</option>
                        {project.phases.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedTask && (
                    <div className="flex flex-col gap-1 w-1/2">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                        Status
                      </label>
                      <select 
                        value={taskStatus}
                        disabled={isArchived}
                        onChange={(e) => setTaskStatus(e.target.value as any)}
                        className="input bg-[var(--bg-base)]"
                      >
                        <option value="TODO">To Do</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="DONE">Done</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="p-4 border-t border-[var(--border)] flex justify-end gap-2 bg-[var(--bg-surface-2)]">
                  <button 
                    type="button" 
                    onClick={() => setFormDrawerOpen(false)}
                    className="btn btn--ghost h-9 px-4 text-xs"
                  >
                    {isArchived ? 'Close' : 'Cancel'}
                  </button>
                  {!isArchived && (
                    <button 
                      type="submit" 
                      className="btn btn--primary h-9 px-4 text-xs"
                      disabled={submittingTask}
                    >
                      {submittingTask ? <GSpinner size="sm" /> : 'Save Changes'}
                    </button>
                  )}
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Task Detail Drawer */}
      <AnimatePresence>
        {detailDrawerOpen && selectedTaskId && project && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 0.5 }} exit={{ opacity: 0 }}
              onClick={() => setDetailDrawerOpen(false)}
              className="fixed inset-0 bg-black z-[9992]"
            />
            <motion.div
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.22, ease: 'easeOut' }}
              className="fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-[var(--bg-surface)] border-l border-[var(--border)] shadow-2xl z-[9993] flex flex-col"
            >
              <ProjectTaskDrawer
                taskId={selectedTaskId}
                projectId={projectId}
                currentUserId={currentUserId}
                currentUserRole={currentUserRole}
                projectLeaderId={project.leaderId}
                invalidateKeys={invalidateKeys}
                onClose={() => setDetailDrawerOpen(false)}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Kanban Column ────────────────────────────────────────────────────────────
function KanbanColumn({ title, color, count, children }: {
  title: string; color: string; count: number; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 p-3 bg-[var(--bg-surface-2)]/40 border border-[var(--border)]/50 rounded-xl min-h-[300px]">
      <div className="flex items-center justify-between border-b border-[var(--border)]/60 pb-2">
        <div className="flex items-center gap-1.5">
          <span className={`w-2.5 h-2.5 rounded-full ${color}`} />
          <span className="text-xs font-bold text-[var(--text-primary)] uppercase">{title}</span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-3)] text-[var(--text-secondary)]">
          {count}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {count === 0 ? (
          <div className="py-8 text-center text-[11px] text-[var(--text-tertiary)] italic">No tasks</div>
        ) : children}
      </div>
    </div>
  );
}

// ─── Task Card ────────────────────────────────────────────────────────────────
interface TaskCardProps {
  task: ProjectTask;
  myUserId: string;
  isProjectManager?: boolean;
  onViewDetails: () => void;
  onEdit?: () => void;
}

function TaskCard({ task, myUserId, isProjectManager, onViewDetails, onEdit }: TaskCardProps) {
  const isAssignedToMe = task.assigneeId === myUserId;
  const canInteract = isAssignedToMe || isProjectManager;

  const getPriorityColor = (p: string) => {
    switch (p) {
      case 'HIGH': return 'text-red-400 bg-red-500/10 border-red-500/30';
      case 'MEDIUM': return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
      default: return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
    }
  };

  return (
    <div 
      onClick={canInteract ? onViewDetails : undefined}
      className={`p-3 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg shadow-sm flex flex-col gap-2 transition-all
        ${canInteract 
          ? 'hover:border-[var(--border-bright)] hover:shadow cursor-pointer group' 
          : 'opacity-60 cursor-default'}`}
    >
      <div className="flex items-start justify-between gap-1">
        <h4 className={`text-xs font-semibold text-[var(--text-primary)] line-clamp-2 leading-snug ${canInteract ? 'group-hover:text-[var(--accent)] transition-colors' : ''}`}>
          {task.title}
        </h4>
        {onEdit && canInteract && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="shrink-0 text-[9px] text-[var(--text-tertiary)] hover:text-[var(--accent)] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-[var(--border)] hover:border-[var(--accent)] transition-colors"
          >
            Edit
          </button>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--border)]/50 pt-2 gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border ${getPriorityColor(task.priority)}`}>
            {task.priority}
          </span>
          {task.dueDate && (
            <span className="text-[9px] text-[var(--text-tertiary)] font-mono flex items-center gap-1">
              <Calendar size={10} />
              {new Date(task.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </span>
          )}
          {task.status === 'PENDING_APPROVAL' && (
            <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border text-violet-400 bg-violet-500/10 border-violet-500/30 flex items-center gap-0.5">
              <AlertCircle size={8} /> Review
            </span>
          )}
          {task.phaseId && (
            <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border text-indigo-400 bg-indigo-500/10 border-indigo-500/30">
              Phase
            </span>
          )}
        </div>
        <GAvatar size="xs" name={task.assignee.name} src={task.assignee.avatarUrl} />
      </div>
    </div>
  );
}
