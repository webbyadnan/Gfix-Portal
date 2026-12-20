import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, CheckCircle2, Clock, Calendar, AlertCircle, Paperclip, Loader2, Trash2, HelpCircle, Lock
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { useToast } from '../../components/ui/Toast';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { ceoTasksApi, type UpdateCeoTaskPayload } from '../../api/ceoTasks';
import { ceoProjectsApi } from '../../api/ceoProjects';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { taskCommentsApi } from '../../api/taskComments';
import { taskAttachmentsApi } from '../../api/taskAttachments';
import { useAuth } from '../../hooks/useAuth';
import { CommentThread } from '../../components/tasks/CommentThread';
import type { Task, TaskStatus } from '../../types';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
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
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import { ApproveTaskDialog } from '../../components/tasks/ApproveTaskDialog';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import PageShell from '../../components/layout/PageShell';
import '../tasks.css';

type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'LOW',    label: 'Low'    },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH',   label: 'High'   },
  { value: 'URGENT', label: '🔴 Urgent' },
];

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'TODO', label: 'To Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { value: 'DONE', label: 'Done' },
];

function NotFound() {
  return (
    <PageShell title="Task Not Found">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, padding: 32 }}>
        <div style={{ textAlign: 'center', maxWidth: 360 }}>
          <AlertCircle size={40} style={{ color: 'var(--text-tertiary)', margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Task not found</h2>
          <Link to="/ceo/tasks" className="task-detail__back"><ArrowLeft size={14} /> Back to Tasks</Link>
        </div>
      </div>
    </PageShell>
  );
}

