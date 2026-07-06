import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, HelpCircle, Send, Loader2, Paperclip } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { useToast } from '../../components/ui/Toast';
import { leaderTaskDetailApi, type UpdateTaskPayload, type Priority } from '../../api/leaderTaskDetail';
import { leaderTeamApi } from '../../api/leaderTeam';
import { taskCommentsApi } from '../../api/taskComments';
import { taskAttachmentsApi } from '../../api/taskAttachments';
import type { TaskStatus } from '../../api/leaderTasks';
import { GStatusBadge } from '../../components/ui/GStatusBadge';
import { GSpinner } from '../../components/ui/GSpinner';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { AiAssistant } from '../../components/tasks/AiAssistant';
import { AttachmentItem } from '../../components/tasks/AttachmentPreview';
import '../tasks.css';

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'TODO', label: 'To Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'DONE', label: 'Done' },
  { value: 'OVERDUE', label: 'Overdue' },
];
const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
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
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const [title,          setTitle]          = useState('');
  const [description,    setDescription]    = useState('');
  const [dueDate,        setDueDate]        = useState('');
  const [points,         setPoints]         = useState(0);
  const [priority,       setPriority]       = useState<Priority>('MEDIUM');
  const [status,         setStatus]         = useState<TaskStatus>('TODO');
  const [assigneeId,     setAssigneeId]     = useState('');
  const [dirty,          setDirty]          = useState(false);
  const [saveError,      setSaveError]      = useState('');
  const [saveSuccess,    setSaveSuccess]    = useState(false);
  const [commentBody,    setCommentBody]    = useState('');

  const { data: task, isLoading, error } = useQuery({
    queryKey: ['leader', 'task', id],
    queryFn: () => leaderTaskDetailApi.getTask(id!),
    enabled: !!id,
    retry: false,
  });
  const { data: members }     = useQuery({ queryKey: ['leader', 'team', 'members'], queryFn: leaderTeamApi.getMembers, staleTime: 60_000 });
  const { data: comments }    = useQuery({ queryKey: ['leader', 'task', 'comments', id], queryFn: () => taskCommentsApi.getComments(id!), enabled: !!id });
  const { data: attachments } = useQuery({ queryKey: ['leader', 'task', 'attachments', id], queryFn: () => taskAttachmentsApi.getAttachments(id!), enabled: !!id });

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setDueDate(task.dueDate ? task.dueDate.split('T')[0] : '');
    setPoints(task.points);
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

  const commentMutation = useAppMutation({
    mutationFn: (body: string) => taskCommentsApi.createComment(id!, body),
    successMessage: 'Comment added!',
    onSuccess: () => { setCommentBody(''); qc.invalidateQueries({ queryKey: ['leader', 'task', 'comments', id] }); },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    saveMutation.mutate({
      title: title.trim(), description: description.trim() || undefined,
      dueDate: dueDate || null, points: Number(points), priority, status,
      assigneeId: assigneeId === 'none' ? null : assigneeId,
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    try {
      await taskAttachmentsApi.uploadFile(id, file);
      qc.invalidateQueries({ queryKey: ['leader', 'task', 'attachments', id] });
    } catch { toast.error('Upload failed.'); }
  };

  const handleAddDriveLink = () => {
    const el    = document.getElementById('drive-link-name') as HTMLInputElement;
    const urlEl = document.getElementById('drive-link-url') as HTMLInputElement;
    const name  = el?.value?.trim();
    const url   = urlEl?.value?.trim();
    if (!name || !url || !id) return;
    taskAttachmentsApi.addDriveLink(id, name, url)
      .then(() => { el.value = ''; urlEl.value = ''; qc.invalidateQueries({ queryKey: ['leader', 'task', 'attachments', id] }); })
      .catch(() => toast.error('Failed to add link.'));
  };

  // ── Loading ──
  if (isLoading) {
    return (
      <div className="app-shell"><Sidebar /><div className="main-content"><Topbar title="Task Detail" />
        <main className="page-area"><div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="lg" /></div></main>
      </div></div>
    );
  }

  // ── Error ──
  if (error) {
    const code = (error as any).response?.status;
    const msg  = code === 403 ? 'This task does not belong to your department.' : code === 404 ? 'Task not found.' : 'Failed to load task.';
    return (
      <div className="app-shell"><Sidebar /><div className="main-content"><Topbar title="Task Detail" />
        <main className="page-area">
          <div className="task-detail">
            <Link to="/leader/tasks" className="task-detail__back"><ArrowLeft size={14} /> Back to tasks</Link>
            <div className="tasks-empty">
              <div className="tasks-empty__icon">{code === 403 ? <Lock size={22} /> : <HelpCircle size={22} />}</div>
              <div className="tasks-empty__title">{msg}</div>
            </div>
          </div>
        </main>
      </div></div>
    );
  }

  const assignableMembers = (members ?? []).filter(m => !m.isPending);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Task Detail" />
        <main className="page-area">
          <div className="task-detail">
            {/* Back */}
            <Link to="/leader/tasks" className="task-detail__back"><ArrowLeft size={14} /> Back to tasks</Link>

            {/* Title + status */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <h1 className="tasks-page__title">{task?.title}</h1>
              <GStatusBadge status={task!.status} />
            </div>



            {/* Edit form */}
            <form onSubmit={handleSave}>
              <div className="task-create-form">
                <div>
                  <div className="task-create-form__label">Title</div>
                  <input id="task-title" type="text" value={title} onChange={(e) => { setTitle(e.target.value); markDirty(); }} required />
                </div>

                <div>
                  <div className="task-create-form__label">Description</div>
                  <RichTextEditor content={description} onChange={(val) => { setDescription(val); markDirty(); }} placeholder="No description" />
                </div>

                <div className="task-create-form__row">
                  <div>
                    <div className="task-create-form__label">Status</div>
                    <select value={status} onChange={(e) => { setStatus(e.target.value as TaskStatus); markDirty(); }} disabled={task?.status === 'DONE'}>
                      {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <div className="task-create-form__label">Priority</div>
                    <select value={priority} onChange={(e) => { setPriority(e.target.value as Priority); markDirty(); }}>
                      {PRIORITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>

                <div className="task-create-form__row">
                  <div>
                    <div className="task-create-form__label">Due Date</div>
                    <input id="task-due" type="date" value={dueDate} onChange={(e) => { setDueDate(e.target.value); markDirty(); }} />
                  </div>
                  <div>
                    <div className="task-create-form__label">Points</div>
                    <input id="task-points" type="number" min={0} value={points} onChange={(e) => { setPoints(Number(e.target.value)); markDirty(); }} />
                  </div>
                </div>

                <div>
                  <div className="task-create-form__label">Assignee</div>
                  <select value={assigneeId} onChange={(e) => { setAssigneeId(e.target.value); markDirty(); }}>
                    <option value="none">— Unassigned —</option>
                    {assignableMembers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>

                {saveError   && <p style={{ fontSize: 12, color: 'var(--danger)' }}>{saveError}</p>}
                {saveSuccess && !dirty && <p style={{ fontSize: 12, color: 'var(--success)' }}>Changes saved successfully.</p>}

                <div className="task-create-form__footer">
                  <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => navigate('/leader/tasks')}>Cancel</button>
                  <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={!dirty || saveMutation.isPending}>
                    {saveMutation.isPending ? <GSpinner size="sm" color="var(--bg-base)" /> : null}
                    {saveMutation.isPending ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </div>
            </form>

            {/* AI Assistant */}
            <AiAssistant taskId={id!} />

            {/* Attachments */}
            <div className="task-panel">
              <div className="task-panel__head">Attachments</div>
              <div className="task-panel__body">
                {attachments && attachments.length > 0
                  ? <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{attachments.map((att) => <AttachmentItem key={att.id} att={att} />)}</div>
                  : <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No attachments yet.</p>
                }
                <input type="file" id="leader-task-file-upload" style={{ display: 'none' }} onChange={handleFileUpload} />
                <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => document.getElementById('leader-task-file-upload')?.click()}>
                  <Paperclip size={14} /> Upload file
                </button>
                <div className="attach-input-row">
                  <input id="drive-link-name" type="text" placeholder="File name" className="attach-text-input attach-text-input--name" />
                  <input id="drive-link-url"  type="url"  placeholder="Google Drive link" className="attach-text-input attach-text-input--url" />
                  <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={handleAddDriveLink}>Add link</button>
                </div>
              </div>
            </div>

            {/* Comments */}
            <div className="task-panel">
              <div className="task-panel__head">Comments</div>
              <div className="task-panel__body">
                {comments && comments.length > 0 ? (
                  <div className="comment-list">
                    {comments.map((c) => (
                      <div key={c.id} className="comment-row">
                        <div className="comment-avatar">{c.author ? getInitials(c.author.name) : '?'}</div>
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
                ) : <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No comments yet.</p>}
                <div className="comment-input-row">
                  <textarea placeholder="Add a comment…" value={commentBody} onChange={(e) => setCommentBody(e.target.value)} rows={2} />
                  <button className="comment-send-btn" onClick={() => commentMutation.mutate(commentBody)} disabled={!commentBody.trim() || commentMutation.isPending}>
                    {commentMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
              <span>Created: {task?.createdAt ? new Date(task.createdAt).toLocaleDateString() : '—'}</span>
              <span>Updated: {task?.updatedAt ? new Date(task.updatedAt).toLocaleDateString() : '—'}</span>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
