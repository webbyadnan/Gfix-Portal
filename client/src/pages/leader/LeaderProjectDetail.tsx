import { useState, useMemo } from 'react';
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
  CheckCircle,
  LayoutGrid,
  List as ListIcon
} from 'lucide-react';
import { ProjectTaskList } from '../../components/projects/ProjectTaskList';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { usePersistedViewMode } from '../../hooks/usePersistedViewMode';
import { TaskStatusTabs } from '../../components/tasks/TaskStatusTabs';
import {
  filterTasksByStatus,
  countTasksByStatus,
  STATUS_FILTER_VALUES,
  type StatusFilter,
} from '../../lib/taskStatusFilter';
import { leaderProjectsApi } from '../../api/leaderProjects';
import { apiClient } from '../../api/client';
import { projectTasksApi } from '../../api/projectTasks';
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
import { ProjectDetailHeader } from '../../components/projects/ProjectDetailHeader';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { projectTaskHtml, projectTaskPreview } from '../../lib/projectTaskDescription';
import { ProjectTaskCard } from '../../components/projects/ProjectTaskCard';
import { ProjectGanttTimeline } from '../../components/projects/ProjectGanttTimeline';
import { ProjectHub } from '../../components/projects/ProjectHub';
import { TaskAttachmentsField } from '../../components/projects/TaskAttachmentsField';
import { CancelTaskDialog } from '../../components/tasks/CancelTaskDialog';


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
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancellingTask, setCancellingTask] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<ProjectTask | null>(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [memberModal, setMemberModal] = useState<'add' | 'remove' | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<{ id: string; name: string } | null>(null);
  const [newMemberId, setNewMemberId] = useState('');
  const [removalReason, setRemovalReason] = useState('');
  const [savingMember, setSavingMember] = useState(false);

  // Form states - Task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPriority, setTaskPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskStatus, setTaskStatus] = useState<'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'CANCELLED'>('TODO');
  const [taskPhaseId, setTaskPhaseId] = useState<string>('');
  const [submittingTask, setSubmittingTask] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  // Task detail drawer state (for assignees viewing task details)
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  // Board / List / Timeline survives navigation, reload, and re-login — see
  // usePersistedViewMode. Key is shared by all three role variants of this page
  // because a user only ever sees one of them.
  const [viewMode, setViewMode] = usePersistedViewMode<'board' | 'list' | 'gantt'>(
    'gfix-project-task-view',
    ['board', 'list', 'gantt'],
    'board',
  );

  // Status filter — persisted for the same reason the view toggle is: losing it
  // on navigation would silently reset work the user deliberately scoped.
  const [statusTab, setStatusTab] = usePersistedViewMode<StatusFilter>(
    'gfix-project-task-status',
    STATUS_FILTER_VALUES,
    'ALL',
  );

  // Query
  const { data: project, isLoading: projectLoading, error: projectError } = useQuery({
    queryKey: ['leader', 'project', projectId],
    queryFn: () => leaderProjectsApi.getProjectDetail(projectId),
    enabled: !!projectId,
    retry: false, // Don't retry on error (e.g. 403)
  });

  const isArchived = project?.status === 'ARCHIVED' || project?.status === 'COMPLETED';
  const isProjectManager = project?.leader?.id === user?.id;
  const { data: departmentMembers = [] } = useQuery({
    queryKey: ['leader', 'team-members'],
    queryFn: async () => (await apiClient.get<{ id: string; name: string; email: string; isPending?: boolean }[]>('/api/leader/team/members')).data,
    enabled: !!isProjectManager && !isArchived,
  });
  const addableMembers = departmentMembers.filter(member => !member.isPending && !project?.members.some(existing => existing.userId === member.id));
  const refreshProject = () => qc.invalidateQueries({ queryKey: ['leader', 'project', projectId] });
  const addMember = async () => { if (!newMemberId) return; try { setSavingMember(true); await leaderProjectsApi.addMember(projectId, newMemberId); await refreshProject(); setNewMemberId(''); setMemberModal(null); toast.success('Member added to the project.'); } catch (err: any) { toast.error(err.response?.data?.message || 'Could not add member.'); } finally { setSavingMember(false); } };
  const removeMember = async () => { if (!memberToRemove || removalReason.trim().length < 10) { toast.error('Enter a removal reason of at least 10 characters.'); return; } try { setSavingMember(true); await leaderProjectsApi.removeMember(projectId, memberToRemove.id, removalReason.trim()); await refreshProject(); setMemberToRemove(null); setRemovalReason(''); setMemberModal(null); toast.success('Member removed and reason recorded.'); } catch (err: any) { toast.error(err.response?.data?.message || 'Could not remove member.'); } finally { setSavingMember(false); } };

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
    setPendingFiles([]);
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
    setTaskDescription(projectTaskHtml(task.description || ''));
    setTaskPriority(task.priority);
    setTaskAssigneeId(task.assigneeId);
    setTaskDueDate(task.dueDate ? task.dueDate.split('T')[0] : '');
    setTaskPhaseId(task.phaseId || '');
    setTaskStatus(task.status as any);
    setPendingFiles([]);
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
      let savedTaskId = '';
      if (selectedTask === null) {
        // Create Task
        const newTask = await leaderProjectsApi.createTask(projectId, {
          title: taskTitle.trim(),
          description: taskDescription.trim() || undefined,
          priority: taskPriority,
          dueDate: taskDueDate || null,
          assigneeId: taskAssigneeId,
          phaseId: taskPhaseId || null,
        });
        savedTaskId = newTask.id;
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
        savedTaskId = selectedTask.id;
        toast.success('Task updated successfully.');
      }

      if (pendingFiles.length > 0 && savedTaskId) {
        setUploadingFiles(true);
        const results = await Promise.allSettled(
          pendingFiles.map((f) => projectTasksApi.uploadFile(savedTaskId, f))
        );
        setUploadingFiles(false);
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed > 0) {
          toast.error(`${failed} of ${pendingFiles.length} attachment(s) failed to upload.`);
        }
        setPendingFiles([]);
      }

      qc.invalidateQueries({ queryKey: ['leader', 'project', projectId] });
      setDrawerOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save task.');
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleCancelTask = async (reason: string) => {
    if (!selectedTask) return;
    try {
      setCancellingTask(true);
      await leaderProjectsApi.cancelTask(selectedTask.id, reason);
      toast.success('Task cancelled successfully.');
      setShowCancelDialog(false);
      setDrawerOpen(false);
      qc.invalidateQueries({ queryKey: ['leader', 'project', projectId] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cancel task.');
    } finally {
      setCancellingTask(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!taskToDelete) return;
    try {
      setDeletingTask(true);
      await leaderProjectsApi.deleteTask(taskToDelete.id);
      toast.success('Task deleted.');
      setTaskToDelete(null);
      qc.invalidateQueries({ queryKey: ['leader', 'project', projectId] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete task.');
    } finally {
      setDeletingTask(false);
    }
  };

  // Memoised on project.tasks (a stable reference from the query cache) —
  // `project?.tasks || []` would allocate a fresh array every render and defeat
  // every memo below it.
  const allTasks = useMemo(() => project?.tasks || [], [project?.tasks]);

  // Counts come from the full set so the other badges stay meaningful — see
  // countTasksByStatus in lib/taskStatusFilter.
  const statusCounts = useMemo(() => countTasksByStatus(allTasks), [allTasks]);

  // Scope every view — board columns, list rows, and timeline bars — to the
  // active tab, exactly as TaskList scopes its kanban and list together.
  const tasks = filterTasksByStatus(allTasks, statusTab);

  const todoTasks = tasks.filter((t) => t.status === 'TODO');
  const inProgressTasks = tasks.filter((t) => t.status === 'IN_PROGRESS');
  const pendingTasks = tasks.filter((t) => t.status === 'PENDING_APPROVAL');
  const doneTasks = tasks.filter((t) => t.status === 'DONE');
  const cancelledTasks = tasks.filter((t) => (t.status as string) === 'CANCELLED');

  // Newer tasks first so newly created work appears at the top of the list.
  const listTasks = [...tasks].sort((a, b) => {
    const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
    const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
    return timeB - timeA;
  });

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
              <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">

                {/* Section 1: Project Header Card */}
                <ProjectDetailHeader
                  title={project.title}
                  description={project.description}
                  status={project.status}
                  progress={project.progress}
                  deadline={project.deadline}
                  createdAt={project.createdAt}
                  phases={project.phases}
                  tasks={project.tasks}
                  actions={
                    !isArchived && isProjectManager ? (
                      <button
                        onClick={() => setConfirmCompleteOpen(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-xl text-xs font-semibold transition-all shadow-sm"
                        title="Mark Project as Complete"
                      >
                        <CheckCircle size={14} />
                        <span>Complete</span>
                      </button>
                    ) : undefined
                  }
                />


                {/* Section 3: Kanban Task Board / Timeline */}
                <div className="flex flex-col gap-4">
                  {/* Status filter — same pill track as the My Tasks page, and
                      it scopes the board, list, and timeline alike. */}
                  <TaskStatusTabs
                    activeTab={statusTab}
                    onChange={setStatusTab}
                    counts={statusCounts}
                  />

                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 max-w-full min-w-0">
                      <div className="flex bg-[var(--bg-elevated)] p-1 rounded-lg border border-[var(--border)] max-w-full overflow-x-auto">
                        <button
                          onClick={() => setViewMode('board')}
                          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-all ${
                            viewMode === 'board'
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <LayoutGrid size={13} /> Board
                        </button>
                        <button
                          onClick={() => setViewMode('list')}
                          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-all ${
                            viewMode === 'list'
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <ListIcon size={13} /> List
                        </button>
                        <button
                          onClick={() => setViewMode('gantt')}
                          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-all ${
                            viewMode === 'gantt'
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Calendar size={13} /> Timeline
                        </button>
                      </div>
                    </div>
                    {!isArchived && isProjectManager && (
                      <button 
                        onClick={handleOpenCreateTask} 
                        className="btn btn--primary btn--sm h-8 px-3 text-xs"
                      >
                        <Plus size={13} /> Add Task
                      </button>
                    )}
                  </div>

                  {viewMode === 'gantt' ? (
                    <ProjectGanttTimeline
                      tasks={tasks}
                      phases={project.phases}
                      onTaskClick={(taskId) => {
                        const t = project.tasks.find(x => x.id === taskId);
                        if (t) handleOpenTaskDetail(t);
                      }}
                    />
                  ) : viewMode === 'list' ? (
                    <ProjectTaskList
                      tasks={listTasks}
                      activeTab={statusTab}
                      onTaskClick={(taskId) => {
                        const t = project.tasks.find(x => x.id === taskId);
                        if (t) handleOpenTaskDetail(t);
                      }}
                      onEdit={isProjectManager && !isArchived ? handleOpenEditTask : undefined}
                      onDelete={isProjectManager && !isArchived ? setTaskToDelete : undefined}
                    />
                  ) : (
                    /* Columns */
                    <div className={`grid grid-cols-1 sm:grid-cols-2 ${cancelledTasks.length > 0 ? 'xl:grid-cols-5 md:grid-cols-3' : 'md:grid-cols-4'} gap-3 items-start`}>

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
                              <ProjectTaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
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
                              <ProjectTaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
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
                              <ProjectTaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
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
                              <ProjectTaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
                            ))
                          )}
                        </div>
                      </div>

                      {/* Column: CANCELLED */}
                      {cancelledTasks.length > 0 && (
                        <div className="flex flex-col gap-3 p-3 bg-[var(--bg-surface-2)]/40 border border-[var(--border)]/50 rounded-xl min-h-[350px]">
                          <div className="flex items-center justify-between border-b border-[var(--border)]/60 pb-2">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                              <span className="text-xs font-bold text-[var(--text-primary)] uppercase">Cancelled</span>
                            </div>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-surface-3)] text-[var(--text-secondary)]">
                              {cancelledTasks.length}
                            </span>
                          </div>

                          <div className="flex flex-col gap-2">
                            {cancelledTasks.map((t) => (
                              <ProjectTaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={isProjectManager ? () => handleOpenEditTask(t) : undefined} />
                            ))}
                          </div>
                        </div>
                      )}

                    </div>
                  )}
                </div>

              </div>

              {/* Right Side: Members Panel */}
              <div className="flex flex-col gap-6 min-w-0">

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
                <GCard className="p-4 sm:p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                    <h2 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                      Project Members
                    </h2>
                    {isProjectManager && !isArchived && (
                      <button type="button" onClick={() => setMemberModal('add')} className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--accent)] hover:text-[var(--accent-hover)] shrink-0">
                        <Plus size={13} /> Add member
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 max-h-[400px] overflow-y-auto pr-1">
                    {project.members.map((member) => {
                      const isLeader = project.leaderId === member.userId;

                      return (
                        <div 
                          key={member.id} 
                          className="flex items-center justify-between gap-2 p-2 hover:bg-[var(--bg-surface-2)] rounded-lg transition-colors border border-transparent"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <GAvatar size="sm" name={member.user.name} src={member.user.avatarUrl} />
                              {isLeader && (
                                <div className="absolute -top-1 -right-1 bg-amber-500 text-black p-0.5 rounded-full border border-[var(--bg-surface)]">
                                  <Crown size={8} />
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col min-w-0">
                              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                {member.user.name}
                              </span>
                              <span className="text-[10px] text-[var(--text-tertiary)] truncate">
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
                          {isProjectManager && !isArchived && !isLeader && (
                            <button type="button" onClick={() => { setMemberToRemove({ id: member.userId, name: member.user.name }); setRemovalReason(''); setMemberModal('remove'); }} className="text-[10px] font-bold uppercase tracking-wide text-rose-500 hover:text-rose-400 px-2 py-1 rounded border border-rose-500/20 hover:border-rose-500/50">
                              Remove
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </GCard>

                {/* Project Hub — Messages, Access, Env Files & Files */}
                <ProjectHub
                  projectId={projectId}
                  leaderId={project.leaderId}
                  isArchived={project.status === 'ARCHIVED' || project.status === 'COMPLETED'}
                />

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
              className="fixed right-0 top-0 bottom-0 w-full sm:w-[450px] max-w-full bg-[var(--bg-surface)] border-l border-[var(--border)] shadow-2xl z-[9991] flex flex-col"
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
                  {/* Cancelled Task Banner */}
                  {selectedTask && (selectedTask.status as string) === 'CANCELLED' && (
                    <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex flex-col gap-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertCircle size={14} /> Task Cancelled
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {selectedTask.cancelReason ? `Reason: ${selectedTask.cancelReason}` : 'This task has been cancelled.'}
                      </p>
                    </div>
                  )}

                  {/* Task Title */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Task Title <span className="text-red-400">*</span>
                    </label>
                    <div className="fw"><input 
                      type="text" 
                      required
                      disabled={isArchived || !isProjectManager || (selectedTask?.status as string) === 'CANCELLED'}
                      placeholder="e.g. Design landing page wireframes"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="input bg-[var(--bg-base)]"
                    /></div>
                  </div>

                  {/* Task Description */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Description
                    </label>
      <div className="fw">
        <RichTextEditor
          placeholder="Describe what needs to be done..."
          disabled={isArchived || !isProjectManager || (selectedTask?.status as string) === 'CANCELLED'}
          content={taskDescription}
          onChange={setTaskDescription}
        />
      </div>
                  </div>

                  {/* Priority & Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                        Priority
                      </label>
                      <div className="fw fw--base">
                      <select 
                        className="input bg-[var(--bg-base)]" 
                        value={taskPriority}
                        disabled={isArchived || !isProjectManager || (selectedTask?.status as string) === 'CANCELLED'}
                        onChange={(e) => setTaskPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}
                      >
                        <option value="LOW">Low</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="HIGH">High</option>
                      </select>
                      </div>
                    </div>

                    {selectedTask && (
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                          Status
                        </label>
                        <div className="fw fw--base">
                        <select 
                          value={taskStatus}
                          disabled={isArchived || (selectedTask.status as string) === 'CANCELLED'}
                          onChange={(e) => setTaskStatus(e.target.value as any)}
                          className="input bg-[var(--bg-base)]"
                        >
                          <option value="TODO">To Do</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="DONE">Done</option>
                          {(selectedTask.status as string) === 'CANCELLED' && (
                            <option value="CANCELLED">Cancelled</option>
                          )}
                        </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Assignee (Project members only) */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Assignee
                    </label>
                    <div className="fw fw--base">
                    <select 
                      className="input bg-[var(--bg-base)] text-xs" 
                      value={taskAssigneeId}
                      disabled={isArchived || !isProjectManager || (selectedTask?.status as string) === 'CANCELLED'}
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
                      disabled={isArchived || !isProjectManager || (selectedTask?.status as string) === 'CANCELLED'}
                    />
                  </div>

                  {/* Phase (Optional) */}
                  {project?.phases && project.phases.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                        Project Phase
                      </label>
                      <div className="fw fw--base">
                      <select 
                        value={taskPhaseId}
                        disabled={isArchived || !isProjectManager || (selectedTask?.status as string) === 'CANCELLED'}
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
                    </div>
                  )}

                  {/* Attachments */}
                  {!isArchived && (
                    <TaskAttachmentsField
                      files={pendingFiles}
                      onFilesChange={setPendingFiles}
                      uploading={uploadingFiles}
                      disabled={submittingTask}
                    />
                  )}
                </div>

                {/* Footer (Hide if read-only) */}
                <div className="p-4 border-t border-[var(--border)] flex items-center justify-between gap-2 bg-[var(--bg-surface-2)]">
                  <div>
                    {selectedTask && isProjectManager && !isArchived && (selectedTask.status as string) !== 'CANCELLED' && selectedTask.status !== 'DONE' && (
                      <button 
                        type="button" 
                        onClick={() => setShowCancelDialog(true)}
                        className="px-3 py-1.5 text-xs font-medium text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg transition-colors"
                      >
                        Cancel Task
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      type="button" 
                      onClick={() => setDrawerOpen(false)}
                      className="btn btn--ghost h-9 px-4 text-xs"
                    >
                      {isArchived || (selectedTask?.status as string) === 'CANCELLED' ? 'Close' : 'Cancel'}
                    </button>
                    {!isArchived && (selectedTask?.status as string) !== 'CANCELLED' && (
                      <button 
                        type="submit" 
                        className="btn btn--primary h-9 px-4 text-xs"
                        disabled={submittingTask}
                      >
                        {submittingTask ? 'Saving…' : 'Save Changes'}
                      </button>
                    )}
                  </div>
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

      {/* Modal: Cancel Task */}
      <CancelTaskDialog
        open={showCancelDialog}
        onClose={() => setShowCancelDialog(false)}
        onConfirm={handleCancelTask}
        loading={cancellingTask}
        taskTitle={selectedTask?.title || ''}
      />

      <GModal open={memberModal === 'add'} onClose={() => setMemberModal(null)} title="Add project member" footer={<><button type="button" onClick={() => setMemberModal(null)} className="btn-secondary">Cancel</button><button type="button" disabled={!newMemberId || savingMember} onClick={addMember} className="btn-primary">{savingMember ? 'Adding…' : 'Add member'}</button></>}>
        <p className="text-sm text-[var(--text-secondary)] mb-4">Choose an active member from your department. They will gain access to this project and its tasks.</p>
        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">Department member<div className="fw mt-2"><select value={newMemberId} onChange={event => setNewMemberId(event.target.value)} className="input w-full"><option value="">Select member</option>{addableMembers.map(member => <option value={member.id} key={member.id}>{member.name} — {member.email}</option>)}</select></div></label>
      </GModal>

      <GModal open={memberModal === 'remove'} onClose={() => setMemberModal(null)} title="Remove project member" footer={<><button type="button" onClick={() => setMemberModal(null)} className="btn-secondary">Cancel</button><button type="button" disabled={savingMember || removalReason.trim().length < 10} onClick={removeMember} className="btn-danger">{savingMember ? 'Removing…' : 'Remove member'}</button></>}>
        <p className="text-sm text-[var(--text-secondary)] mb-4">{memberToRemove?.name} will lose project and project-chat access. This removal reason is recorded in the activity log.</p>
        <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">Removal reason<div className="fw mt-2"><textarea value={removalReason} onChange={event => setRemovalReason(event.target.value)} rows={4} className="input w-full resize-none" placeholder="Explain why this member is being removed…" /></div></label>
      </GModal>

      <ConfirmDialog
        open={!!taskToDelete}
        title="Delete Task"
        message={`Are you sure you want to delete "${taskToDelete?.title ?? ''}"? This action cannot be undone.`}
        confirmLabel="Delete"
        isPending={deletingTask}
        onConfirm={handleDeleteTask}
        onCancel={() => { if (!deletingTask) setTaskToDelete(null); }}
      />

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
          {projectTaskPreview(task.description)}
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
