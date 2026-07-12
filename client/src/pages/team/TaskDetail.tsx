import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, CheckCircle2, Clock, Calendar,
  AlertCircle, Paperclip, Send, Loader2,
} from 'lucide-react';
import DOMPurify from 'dompurify';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useToast } from '../../components/ui/Toast';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { tasksApi } from '../../api/tasks';
import { taskCommentsApi } from '../../api/taskComments';
import { taskAttachmentsApi } from '../../api/taskAttachments';
import type { Task } from '../../types';
import { GStatusBadge, GPriorityBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import { AiAssistant } from '../../components/tasks/AiAssistant';
import { AttachmentItem } from '../../components/tasks/AttachmentPreview';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_LABEL: Record<Task['status'], string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Pending Approval',
  DONE: 'Done',
  OVERDUE: 'Overdue',
};
const NEXT_ACTION: Partial<Record<Task['status'], { label: string; next: Task['status'] }>> = {
  TODO:        { label: 'Start working',        next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Submit for Approval',  next: 'PENDING_APPROVAL' },
  OVERDUE:     { label: 'Move to In Progress',  next: 'IN_PROGRESS' },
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
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Task Not Found" />
        <main className="page-area">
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
        </main>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function TeamTaskDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [statusError, setStatusError] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [driveLinkName, setDriveLinkName] = useState('');
  const [driveLinkUrl, setDriveLinkUrl]   = useState('');
  const [uploading, setUploading]         = useState(false);

  const { data: task, isLoading, isError } = useQuery({
    queryKey: ['tasks', 'detail', id],
    queryFn: () => tasksApi.getById(id!),
    retry: false,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
    qc.invalidateQueries({ queryKey: ['tasks', 'list'] });
    qc.invalidateQueries({ queryKey: ['tasks', 'my-today'] });
  };

  const statusMutation = useAppMutation({
    mutationFn: (next: Task['status']) => tasksApi.updateStatus(id!, next),
    successMessage: (_data, next) => `Task moved to ${STATUS_LABEL[next]}!`,
    onSuccess: () => { setStatusError(''); invalidate(); },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Could not update status.';
      setStatusError(msg);
    },
    showErrorToast: false,
  });

  const commentMutation = useAppMutation({
    mutationFn: (body: string) => taskCommentsApi.createComment(id!, body),
    successMessage: 'Comment added!',
    onSuccess: () => { setCommentBody(''); qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] }); },
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploading(true);
    try {
      await taskAttachmentsApi.uploadFile(id, file);
      qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
      toast.success('File uploaded successfully!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'File upload failed.'));
    } finally { setUploading(false); }
  };

  const handleAddDriveLink = () => {
    if (!driveLinkName.trim() || !driveLinkUrl.trim() || !id) return;
    taskAttachmentsApi.addDriveLink(id, driveLinkName.trim(), driveLinkUrl.trim())
      .then(() => {
        setDriveLinkName(''); setDriveLinkUrl('');
        qc.invalidateQueries({ queryKey: ['tasks', 'detail', id] });
      })
      .catch(() => toast.error('Failed to add link.'));
  };

  if (isError) return <NotFound />;

  if (isLoading || !task) {
    return (
      <div className="app-shell">
        <Sidebar />
        <div className="main-content">
          <Topbar title="Task" />
          <main className="page-area">
            <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
              <GSpinner size="lg" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  const nextAction = NEXT_ACTION[task.status];
  const isDone     = task.status === 'DONE';

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Task Detail" />
        <main className="page-area">
          <div className="task-detail">

            {/* Back link */}
            <Link to="/team/tasks" className="task-detail__back" id="link-back-to-tasks">
              <ArrowLeft size={14} /> Back to My Tasks
            </Link>

            {/* ── Main task card ── */}
            <div className="task-card">
              <div className="task-card__head">
                <h1 className="task-card__title">{task.title}</h1>
                <GStatusBadge status={task.status} />
              </div>

              <div className="task-card__body">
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
                          <div className="task-banner__sub">Submitted to your leader for approval.</div>
                        </div>
                      </div>
                    )}
                    <div className="task-stepper__track">
                      <div className="task-stepper__line" />
                      {STEPS.map((s, i) => {
                        const curIdx  = STEPS.indexOf(task.status === 'OVERDUE' ? 'TODO' : task.status);
                        const isAct   = i === curIdx;
                        const isPast  = i < curIdx;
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
                          style={{ minWidth: 240, justifyContent: 'center' }}
                          onClick={() => statusMutation.mutate(nextAction.next)}
                          disabled={statusMutation.isPending}
                        >
                          {statusMutation.isPending ? <GSpinner size="sm" color="var(--bg-base)" /> : null}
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

            {/* ── AI Assistant ── */}
            <AiAssistant taskId={id!} />

            {/* ── Attachments ── */}
            <div className="task-panel">
              <div className="task-panel__head">Attachments</div>
              <div className="task-panel__body">
                {task.attachments && task.attachments.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {task.attachments.map((att) => <AttachmentItem key={att.id} att={att} />)}
                  </div>
                ) : (
                  <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No attachments yet.</p>
                )}

                <input type="file" className="hidden" id="task-file-upload" onChange={handleFileUpload} style={{ display: 'none' }} />
                <button
                  className="tasks-btn tasks-btn--ghost"
                  style={{ width: 'auto' }}
                  disabled={uploading}
                  onClick={() => document.getElementById('task-file-upload')?.click()}
                >
                  {uploading ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />}
                  Upload file
                </button>

                <div className="attach-input-row">
                  <input
                    type="text"
                    placeholder="File name"
                    value={driveLinkName}
                    onChange={(e) => setDriveLinkName(e.target.value)}
                    className="attach-text-input attach-text-input--name"
                  />
                  <input
                    type="url"
                    placeholder="Google Drive link"
                    value={driveLinkUrl}
                    onChange={(e) => setDriveLinkUrl(e.target.value)}
                    className="attach-text-input attach-text-input--url"
                  />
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
            <div className="task-panel">
              <div className="task-panel__head">Comments</div>
              <div className="task-panel__body">
                {task.comments && task.comments.length > 0 ? (
                  <div className="comment-list">
                    {task.comments.map((c) => (
                      <div key={c.id} className="comment-row">
                        <div className="comment-avatar">
                          {c.author ? getInitials(c.author.name) : '?'}
                        </div>
                        <div className="comment-content">
                          <div className="comment-meta">
                            <span className="comment-name">{c.author?.name ?? 'Unknown'}</span>
                            <span className="comment-time">{formatDate(c.createdAt)}</span>
                          </div>
                          <p className="comment-body">{c.body}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No comments yet.</p>
                )}

                <div className="comment-input-row">
                  <textarea
                    placeholder="Add a comment…"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    rows={2}
                  />
                  <button
                    className="comment-send-btn"
                    onClick={() => commentMutation.mutate(commentBody)}
                    disabled={!commentBody.trim() || commentMutation.isPending}
                  >
                    {commentMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  </button>
                </div>
              </div>
            </div>

          </div>
        </main>
      </div>
    </div>
  );
}
