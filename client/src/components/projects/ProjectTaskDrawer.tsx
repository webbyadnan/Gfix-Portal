/**
 * ProjectTaskDrawer — slide-over task detail panel
 *
 * Same approval / attachment / comment logic as the regular Task system,
 * adapted for ProjectTasks.  Used by TeamProjectDetail, LeaderProjectDetail,
 * and CeoProjectDetail.
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  X, CheckCircle2, Clock, Calendar, Paperclip, Send, Loader2, Link2, Trash2,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../ui/Toast';
import { useAppMutation } from '../../hooks/useAppMutation';
import { projectTasksApi, type ProjectTaskFull } from '../../api/projectTasks';
import { GAvatar } from '../ui/GAvatar';
import { GBadge } from '../ui/GBadge';
import { GSpinner } from '../ui/GSpinner';
import { getApiErrorMessage } from '../../lib/apiError';

// ─── Status helpers ──────────────────────────────────────────────────────────
const STATUS_LABEL: Record<string, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Pending Approval',
  DONE: 'Done',
};

const STEPS = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'] as const;

const NEXT_ACTION: Partial<Record<string, { label: string; next: ProjectTaskFull['status'] }>> = {
  TODO: { label: 'Start Working', next: 'IN_PROGRESS' },
  IN_PROGRESS: { label: 'Submit for Approval', next: 'PENDING_APPROVAL' },
};

function formatDate(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function getInitials(name: string) {
  return name.split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
}

// ─── Attachment Item ─────────────────────────────────────────────────────────
function AttachItem({ att }: { att: ProjectTaskFull['attachments'][0] }) {
  if (att.driveLink) {
    return (
      <a
        href={att.driveLink}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 p-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--accent)] transition-colors text-xs text-[var(--text-secondary)] hover:text-[var(--accent)] group"
      >
        <Link2 size={13} className="shrink-0 text-blue-400" />
        <span className="truncate flex-1 font-medium">{att.fileName}</span>
        <ChevronRight size={12} className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
      </a>
    );
  }
  return (
    <a
      href={att.fileUrl ?? '#'}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 p-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--accent)] transition-colors text-xs text-[var(--text-secondary)] hover:text-[var(--accent)] group"
    >
      <Paperclip size={13} className="shrink-0 text-orange-400" />
      <span className="truncate flex-1 font-medium">{att.fileName}</span>
      <ChevronRight size={12} className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
    </a>
  );
}

// ─── Reject Dialog ───────────────────────────────────────────────────────────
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
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl shadow-2xl p-6 w-full max-w-md z-10">
        <h3 className="text-sm font-bold text-[var(--text-primary)] mb-2">Request Changes</h3>
        <p className="text-xs text-[var(--text-secondary)] mb-4">
          Provide feedback so the assignee knows what to fix.
        </p>
        <textarea
          className="w-full bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] resize-none focus:outline-none focus:border-[var(--accent)] mb-4"
          rows={4}
          placeholder="Describe what needs to change…"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="btn btn--ghost h-9 px-4 text-xs">Cancel</button>
          <button
            onClick={() => onConfirm(reason)}
            disabled={isPending}
            className="btn h-9 px-4 text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold disabled:opacity-60"
          >
            {isPending ? <Loader2 size={13} className="animate-spin" /> : 'Send Back'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Drawer ─────────────────────────────────────────────────────────────
interface ProjectTaskDrawerProps {
  taskId: string;
  projectId: string;
  /** The logged-in user's id */
  currentUserId: string;
  /** The logged-in user's role */
  currentUserRole: string;
  /** Who leads this project */
  projectLeaderId: string;
  /** Query keys to invalidate on mutation success */
  invalidateKeys?: string[][];
  onClose: () => void;
}

