import { useState, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MessageSquare,
  KeyRound,
  FileCode,
  Send,
  Plus,
  Trash2,
  Download,
  Upload,
  Eye,
  EyeOff,
  Pin,
  Edit3,
  X,
  Check,
  Loader2,
  Paperclip,
} from 'lucide-react';
import { projectNotesApi, type ProjectNote, type ProjectNoteType } from '../../api/projectNotes';
import { ProjectFilesTab } from './ProjectFilesTab';
import { uploadApi } from '../../api/upload';
import { GCard } from '../ui/GCard';
import { GAvatar } from '../ui/GAvatar';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../hooks/useAuth';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function relativeTime(iso: string) {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString([], { day: '2-digit', month: 'short' });
}

function formatFileSize(bytes: number | null) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── Tab Definitions ─────────────────────────────────────────────────────────

type ProjectHubTab = ProjectNoteType | 'FILES';

const TABS: { key: ProjectHubTab; label: string; icon: typeof MessageSquare }[] = [
  { key: 'MESSAGE', label: 'Messages', icon: MessageSquare },
  { key: 'ACCESS', label: 'Access', icon: KeyRound },
  { key: 'ENV_FILE', label: 'Env Files', icon: FileCode },
  { key: 'FILES', label: 'Files', icon: Paperclip },
];

// ─── Props ───────────────────────────────────────────────────────────────────

interface ProjectHubProps {
  projectId: string;
  leaderId: string;
  isArchived?: boolean;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function ProjectHub({ projectId, leaderId, isArchived = false }: ProjectHubProps) {
  const [activeTab, setActiveTab] = useState<ProjectHubTab>('MESSAGE');
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const currentUserId = user?.id || '';
  const currentUserRole = user?.role || 'TEAM';

  const isLeaderOrExec = currentUserId === leaderId || currentUserRole === 'CEO' || currentUserRole === 'MD';

  const noteType: ProjectNoteType | null = activeTab === 'FILES' ? null : activeTab;
  const queryKey = ['project-notes', projectId, noteType];

  const { data: notes = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => (noteType ? projectNotesApi.getNotes(projectId, noteType) : Promise.resolve([])),
    enabled: !!projectId && noteType !== null,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['project-notes', projectId] });

