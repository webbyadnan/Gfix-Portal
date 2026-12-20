import { useState, useCallback, useEffect, useRef } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, CheckCircle2, Clock, Calendar,
  AlertCircle, Paperclip, Send, Loader2, Ban,
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { useToast } from '../../components/ui/Toast';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { tasksApi } from '../../api/tasks';
import { formatTaskDue } from '../../lib/taskDates';
import { isTaskOverdue } from '../../lib/overdue';
import { taskCommentsApi } from '../../api/taskComments';
import { taskAttachmentsApi } from '../../api/taskAttachments';
import { useAuth } from '../../hooks/useAuth';
import { CommentThread } from '../../components/tasks/CommentThread';
import type { Task } from '../../types';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { RoleBadge } from '../../components/ui/RoleBadge';
import { TaskDetailSkeleton } from '../../components/ui/Skeleton';
import { AiAssistant } from '../../components/tasks/AiAssistant';
import { AttachmentList } from '../../components/tasks/AttachmentList';
import SubTasksList from '../../components/tasks/SubTasksList';
import TaskDependencies from '../../components/tasks/TaskDependencies';

import { useAttachmentUploadManager } from '../../components/tasks/useAttachmentUploadManager';
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import PageShell from '../../components/layout/PageShell';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_LABEL: Record<Task['status'], string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Pending Approval',
  DONE: 'Done',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled',
};
const NEXT_ACTION: Partial<Record<Task['status'], { label: string; next: Task['status'] }>> = {
  TODO: { label: 'Start working', next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Submit for Approval', next: 'PENDING_APPROVAL' },
  OVERDUE: { label: 'Move to In Progress', next: 'IN_PROGRESS' },
};

const SELF_ASSIGNED_NEXT_ACTION: Partial<Record<Task['status'], { label: string; next: Task['status'] }>> = {
  TODO: { label: 'Start working', next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Mark as Done', next: 'DONE' },
  OVERDUE: { label: 'Move to In Progress', next: 'IN_PROGRESS' },
};
const STEPS: Task['status'][] = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}
function getInitials(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('');
}

// ── Not-found shell ───────────────────────────────────────────────────────────
function NotFound() {
  return (
    <PageShell title="Task Not Found">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, padding: 32 }}>
        <div style={{ textAlign: 'center', maxWidth: 360 }}>
          <AlertCircle size={40} style={{ color: 'var(--text-tertiary)', margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Task not found</h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            This task doesn't exist or isn't assigned to you.
          </p>
          <Link to="/team/tasks" className="task-detail__back" id="btn-back-notfound">
            <ArrowLeft size={14} /> Back to My Tasks
          </Link>
        </div>
      </div>
    </PageShell>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function TeamTaskDetail() {
  const { id } = useParams<{ id: string }>();
  // Opening the page counts as reading anything it was announced by.
  useClearEntityNotifications(id);
  const qc = useQueryClient();
  const toast = useToast();
  const location = useLocation();
  const { user: authUser } = useAuth();
  const [statusError, setStatusError] = useState('');
  const [driveLinkName, setDriveLinkName] = useState('');
  const [driveLinkUrl, setDriveLinkUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const commentsRef = useRef<HTMLDivElement | null>(null);

  const { data: task, isLoading, isError } = useQuery({
    queryKey: ['tasks', 'detail', id],
    queryFn: () => tasksApi.getById(id!),
    retry: false,
  });

  // Comment notifications deep-link here with #comments.
  useEffect(() => {
    if (!task || location.hash !== '#comments') return;
    requestAnimationFrame(() => {
      commentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [task, location.hash]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
    qc.invalidateQueries({ queryKey: ['tasks', 'list'] });
    qc.invalidateQueries({ queryKey: ['tasks', 'my-today'] });
  };

  const statusMutation = useAppMutation({
    mutationFn: (next: Task['status']) => tasksApi.updateStatus(id!, next),
    successMessage: (_data, next) => `Task moved to ${STATUS_LABEL[next]}!`,
    onMutate: async (next: Task['status']) => {
      // Optimistic update — reflect the new status immediately in the UI
      await qc.cancelQueries({ queryKey: ['tasks', 'detail', id] });
      const prev = qc.getQueryData<Task>(['tasks', 'detail', id]);
      if (prev) {
        qc.setQueryData<Task>(['tasks', 'detail', id], { ...prev, status: next });
      }
      return { prev };
    },
    onSuccess: (_data, _vars, ctx: any) => {
      setStatusError('');
      qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
      qc.invalidateQueries({ queryKey: ['tasks', 'list'] });
      qc.invalidateQueries({ queryKey: ['tasks', 'my-today'] });
    },
    onError: (err: unknown, _vars, ctx: any) => {
      // Roll back on error
      if (ctx?.prev) qc.setQueryData(['tasks', 'detail', id], ctx.prev);
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Could not update status.';
      setStatusError(msg);
    },
    showErrorToast: false,
  });

  const commentMutation = useAppMutation({
    mutationFn: ({ body, replyToId }: { body: string; replyToId?: string }) =>
      taskCommentsApi.createComment(id!, body, replyToId),
    // Suppress success toast — the comment appearing instantly is the feedback.
    showSuccessToast: false,
    onMutate: async ({ body, replyToId }) => {
      await qc.cancelQueries({ queryKey: ['tasks', 'detail', id] });
      const prev = qc.getQueryData<Task>(['tasks', 'detail', id]);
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
        qc.setQueryData<Task>(['tasks', 'detail', id], {
          ...prev,
          comments: [...(prev.comments ?? []), optimistic as any],
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx: any) => {
      if (ctx?.prev) qc.setQueryData(['tasks', 'detail', id], ctx.prev);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] }); },
  });

  const uploadManager = useAttachmentUploadManager(
    useCallback((file: File) => taskAttachmentsApi.uploadFile(id!, file), [id]),
    useCallback(() => { qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] }); toast.success('File uploaded successfully!'); }, [id, qc, toast])
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !id) return;
    uploadManager.uploadFiles(files);
    e.target.value = '';
  };

  const handleAddDriveLink = async () => {
    if (!driveLinkName.trim() || !driveLinkUrl.trim() || !id) return;
    try {
      await taskAttachmentsApi.addDriveLink(id, driveLinkName.trim(), driveLinkUrl.trim());
      setDriveLinkName('');
      setDriveLinkUrl('');
      qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
      toast.success('Link attached successfully!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to attach link.'));
    }
  };

  const handleDeleteAttachment = (attachmentId: string) => {
    if (!id) return;
    taskAttachmentsApi.deleteAttachment(id, attachmentId)
      .then(() => {
        qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
        toast.success('Attachment removed.');
      })
      .catch(() => toast.error('Failed to remove attachment.'));
  };

  if (isError) return <NotFound />;

  if (isLoading || !task) {
    return (
      <PageShell title="Task">
        <TaskDetailSkeleton />
      </PageShell>
    );
  }

  const isSelfAssigned = authUser?.role === 'LEADER' && task.createdById === authUser?.id;
  const nextAction = isSelfAssigned
    ? SELF_ASSIGNED_NEXT_ACTION[task.status]
    : NEXT_ACTION[task.status];
  const isDone = task.status === 'DONE';

  return (
    <PageShell title="Task Detail">
      <div className="task-detail">

        {/* Back link */}
        <Link to="/team/tasks" className="task-detail__back" id="link-back-to-tasks">
          <ArrowLeft size={14} /> Back to My Tasks
        </Link>

        {/* ── Main task card ── */}
        <div className="task-card">
          <div className="task-card__head">
            <div style={{ minWidth: 0, flex: 1 }}><h1 className="task-card__title">{task.title}</h1>{(task as any).isExpoTask && <span className="mt-2 inline-flex rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-extrabold tracking-[0.1em] text-emerald-700 dark:text-emerald-400">MALAKAND EXPO TASK</span>}</div>
            <GStatusBadge status={task.status} />
          </div>

          <div className="task-card__body">
            {/* Cancellation notice — the reason matters more than the status
                chip, so it sits above the description rather than in a detail
                row the assignee has to hunt for. */}
            {task.status === 'CANCELLED' && (
              <div className="task-cancelled-note">
                <div className="task-cancelled-note__head">
                  <Ban size={14} />
                  <span>This task was cancelled</span>
                  {task.cancelledAt && (
                    <span className="task-cancelled-note__when">
                      {new Date(task.cancelledAt).toLocaleDateString(undefined, {
                        month: 'short', day: 'numeric', year: 'numeric',
                      })}
                    </span>
                  )}
                </div>
                <p className="task-cancelled-note__reason">
                  {task.cancelReason?.trim() || 'No reason was given.'}
                </p>
              </div>
            )}

            {/* Late-completion notice — points are forfeited when a task is
                finished after its due date, so say so where the member will
                actually look rather than only in their weekly total. */}
            {isDone && isTaskOverdue(task.dueDate) && (
              <div className="task-late-note">
                <Clock size={14} />
                <span>Completed after the due date, so no points were earned for this task.</span>
              </div>
            )}

            {/* Description */}
            {task.description ? (
              <div
                className="task-card__desc"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(task.description) }}
              />
            ) : (
              <p className="task-card__desc task-card__desc--empty">No description provided.</p>
            )}

            <div className="task-card__divider" />

            {/* Meta grid */}
            <div className="task-card__meta-grid">
              <div>
                <div className="task-meta-item__label"><Clock size={11} /> Due date</div>
                <div className="task-meta-item__value">{formatTaskDue(task.dueDate)}</div>
              </div>
              <div>
                <div className="task-meta-item__label">Priority</div>
                <div><GPriorityBadge priority={task.priority} /></div>
              </div>
              <div>
                <div className="task-meta-item__label"><Calendar size={11} /> Created</div>
                <div className="task-meta-item__value">{formatDate(task.createdAt)}</div>
              </div>
              <div>
                <div className="task-meta-item__label">Assignee</div>
                <div className="task-meta-item__value">
                  {task.assignee ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <GAvatar src={task.assignee.avatarUrl} name={task.assignee.name} size="xs" />
                      {task.assignee.name}
                      <RoleBadge user={task.assignee} />
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Unassigned</span>
                  )}
                </div>
              </div>
              {task.createdBy && (
                <div>
                  <div className="task-meta-item__label">Assigned By</div>
                  <div className="task-meta-item__value">
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <GAvatar src={task.createdBy.avatarUrl} name={task.createdBy.name} size="xs" />
                      {task.createdBy.name}
                      <RoleBadge user={task.createdBy} />
                    </span>
                  </div>
                </div>
              )}
              {(task as any).submittedAt && (
                <div>
                  <div className="task-meta-item__label"><Send size={11} /> Submitted</div>
                  <div className="task-meta-item__value">{formatDate((task as any).submittedAt)}</div>
                </div>
              )}
            </div>

            <div className="task-card__divider" />

            {/* Status flow */}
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
                      <div className="task-banner__sub">
                        {authUser?.role === 'LEADER'
                          ? 'Submitted to the CEO for approval.'
                          : 'Submitted to your leader for approval.'}
                      </div>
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

                {nextAction && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <button
                      id={`btn-status-${nextAction.next.toLowerCase()}`}
                      className="tasks-btn tasks-btn--primary"
                      style={{ width: '100%', maxWidth: 260, justifyContent: 'center' }}
                      onClick={() => {
                        if (nextAction.next === 'PENDING_APPROVAL' && (!task.attachments || !task.attachments.some((a) => a.uploadedById === authUser?.id))) {
                          toast.info('Upload your own file before submitting for approval.');
                          return;
                        }
                        statusMutation.mutate(nextAction.next);
                      }}
                      disabled={statusMutation.isPending}
                    >
                      {statusMutation.isPending ? 'Updating…' : nextAction.label}
                    </button>
                    {statusError && (
                      <p style={{ fontSize: 12, color: 'var(--danger)' }}>{statusError}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Sub-tasks & Dependencies ── */}
        <div className="task-panel">
          <div className="task-panel__head">Breakdown & Prerequisites</div>
          <div className="task-panel__body">
            <SubTasksList taskId={task.id} canEdit={!isDone && task.status !== 'CANCELLED'} assigneeId={task.assigneeId || undefined} parentTitle={task.title} parentDescription={task.description || undefined} />
            <div style={{ height: 1, background: 'var(--border)', margin: '16px 0' }} />
            <TaskDependencies taskId={task.id} canEdit={false} />
          </div>
        </div>

        {/* ── AI Assistant ── */}
        <AiAssistant taskId={id!} />

        {/* ── Attachments ── */}
        <div className="task-panel">
          <div className="task-panel__head">Attachments</div>
          <div className="task-panel__body">
            <AttachmentList
              attachments={task.attachments ?? []}
              currentUserId={authUser?.id ?? ''}
              onDelete={handleDeleteAttachment}
            />

            <input type="file" className="hidden" id="task-file-upload" multiple onChange={handleFileUpload} style={{ display: 'none' }} />
            <button
              className="tasks-btn tasks-btn--ghost"
              style={{ width: 'auto' }}
              disabled={uploadManager.isUploading}
              onClick={() => document.getElementById('task-file-upload')?.click()}
            >
              {uploadManager.isUploading ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />}
              Upload file
            </button>

            <div className="attach-input-row">
              <div className="fw"><input
                type="text"
                placeholder="File name"
                value={driveLinkName}
                onChange={(e) => setDriveLinkName(e.target.value)}
                className="attach-text-input attach-text-input--name"
              /></div>
              <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                type="url"
                placeholder="Google Drive link"
                value={driveLinkUrl}
                onChange={(e) => setDriveLinkUrl(e.target.value)}
                className="attach-text-input attach-text-input--url"
              /></div>
              <button
                className="tasks-btn tasks-btn--ghost"
                style={{ width: 'auto' }}
                onClick={handleAddDriveLink}
                disabled={!driveLinkName.trim() || !driveLinkUrl.trim()}
              >
                Add link
              </button>
            </div>
          </div>
        </div>

        {/* ── Comments ── */}
        <div className="task-panel" id="comments" ref={commentsRef}>
          <div className="task-panel__head">Comments</div>
          <div className="task-panel__body">
            <CommentThread
              comments={task.comments ?? []}
              currentUserId={authUser?.id ?? ''}
              isSubmitting={commentMutation.isPending}
              onSubmitComment={(body, replyToId) => commentMutation.mutateAsync({ body, replyToId })}
              onToggleReaction={async (commentId, emoji) => {
                const key = ['tasks', 'detail', id];
                const myId = authUser?.id ?? '';
                // Optimistic: flip the reaction in the cache instantly so it
                // shows the moment you click — the API runs in the background.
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
                  // Reconcile with the server if the write failed.
                  qc.invalidateQueries({ queryKey: key });
                }
              }}
              onEditComment={async (commentId, body) => {
                try {
                  await taskCommentsApi.editComment(task.id, commentId, body);
                  qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
                  toast.success('Comment updated');
                } catch (err) {
                  toast.error('Failed to edit comment');
                }
              }}
              onDeleteComment={async (commentId) => {
                try {
                  await taskCommentsApi.deleteComment(task.id, commentId);
                  qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
                  toast.success('Comment deleted');
                } catch (err) {
                  toast.error('Failed to delete comment');
                }
              }}
            />
          </div>
        </div>

      </div>
    </PageShell>
  );
}