export default function CeoTaskDetail() {
  const { id } = useParams<{ id: string }>();
  // Opening the page counts as reading anything it was announced by.
  useClearEntityNotifications(id);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const { user: authUser } = useAuth();
  const commentsRef = useRef<HTMLDivElement | null>(null);

  const [title,          setTitle]          = useState('');
  const [description,    setDescription]    = useState('');
  const [dueDate,        setDueDate]        = useState('');
  const [priority,       setPriority]       = useState<Priority>('MEDIUM');
  const [status,         setStatus]         = useState<TaskStatus>('TODO');
  const [assigneeId,     setAssigneeId]     = useState('');
  const [departmentId,   setDepartmentId]   = useState('');
  const [dirty,          setDirty]          = useState(false);
  const [saveError,      setSaveError]      = useState('');
  const [saveSuccess,    setSaveSuccess]    = useState(false);

  const [driveLinkName, setDriveLinkName] = useState('');
  const [driveLinkUrl,  setDriveLinkUrl]  = useState('');
  const [uploading,     setUploading]     = useState(false);
  const [addingLink,    setAddingLink]    = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [rejectReason,     setRejectReason]     = useState('');

  const { data: task, isLoading, isError } = useQuery({
    queryKey: ['ceo', 'task', 'detail', id],
    queryFn: () => ceoTasksApi.getById(id!),
    retry: false,
    enabled: !!id,
  });

  // Comment notifications deep-link here with #comments.
  useEffect(() => {
    if (!task || location.hash !== '#comments') return;
    requestAnimationFrame(() => {
      commentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [task, location.hash]);

  const { data: users } = useQuery({
    queryKey: ['ceo', 'users', 'all'],
    queryFn: ceoProjectsApi.getAllUsers,
    staleTime: 60_000,
  });

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setDueDate(task.dueDate ? task.dueDate.split('T')[0] : '');
    const mappedPriority: Priority = task.priority === 4 ? 'URGENT' : task.priority === 3 ? 'HIGH' : task.priority === 2 ? 'MEDIUM' : 'LOW';
    setPriority(mappedPriority);
    setStatus(task.status);
    setAssigneeId(task.assigneeId ?? 'none');
    setDepartmentId(task.departmentId ?? 'none');
    setDirty(false);
  }, [task]);

  const markDirty = () => {
    setDirty(true);
    setSaveSuccess(false);
    setSaveError('');
  };

  const saveMutation = useAppMutation({
    mutationFn: (payload: UpdateCeoTaskPayload) => ceoTasksApi.updateTask(id!, payload),
    successMessage: (updated) => updated.assignee?.name ? `Task updated and assigned to ${updated.assignee.name}!` : 'Task updated!',
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
      qc.invalidateQueries({ queryKey: ['ceo', 'tasks'] });
      setDirty(false);
      setSaveSuccess(true);
      setSaveError('');
    },
    showErrorToast: false,
    onError: (err: unknown) => {
      const msg = getApiErrorMessage(err, 'Failed to save.');
      setSaveError(msg);
      toast.error(msg);
    },
  });

  const approveMutation = useAppMutation({
    mutationFn: () => ceoTasksApi.approveTask(id!),
    successMessage: 'Task approved and marked as Done!',
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['ceo', 'task', 'detail', id] });
      const prev = qc.getQueryData(['ceo', 'task', 'detail', id]);
      qc.setQueryData(['ceo', 'task', 'detail', id], (old: any) => old ? { ...old, status: 'DONE' } : old);
      return { prev };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
      qc.invalidateQueries({ queryKey: ['ceo', 'tasks'] });
    },
    onError: (err: unknown, _vars, ctx: any) => {
      if (ctx?.prev) qc.setQueryData(['ceo', 'task', 'detail', id], ctx.prev);
      toast.error(getApiErrorMessage(err, 'Failed to approve task.'));
    },
  });

  const rejectMutation = useAppMutation({
    mutationFn: (reason: string) => ceoTasksApi.rejectTask(id!, reason),
    successMessage: 'Task sent back for changes.',
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
      qc.invalidateQueries({ queryKey: ['ceo', 'tasks'] });
      setShowRejectDialog(false);
      setRejectReason('');
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to request changes.'));
    },
  });

  const deleteMutation = useAppMutation({
    mutationFn: () => ceoTasksApi.deleteTask(id!),
    successMessage: 'Task deleted successfully.',
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'tasks'] });
      navigate('/ceo/tasks');
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, 'Failed to delete task.'));
    },
  });

  const commentMutation = useAppMutation({
    mutationFn: ({ body, replyToId }: { body: string; replyToId?: string }) =>
      taskCommentsApi.createComment(id!, body, replyToId),
    showSuccessToast: false,
    onMutate: async ({ body, replyToId }) => {
      await qc.cancelQueries({ queryKey: ['ceo', 'task', 'detail', id] });
      const prev = qc.getQueryData<any>(['ceo', 'task', 'detail', id]);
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
      if (prev) {
        qc.setQueryData(['ceo', 'task', 'detail', id], {
          ...prev,
          comments: [...(prev.comments ?? []), optimistic],
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx: any) => {
      if (ctx?.prev) qc.setQueryData(['ceo', 'task', 'detail', id], ctx.prev);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
    },
  });

  const uploadManager = useAttachmentUploadManager(
    useCallback((file: File) => taskAttachmentsApi.uploadFile(id!, file), [id]),
    useCallback(() => { qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] }); toast.success('File uploaded successfully!'); }, [id, qc, toast])
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !id) return;
    uploadManager.uploadFiles(files);
    e.target.value = '';
  };

  const handleAddDriveLink = async () => {
    if (!driveLinkName.trim() || !driveLinkUrl.trim() || !id || addingLink) return;
    setAddingLink(true);
    try {
      await taskAttachmentsApi.addDriveLink(id, driveLinkName.trim(), driveLinkUrl.trim());
      setDriveLinkName('');
      setDriveLinkUrl('');
      qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
      toast.success('Link attached successfully!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to attach link.'));
    } finally {
      setAddingLink(false);
    }
  };

  const handleDeleteAttachment = (attachmentId: string) => {
    if (!id) return;
    taskAttachmentsApi.deleteAttachment(id, attachmentId)
      .then(() => {
        qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
        toast.success('Attachment removed.');
      })
      .catch(() => toast.error('Failed to remove attachment.'));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    saveMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      dueDate: dueDate || null,
      priority,
      status,
      assigneeId: assigneeId === 'none' ? null : assigneeId,
      departmentId: departmentId === 'none' ? null : departmentId,
    });
  };

  const handleDelete = () => {
    setShowDeleteDialog(true);
  };

  if (isError) return <NotFound />;

  if (isLoading || !task) {
    return (
      <PageShell title="Task">
        <TaskDetailSkeleton />
      </PageShell>
    );
  }

  const activeUsers = users ?? [];

  return (
    <>
      <PageShell title="Task Detail">
        <div className="task-detail">

          {/* Back & Actions */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Link to="/ceo/tasks" className="task-detail__back" id="link-back-to-tasks">
              <ArrowLeft size={14} /> Back to All Tasks
            </Link>
            <button
              type="button"
              className="tasks-btn tasks-btn--danger"
              style={{ width: 'auto', display: 'flex', gap: 6, alignItems: 'center', height: 32, fontSize: 12, padding: '0 12px' }}
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
            >
              <Trash2 size={13} />
              Delete Task
            </button>
          </div>

          {/* Status banners — CEO can only approve/reject leader tasks */}
          {task.status === 'PENDING_APPROVAL' && (task.assignee as any)?.role === 'LEADER' && (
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

          {/* Metadata badges */}
          {task && (
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 16px', marginTop: 12, fontSize: 13, color: 'var(--text-tertiary)' }}>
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

          {/* Edit form */}
          <form onSubmit={handleSave} style={{ marginTop: 16 }}>
            <div className="task-create-form">
              <div>
                <div className="task-create-form__label">Title</div>
                <div className="fw"><input
                  id="task-title"
                  type="text"
                  value={title}
                  onChange={(e) => { setTitle(e.target.value); markDirty(); }}
                  required
                /></div>
              </div>

              <div>
                <div className="task-create-form__label">Description</div>
                <RichTextEditor
                  content={description}
                  onChange={(val) => { setDescription(val); markDirty(); }}
                  placeholder="No description"
                />
              </div>

              <div className="task-create-form__row">
                <div>
                  <div className="task-create-form__label">Status</div>
                  <div className="fw">
                    <select
                      data-dropdown
                      value={status}
                      onChange={(e) => { setStatus(e.target.value as TaskStatus); markDirty(); }}
                      disabled={task.status === 'DONE'}
                    >
                      {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <div className="task-create-form__label">Priority</div>
                  <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}>
                    <select
                      data-dropdown
                      value={priority}
                      onChange={(e) => { setPriority(e.target.value as Priority); markDirty(); }}
                    >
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

              <div className="task-create-form__row">
                <div>
                  <div className="task-create-form__label">Assignee</div>
                  <AssigneePicker
                    value={assigneeId}
                    options={activeUsers}
                    onChange={(id) => { setAssigneeId(id); markDirty(); }}
                  />
                </div>

                <div>
                  <div className="task-create-form__label">Department</div>
                  <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}>
                    <select
                      data-dropdown
                      value={departmentId}
                      onChange={(e) => { setDepartmentId(e.target.value); markDirty(); }}
                    >
                      <option value="none">— None / General —</option>
                      {departments?.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {saveError && <p style={{ fontSize: 12, color: 'var(--danger)' }}>{saveError}</p>}
              {saveSuccess && !dirty && <p style={{ fontSize: 12, color: 'var(--success)' }}>Changes saved successfully.</p>}

              <div className="task-create-form__footer">
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost"
                  style={{ width: 'auto' }}
                  onClick={() => navigate('/ceo/tasks')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tasks-btn tasks-btn--primary"
                  style={{ width: 'auto' }}
                  disabled={!dirty || saveMutation.isPending}
                >
                  {saveMutation.isPending ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </form>

          {/* Sub-tasks & Dependencies */}
          <div className="task-panel" style={{ marginTop: 24 }}>
            <div className="task-panel__head">Sub-tasks & Dependencies</div>
            <div className="task-panel__body">
              <SubTasksList taskId={id!} canEdit={task.status !== 'CANCELLED' && task.status !== 'DONE'} assigneeId={task.assigneeId || undefined} parentTitle={task.title} parentDescription={task.description || undefined} />
              <div style={{ height: 1, background: 'var(--border)', margin: '16px 0' }} />
              <TaskDependencies taskId={id!} canEdit={task.status !== 'CANCELLED' && task.status !== 'DONE'} />
            </div>
          </div>

          {/* AI Assistant */}
          <AiAssistant taskId={id!} />

          {/* Attachments */}
          <div className="task-panel" style={{ marginTop: 24 }}>
            <div className="task-panel__head">Attachments</div>
            <div className="task-panel__body">
              <AttachmentList
                attachments={task.attachments ?? []}
                currentUserId={authUser?.id ?? ''}
                onDelete={handleDeleteAttachment}
              />
              <input type="file" id="ceo-task-file-upload" style={{ display: 'none' }} multiple onChange={handleFileUpload} />
              <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} disabled={uploadManager.isUploading} onClick={() => document.getElementById('ceo-task-file-upload')?.click()}>
                {uploadManager.isUploading ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />} Upload file
              </button>
              <div className="attach-input-row">
                <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input type="text" placeholder="File name" value={driveLinkName} onChange={(e) => setDriveLinkName(e.target.value)} className="attach-text-input attach-text-input--name" /></div>
                <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input type="url"  placeholder="Google Drive link" value={driveLinkUrl}  onChange={(e) => setDriveLinkUrl(e.target.value)}  className="attach-text-input attach-text-input--url" /></div>
                <button
                  className="tasks-btn tasks-btn--ghost"
                  style={{ width: 'auto' }}
                  onClick={handleAddDriveLink}
                  disabled={!driveLinkName.trim() || !driveLinkUrl.trim() || addingLink}
                >
                  {addingLink ? <Loader2 size={14} className="animate-spin" /> : null}
                  {addingLink ? 'Attaching…' : 'Add link'}
                </button>
              </div>
            </div>
          </div>

          {/* Comments */}
          <div className="task-panel" id="comments" ref={commentsRef} style={{ marginTop: 24 }}>
            <div className="task-panel__head">Comments</div>
            <div className="task-panel__body">
              <CommentThread
                comments={task.comments ?? []}
                currentUserId={authUser?.id ?? ''}
                isSubmitting={commentMutation.isPending}
                onSubmitComment={(body, replyToId) => commentMutation.mutateAsync({ body, replyToId })}
                onToggleReaction={async (commentId, emoji) => {
                  const key = ['ceo', 'task', 'detail', id];
                  const myId = authUser?.id ?? '';
                  // Optimistic: flip the reaction in cache instantly; API runs in background.
                  qc.setQueryData(key, (old: typeof task) => {
                    if (!old) return old;
                    return {
                      ...old,
                      comments: (old.comments ?? []).map((c) => {
                        if (c.id !== commentId) return c;
                        const reactions: Record<string, string[]> = { ...(c.reactions ?? {}) };
                        const users = new Set(reactions[emoji] ?? []);
                        if (users.has(myId)) users.delete(myId);
                        else users.add(myId);
                        if (users.size === 0) delete reactions[emoji];
                        else reactions[emoji] = [...users];
                        return { ...c, reactions };
                      }),
                    };
                  });
                  try {
                    await taskCommentsApi.toggleReaction(task.id, commentId, emoji);
                  } catch {
                    qc.invalidateQueries({ queryKey: key });
                  }
                }}
                onEditComment={async (commentId, body) => {
                  try {
                    await taskCommentsApi.editComment(task.id, commentId, body);
                    qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
                    toast.success('Comment updated');
                  } catch (err) {
                    toast.error(getApiErrorMessage(err, 'Failed to edit comment'));
                  }
                }}
                onDeleteComment={async (commentId) => {
                  try {
                    await taskCommentsApi.deleteComment(task.id, commentId);
                    qc.invalidateQueries({ queryKey: ['ceo', 'task', 'detail', id] });
                    toast.success('Comment deleted');
                  } catch (err) {
                    toast.error(getApiErrorMessage(err, 'Failed to delete comment'));
                  }
                }}
              />
            </div>
          </div>

        </div>
      </PageShell>

      {/* Reject Dialog */}
      {showRejectDialog && (
        <div className="dialog-overlay" onClick={() => setShowRejectDialog(false)}>
          <div className="dialog-box" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-box__title">Request Changes</div>
            <form onSubmit={(e) => { e.preventDefault(); rejectMutation.mutate(rejectReason.trim()); }}>
              <div className="dialog-box__body">
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                  Provide a brief explanation or instructions on what needs to be changed.
                </p>
                <div className="fw">
                  <textarea
                    style={{
                      width: '100%',
                      height: 80,
                      padding: 8,
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border)',
                      background: 'var(--bg-surface-2)',
                      color: 'var(--text-primary)',
                      fontFamily: 'var(--font-sans)',
                      fontSize: 13,
                      outline: 'none',
                      resize: 'none',
                    }}
                    placeholder="e.g. Please update the screenshots and fix the styling issues."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="dialog-box__footer">
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost"
                  style={{ width: 'auto' }}
                  onClick={() => setShowRejectDialog(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tasks-btn tasks-btn--danger"
                  style={{ width: 'auto' }}
                  disabled={rejectMutation.isPending}
                >
                  {rejectMutation.isPending ? 'Submitting…' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ApproveTaskDialog
        open={showApproveDialog}
        onConfirm={() => { setShowApproveDialog(false); approveMutation.mutate(); }}
        onCancel={() => setShowApproveDialog(false)}
        isPending={approveMutation.isPending}
        taskTitle={task.title}
        assigneeName={task.assignee?.name}
        points={task.points}
        dueDate={task.dueDate}
      />

      <ConfirmDialog
        open={showDeleteDialog}
        title="Delete Task"
        message="Are you sure you want to delete this task? This action cannot be undone."
        confirmLabel={deleteMutation.isPending ? 'Deleting…' : 'Delete Task'}
        isPending={deleteMutation.isPending}
        onConfirm={() => { setShowDeleteDialog(false); deleteMutation.mutate(); }}
        onCancel={() => setShowDeleteDialog(false)}
      />
    </>
  );
}
