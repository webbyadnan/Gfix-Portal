import { useState, useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, CheckCircle2, Clock, Calendar,
  AlertCircle, Paperclip, Send, Loader2, Link2, Trash2, Ban,
} from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { projectTasksApi, type ProjectTaskFull } from '../../api/projectTasks';
import { useAuth } from '../../hooks/useAuth';
import { CommentThread } from '../../components/tasks/CommentThread';
import { AttachmentList } from '../../components/tasks/AttachmentList';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { RoleBadge } from '../../components/ui/RoleBadge';
import { TaskDetailSkeleton } from '../../components/ui/Skeleton';
import PageShell from '../../components/layout/PageShell';
import { ApproveTaskDialog } from '../../components/tasks/ApproveTaskDialog';
import { CancelTaskDialog } from '../../components/tasks/CancelTaskDialog';
import SubTasksList from '../../components/tasks/SubTasksList';
import TaskDependencies from '../../components/tasks/TaskDependencies';

import { useAttachmentUploadManager } from '../../components/tasks/useAttachmentUploadManager';
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import '../tasks.css';

const STATUS_LABEL: Record<string, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Pending Approval',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
};
const STEPS = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'] as const;
const NEXT_ACTION: Partial<Record<string, { label: string; next: ProjectTaskFull['status'] }>> = {
  TODO: { label: 'Start Working', next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Submit for Approval', next: 'PENDING_APPROVAL' },
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

function NotFound() {
  return (
    <PageShell title="Task Not Found">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, padding: 32 }}>
        <div style={{ textAlign: 'center', maxWidth: 360 }}>
          <AlertCircle size={40} style={{ color: 'var(--text-tertiary)', margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Task not found</h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            This task doesn't exist or you don't have access.
          </p>
        </div>
      </div>
    </PageShell>
  );
}



function RejectDialog({
  onConfirm,
  onCancel,
  isPending,
}: {
  onConfirm: (reason: string) => void;
  onCancel: () => void;
  isPending: boolean;
}) {
  const [reason, setReason] = useState('');
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl shadow-2xl p-6 sm:p-7 w-full max-w-xl z-10">
        <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">Request Changes</h3>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)] mb-5">
          Provide feedback so the assignee knows what to fix.
        </p>
        <div className="fw fw--surface2 mb-5">
          <textarea
            className="request-changes-textarea w-full bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg p-3 text-base leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] resize-y min-h-[170px]"
            rows={7}
            placeholder="Describe what needs to change…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="tasks-btn tasks-btn--ghost">Cancel</button>
          <button
            onClick={() => onConfirm(reason)}
            disabled={isPending}
            className="tasks-btn tasks-btn--danger"
          >
            {isPending ? <Loader2 size={13} className="animate-spin" /> : 'Send Back'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function ProjectTaskDetailPage() {
  const { projectId, taskId } = useParams<{ projectId: string; taskId: string }>();
  useClearEntityNotifications(taskId);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserId = user?.id || '';
  const currentUserRole = user?.role || 'TEAM';

  const [driveLinkName, setDriveLinkName] = useState('');
  const [driveLinkUrl, setDriveLinkUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const commentsRef = useRef<HTMLDivElement | null>(null);

  const roleBase = currentUserRole === 'CEO' || currentUserRole === 'MD' ? 'ceo'
    : currentUserRole === 'LEADER' ? 'leader' : 'team';

  const qKey = ['project-task', taskId];
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: qKey });
    qc.invalidateQueries({ queryKey: ['team', 'project', projectId] });
  };

  const { data: task, isLoading, isError } = useQuery({
    queryKey: qKey,
    queryFn: () => projectTasksApi.getTask(taskId!),
    enabled: !!taskId,
  });

  // Comment notifications deep-link here with #comments. Scroll the comments
  // panel into view once the task has loaded (and on hash changes).
  useEffect(() => {
    if (!task || location.hash !== '#comments') return;
    requestAnimationFrame(() => {
      commentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [task, location.hash]);

  const statusMutation = useAppMutation({
    mutationFn: (next: ProjectTaskFull['status']) => projectTasksApi.updateStatus(taskId!, next),
    successMessage: (_d, next) => `Status updated to ${STATUS_LABEL[next]}!`,
    onSuccess: invalidate,
  });

  const approveMutation = useAppMutation({
    mutationFn: () => projectTasksApi.approve(taskId!),
    successMessage: 'Task approved!',
    onSuccess: invalidate,
  });

  const rejectMutation = useAppMutation({
    mutationFn: (reason: string) => projectTasksApi.reject(taskId!, reason),
    successMessage: 'Task sent back for changes.',
    onSuccess: () => { invalidate(); setShowRejectDialog(false); },
  });

  const cancelMutation = useAppMutation({
    mutationFn: (reason: string) => projectTasksApi.cancel(taskId!, reason),
    successMessage: 'Task cancelled. The assignee has been notified.',
    onSuccess: () => { invalidate(); setShowCancelDialog(false); },
  });

  const commentMutation = useAppMutation({
    mutationFn: ({ body, replyToId }: { body: string; replyToId?: string }) =>
      projectTasksApi.createComment(taskId!, body, replyToId),
    // Suppress success toast — matches TaskDetail: the comment appearing
    // instantly in the thread is the feedback.
    showSuccessToast: false,
    onSuccess: () => { invalidate(); },
  });

  const uploadManager = useAttachmentUploadManager(
    useCallback((file: File) => projectTasksApi.uploadFile(taskId!, file), [taskId]),
    useCallback(() => { invalidate(); toast.success('File uploaded successfully!'); }, [invalidate, toast])
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !taskId) return;
    uploadManager.uploadFiles(files);
    e.target.value = '';
  };

  const handleAddDriveLink = async () => {
    if (!driveLinkName.trim() || !driveLinkUrl.trim()) return;
    try {
      await projectTasksApi.addDriveLink(taskId!, driveLinkName.trim(), driveLinkUrl.trim());
      setDriveLinkName('');
      setDriveLinkUrl('');
      invalidate();
      toast.success('Link attached!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to attach link.'));
    }
  };

  const handleDeleteAttachment = (attachmentId: string) => {
    projectTasksApi.deleteAttachment(taskId!, attachmentId)
      .then(() => { invalidate(); toast.success('Attachment removed.'); })
      .catch(() => toast.error('Failed to remove attachment.'));
  };

  if (isError) return <NotFound />;

  if (isLoading || !task) {
    return (
      <PageShell title="Project Task">
        <TaskDetailSkeleton />
      </PageShell>
    );
  }

  const isAssignee = task.assigneeId === currentUserId;
  const projectLeaderId = task.project?.leaderId;
  const isLeader = projectLeaderId === currentUserId || currentUserRole === 'CEO';
  const nextAction = NEXT_ACTION[task.status];
  const isDone = task.status === 'DONE';
  const isCancelled = task.status === 'CANCELLED';
  const isPendingApproval = task.status === 'PENDING_APPROVAL';

  return (
    <>
    <PageShell title="Project Task">
      {showRejectDialog && (
        <RejectDialog
          onConfirm={(r) => rejectMutation.mutate(r)}
          onCancel={() => setShowRejectDialog(false)}
          isPending={rejectMutation.isPending}
        />
      )}

      <CancelTaskDialog
        open={showCancelDialog}
        onConfirm={(r) => cancelMutation.mutate(r)}
        onCancel={() => setShowCancelDialog(false)}
        isPending={cancelMutation.isPending}
        taskTitle={task.title}
      />

      <div className="task-detail">
        <Link to={`/${roleBase}/projects/${projectId}`} className="task-detail__back">
          <ArrowLeft size={14} /> Back to Project
        </Link>

        {/* Main task card */}
        <div className="task-card">
          <div className="task-card__head">
            <h1 className="task-card__title">{task.title}</h1>
            {/* Priority lives in the meta grid below, exactly as on the Task
                detail page — showing it twice made the head crowded. */}
            <GStatusBadge status={task.status} />
          </div>

          <div className="task-card__body">
            {/* Description — same DOM shape as TaskDetail so
                `.task-card__desc p` typography applies identically. */}
            {task.description ? (
              <div className="task-card__desc">
                <p>{task.description}</p>
              </div>
            ) : (
              <p className="task-card__desc task-card__desc--empty">No description provided.</p>
            )}

            <div className="task-card__divider" />

            <div className="task-card__meta-grid">
              <div>
                <div className="task-meta-item__label"><Clock size={11} /> Due date</div>
                <div className="task-meta-item__value">{formatDate(task.dueDate)}</div>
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <GAvatar size="xs" name={task.assignee.name} src={task.assignee.avatarUrl} />
                  <span className="task-meta-item__value">{task.assignee.name}</span>
                  <RoleBadge user={task.assignee} />
                </div>
              </div>
            </div>

            <div className="task-card__divider" />

            {isCancelled ? (
              <div className="task-cancelled-note">
                <div className="task-cancelled-note__head">
                  <Ban size={14} />
                  <span>This task was cancelled</span>
                  {task.cancelledAt && (
                    <span className="task-cancelled-note__when">
                      {new Date(task.cancelledAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                </div>
                <p className="task-cancelled-note__reason">
                  {task.cancelReason?.trim() || 'No reason was given.'}
                </p>
              </div>
            ) : isDone ? (
              <div className="task-banner task-banner--success">
                <div className="task-banner__icon"><CheckCircle2 size={22} /></div>
                <div>
                  <div className="task-banner__title">Task Completed</div>
                  <div className="task-banner__sub">Finished on {formatDate(task.updatedAt)}</div>
                </div>
              </div>
            ) : (
              <div className="task-stepper">
                {isPendingApproval && (
                  <div className="task-banner task-banner--warning" style={{ marginBottom: 20 }}>
                    <div className="task-banner__icon"><Clock size={22} /></div>
                    <div>
                      <div className="task-banner__title">Pending Approval</div>
                      <div className="task-banner__sub">
                        {isLeader
                          ? 'This task requires your approval.'
                          : 'Submitted for review. Please wait.'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="task-stepper__track">
                  <div className="task-stepper__line" />
                  {STEPS.map((s, i) => {
                    const curIdx = STEPS.indexOf(task.status as typeof STEPS[number]);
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

                {isAssignee && nextAction && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <button
                      className="tasks-btn tasks-btn--primary"
                      style={{ width: '100%', maxWidth: 260, justifyContent: 'center' }}
                      onClick={() => {
                        if (nextAction.next === 'PENDING_APPROVAL' && (!task.attachments || !task.attachments.some((a) => a.uploadedById === currentUserId))) {
                          toast.info('Upload your own file before submitting for approval.');
                          return;
                        }
                        statusMutation.mutate(nextAction.next);
                      }}
                      disabled={statusMutation.isPending}
                    >
                      {statusMutation.isPending ? 'Updating…' : nextAction.label}
                    </button>
                  </div>
                )}

                {isPendingApproval && isLeader && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        onClick={() => setShowApproveDialog(true)}
                        disabled={approveMutation.isPending}
                        className="tasks-btn tasks-btn--primary"
                        style={{ flex: 1, justifyContent: 'center' }}
                      >
                        {approveMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={13} />}
                        Approve
                      </button>
                      <button
                        onClick={() => setShowRejectDialog(true)}
                        disabled={rejectMutation.isPending}
                        className="tasks-btn tasks-btn--danger"
                        style={{ flex: 1, justifyContent: 'center' }}
                      >
                        Request Changes
                      </button>
                    </div>
                  </div>
                )}

                {/* Leader cancel action */}
                {isLeader && !isCancelled && !isDone && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
                    <button
                      type="button"
                      onClick={() => setShowCancelDialog(true)}
                      disabled={cancelMutation.isPending}
                      className="tasks-btn tasks-btn--ghost"
                      style={{ width: 'auto', color: 'var(--danger)', fontSize: 12 }}
                    >
                      Cancel task
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sub-tasks & Dependencies */}
        <div className="task-panel">
          <div className="task-panel__head">Sub-tasks & Dependencies</div>
          <div className="task-panel__body">
            <SubTasksList taskId={taskId!} isProjectTask canEdit={task.status !== 'DONE'} assigneeId={task.assigneeId} parentTitle={task.title} parentDescription={task.description || undefined} />
            <div style={{ height: 1, background: 'var(--border)', margin: '16px 0' }} />
            <TaskDependencies taskId={taskId!} isProjectTask canEdit={isLeader || isAssignee} />
          </div>
        </div>

        {/* Attachments */}
        <div className="task-panel">
          <div className="task-panel__head">Attachments</div>
          <div className="task-panel__body">

            <AttachmentList
              attachments={task.attachments ?? []}
              currentUserId={currentUserId}
              onDelete={handleDeleteAttachment}
            />

            <input type="file" style={{ display: 'none' }} id="project-task-file-upload" multiple onChange={handleFileUpload} />
            <button
              className="tasks-btn tasks-btn--ghost"
              style={{ width: 'auto' }}
              disabled={uploadManager.isUploading}
              onClick={() => document.getElementById('project-task-file-upload')?.click()}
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

        {/* Comments */}
        <div className="task-panel" id="comments" ref={commentsRef}>
          <div className="task-panel__head">Comments</div>
          <div className="task-panel__body">
            <CommentThread
              comments={task.comments ?? []}
              currentUserId={currentUserId}
              isSubmitting={commentMutation.isPending}
              onSubmitComment={(body, replyToId) => commentMutation.mutateAsync({ body, replyToId })}
              onToggleReaction={async (commentId, emoji) => {
                await projectTasksApi.toggleReaction(taskId!, commentId, emoji);
                invalidate();
              }}
              onEditComment={async (commentId, body) => {
                try {
                  await projectTasksApi.editComment(taskId!, commentId, body);
                  invalidate();
                  toast.success('Comment updated');
                } catch (err) {
                  toast.error(getApiErrorMessage(err, 'Failed to edit comment'));
                }
              }}
              onDeleteComment={async (commentId) => {
                try {
                  await projectTasksApi.deleteComment(taskId!, commentId);
                  invalidate();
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

    <ApproveTaskDialog
      open={showApproveDialog}
      onConfirm={() => { setShowApproveDialog(false); approveMutation.mutate(); }}
      onCancel={() => setShowApproveDialog(false)}
      isPending={approveMutation.isPending}
      taskTitle={task.title}
      assigneeName={task.assignee?.name}
    />
    </>
  );
}