  return (
    <GCard className="flex flex-col gap-0 !p-0 overflow-hidden">
      {/* Tab Bar */}
      <div className="flex border-b border-[var(--border)]">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex-1 basis-0 min-w-0 flex items-center justify-center gap-0.5 sm:gap-1.5 px-0.5 sm:px-1.5 py-2.5 text-[9px] sm:text-[11px] font-bold uppercase tracking-tight sm:tracking-wider whitespace-nowrap transition-all ${
              activeTab === key
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)] bg-[var(--accent)]/5'
                : 'text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
            }`}
          >
            <Icon size={12} className="shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="p-4">
        {activeTab === 'MESSAGE' && (
          <MessagesTab
            notes={notes}
            isLoading={isLoading}
            projectId={projectId}
            currentUserId={currentUserId}
            isLeaderOrExec={isLeaderOrExec}
            isArchived={isArchived}
            onMutate={invalidate}
          />
        )}
        {activeTab === 'ACCESS' && (
          <AccessTab
            notes={notes}
            isLoading={isLoading}
            projectId={projectId}
            currentUserId={currentUserId}
            isLeaderOrExec={isLeaderOrExec}
            isArchived={isArchived}
            onMutate={invalidate}
          />
        )}
        {activeTab === 'ENV_FILE' && (
          <EnvFilesTab
            notes={notes}
            isLoading={isLoading}
            projectId={projectId}
            currentUserId={currentUserId}
            isLeaderOrExec={isLeaderOrExec}
            isArchived={isArchived}
            onMutate={invalidate}
          />
        )}
        {activeTab === 'FILES' && (
          <ProjectFilesTab projectId={projectId} isArchived={isArchived} />
        )}
      </div>
    </GCard>
  );
}

// ─── Messages Tab ────────────────────────────────────────────────────────────

function MessagesTab({
  notes,
  isLoading,
  projectId,
  currentUserId,
  isLeaderOrExec,
  isArchived,
  onMutate,
}: {
  notes: ProjectNote[];
  isLoading: boolean;
  projectId: string;
  currentUserId: string;
  isLeaderOrExec: boolean;
  isArchived: boolean;
  onMutate: () => void;
}) {
  const toast = useToast();
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [notes]);

  const handleSend = async () => {
    if (!message.trim() || sending) return;
    try {
      setSending(true);
      await projectNotesApi.create(projectId, {
        type: 'MESSAGE',
        body: message.trim(),
      });
      setMessage('');
      onMutate();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    try {
      await projectNotesApi.delete(projectId, noteId);
      toast.success('Message deleted.');
      onMutate();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete message.');
    }
  };

  // Sort messages oldest first for chat-like display
  const sorted = [...notes].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  return (
    <div className="flex flex-col gap-3">
      {/* Message Feed */}
      <div ref={scrollRef} className="flex flex-col gap-2.5 max-h-[360px] min-h-[120px] overflow-y-auto pr-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-[var(--text-tertiary)]">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <MessageSquare size={24} className="text-[var(--text-tertiary)] mb-2" />
            <p className="text-[11px] text-[var(--text-tertiary)]">No messages yet. Start the conversation!</p>
          </div>
        ) : (
          sorted.map((note) => {
            const isOwn = note.authorId === currentUserId;
            return (
              <div key={note.id} className="flex items-start gap-2 group">
                <GAvatar size="xs" name={note.author.name} src={note.author.avatarUrl} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[var(--text-primary)]">{note.author.name}</span>
                    <span className="text-[9px] text-[var(--text-tertiary)]">{relativeTime(note.createdAt)}</span>
                    {note.pinned && <Pin size={9} className="text-amber-500" />}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed break-words whitespace-pre-wrap">
                    {note.body}
                  </p>
                </div>
                {!isArchived && (isOwn || isLeaderOrExec) && (
                  <button
                    onClick={() => handleDelete(note.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-tertiary)] hover:text-red-400 transition-all rounded"
                    title="Delete"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Message Input */}
      {!isArchived && (
        <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
          <div className="fw flex-1 min-w-0"><input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
            placeholder="Type a message..."
            className="flex-1 min-w-0 text-xs bg-[var(--bg-base)] border border-[var(--border)] rounded-lg px-3 py-2 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none transition-colors"
          /></div>
          <button
            onClick={handleSend}
            disabled={!message.trim() || sending}
            className="p-2 rounded-lg bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Access Tab ──────────────────────────────────────────────────────────────

function AccessTab({
  notes,
  isLoading,
  projectId,
  currentUserId,
  isLeaderOrExec,
  isArchived,
  onMutate,
}: {
  notes: ProjectNote[];
  isLoading: boolean;
  projectId: string;
  currentUserId: string;
  isLeaderOrExec: boolean;
  isArchived: boolean;
  onMutate: () => void;
}) {
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      toast.error('Title is required.');
      return;
    }
    try {
      setSaving(true);
      await projectNotesApi.create(projectId, {
        type: 'ACCESS',
        title: title.trim(),
        body: body.trim() || undefined,
      });
      toast.success('Access credential added.');
      setTitle('');
      setBody('');
      setShowForm(false);
      onMutate();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to add credential.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (noteId: string) => {
    try {
      await projectNotesApi.update(projectId, noteId, {
        title: editTitle.trim(),
        body: editBody.trim() || null,
      });
      toast.success('Credential updated.');
      setEditingId(null);
      onMutate();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update.');
    }
  };

  const handleDelete = async (noteId: string) => {
    try {
      await projectNotesApi.delete(projectId, noteId);
      toast.success('Credential deleted.');
      onMutate();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete.');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      {!isArchived && (
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
            Credentials & Logins
          </span>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-1 text-[10px] font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors"
          >
            {showForm ? <X size={12} /> : <Plus size={12} />}
            {showForm ? 'Cancel' : 'Add'}
          </button>
        </div>
      )}

      {/* Add Form */}
      {showForm && (
        <div className="flex flex-col gap-2 p-3 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg">
          <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. cPanel Login, GitHub Repo)"
            className="text-xs bg-transparent border border-[var(--border)] rounded-md px-3 py-1.5 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
          /></div>
          <div className="fw">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="URL, username, password, API key, etc."
              rows={3}
              className="text-xs bg-transparent border border-[var(--border)] rounded-md px-3 py-1.5 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none resize-none font-mono"
            />
          </div>
          <button
            onClick={handleCreate}
            disabled={!title.trim() || saving}
            className="self-end flex items-center gap-1 px-3 py-1.5 text-[10px] font-bold uppercase bg-[var(--accent)] text-white rounded-md hover:opacity-90 disabled:opacity-40 transition-all"
          >
            {saving ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
            Save
          </button>
        </div>
      )}

      {/* List */}
      <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-[var(--text-tertiary)]">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : notes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <KeyRound size={24} className="text-[var(--text-tertiary)] mb-2" />
            <p className="text-[11px] text-[var(--text-tertiary)]">No access credentials shared yet.</p>
          </div>
        ) : (
          notes.map((note) => {
            const isOwn = note.authorId === currentUserId;
            const canModify = isOwn || isLeaderOrExec;
            const isRevealed = revealedIds.has(note.id);
            const isEditing = editingId === note.id;

            return (
              <div
                key={note.id}
                className="p-3 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg group"
              >
                {isEditing ? (
                  <div className="flex flex-col gap-2">
                    <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="text-xs bg-transparent border border-[var(--border)] rounded-md px-2 py-1 text-[var(--text-primary)] focus:outline-none"
                    /></div>
                    <div className="fw">
                      <textarea
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        rows={3}
                        className="text-xs bg-transparent border border-[var(--border)] rounded-md px-2 py-1 text-[var(--text-primary)] focus:outline-none resize-none font-mono"
                      />
                    </div>
                    <div className="flex items-center gap-1 justify-end">
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleUpdate(note.id)}
                        className="px-2 py-1 text-[10px] font-bold text-[var(--accent)] hover:opacity-80 transition-all"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-[var(--text-primary)]">{note.title}</span>
                          {note.pinned && <Pin size={9} className="text-amber-500" />}
                        </div>
                        <span className="text-[9px] text-[var(--text-tertiary)]">
                          {note.author.name} · {relativeTime(note.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => toggleReveal(note.id)}
                          className="p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors rounded"
                          title={isRevealed ? 'Hide' : 'Reveal'}
                        >
                          {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                        {!isArchived && canModify && (
                          <>
                            <button
                              onClick={() => {
                                setEditingId(note.id);
                                setEditTitle(note.title || '');
                                setEditBody(note.body || '');
                              }}
                              className="p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 transition-all rounded"
                              title="Edit"
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              onClick={() => handleDelete(note.id)}
                              className="p-1 text-[var(--text-tertiary)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all rounded"
                              title="Delete"
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {note.body && (
                      <div className="mt-2">
                        {isRevealed ? (
                          <pre className="text-[11px] text-[var(--text-secondary)] font-mono whitespace-pre-wrap break-all bg-[var(--bg-surface-2)] p-2 rounded-md border border-[var(--border)]">
                            {note.body}
                          </pre>
                        ) : (
                          <div className="text-[11px] text-[var(--text-tertiary)] font-mono tracking-[0.15em]">
                            ••••••••••••••••
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ─── Env Files Tab ───────────────────────────────────────────────────────────

function EnvFilesTab({
  notes,
  isLoading,
  projectId,
  currentUserId,
  isLeaderOrExec,
  isArchived,
  onMutate,
}: {
  notes: ProjectNote[];
  isLoading: boolean;
  projectId: string;
  currentUserId: string;
  isLeaderOrExec: boolean;
  isArchived: boolean;
  onMutate: () => void;
}) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      // Upload file to ImageKit first
      const uploadResult = await uploadApi.uploadFile(file, file.name);
      // Then create a note with the file URL
      await projectNotesApi.create(projectId, {
        type: 'ENV_FILE',
        title: file.name,
        fileName: file.name,
        fileUrl: uploadResult.url,
        fileSize: file.size,
      });
      toast.success(`${file.name} uploaded successfully.`);
      onMutate();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to upload file.');
    } finally {
      setUploading(false);
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (noteId: string) => {
    try {
      await projectNotesApi.delete(projectId, noteId);
      toast.success('File deleted.');
      onMutate();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete file.');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      {!isArchived && (
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
            Config & Env Files
          </span>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1 text-[10px] font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors disabled:opacity-40"
          >
            {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
            Upload
          </button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleUpload}
            accept=".env,.env.local,.env.production,.env.development,.env.staging,.env.example,.yml,.yaml,.json,.toml,.ini,.cfg,.conf,.config,.properties,.xml,.txt"
          />
        </div>
      )}

      {/* File List */}
      <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-[var(--text-tertiary)]">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : notes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <FileCode size={24} className="text-[var(--text-tertiary)] mb-2" />
            <p className="text-[11px] text-[var(--text-tertiary)]">No env files uploaded yet.</p>
          </div>
        ) : (
          notes.map((note) => {
            const isOwn = note.authorId === currentUserId;
            const canDelete = isOwn || isLeaderOrExec;

            return (
              <div
                key={note.id}
                className="flex items-center justify-between p-3 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg group"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
                    <FileCode size={14} className="text-emerald-500" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                      {note.fileName || note.title}
                    </span>
                    <span className="text-[9px] text-[var(--text-tertiary)]">
                      {formatFileSize(note.fileSize)} · {note.author.name} · {relativeTime(note.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-0.5">
                  {note.fileUrl && (
                    <a
                      href={note.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={note.fileName}
                      className="p-1.5 text-[var(--text-tertiary)] hover:text-[var(--accent)] transition-colors rounded"
                      title="Download"
                    >
                      <Download size={13} />
                    </a>
                  )}
                  {!isArchived && canDelete && (
                    <button
                      onClick={() => handleDelete(note.id)}
                      className="p-1.5 text-[var(--text-tertiary)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all rounded"
                      title="Delete"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