export function ProjectTaskDrawer({
  taskId,
  projectId,
  currentUserId,
  currentUserRole,
  projectLeaderId,
  invalidateKeys = [],
  onClose,
}: ProjectTaskDrawerProps) {
  const qc = useQueryClient();
  const toast = useToast();

  const [commentBody, setCommentBody] = useState('');
  const [driveLinkName, setDriveLinkName] = useState('');
  const [driveLinkUrl, setDriveLinkUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);

  const qKey = ['project-task', taskId];
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: qKey });
    invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: k }));
  };

  const { data: task, isLoading, isError } = useQuery({
    queryKey: qKey,
    queryFn: () => projectTasksApi.getTask(taskId),
    enabled: !!taskId,
  });

  const statusMutation = useAppMutation({
    mutationFn: (next: ProjectTaskFull['status']) => projectTasksApi.updateStatus(taskId, next),
    successMessage: (_d, next) => `Status updated to ${STATUS_LABEL[next]}!`,
    onSuccess: invalidate,
  });

  const approveMutation = useAppMutation({
    mutationFn: () => projectTasksApi.approve(taskId),
    successMessage: 'Task approved!',
    onSuccess: invalidate,
  });

  const rejectMutation = useAppMutation({
    mutationFn: (reason: string) => projectTasksApi.reject(taskId, reason),
    successMessage: 'Task sent back for changes.',
    onSuccess: () => { invalidate(); setShowRejectDialog(false); },
  });

  const commentMutation = useAppMutation({
    mutationFn: (body: string) => projectTasksApi.createComment(taskId, body),
    successMessage: 'Comment added!',
    onSuccess: () => { setCommentBody(''); invalidate(); },
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await projectTasksApi.uploadFile(taskId, file);
      invalidate();
      toast.success('File uploaded!');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Upload failed.'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddDriveLink = () => {
    if (!driveLinkName.trim() || !driveLinkUrl.trim()) return;
    projectTasksApi.addDriveLink(taskId, driveLinkName.trim(), driveLinkUrl.trim())
      .then(() => { setDriveLinkName(''); setDriveLinkUrl(''); invalidate(); })
      .catch(() => toast.error('Failed to add link.'));
  };

  // Determine role-based rendering
  const isAssignee = task?.assigneeId === currentUserId;
  const isLeader = projectLeaderId === currentUserId || currentUserRole === 'CEO';
  const nextAction = task ? NEXT_ACTION[task.status] : null;
  const isPendingApproval = task?.status === 'PENDING_APPROVAL';
  const isDone = task?.status === 'DONE';

  return (
    <>
      {showRejectDialog && (
        <RejectDialog
          onConfirm={(r) => rejectMutation.mutate(r)}
          onCancel={() => setShowRejectDialog(false)}
          isPending={rejectMutation.isPending}
        />
      )}

      <div className="flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--border)] shrink-0">
          <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider">Task Details</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors rounded-md"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {isLoading && (
            <div className="flex justify-center py-12"><GSpinner size="md" /></div>
          )}
          {isError && (
            <p className="text-xs text-red-400 text-center py-8">Failed to load task details.</p>
          )}

          {task && (
            <>
              {/* Title + badges */}
              <div className="flex flex-col gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)] leading-snug">{task.title}</h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <GBadge
                    variant={
                      task.status === 'DONE' ? 'success' :
                      task.status === 'PENDING_APPROVAL' ? 'warning' :
                      task.status === 'IN_PROGRESS' ? 'accent' : 'muted'
                    }
                  >
                    {STATUS_LABEL[task.status]}
                  </GBadge>
                  <GBadge
                    variant={
                      task.priority === 'HIGH' ? 'danger' :
                      task.priority === 'MEDIUM' ? 'warning' : 'muted'
                    }
                  >
                    {task.priority}
                  </GBadge>
                </div>
              </div>

              {/* Description */}
              {task.description && (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                  {task.description}
                </p>
              )}

              {/* Meta */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider flex items-center gap-1">
                    <Calendar size={10} /> Due Date
                  </span>
                  <span className="text-xs font-mono text-[var(--text-secondary)]">{formatDate(task.dueDate)}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider">Assignee</span>
                  <div className="flex items-center gap-1.5">
                    <GAvatar size="xs" name={task.assignee.name} src={task.assignee.avatarUrl} />
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{task.assignee.name}</span>
                  </div>
                </div>
              </div>

              {/* Progress stepper */}
              {isDone ? (
                <div className="flex items-center gap-3 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
                  <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-emerald-400">Task Completed</p>
                    <p className="text-[11px] text-emerald-600">Finished on {formatDate(task.updatedAt)}</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {/* Stepper track */}
                  <div className="relative flex items-center justify-between px-1">
                    <div className="absolute left-4 right-4 top-[13px] h-[2px] bg-[var(--border)]" />
                    {STEPS.map((s, i) => {
                      const curIdx = STEPS.indexOf(task.status as typeof STEPS[number]);
                      const isAct = i === curIdx;
                      const isPast = i < curIdx;
                      return (
                        <div key={s} className="flex flex-col items-center gap-1 z-10">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border-2 transition-colors
                              ${isPast ? 'bg-emerald-500 border-emerald-500 text-white' :
                                isAct ? 'bg-[var(--accent)] border-[var(--accent)] text-white' :
                                'bg-[var(--bg-surface-2)] border-[var(--border)] text-[var(--text-tertiary)]'}`}
                          >
                            {isPast ? <CheckCircle2 size={12} /> : i + 1}
                          </div>
                          <span className={`text-[9px] font-semibold text-center leading-tight max-w-[52px]
                            ${isAct ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)]'}`}>
                            {STATUS_LABEL[s]}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Assignee action */}
                  {isAssignee && nextAction && (
                    <button
                      className="w-full py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                      onClick={() => statusMutation.mutate(nextAction.next)}
                      disabled={statusMutation.isPending}
                    >
                      {statusMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : null}
                      {statusMutation.isPending ? 'Updating…' : nextAction.label}
                    </button>
                  )}

                  {/* Pending approval banner */}
                  {isPendingApproval && !isLeader && (
                    <div className="flex items-center gap-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl">
                      <Clock size={18} className="text-amber-400 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-amber-400">Awaiting Leader Approval</p>
                        <p className="text-[11px] text-amber-600">Submitted for review. Please wait.</p>
                      </div>
                    </div>
                  )}

                  {/* Leader approval actions */}
                  {isPendingApproval && isLeader && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl">
                        <Clock size={18} className="text-amber-400 shrink-0" />
                        <p className="text-xs font-bold text-amber-400">This task requires your approval</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => approveMutation.mutate()}
                          disabled={approveMutation.isPending}
                          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
                        >
                          {approveMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={13} />}
                          Approve
                        </button>
                        <button
                          onClick={() => setShowRejectDialog(true)}
                          disabled={rejectMutation.isPending}
                          className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-60"
                        >
                          Request Changes
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── Attachments ── */}
              <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-2">
                <h4 className="text-[11px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider flex items-center gap-1.5">
                  <Paperclip size={11} /> Attachments
                </h4>

                {task.attachments.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    {task.attachments.map((att) => <AttachItem key={att.id} att={att} />)}
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--text-tertiary)] italic">No attachments yet.</p>
                )}

                {/* Upload button */}
                <div className="flex flex-col gap-2 mt-1">
                  <input
                    type="file"
                    id={`pt-file-upload-${taskId}`}
                    style={{ display: 'none' }}
                    onChange={handleFileUpload}
                  />
                  <button
                    className="flex items-center gap-1.5 text-xs text-[var(--accent)] hover:text-[var(--accent-hover)] font-semibold transition-colors disabled:opacity-60"
                    disabled={uploading}
                    onClick={() => document.getElementById(`pt-file-upload-${taskId}`)?.click()}
                  >
                    {uploading ? <Loader2 size={12} className="animate-spin" /> : <Paperclip size={12} />}
                    {uploading ? 'Uploading…' : 'Upload file'}
                  </button>

                  {/* Drive link row */}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="Link name"
                      value={driveLinkName}
                      onChange={(e) => setDriveLinkName(e.target.value)}
                      className="flex-1 min-w-0 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <input
                      type="url"
                      placeholder="Drive URL"
                      value={driveLinkUrl}
                      onChange={(e) => setDriveLinkUrl(e.target.value)}
                      className="flex-1 min-w-0 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg px-2 py-1.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      onClick={handleAddDriveLink}
                      disabled={!driveLinkName.trim() || !driveLinkUrl.trim()}
                      className="px-3 py-1.5 bg-[var(--bg-surface-3)] hover:bg-[var(--border)] text-[var(--text-secondary)] text-[11px] font-semibold rounded-lg transition-colors disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              {/* ── Comments ── */}
              <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-3">
                <h4 className="text-[11px] font-bold text-[var(--text-tertiary)] uppercase tracking-wider flex items-center gap-1.5">
                  <Send size={11} /> Comments
                </h4>

                {task.comments.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {task.comments.map((c) => (
                      <div key={c.id} className="flex gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {c.author ? getInitials(c.author.name) : '?'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2 mb-0.5">
                            <span className="text-[11px] font-bold text-[var(--text-primary)]">{c.author?.name ?? 'Unknown'}</span>
                            <span className="text-[10px] text-[var(--text-tertiary)] font-mono">{formatDate(c.createdAt)}</span>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">{c.body}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--text-tertiary)] italic">No comments yet.</p>
                )}

                {/* Add comment */}
                <div className="flex gap-2 mt-1">
                  <textarea
                    placeholder="Add a comment…"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    rows={2}
                    className="flex-1 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] resize-none focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    onClick={() => commentMutation.mutate(commentBody)}
                    disabled={!commentBody.trim() || commentMutation.isPending}
                    className="w-9 h-9 shrink-0 self-end rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center transition-colors disabled:opacity-50"
                  >
                    {commentMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
