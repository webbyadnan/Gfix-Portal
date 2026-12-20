import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, HelpCircle, Send, Loader2, Paperclip, Clock, CheckCircle2 } from 'lucide-react';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { useToast } from '../../components/ui/Toast';
import { leaderTaskDetailApi, type UpdateTaskPayload, type Priority } from '../../api/leaderTaskDetail';
import { leaderTeamApi } from '../../api/leaderTeam';
import { taskCommentsApi } from '../../api/taskComments';
import { taskAttachmentsApi } from '../../api/taskAttachments';
import { useAuth } from '../../hooks/useAuth';
import { CommentThread } from '../../components/tasks/CommentThread';
import type { TaskStatus } from '../../api/leaderTasks';
import { GStatusBadge } from '../../components/ui/GStatusBadge';
import { RoleBadge } from '../../components/ui/RoleBadge';
import { TaskDetailSkeleton } from '../../components/ui/Skeleton';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { AiAssistant } from '../../components/tasks/AiAssistant';
import { AssigneePicker } from '../../components/tasks/AssigneePicker';
import { AttachmentList } from '../../components/tasks/AttachmentList';
import SubTasksList from '../../components/tasks/SubTasksList';
import TaskDependencies from '../../components/tasks/TaskDependencies';

import { useAttachmentUploadManager } from '../../components/tasks/useAttachmentUploadManager';
import { leaderApproveApi } from '../../api/leaderApprove';
import { tasksApi } from '../../api/tasks';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/ui/dialog';
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import { ApproveTaskDialog } from '../../components/tasks/ApproveTaskDialog';
import PageShell from '../../components/layout/PageShell';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'TODO', label: 'To Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { value: 'DONE', label: 'Done' },
  { value: 'OVERDUE', label: 'Overdue' },
];
const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: 'To Do', IN_PROGRESS: 'In Progress', PENDING_APPROVAL: 'Pending Approval', DONE: 'Done', OVERDUE: 'Overdue', CANCELLED: 'Cancelled',
};
const NEXT_ACTION: Partial<Record<TaskStatus, { label: string; next: TaskStatus }>> = {
  TODO:        { label: 'Start Working',        next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Submit for Approval',  next: 'PENDING_APPROVAL' },
  OVERDUE:     { label: 'Move to In Progress',  next: 'IN_PROGRESS' },
};
const SELF_NEXT_ACTION: Partial<Record<TaskStatus, { label: string; next: TaskStatus }>> = {
  TODO:        { label: 'Start Working',        next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Mark as Done',         next: 'DONE' },
  OVERDUE:     { label: 'Move to In Progress',  next: 'IN_PROGRESS' },
};
const STEPS: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'];
const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'LOW',    label: 'Low'    },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH',   label: 'High'   },
  { value: 'URGENT', label: '🔴 Urgent' },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}
