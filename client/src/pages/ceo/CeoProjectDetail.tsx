import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  ArrowLeft, 
  Calendar, 
  Plus, 
  Search, 
  Check, 
  X, 
  ShieldAlert, 
  Trash2, 
  Crown, 
  Clock, 
  Edit3, 
  Archive, 
  UserPlus, 
  MoreVertical,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoProjectsApi, type Project, type ProjectTask, type ProjectUser } from '../../api/ceoProjects';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';

import { ProjectDetailSkeleton } from '../../components/ui/Skeleton';
import { GModal } from '../../components/ui/GModal';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { GTooltip } from '../../components/ui/GTooltip';
import { useToast } from '../../components/ui/Toast';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { ProjectTaskDrawer } from '../../components/projects/ProjectTaskDrawer';

export default function CeoProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();

  const projectId = id || '';

  // Modals & Panels open/close
  const [editOpen, setEditOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [changeLeaderOpen, setChangeLeaderOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<{ id: string; name: string } | null>(null);

  // Drawer (slide-over) state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null); // null = Creating a task

  // Form states - Project
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectDeadline, setProjectDeadline] = useState('');
  const [submittingProject, setSubmittingProject] = useState(false);

  // Form states - Member additions
  const [memberSearchQuery, setMemberSearchQuery] = useState('');

  // Form states - Task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPriority, setTaskPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskStatus, setTaskStatus] = useState<'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE'>('TODO');
  const [taskPhaseId, setTaskPhaseId] = useState<string>('');
  const [submittingTask, setSubmittingTask] = useState(false);

  // Task detail drawer state
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  // Queries
  const { data: project, isLoading: projectLoading, error: projectError } = useQuery({
    queryKey: ['ceo', 'project', projectId],
    queryFn: () => ceoProjectsApi.getProjectDetail(projectId),
    enabled: !!projectId,
  });

  const { data: allUsers = [] } = useQuery({
    queryKey: ['ceo', 'users', 'all'],
    queryFn: ceoProjectsApi.getAllUsers,
    enabled: addMemberOpen || changeLeaderOpen,
  });

  // Check read-only status
  const isArchived = project?.status === 'ARCHIVED' || project?.status === 'COMPLETED';

  // Open Project Edit Modal
  const handleOpenEdit = () => {
    if (!project) return;
    setProjectTitle(project.title);
    setProjectDescription(project.description || '');
    setProjectDeadline(project.deadline ? project.deadline.split('T')[0] : '');
    setEditOpen(true);
  };

  // Submit Project Edit
  const handleEditProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectTitle.trim()) {
      toast.error('Project title is required.');
      return;
    }

    try {
      setSubmittingProject(true);
      await ceoProjectsApi.updateProject(projectId, {
        title: projectTitle.trim(),
        description: projectDescription.trim() || null,
        deadline: projectDeadline || null,
      });
      toast.success('Project updated successfully.');
      qc.invalidateQueries({ queryKey: ['ceo', 'project', projectId] });
      setEditOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update project.');
    } finally {
      setSubmittingProject(false);
    }
  };

  // Archive Project
  const handleArchiveProject = async () => {
    try {
      await ceoProjectsApi.updateProjectStatus(projectId, 'ARCHIVED');
      toast.success('Project has been archived.');
      qc.invalidateQueries({ queryKey: ['ceo', 'project', projectId] });
      setConfirmArchiveOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to archive project.');
    }
  };

  // Delete Project
  const handleDeleteProject = async () => {
    try {
      await ceoProjectsApi.deleteProject(projectId);
      toast.success('Project deleted successfully.');
      navigate('/ceo/projects');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete project.');
    }
  };

  // Complete Project
  const handleCompleteProject = async () => {
    try {
      await ceoProjectsApi.updateProjectStatus(projectId, 'COMPLETED');
      toast.success('Project marked as complete!');
      qc.invalidateQueries({ queryKey: ['ceo', 'project', projectId] });
      setConfirmCompleteOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to complete project.');
    }
  };

  // Add Project Member
  const handleAddMember = async (userId: string) => {
    try {
      await ceoProjectsApi.addMember(projectId, userId);
      toast.success('Member added successfully.');
      qc.invalidateQueries({ queryKey: ['ceo', 'project', projectId] });
      setAddMemberOpen(false);
      setMemberSearchQuery('');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to add member.');
    }
  };

  // Remove Project Member
  const handleRemoveMember = async () => {
    if (!memberToRemove) return;
    try {
      await ceoProjectsApi.removeMember(projectId, memberToRemove.id);
      toast.success(`${memberToRemove.name} removed from project.`);
      qc.invalidateQueries({ queryKey: ['ceo', 'project', projectId] });
      setMemberToRemove(null);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to remove member.');
    }
  };

  // Change Project Leader
  const handleChangeLeader = async (leaderId: string) => {
    try {
      await ceoProjectsApi.changeLeader(projectId, leaderId);
      toast.success('Project leader changed successfully.');
      qc.invalidateQueries({ queryKey: ['ceo', 'project', projectId] });
      setChangeLeaderOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to change project leader.');
    }
  };

  // Open Drawer for Creating a Task
  const handleOpenCreateTask = () => {
    if (isArchived) return;
    setSelectedTask(null);
    setTaskTitle('');
    setTaskDescription('');
    setTaskPriority('MEDIUM');
    setTaskAssigneeId(project?.members[0]?.userId || '');
    setTaskDueDate('');
    setTaskPhaseId('');
    setTaskStatus('TODO');
    setDrawerOpen(true);
  };

  // Open Drawer for Editing a Task
  const handleOpenEditTask = (task: ProjectTask) => {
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

  // Open detail drawer
  const handleOpenTaskDetail = (task: ProjectTask) => {
    navigate(`/ceo/projects/${projectId}/tasks/${task.id}`);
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
        await ceoProjectsApi.createTask(projectId, {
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
        await ceoProjectsApi.updateTask(projectId, selectedTask.id, {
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
      qc.invalidateQueries({ queryKey: ['ceo', 'project', projectId] });
      setDrawerOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save task.');
    } finally {
      setSubmittingTask(false);
    }
  };

  // Filter out users who are already members
  const memberUserIds = project?.members.map((m) => m.userId) || [];
  const nonMemberUsers = allUsers.filter((u) => !memberUserIds.includes(u.id));

  const filteredAddMemberUsers = nonMemberUsers.filter((u) =>
    (u.name ?? '').toLowerCase().includes(memberSearchQuery.toLowerCase())
  );

  // Group tasks by status
  const todoTasks = project?.tasks.filter((t) => t.status === 'TODO') || [];
  const inProgressTasks = project?.tasks.filter((t) => t.status === 'IN_PROGRESS') || [];
  const pendingTasks = project?.tasks.filter((t) => t.status === 'PENDING_APPROVAL') || [];
  const doneTasks = project?.tasks.filter((t) => t.status === 'DONE') || [];

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title={project?.title || 'Project Detail'} />
        <main className="page-area">
          <div className="flex flex-col gap-6">
            
            {/* Breadcrumb / Back Navigation */}
            <div className="flex items-center gap-2">
              <button 
                onClick={() => navigate('/ceo/projects')}
                className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors font-medium"
              >
                <ArrowLeft size={14} /> Back to Projects
              </button>
            </div>

            {projectLoading ? (
              <ProjectDetailSkeleton />
            ) : projectError || !project ? (
              <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-sm flex items-center gap-2">
                <ShieldAlert size={16} />
                <span>Failed to load project details or project not found.</span>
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

                        <div className="flex items-center gap-2 shrink-0">
                          {/* Controls (edit/archive/complete) - active mode only */}
                          {!isArchived && (
                            <>
                              <button
                                onClick={() => setConfirmCompleteOpen(true)}
                                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[var(--bg-surface-3)] hover:bg-[#22c55e]/15 text-[var(--text-secondary)] hover:text-[#22c55e] border border-[var(--border)] hover:border-[#22c55e]/30 rounded-md text-xs font-medium transition-all"
                                title="Mark Project as Complete"
                              >
                                <CheckCircle size={14} className="text-[#22c55e]" />
                                <span>Mark Complete</span>
                              </button>
                              <button 
                                onClick={handleOpenEdit} 
                                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)]/60 rounded-md transition-all"
                                title="Edit Project"
                              >
                                <Edit3 size={15} />
                              </button>
                              <button 
                                onClick={() => setConfirmArchiveOpen(true)}
                                className="p-1.5 text-[var(--text-secondary)] hover:text-red-400 hover:bg-red-500/10 rounded-md transition-all"
                                title="Archive Project"
                              >
                                <Archive size={15} />
                              </button>
                            </>
                          )}
                          <button 
                            onClick={() => setConfirmDeleteOpen(true)}
                            className="p-1.5 text-[var(--text-secondary)] hover:text-red-400 hover:bg-red-500/10 rounded-md transition-all"
                            title="Delete Project Completely"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                    </div>

                    {/* Progress Bar (Height 10px, Accent Color Fill) */}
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
                      {!isArchived && (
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
                              <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={!isArchived ? () => handleOpenEditTask(t) : undefined} />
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
                              <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={!isArchived ? () => handleOpenEditTask(t) : undefined} />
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
                              <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={!isArchived ? () => handleOpenEditTask(t) : undefined} />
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
                              <TaskCard key={t.id} task={t} onClick={() => handleOpenTaskDetail(t)} onEdit={!isArchived ? () => handleOpenEditTask(t) : undefined} />
                            ))
                          )}
                        </div>
                      </div>


                    </div>
                  </div>

                </div>

                {/* Right Side: Members Panel */}
                <div className="flex flex-col gap-6">
                  
                  {/* Section 2: Members Panel */}
                  <GCard className="p-5 flex flex-col gap-4">
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                      <h2 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                        Project Members
                      </h2>
                      {!isArchived && (
                        <button 
                          onClick={() => setAddMemberOpen(true)}
                          className="flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors"
                        >
                          <UserPlus size={13} /> Add
                        </button>
                      )}
                    </div>

                    {/* Member List */}
                    <div className="flex flex-col gap-3 max-h-[400px] overflow-y-auto pr-1">
                      {project.members.map((member) => {
                        const isLeader = project.leaderId === member.userId;
                        
                        return (
                          <div 
                            key={member.id} 
                            className="flex items-center justify-between group p-2 hover:bg-[var(--bg-surface-2)] rounded-lg transition-colors border border-transparent hover:border-[var(--border)]"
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

                            {/* Action Tools (Hide if Archived) */}
                            {!isArchived && (
                              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                {isLeader ? (
                                  // Tooltip for leader removal
                                  <GTooltip content="Change the leader first.">
                                    <button 
                                      type="button"
                                      disabled
                                      className="p-1 text-[var(--text-tertiary)] cursor-not-allowed opacity-50"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </GTooltip>
                                ) : (
                                  <button 
                                    type="button"
                                    onClick={() => setMemberToRemove({ id: member.userId, name: member.user.name })}
                                    className="p-1 text-[var(--text-tertiary)] hover:text-red-400 rounded transition-colors"
                                    title="Remove Member"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Change Leader Option (Show Leader controls) */}
                    {!isArchived && (
                      <button 
                        onClick={() => setChangeLeaderOpen(true)}
                        className="btn btn--ghost btn--sm w-full text-xs mt-2 border border-[var(--border)]"
                      >
                        Change Leader
                      </button>
                    )}
                  </GCard>

                </div>

              </div>
            )}

          </div>
        </main>
      </div>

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
                      disabled={isArchived}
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
                      disabled={isArchived}
                      value={taskDescription}
                      onChange={(e) => setTaskDescription(e.target.value)}
                      rows={4}
                      className="input bg-[var(--bg-base)] min-h-[90px] py-2 resize-none"
                    />
                  </div>

                  {/* Priority */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Priority
                    </label>
                    <select 
                      value={taskPriority}
                      disabled={isArchived}
                      onChange={(e) => setTaskPriority(e.target.value as any)}
                      className="input bg-[var(--bg-base)]"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </select>
                  </div>

                  {/* Assignee (Project members only) */}
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                      Assignee <span className="text-red-400">*</span>
                    </label>
                    <select 
                      value={taskAssigneeId}
                      disabled={isArchived}
                      onChange={(e) => setTaskAssigneeId(e.target.value)}
                      className="input bg-[var(--bg-base)] text-xs"
                    >
                      <option value="" disabled>Select project member...</option>
                      {project?.members.map((m) => (
                        <option key={m.user.id} value={m.user.id}>
                          {m.user.name} ({m.user.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Phase (Optional) */}
                  {project?.phases && project.phases.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
                        Project Phase
                      </label>
                      <select 
                        value={taskPhaseId}
                        disabled={isArchived}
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

                  {/* Due Date */}
                  <div className="flex flex-col gap-1">
                    <GDatePicker
                      label="Due Date"
                      disabled={isArchived}
                      value={taskDueDate}
                      onChange={setTaskDueDate}
                    />
                  </div>

                  {/* Task Status (Only shown if editing) */}
                  {selectedTask && (
                    <div className="flex flex-col gap-1">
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
                        <option value="PENDING_APPROVAL">Pending Approval</option>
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

      {/* Modal: Edit Project */}
      <GModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Project Metadata"
        maxWidth={480}
      >
        <form onSubmit={handleEditProject} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Project Title <span className="text-red-400">*</span>
            </label>
            <input 
              type="text" 
              required 
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="input bg-[var(--bg-base)]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Description
            </label>
            <textarea 
              value={projectDescription}
              onChange={(e) => setProjectDescription(e.target.value)}
              rows={3}
              className="input bg-[var(--bg-base)] min-h-[70px] py-2 resize-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <GDatePicker
              label="Deadline"
              value={projectDeadline}
              onChange={setProjectDeadline}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
            <button 
              type="button" 
              onClick={() => setEditOpen(false)}
              className="btn btn--ghost h-9 px-4"
              disabled={submittingProject}
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="btn btn--primary h-9 px-4"
              disabled={submittingProject}
            >
              {submittingProject ? 'Saving…' : 'Save Details'}
            </button>
          </div>
        </form>
      </GModal>

      {/* Modal: Confirm Archive */}
      <GModal
        open={confirmArchiveOpen}
        onClose={() => setConfirmArchiveOpen(false)}
        title="Archive Project"
        maxWidth={400}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2.5 p-3 bg-amber-500/10 border border-amber-500/35 rounded-lg text-amber-500 text-xs">
            <AlertCircle className="shrink-0" size={16} />
            <p>
              Are you sure you want to archive <strong>{project?.title}</strong>? All editing actions, membership modifications, and task insertions will be locked (read-only mode). This action is permanent.
            </p>
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <button 
              onClick={() => setConfirmArchiveOpen(false)}
              className="btn btn--ghost h-9 px-4"
            >
              Cancel
            </button>
            <button 
              onClick={handleArchiveProject}
              className="btn btn--danger h-9 px-4"
            >
              Confirm Archive
            </button>
          </div>
        </div>
      </GModal>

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

      {/* Modal: Confirm Delete */}
      <GModal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete Project Completely"
        maxWidth={420}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2.5 p-3 bg-red-500/10 border border-red-500/35 rounded-lg text-red-500 text-xs">
            <ShieldAlert className="shrink-0 mt-0.5" size={16} />
            <p className="text-[var(--text-primary)]">
              Are you sure you want to completely delete <strong>{project?.title}</strong>? This will permanently remove all tasks, team members, phases, and chat channels associated with this project. This action cannot be undone.
            </p>
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <button 
              onClick={() => setConfirmDeleteOpen(false)}
              className="btn btn--ghost h-9 px-4"
            >
              Cancel
            </button>
            <button 
              onClick={handleDeleteProject}
              className="btn btn--danger h-9 px-4"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      </GModal>

      {/* Modal: Add Member */}
      <GModal
        open={addMemberOpen}
        onClose={() => { setAddMemberOpen(false); setMemberSearchQuery(''); }}
        title="Add Project Member"
        maxWidth={460}
      >
        <div className="flex flex-col gap-4">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-[var(--text-tertiary)]">
              <Search size={14} />
            </div>
            <input 
              type="text" 
              placeholder="Search active organisation users..."
              value={memberSearchQuery}
              onChange={(e) => setMemberSearchQuery(e.target.value)}
              className="input bg-[var(--bg-base)] pl-8"
            />
          </div>

          <div className="max-h-56 overflow-y-auto border border-[var(--border)] rounded-lg bg-[var(--bg-surface-2)] divide-y divide-[var(--border)]">
            {filteredAddMemberUsers.length === 0 ? (
              <div className="p-3.5 text-xs text-[var(--text-tertiary)] text-center italic">
                No users found
              </div>
            ) : (
              filteredAddMemberUsers.map((user) => (
                <div 
                  key={user.id}
                  onClick={() => handleAddMember(user.id)}
                  className="flex items-center gap-3 p-2.5 hover:bg-[var(--bg-surface-3)]/50 cursor-pointer transition-colors"
                >
                  <GAvatar size="xs" name={user.name} src={user.avatarUrl} />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{user.name}</span>
                    <span className="text-[10px] text-[var(--text-tertiary)]">{user.role}</span>
                  </div>
                  {user.department && (
                    <span 
                      className="text-[9px] px-1.5 py-0.5 rounded font-semibold ml-auto"
                      style={{ 
                        backgroundColor: `${user.department.color}15`, 
                        color: user.department.color,
                        border: `1px solid ${user.department.color}30`
                      }}
                    >
                      {user.department.name}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </GModal>

      {/* Modal: Change Leader */}
      <GModal
        open={changeLeaderOpen}
        onClose={() => setChangeLeaderOpen(false)}
        title="Change Project Leader"
        maxWidth={460}
      >
        <div className="flex flex-col gap-3">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Select a member to designate as the new project leader. This user will also be automatically added to the project's group chat channel if they aren't already.
          </p>

          <div className="max-h-56 overflow-y-auto border border-[var(--border)] rounded-lg bg-[var(--bg-surface-2)] divide-y divide-[var(--border)]">
            {project?.members.map((member) => {
              const isCurrent = project.leaderId === member.userId;
              
              return (
                <div 
                  key={member.id}
                  onClick={() => !isCurrent && handleChangeLeader(member.userId)}
                  className={`flex items-center gap-3 p-2.5 transition-colors ${
                    isCurrent 
                      ? 'opacity-60 bg-[var(--bg-surface-3)]/10 cursor-not-allowed' 
                      : 'hover:bg-[var(--bg-surface-3)]/50 cursor-pointer'
                  }`}
                >
                  <GAvatar size="xs" name={member.user.name} src={member.user.avatarUrl} />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{member.user.name}</span>
                    <span className="text-[10px] text-[var(--text-tertiary)]">{member.user.role}</span>
                  </div>
                  {isCurrent && (
                    <span className="text-[10px] text-amber-500 font-bold uppercase tracking-wider ml-auto">
                      Current Leader
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </GModal>

      {/* Modal: Confirm Remove Member */}
      <GModal
        open={memberToRemove !== null}
        onClose={() => setMemberToRemove(null)}
        title="Remove Project Member"
        maxWidth={400}
      >
        <div className="flex flex-col gap-3">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Are you sure you want to remove <strong>{memberToRemove?.name}</strong> from this project? They will lose access to all project tasks and will be removed from the project's chat channel.
          </p>
          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
            <button 
              onClick={() => setMemberToRemove(null)}
              className="btn btn--ghost h-9 px-4"
            >
              Cancel
            </button>
            <button 
              onClick={handleRemoveMember}
              className="btn btn--danger h-9 px-4"
            >
              Remove Member
            </button>
          </div>
        </div>
      </GModal>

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
                currentUserRole={user?.role || 'CEO'}
                projectLeaderId={project.leaderId}
                invalidateKeys={[['ceo', 'project', projectId]]}
                onClose={() => setDetailDrawerOpen(false)}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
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
