import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  ArrowLeft, 
  Calendar, 
  Plus, 
  X, 
  ShieldAlert, 
  Crown, 
  Clock, 
  AlertCircle,
  CheckCircle
} from 'lucide-react';
import { leaderProjectsApi } from '../../api/leaderProjects';
import { type Project, type ProjectTask } from '../../api/ceoProjects';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { ProjectDetailSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { ProjectTaskDrawer } from '../../components/projects/ProjectTaskDrawer';
import { GModal } from '../../components/ui/GModal';
import { ContributionPanel } from '../../components/projects/ContributionPanel';
import { TeamStatus } from '../../components/projects/TeamStatus';
import PageShell from '../../components/layout/PageShell';

export default function LeaderProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();

  const projectId = id || '';

  // Drawer (slide-over) state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null); // null = Creating a task

  // Form states - Task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPriority, setTaskPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskStatus, setTaskStatus] = useState<'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE'>('TODO');
  const [taskPhaseId, setTaskPhaseId] = useState<string>('');
  const [submittingTask, setSubmittingTask] = useState(false);

  // Task detail drawer state (for assignees viewing task details)
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  // Query
  const { data: project, isLoading: projectLoading, error: projectError } = useQuery({
    queryKey: ['leader', 'project', projectId],
    queryFn: () => leaderProjectsApi.getProjectDetail(projectId),
    enabled: !!projectId,
    retry: false, // Don't retry on error (e.g. 403)
  });

  const isArchived = project?.status === 'ARCHIVED' || project?.status === 'COMPLETED';
  const isProjectManager = project?.leader?.id === user?.id;

  // Complete Project
  const handleCompleteProject = async () => {
    try {
      await leaderProjectsApi.updateProjectStatus(projectId, 'COMPLETED');
      toast.success('Project marked as complete!');
      qc.invalidateQueries({ queryKey: ['leader', 'project', projectId] });
      setConfirmCompleteOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to complete project.');
    }
  };

  // Open Drawer for Creating a Task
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
    setDrawerOpen(true);
  };

  // Open Drawer for Editing a Task
  const handleOpenEditTask = (task: ProjectTask) => {
    // Only PM or the assignee can edit a task
    if (!isProjectManager && task.assigneeId !== user?.id) {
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
    setDrawerOpen(true);
  };

  // Open detail drawer (for assignees or all members clicking a task)
  const handleOpenTaskDetail = (task: ProjectTask) => {
    navigate(`/leader/projects/${projectId}/tasks/${task.id}`);
  };

  // Submit Task (Create or Edit)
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
        // Create Task
        await leaderProjectsApi.createTask(projectId, {
          title: taskTitle.trim(),
          description: taskDescription.trim() || undefined,
          priority: taskPriority,
          dueDate: taskDueDate || null,
          assigneeId: taskAssigneeId,
          phaseId: taskPhaseId || null,
        });
        toast.success('Task created successfully.');
      } else {
        // Edit Task
        await leaderProjectsApi.updateTask(projectId, selectedTask.id, {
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
      qc.invalidateQueries({ queryKey: ['leader', 'project', projectId] });
      setDrawerOpen(false);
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

  // Open tasks whose due date has passed. Cancelled and done work is excluded —
  // a missed date on abandoned work isn't a problem anyone can act on.
  const overdueTaskCount = (project?.tasks ?? []).filter(
    (t) =>
      t.status !== 'DONE' &&
      (t.status as string) !== 'CANCELLED' &&
      t.dueDate &&
      new Date(t.dueDate).getTime() < Date.now(),
  ).length;

  return (
    <>
      <PageShell title={project?.title || 'Project Detail'}>
        <div className="flex flex-col gap-6">

          {/* Breadcrumb / Back Navigation */}
          <div className="flex items-center gap-2">
            <button 
              onClick={() => navigate('/leader/projects')}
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
                  {(projectError as any)?.response?.data?.message || "You don't have access to this project or it does not exist."}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">

              {/* Left Side: Header Card + Kanban Board */}
              <div className="lg:col-span-2 flex flex-col gap-6">

                {/* Section 1: Project Header Card */}
                <GCard className="flex flex-col gap-5 p-6 relative overflow-hidden">
                  {/* Background visual gloss */}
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
                          <span className="italic text-[var(--text-tertiary)]">No description provided for this project.</span>
                        )}
                      </p>
                    </div>
                    {!isArchived && isProjectManager && (
                      <button
                        onClick={() => setConfirmCompleteOpen(true)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[var(--bg-surface-3)] hover:bg-[#22c55e]/15 text-[var(--text-secondary)] hover:text-[#22c55e] border border-[var(--border)] hover:border-[#22c55e]/30 rounded-md text-xs font-medium transition-all shrink-0"
                        title="Mark Project as Complete"
                      >
                        <CheckCircle size={14} className="text-[#22c55e]" />
                        <span>Mark Complete</span>
                      </button>
                    )}
                  </div>

                  {/* Progress Bar */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[var(--text-secondary)]">Overall Progress</span>
                      <span className="text-[var(--accent)] font-mono">{Math.round(project.progress)}% Complete</span>
                    </div>
                    <div className="w-full h-2.5 bg-[var(--bg-surface-3)] rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-hover,var(--accent))] rounded-full transition-all duration-300"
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

                  {/* Timeline / Meta Info */}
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

                {/* Section 3: Kanban Task Board */}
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

                  {/* Columns */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-start">

                    {/* Column: TO DO */}
                    <div className="flex flex-col gap-3 p-3 bg-[var(--bg-surface-2)]/40 border border-[var(--border)]/50 rounded-xl min-h-[350px]">
                      <div className="flex items-center justify-between border-b border-[var(--border)]/60 pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                          <span className="text-xs font-bold text-[var(--text-primary)] uppercase">To Do</span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-3)] text-[var(--text-secondary)]">
                          {todoTasks.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        {todoTasks.length === 0 ? (
                          <div className="py-8 text-center text-[11px] text-[var(--text-tertiary)] italic">No tasks</div>
                        ) : (
                          todoTasks.map((t) => (
                            <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
                          ))
                        )}
                      </div>
                    </div>

                    {/* Column: IN PROGRESS */}
                    <div className="flex flex-col gap-3 p-3 bg-[var(--bg-surface-2)]/40 border border-[var(--border)]/50 rounded-xl min-h-[350px]">
                      <div className="flex items-center justify-between border-b border-[var(--border)]/60 pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                          <span className="text-xs font-bold text-[var(--text-primary)] uppercase">In Progress</span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-3)] text-[var(--text-secondary)]">
                          {inProgressTasks.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        {inProgressTasks.length === 0 ? (
                          <div className="py-8 text-center text-[11px] text-[var(--text-tertiary)] italic">No tasks</div>
                        ) : (
                          inProgressTasks.map((t) => (
                            <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
                          ))
                        )}
                      </div>
                    </div>

                    {/* Column: PENDING APPROVAL */}
                    <div className="flex flex-col gap-3 p-3 bg-[var(--bg-surface-2)]/40 border border-[var(--border)]/50 rounded-xl min-h-[350px]">
                      <div className="flex items-center justify-between border-b border-[var(--border)]/60 pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                          <span className="text-xs font-bold text-[var(--text-primary)] uppercase">Pending</span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-3)] text-[var(--text-secondary)]">
                          {pendingTasks.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        {pendingTasks.length === 0 ? (
                          <div className="py-8 text-center text-[11px] text-[var(--text-tertiary)] italic">No tasks</div>
                        ) : (
                          pendingTasks.map((t) => (
                            <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
                          ))
                        )}
                      </div>
                    </div>

                    {/* Column: DONE */}
                    <div className="flex flex-col gap-3 p-3 bg-[var(--bg-surface-2)]/40 border border-[var(--border)]/50 rounded-xl min-h-[350px]">
                      <div className="flex items-center justify-between border-b border-[var(--border)]/60 pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          <span className="text-xs font-bold text-[var(--text-primary)] uppercase">Done</span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-3)] text-[var(--text-secondary)]">
                          {doneTasks.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        {doneTasks.length === 0 ? (
                          <div className="py-8 text-center text-[11px] text-[var(--text-tertiary)] italic">No tasks</div>
                        ) : (
                          doneTasks.map((t) => (
                            <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
                          ))
                        )}
                      </div>
                    </div>

                  </div>
                </div>

              </div>

              {/* Right Side: Members Panel */}
              <div className="flex flex-col gap-6">

                {/* Both are leader-only — the API omits contribution for
                    everyone else, and these read from it. */}
                {project.contribution && (
                  <>
                    <TeamStatus
                      deadline={project.deadline}
                      createdAt={project.createdAt}
                      progress={project.progress}
                      overdueCount={overdueTaskCount}
                      contribution={project.contribution}
                    />
                    <ContributionPanel contribution={project.contribution} />
                  </>
                )}

                {/* Section 2: Members Panel */}
                <GCard className="p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <h2 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                      Project Members
                    </h2>
                  </div>

                  {/* Member List (Read-only, no remove buttons) */}
                  <div className="flex flex-col gap-3 max-h-[400px] overflow-y-auto pr-1">
                    {project.members.map((member) => {
                      const isLeader = project.leaderId === member.userId;

                      return (
                        <div 
                          key={member.id} 
                          className="flex items-center justify-between p-2 hover:bg-[var(--bg-surface-2)] rounded-lg transition-colors border border-transparent"
                        >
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
                              </span>
                              <span className="text-[10px] text-[var(--text-tertiary)]">
                                {member.user.role}
                              </span>
                              {member.user.department && (
                                <span 
                                  className="text-[9px] px-1 py-0.5 rounded font-semibold mt-1 self-start"
                                  style={{ 
                                    backgroundColor: `${member.user.department.color}15`, 
                                    color: member.user.department.color,
                                    border: `1px solid ${member.user.department.color}30`
                                  }}
                                >
                                  {member.user.department.name}
                                </span>
                              )}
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
      </PageShell>

      {/* Slide-over Task Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-black z-[9990]"
            />
            {/* Slide-over panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.22, ease: 'easeOut' }}
              className="fixed right-0 top-0 bottom-0 w-[450px] bg-[var(--bg-surface)] border-l border-[var(--border)] shadow-2xl z-[9991] flex flex-col"
            >
              <form onSubmit={handleSaveTask} className="flex flex-col h-full">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider">
                    {selectedTask ? 'Edit Project Task' : 'Add Project Task'}
                  </h3>
                  <button 
                    type="button" 
                    onClick={() => setDrawerOpen(false)}
                    className="p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors rounded-md"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Scrollable Form Body */}
                <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
                  {/* Task Title */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Task Title <span className="text-red-400">*</span>
                    </label>
                    <input 
                      type="text" 
                      required
                      disabled={isArchived || !isProjectManager}
                      placeholder="e.g. Design landing page wireframes"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="input bg-[var(--bg-base)]"
                    />
                  </div>

                  {/* Task Description */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Description
                    </label>
                    <textarea 
                      placeholder="Describe what needs to be done..."
                      disabled={isArchived || !isProjectManager}
                      value={taskDescription}
                      onChange={(e) => setTaskDescription(e.target.value)}
                      rows={4}
                      className="input bg-[var(--bg-base)] min-h-[90px] py-2 resize-none"
                    />
                  </div>

                  {/* Priority */}
                  <div className="flex flex-col gap-1 w-1/2">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Priority
                    </label>
                    <select 
                      className="input bg-[var(--bg-base)]" 
                      value={taskPriority}
                      disabled={isArchived || !isProjectManager}
                      onChange={(e) => setTaskPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </select>
                  </div>

                  {/* Assignee (Project members only) */}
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

                  {/* Due Date */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Due Date (Optional)
                    </label>
                    <GDatePicker 
                      value={taskDueDate}
                      onChange={setTaskDueDate}
                      placeholder="Select due date"
                      disabled={isArchived || !isProjectManager}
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
                        disabled={isArchived || !isProjectManager}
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

                  {/* Task Status (Only shown if editing) */}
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

                {/* Footer (Hide if read-only) */}
                <div className="p-4 border-t border-[var(--border)] flex justify-end gap-2 bg-[var(--bg-surface-2)]">
                  <button 
                    type="button" 
                    onClick={() => setDrawerOpen(false)}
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
                      {submittingTask ? 'Saving…' : 'Save Changes'}
                    </button>
                  )}
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Task Detail Drawer (full approval + comments + attachments) */}
      <AnimatePresence>
        {detailDrawerOpen && detailTaskId && project && (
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
                taskId={detailTaskId}
                projectId={projectId}
                currentUserId={user?.id || ''}
                currentUserRole={user?.role || 'LEADER'}
                projectLeaderId={project.leaderId}
                invalidateKeys={[['leader', 'project', projectId]]}
                onClose={() => setDetailDrawerOpen(false)}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Modal: Confirm Complete */}
      <GModal
        open={confirmCompleteOpen}
        onClose={() => setConfirmCompleteOpen(false)}
        title="Mark Project as Complete"
        maxWidth={420}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2.5 p-3 bg-[#22c55e]/10 border border-[#22c55e]/35 rounded-lg text-[#22c55e] text-xs">
            <CheckCircle className="shrink-0 mt-0.5" size={16} />
            <p className="text-[var(--text-primary)]">
              Are you sure you want to mark <strong>{project?.title}</strong> as complete? Moving this project to the completed section will lock further editing of tasks and team membership.
            </p>
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <button 
              onClick={() => setConfirmCompleteOpen(false)}
              className="btn btn--ghost h-9 px-4"
            >
              Cancel
            </button>
            <button 
              onClick={handleCompleteProject}
              className="btn btn--primary h-9 px-4 !bg-[#22c55e] hover:!bg-[#16a34a] !border-none text-white font-semibold"
            >
              Confirm Complete
            </button>
          </div>
        </div>
      </GModal>

    </>
  );
}

// ─────────────────────────────────────────────
// Task Card Sub-component
// ─────────────────────────────────────────────
interface TaskCardProps {
  task: ProjectTask;
  onClick: (task: ProjectTask) => void;
  onEdit?: () => void;
}

function TaskCard({ task, onClick, onEdit }: TaskCardProps) {
  const getPriorityColor = (p: string) => {
    switch (p) {
      case 'HIGH': return 'text-red-400 bg-red-500/10 border-red-500/30';
      case 'MEDIUM': return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
      default: return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
    }
  };

  return (
    <div 
      onClick={() => onClick(task)}
      className="p-3 bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-bright)] rounded-lg shadow-sm hover:shadow cursor-pointer transition-all flex flex-col gap-2.5 group"
    >
      <div className="flex items-start justify-between gap-1">
        <h4 className="text-xs font-semibold text-[var(--text-primary)] line-clamp-2 leading-snug group-hover:text-[var(--accent)] transition-colors">
          {task.title}
        </h4>
        {onEdit && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="shrink-0 text-[9px] text-[var(--text-tertiary)] hover:text-[var(--accent)] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-[var(--border)] hover:border-[var(--accent)] transition-colors"
          >
            Edit
          </button>
        )}
      </div>

      {task.description && (
        <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
          {task.description}
        </p>
      )}

      <div className="flex items-center justify-between border-t border-[var(--border)]/50 pt-2">
        <div className="flex items-center gap-1.5">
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