function getInitials(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('');
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function LeaderTaskDetail() {
  const { id } = useParams<{ id: string }>();
  // Opening the page counts as reading anything it was announced by.
  useClearEntityNotifications(id);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const commentsRef = useRef<HTMLDivElement | null>(null);

  const [title,          setTitle]          = useState('');
  const [description,    setDescription]    = useState('');
  const [dueDate,        setDueDate]        = useState('');
  const [priority,       setPriority]       = useState<Priority>('MEDIUM');
  const [status,         setStatus]         = useState<TaskStatus>('TODO');
  const [assigneeId,     setAssigneeId]     = useState('');
  const [dirty,          setDirty]          = useState(false);
  const [saveError,      setSaveError]      = useState('');
  const [saveSuccess,    setSaveSuccess]    = useState(false);
  const [commentBody,    setCommentBody]    = useState('');
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelReason,     setCancelReason]     = useState('');
  const [rejectReason,     setRejectReason]     = useState('');
  const [isUploading,      setIsUploading]      = useState(false);

  const { data: task, isLoading, error } = useQuery({
    queryKey: ['leader', 'task', id],
    queryFn: () => leaderTaskDetailApi.getTask(id!),
    enabled: !!id,
    retry: false,
  });
  const { data: members }     = useQuery({ queryKey: ['leader', 'team', 'members'], queryFn: leaderTeamApi.getMembers, staleTime: 60_000 });
  const { data: comments }    = useQuery({ queryKey: ['leader', 'task', 'comments', id], queryFn: () => taskCommentsApi.getComments(id!), enabled: !!id });
  const { data: attachments } = useQuery({ queryKey: ['leader', 'task', 'attachments', id], queryFn: () => taskAttachmentsApi.getAttachments(id!), enabled: !!id });

  // Comment notifications deep-link here with #comments.
  useEffect(() => {
    if (!task || location.hash !== '#comments') return;
    requestAnimationFrame(() => {
      commentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [task, location.hash]);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setDueDate(task.dueDate ? task.dueDate.split('T')[0] : '');
    setPriority(task.priority);
    setStatus(task.status);
    setAssigneeId(task.assigneeId ?? 'none');
    setDirty(false);
  }, [task]);

  const markDirty = () => { setDirty(true); setSaveSuccess(false); setSaveError(''); };

  const saveMutation = useAppMutation({
    mutationFn: (payload: UpdateTaskPayload) => leaderTaskDetailApi.updateTask(id!, payload),
    successMessage: (updated) => updated.assignee?.name ? `Assigned to ${updated.assignee.name}!` : 'Task updated!',
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['leader', 'task', id] }); qc.invalidateQueries({ queryKey: ['leader', 'tasks'] }); setDirty(false); setSaveSuccess(true); setSaveError(''); },
    showErrorToast: false,
    onError: (err: unknown) => { const msg = getApiErrorMessage(err, 'Failed to save.'); setSaveError(msg); toast.error(msg); },
  });

  const { user: authUser } = useAuth();

  const statusFlowMutation = useAppMutation({
    mutationFn: (next: TaskStatus) => tasksApi.updateStatus(id!, next),
    successMessage: (_data: any, next: TaskStatus) => `Task moved to ${STATUS_LABEL[next]}!`,
    onMutate: async (next: TaskStatus) => {
      await qc.cancelQueries({ queryKey: ['leader', 'task', id] });
      const prev = qc.getQueryData<any>(['leader', 'task', id]);
      if (prev) qc.setQueryData(['leader', 'task', id], { ...prev, status: next });
      return { prev };
    },
    onError: (err: unknown, _vars, ctx: any) => {
      if (ctx?.prev) qc.setQueryData(['leader', 'task', id], ctx.prev);
      toast.error(getApiErrorMessage(err, 'Could not update status.'));
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ['leader', 'task', id] });
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
    },
    showErrorToast: false,
  });

  const cancelMutation = useAppMutation({
    mutationFn: (reason: string) => tasksApi.cancel(id!, reason),
    successMessage: 'Task cancelled. The assignee has been notified.',
    onSuccess: (data: any) => {
      if (data) qc.setQueryData(['leader', 'task', id], (old: any) => old ? { ...old, ...data } : old);
      qc.invalidateQueries({ queryKey: ['leader', 'task', id] });
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
      setShowCancelDialog(false);
      setCancelReason('');
    },
    showErrorToast: false,
    onError: (err: unknown) => toast.error(getApiErrorMessage(err, 'Could not cancel the task.')),
  });

  const commentMutation = useAppMutation({
    mutationFn: ({ body, replyToId }: { body: string; replyToId?: string }) =>
      taskCommentsApi.createComment(id!, body, replyToId),
    showSuccessToast: false,
    onMutate: async ({ body, replyToId }) => {
      await qc.cancelQueries({ queryKey: ['leader', 'task', 'comments', id] });
      const prev = qc.getQueryData<any[]>(['leader', 'task', 'comments', id]);
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        taskId: id!,
        authorId: authUser?.id ?? '',
        author: authUser ? { id: authUser.id, name: authUser.name, avatarUrl: authUser.avatarUrl } : undefined,
        body,
        createdAt: new Date().toISOString(),
        replyToId: replyToId ?? null,
        reactions: null,
      };
      qc.setQueryData<any[]>(['leader', 'task', 'comments', id], [...(prev ?? []), optimistic]);
      return { prev };
    },
    onError: (_err, _vars, ctx: any) => {
      if (ctx?.prev !== undefined) qc.setQueryData(['leader', 'task', 'comments', id], ctx.prev);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['leader', 'task', 'comments', id] }); },
  });

  const approveMutation = useAppMutation({
    mutationFn: () => leaderApproveApi.approve(id!),
    successMessage: 'Task approved and marked as Done!',
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['leader', 'task', id] });
      const prev = qc.getQueryData(['leader', 'task', id]);
      qc.setQueryData(['leader', 'task', id], (old: any) => old ? { ...old, status: 'DONE' } : old);
      return { prev };
    },
    onSuccess: (data) => {
      if (data) qc.setQueryData(['leader', 'task', id], data);
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
    },
    onError: (err: unknown, _vars, ctx: any) => {
      if (ctx?.prev) qc.setQueryData(['leader', 'task', id], ctx.prev);
      toast.error(getApiErrorMessage(err, 'Failed to approve task.'));
    },
  });

  const rejectMutation = useAppMutation({
    mutationFn: (reason: string) => leaderApproveApi.reject(id!, reason),
    successMessage: 'Task sent back for changes.',
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leader', 'task', id] });
      qc.invalidateQueries({ queryKey: ['leader', 'tasks'] });
      setShowRejectDialog(false);
      setRejectReason('');
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to request changes.'));
    },
  });

  const handleApprove = () => {
    approveMutation.mutate();
  };

  const handleRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    rejectMutation.mutate(rejectReason.trim());
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    saveMutation.mutate({
      title: title.trim(), description: description.trim() || undefined,
      dueDate: dueDate || null, priority, status,
      assigneeId: assigneeId === 'none' ? null : assigneeId,
    });
  };

  const uploadManager = useAttachmentUploadManager(
    useCallback((file: File) => taskAttachmentsApi.uploadFile(id!, file), [id]),
    useCallback(() => { qc.invalidateQueries({ queryKey: ['leader', 'task', 'attachments', id] }); toast.success('File uploaded successfully!'); }, [id, qc, toast])
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !id) return;
    uploadManager.uploadFiles(files);
    e.target.value = '';
  };

  const handleAddDriveLink = async () => {
    const el    = document.getElementById('drive-link-name') as HTMLInputElement;
    const urlEl = document.getElementById('drive-link-url') as HTMLInputElement;
    const name  = el?.value?.trim();
    const url   = urlEl?.value?.trim();
    if (!name || !url || !id) return;
    try {
      await taskAttachmentsApi.addDriveLink(id, name, url);
      el.value = '';
      urlEl.value = '';
      qc.invalidateQueries({ queryKey: ['leader', 'task', 'attachments', id] });
      toast.success('Link attached successfully!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to attach link.'));
    }
  };

  const handleDeleteAttachment = (attachmentId: string) => {
    if (!id) return;
    taskAttachmentsApi.deleteAttachment(id, attachmentId)
      .then(() => {
        qc.invalidateQueries({ queryKey: ['leader', 'task', 'attachments', id] });
        toast.success('Attachment removed.');
      })
      .catch(() => toast.error('Failed to remove attachment.'));
  };

  // ── Loading ──
  if (isLoading) {
    return (
      <PageShell title="Task Detail"><TaskDetailSkeleton /></PageShell>
    );
  }

  // ── Error ──
  if (error) {
    const code = (error as any).response?.status;
    const msg  = code === 403 ? 'This task does not belong to your department.' : code === 404 ? 'Task not found.' : 'Failed to load task.';
    return (
      <PageShell title="Task Detail">
        <div className="task-detail">
          <Link to="/leader/tasks" className="task-detail__back"><ArrowLeft size={14} /> Back to tasks</Link>
          <div className="tasks-empty">
            <div className="tasks-empty__icon">{code === 403 ? <Lock size={22} /> : <HelpCircle size={22} />}</div>
            <div className="tasks-empty__title">{msg}</div>
          </div>
        </div>
      </PageShell>
    );
  }

  const assignableMembers = (members ?? []).filter(m => !m.isPending);

  return (
    <>
      <PageShell title="Task Detail">
        <div className="task-detail">
          {/* Back */}
          <Link to="/leader/tasks" className="task-detail__back"><ArrowLeft size={14} /> Back to tasks</Link>

          {/* Title + status */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ minWidth: 0, flex: '1 1 200px' }}>
              <h1 className="tasks-page__title" style={{ overflowWrap: 'anywhere' }}>{task?.title}</h1>
              {task && (
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 16px', marginTop: 6, fontSize: 13, color: 'var(--text-tertiary)' }}>
                  {task.assignee && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>Assignee: <strong style={{ color: 'var(--text-secondary)' }}>{task.assignee.name}</strong></span>
                      <RoleBadge user={task.assignee} />
                    </span>
                  )}
                  {task.createdBy && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>Created By: <strong style={{ color: 'var(--text-secondary)' }}>{task.createdBy.name}</strong></span>
                      <RoleBadge user={task.createdBy} />
                    </span>
                  )}
                </div>
              )}
            </div>
            <GStatusBadge status={task!.status} />
          </div>

          {task && task.status === 'PENDING_APPROVAL' && task.assigneeId !== authUser?.id && task.assignee?.role !== 'LEADER' && (
            <div className="task-banner task-banner--warning" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16, marginTop: 12 }}>
              <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                <div className="task-banner__title">Pending Approval</div>
                <div className="task-banner__sub">
                  Submitted by <strong>{task.assignee?.name || 'Assignee'}</strong>. Review this task and choose to approve or request changes.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="tasks-btn tasks-btn--primary"
                  style={{ background: 'var(--success)', borderColor: 'var(--success)' }}
                  onClick={() => setShowApproveDialog(true)}
                  disabled={approveMutation.isPending || rejectMutation.isPending}
                >
                  {approveMutation.isPending ? 'Approving…' : 'Approve'}
                </button>
                <button
                  type="button"
                  className="tasks-btn tasks-btn--danger"
                  onClick={() => setShowRejectDialog(true)}
                  disabled={approveMutation.isPending || rejectMutation.isPending}
                >
                  Request Changes
                </button>
              </div>
            </div>
          )}

          {/* Status action for tasks assigned to this leader */}
          {task && task.assigneeId === authUser?.id && (() => {
            const isSelf = task.createdById === authUser?.id;
            const action = isSelf ? SELF_NEXT_ACTION[task.status] : NEXT_ACTION[task.status];
            const isDone = task.status === 'DONE';

            return (
              <div className="task-card" style={{ marginTop: 12 }}>
                <div className="task-card__body">
                  {isDone ? (
                    <div className="task-banner task-banner--success">
                      <div className="task-banner__icon"><CheckCircle2 size={22} /></div>
                      <div>
                        <div className="task-banner__title">Task Completed</div>
                        <div className="task-banner__sub">Finished on {formatDate(task.updatedAt)}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="task-stepper">
                      {task.status === 'PENDING_APPROVAL' && (
                        <div className="task-banner task-banner--warning" style={{ marginBottom: 20 }}>
                          <div className="task-banner__icon"><Clock size={22} /></div>
                          <div>
                            <div className="task-banner__title">Pending Approval</div>
                            <div className="task-banner__sub">Submitted to the CEO for approval.</div>
                          </div>
                        </div>
                      )}
                      <div className="task-stepper__track">
                        <div className="task-stepper__line" />
                        {STEPS.map((s, i) => {
                          const curIdx = STEPS.indexOf(task.status === 'OVERDUE' ? 'TODO' : task.status);
                          const isAct = i === curIdx;
                          const isPast = i < curIdx;
                          return (
                            <div key={s} className="task-stepper__step">
                              <div className={`task-stepper__dot${isPast ? ' task-stepper__dot--past' : isAct ? ' task-stepper__dot--active' : ''}`}>
                                {isPast ? <CheckCircle2 size={14} /> : i + 1}
                              </div>
                              <span className={`task-stepper__label${isAct ? ' task-stepper__label--active' : ''}`}>
                                {STATUS_LABEL[s]}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {action && (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--primary"
                            style={{ width: '100%', maxWidth: 260, justifyContent: 'center' }}
                            onClick={() => {
                              if (action.next === 'PENDING_APPROVAL' && (!attachments || !attachments.some((a) => a.uploadedById === authUser?.id))) {
                                toast.info('Upload your own file before submitting for approval.');
                                return;
                              }
                              statusFlowMutation.mutate(action.next);
                            }}
                            disabled={statusFlowMutation.isPending}
                          >
                            {statusFlowMutation.isPending ? 'Updating…' : action.label}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Edit form */}
          <form onSubmit={handleSave}>
            <div className="task-create-form">
              <div>
                <div className="task-create-form__label">Title</div>
                <div className="fw"><input id="task-title" type="text" value={title} onChange={(e) => { setTitle(e.target.value); markDirty(); }} required /></div>
              </div>

              <div>
                <div className="task-create-form__label">Description</div>
                <RichTextEditor content={description} onChange={(val) => { setDescription(val); markDirty(); }} placeholder="No description" />
              </div>

              <div className="task-create-form__row">
                <div>
                  <div className="task-create-form__label">Status</div>
                  <div className="fw">
                    <select data-dropdown value={status} onChange={(e) => { setStatus(e.target.value as TaskStatus); markDirty(); }} disabled={task?.status === 'DONE'}>
                      {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <div className="task-create-form__label">Priority</div>
                  <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}>
                    <select data-dropdown value={priority} onChange={(e) => { setPriority(e.target.value as Priority); markDirty(); }}>
                      {PRIORITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div className="task-create-form__row">
                <div className="w-full">
                  <GDatePicker
                    id="task-due"
                    label="Due Date"
                    value={dueDate}
                    onChange={(val) => { setDueDate(val); markDirty(); }}
                  />
                </div>
              </div>

              <div>
                <div className="task-create-form__label">Assignee</div>
                <AssigneePicker
                  value={assigneeId}
                  options={assignableMembers}
                  onChange={(id) => { setAssigneeId(id); markDirty(); }}
                />
              </div>

              {saveError   && <p style={{ fontSize: 12, color: 'var(--danger)' }}>{saveError}</p>}
              {saveSuccess && !dirty && <p style={{ fontSize: 12, color: 'var(--success)' }}>Changes saved successfully.</p>}

              <div className="task-create-form__footer">
                {/* Cancelling is terminal, so it's kept out of the status
                    dropdown and behind a reason prompt. Hidden once the task is
                    already cancelled or finished — the server rejects both. */}
                {task && task.status !== 'CANCELLED' && task.status !== 'DONE' && (
                  <button
                    type="button"
                    className="tasks-btn tasks-btn--ghost"
                    style={{ width: 'auto', marginRight: 'auto', color: 'var(--danger)' }}
                    onClick={() => setShowCancelDialog(true)}
                  >
                    Cancel task
                  </button>
                )}
                <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => navigate('/leader/tasks')}>Cancel</button>
                <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={!dirty || saveMutation.isPending}>
                  {saveMutation.isPending ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </form>

          {/* Sub-tasks & Dependencies */}
          <div className="task-panel">
            <div className="task-panel__head">Sub-tasks & Dependencies</div>
            <div className="task-panel__body">
              <SubTasksList taskId={id!} canEdit={task?.status !== 'CANCELLED' && task?.status !== 'DONE'} assigneeId={task?.assigneeId || undefined} parentTitle={task?.title} parentDescription={task?.description || undefined} />
              <div style={{ height: 1, background: 'var(--border)', margin: '16px 0' }} />
              <TaskDependencies taskId={id!} canEdit={task?.status !== 'CANCELLED' && task?.status !== 'DONE'} />
            </div>
          </div>

          {/* AI Assistant */}
          <AiAssistant taskId={id!} />

          {/* Attachments */}
          <div className="task-panel">
            <div className="task-panel__head">Attachments</div>
            <div className="task-panel__body">
              <AttachmentList
                attachments={attachments ?? []}
                currentUserId={authUser?.id ?? ''}
                onDelete={handleDeleteAttachment}
              />
              <input type="file" id="leader-task-file-upload" style={{ display: 'none' }} multiple onChange={handleFileUpload} disabled={uploadManager.isUploading} />
              <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => document.getElementById('leader-task-file-upload')?.click()} disabled={uploadManager.isUploading}>
                {uploadManager.isUploading ? <><Loader2 size={14} className="animate-spin" /> Uploading…</> : <><Paperclip size={14} /> Upload file</>}
              </button>
              <div className="attach-input-row">
                <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input id="drive-link-name" type="text" placeholder="File name" className="attach-text-input attach-text-input--name" /></div>
                <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input id="drive-link-url"  type="url"  placeholder="Google Drive link" className="attach-text-input attach-text-input--url" /></div>
                <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={handleAddDriveLink}>Add link</button>
              </div>
            </div>
          </div>

          {/* Comments */}
          <div className="task-panel" id="comments" ref={commentsRef}>
            <div className="task-panel__head">Comments</div>
            <div className="task-panel__body">
              <CommentThread
                comments={comments ?? []}
                currentUserId={authUser?.id ?? ''}
                isSubmitting={commentMutation.isPending}
                onSubmitComment={(body, replyToId) => commentMutation.mutateAsync({ body, replyToId })}
                onToggleReaction={async (commentId, emoji) => {
                  await taskCommentsApi.toggleReaction(id!, commentId, emoji);
                  qc.invalidateQueries({ queryKey: ['leader', 'task', 'comments', id] });
                }}
                onEditComment={async (commentId, body) => {
                  try {
                    await taskCommentsApi.editComment(id!, commentId, body);
                    qc.invalidateQueries({ queryKey: ['leader', 'task', 'comments', id] });
                    toast.success('Comment updated');
                  } catch (err) {
                    toast.error(getApiErrorMessage(err, 'Failed to edit comment'));
                  }
                }}
                onDeleteComment={async (commentId) => {
                  try {
                    await taskCommentsApi.deleteComment(id!, commentId);
                    qc.invalidateQueries({ queryKey: ['leader', 'task', 'comments', id] });
                    toast.success('Comment deleted');
                  } catch (err) {
                    toast.error(getApiErrorMessage(err, 'Failed to delete comment'));
                  }
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
            <span>Created: {task?.createdAt ? new Date(task.createdAt).toLocaleDateString() : '—'}</span>
            <span>Updated: {task?.updatedAt ? new Date(task.updatedAt).toLocaleDateString() : '—'}</span>
          </div>
        </div>
      </PageShell>

      {/* Reject/Request Changes Dialog */}
      <Dialog open={showRejectDialog} onOpenChange={(open) => { if (!open) setShowRejectDialog(false); }}>
        <DialogContent className="sm:max-w-[400px] bg-card text-card-foreground border-border">
          <form onSubmit={handleRejectSubmit}>
            <DialogHeader>
              <DialogTitle className="text-xl">Request Changes</DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Specify what needs to be changed before this task can be approved.
              </DialogDescription>
            </DialogHeader>

            <div style={{ padding: '16px 0 8px' }}>
              <div className="task-create-form__label">Reason / Notes</div>
              <div className="fw fw--surface2">
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Please update the documentation format..."
                  rows={4}
                  required
                  style={{
                    width: '100%',
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
              </div>
            </div>

            <DialogFooter className="pt-4">
              <button
                type="button"
                className="tasks-btn tasks-btn--ghost"
                style={{ width: 'auto' }}
                onClick={() => { setShowRejectDialog(false); setRejectReason(''); }}
                disabled={rejectMutation.isPending}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="tasks-btn tasks-btn--primary"
                style={{ width: 'auto', background: 'var(--danger)', borderColor: 'var(--danger)' }}
                disabled={rejectMutation.isPending || !rejectReason.trim()}
              >
                {rejectMutation.isPending ? 'Submitting…' : 'Submit'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cancel task — the reason is mandatory because it's what the assignee
          sees explaining why their work was stopped. */}
      <Dialog open={showCancelDialog} onOpenChange={(open) => { if (!open) setShowCancelDialog(false); }}>
        <DialogContent className="sm:max-w-[420px] bg-card text-card-foreground border-border">
          <form onSubmit={(e) => { e.preventDefault(); cancelMutation.mutate(cancelReason.trim()); }}>
            <DialogHeader>
              <DialogTitle className="text-xl">Cancel this task</DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {task?.assignee?.name
                  ? `${task.assignee.name} will be notified with the reason you give here.`
                  : 'The assignee will be notified with the reason you give here.'}
              </DialogDescription>
            </DialogHeader>

            <div style={{ padding: '16px 0 8px' }}>
              <div className="task-create-form__label">Reason for cancelling</div>
              <div className="fw fw--surface2">
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Client pulled the campaign — no longer needed."
                  rows={4}
                  required
                  maxLength={500}
                  style={{
                    width: '100%',
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
              </div>
            </div>

            <DialogFooter className="pt-4">
              <button
                type="button"
                className="tasks-btn tasks-btn--ghost"
                style={{ width: 'auto' }}
                onClick={() => { setShowCancelDialog(false); setCancelReason(''); }}
                disabled={cancelMutation.isPending}
              >
                Keep task
              </button>
              <button
                type="submit"
                className="tasks-btn tasks-btn--primary"
                style={{ width: 'auto', background: 'var(--danger)', borderColor: 'var(--danger)' }}
                disabled={cancelMutation.isPending || !cancelReason.trim()}
              >
                {cancelMutation.isPending ? 'Cancelling…' : 'Cancel task'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ApproveTaskDialog
        open={showApproveDialog}
        onConfirm={() => { setShowApproveDialog(false); handleApprove(); }}
        onCancel={() => setShowApproveDialog(false)}
        isPending={approveMutation.isPending}
        taskTitle={task?.title}
        assigneeName={task?.assignee?.name}
        points={task?.points}
        dueDate={task?.dueDate}
      />
    </>
  );
}
