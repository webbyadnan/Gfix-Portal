import { useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  File as FileIcon,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Link2,
  Loader2,
  Paperclip,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  projectFilesApi,
  type ProjectFileLinkRecord,
  type ProjectFileRecord,
} from '../../api/projectFiles';
import {
  formatProjectFileMaxSize,
  MAX_PROJECT_FILES_PER_UPLOAD,
  MAX_PROJECT_LINK_TITLE_LENGTH,
  MAX_PROJECT_LINK_URL_LENGTH,
  validateProjectFileForUpload,
  validateProjectLinkInput,
} from '../../lib/projectFileValidation';
import { useToast } from '../ui/Toast';

interface ProjectFilesTabProps {
  projectId: string;
  isArchived?: boolean;
}

interface UploadItem {
  id: string;
  name: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

type ProjectFileListItem =
  | { kind: 'file'; createdAt: string; file: ProjectFileRecord }
  | { kind: 'link'; createdAt: string; link: ProjectFileLinkRecord };

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatLinkHost(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    return host || url;
  } catch {
    return url;
  }
}

function getFileIconStyle(file: ProjectFileRecord) {
  const name = file.originalName || '';
  const idx = name.lastIndexOf('.');
  const ext = idx > -1 ? name.slice(idx + 1).toLowerCase() : '';
  const mime = (file.mimeType || '').toLowerCase();

  if (mime.startsWith('image/')) {
    return {
      Icon: FileImage,
      iconClass: 'text-sky-400',
      bgClass: 'bg-sky-500/10 border-sky-500/20',
    };
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return {
      Icon: FileText,
      iconClass: 'text-red-400',
      bgClass: 'bg-red-500/10 border-red-500/20',
    };
  }
  if (
    ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(ext) ||
    mime.includes('zip') ||
    mime.includes('compressed') ||
    mime.includes('archive')
  ) {
    return {
      Icon: FileArchive,
      iconClass: 'text-amber-400',
      bgClass: 'bg-amber-500/10 border-amber-500/20',
    };
  }
  if (
    ['xls', 'xlsx', 'csv', 'ods'].includes(ext) ||
    mime.includes('spreadsheet') ||
    mime.includes('excel')
  ) {
    return {
      Icon: FileSpreadsheet,
      iconClass: 'text-emerald-400',
      bgClass: 'bg-emerald-500/10 border-emerald-500/20',
    };
  }
  if (
    ['doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'ppt', 'pptx'].includes(ext) ||
    mime.startsWith('text/') ||
    mime.includes('word') ||
    mime.includes('presentation')
  ) {
    return {
      Icon: FileText,
      iconClass: 'text-blue-400',
      bgClass: 'bg-blue-500/10 border-blue-500/20',
    };
  }
  return {
    Icon: FileIcon,
    iconClass: 'text-[var(--text-secondary)]',
    bgClass: 'bg-[var(--bg-surface-2)] border-[var(--border)]',
  };
}

async function getApiErrorMessage(err: unknown, fallback: string): Promise<string> {
  const e = err as { response?: { data?: unknown }; message?: string };
  const data = e?.response?.data;

  if (typeof data === 'string' && data.trim()) return data;
  if (data && typeof data === 'object') {
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      try {
        const text = await data.text();
        if (text) {
          try {
            const parsed = JSON.parse(text) as { message?: unknown };
            if (typeof parsed.message === 'string' && parsed.message) return parsed.message;
          } catch {
            return text;
          }
        }
      } catch {
        // Ignore blob parsing failures and fall through to the fallback message.
      }
    } else {
      const message = (data as { message?: unknown }).message;
      if (typeof message === 'string' && message) return message;
    }
  }
  return typeof e?.message === 'string' && e.message ? e.message : fallback;
}

export function ProjectFilesTab({ projectId, isArchived = false }: ProjectFilesTabProps) {
  const toast = useToast();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemCounter = useRef(0);

  const [dragActive, setDragActive] = useState(false);
  const [uploadItems, setUploadItems] = useState<UploadItem[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [addingLink, setAddingLink] = useState(false);
  const [deletingLinkId, setDeletingLinkId] = useState<string | null>(null);

  const filesQueryKey = ['project-files', projectId];
  const linksQueryKey = ['project-file-links', projectId];

  const filesQuery = useQuery({
    queryKey: filesQueryKey,
    queryFn: () => projectFilesApi.getFiles(projectId),
    enabled: !!projectId,
  });
  const linksQuery = useQuery({
    queryKey: linksQueryKey,
    queryFn: () => projectFilesApi.getLinks(projectId),
    enabled: !!projectId,
  });

  const files = filesQuery.data ?? [];
  const links = linksQuery.data ?? [];
  const isLoading = filesQuery.isLoading || linksQuery.isLoading;
  const isError = filesQuery.isError || linksQuery.isError;
  const error = filesQuery.error || linksQuery.error;
  const refetch = () => {
    void filesQuery.refetch();
    void linksQuery.refetch();
  };

  const isUploading = uploadItems.some((item) => item.status === 'uploading');

  const listItems: ProjectFileListItem[] = [
    ...files.map((file) => ({ kind: 'file' as const, createdAt: file.createdAt, file })),
    ...links.map((link) => ({ kind: 'link' as const, createdAt: link.createdAt, link })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const totalCount = listItems.length;

  const nextItemId = () => {
    itemCounter.current += 1;
    return `upload-${Date.now()}-${itemCounter.current}`;
  };

  const updateUploadItem = (id: string, patch: Partial<UploadItem>) => {
    setUploadItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const handleFiles = async (incoming: File[]) => {
    if (isArchived || incoming.length === 0) return;

    if (incoming.length > MAX_PROJECT_FILES_PER_UPLOAD) {
      toast.error(
        `Too many files. Maximum ${MAX_PROJECT_FILES_PER_UPLOAD} files per upload.`,
      );
      return;
    }

    const accepted: { file: File; itemId: string }[] = [];
    const rejected: UploadItem[] = [];

    for (const file of incoming) {
      const itemId = nextItemId();
      const validation = await validateProjectFileForUpload(file);
      if (!validation.ok) {
        rejected.push({
          id: itemId,
          name: file.name || 'Unnamed file',
          progress: 0,
          status: 'error',
          error: validation.error || 'File is not allowed.',
        });
      } else {
        accepted.push({ file, itemId });
      }
    }

    const initialItems: UploadItem[] = [
      ...rejected,
      ...accepted.map(({ file, itemId }) => ({
        id: itemId,
        name: file.name,
        progress: 0,
        status: 'uploading' as const,
      })),
    ];

    if (initialItems.length > 0) {
      setUploadItems((prev) => [...prev, ...initialItems]);
    }

    for (const message of Array.from(new Set(rejected.map((item) => item.error!)))) {
      toast.error(message);
    }

    if (accepted.length === 0) return;

    let successCount = 0;

    await Promise.all(
      accepted.map(async ({ file, itemId }) => {
        try {
          await projectFilesApi.uploadFile(projectId, file, (percent) => {
            updateUploadItem(itemId, { progress: percent });
          });
          updateUploadItem(itemId, { progress: 100, status: 'done' });
          successCount += 1;
        } catch (err) {
          const message = await getApiErrorMessage(err, 'Failed to upload file.');
          updateUploadItem(itemId, { status: 'error', error: message });
          toast.error(message);
        }
      }),
    );

    if (successCount > 0) {
      toast.success(
        successCount === 1
          ? 'File uploaded successfully.'
          : `${successCount} files uploaded successfully.`,
      );
      qc.invalidateQueries({ queryKey: filesQueryKey });
    }
  };

  const handleDownload = async (file: ProjectFileRecord) => {
    setDownloadingId(file.id);
    try {
      const blob = await projectFilesApi.downloadFile(projectId, file.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      const message = await getApiErrorMessage(err, 'Failed to download file.');
      toast.error(message);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (file: ProjectFileRecord) => {
    setDeletingId(file.id);
    try {
      await projectFilesApi.deleteFile(projectId, file.id);
      toast.success('File deleted.');
      qc.invalidateQueries({ queryKey: filesQueryKey });
    } catch (err) {
      const message = await getApiErrorMessage(err, 'Failed to delete file.');
      toast.error(message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddLink = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isArchived) return;

    const validation = validateProjectLinkInput(linkUrl, linkTitle);
    if (!validation.ok || !validation.url) {
      toast.error(validation.error || 'Enter a valid link.');
      return;
    }

    setAddingLink(true);
    try {
      await projectFilesApi.addLink(projectId, {
        url: validation.url,
        title: validation.title,
      });
      toast.success('Link added successfully.');
      setLinkUrl('');
      setLinkTitle('');
      setShowLinkForm(false);
      qc.invalidateQueries({ queryKey: linksQueryKey });
    } catch (err) {
      const message = await getApiErrorMessage(err, 'Failed to add link.');
      toast.error(message);
    } finally {
      setAddingLink(false);
    }
  };

  const handleDeleteLink = async (link: ProjectFileLinkRecord) => {
    setDeletingLinkId(link.id);
    try {
      await projectFilesApi.deleteLink(projectId, link.id);
      toast.success('Link deleted.');
      qc.invalidateQueries({ queryKey: linksQueryKey });
    } catch (err) {
      const message = await getApiErrorMessage(err, 'Failed to delete link.');
      toast.error(message);
    } finally {
      setDeletingLinkId(null);
    }
  };

  const loadErrorMessage =
    (error as { response?: { data?: { message?: string } } } | null)?.response?.data
      ?.message || 'Failed to load files.';

  return (
    <div className="flex flex-col gap-3">
      {/* Upload Area */}
      {!isArchived && (
        <div className="flex flex-col gap-2">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!dragActive) setDragActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragActive(false);
              if (isArchived) return;
              if (e.dataTransfer?.files?.length) {
                void handleFiles(Array.from(e.dataTransfer.files));
              }
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-center transition-colors ${
              dragActive
                ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                : 'border-[var(--border)] bg-[var(--bg-base)]'
            }`}
          >
            <UploadCloud
              size={18}
              className={
                dragActive ? 'text-[var(--accent)] shrink-0' : 'text-[var(--text-tertiary)] shrink-0'
              }
            />
            <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 min-w-0">
              <span className="text-[11px] text-[var(--text-secondary)]">
                Drag &amp; drop files here, or
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide rounded-md bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                {isUploading ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <Paperclip size={11} />
                )}
                Choose files
              </button>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
            <p className="text-[9px] text-[var(--text-tertiary)] text-center sm:text-left">
              Any file type except videos · up to {formatProjectFileMaxSize()} per file
            </p>
            <button
              type="button"
              onClick={() => setShowLinkForm((prev) => !prev)}
              disabled={addingLink}
              aria-expanded={showLinkForm}
              className="inline-flex items-center justify-center gap-1.5 self-center sm:self-auto px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {showLinkForm ? <X size={11} /> : <Link2 size={11} />}
              {showLinkForm ? 'Cancel link' : 'Add link'}
            </button>
          </div>
          {showLinkForm && (
            <form
              onSubmit={handleAddLink}
              noValidate
              className="flex flex-col gap-2 p-2.5 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="fw flex-1 min-w-0"><input
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  maxLength={MAX_PROJECT_LINK_URL_LENGTH}
                  autoFocus
                  disabled={addingLink}
                  className="flex-1 min-w-0 text-[11px] bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-2.5 py-2 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none disabled:opacity-50"
                  aria-label="External file link URL"
                /></div>
                <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                  type="text"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  placeholder="Title (optional)"
                  maxLength={MAX_PROJECT_LINK_TITLE_LENGTH}
                  disabled={addingLink}
                  className="sm:w-44 min-w-0 text-[11px] bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-2.5 py-2 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none disabled:opacity-50"
                  aria-label="External link title (optional)"
                /></div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[9px] text-[var(--text-tertiary)]">
                  Google Drive, Dropbox, or any http(s) link
                </p>
                <button
                  type="submit"
                  disabled={addingLink || !linkUrl.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide rounded-md bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  {addingLink ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <Link2 size={11} />
                  )}
                  {addingLink ? 'Adding...' : 'Add link'}
                </button>
              </div>
            </form>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files;
              if (selected && selected.length > 0) {
                void handleFiles(Array.from(selected));
              }
              e.target.value = '';
            }}
          />
        </div>
      )}

      {/* Per-file upload progress / results */}
      {uploadItems.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
              Uploads
            </span>
            {!isUploading && (
              <button
                type="button"
                onClick={() => setUploadItems([])}
                className="text-[10px] font-semibold text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
              >
                Clear
              </button>
            )}
          </div>
          {uploadItems.map((item) => (
            <div
              key={item.id}
              className="p-2 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg"
            >
              <div className="flex items-center gap-2">
                {item.status === 'uploading' && (
                  <Loader2 size={12} className="animate-spin text-[var(--accent)] shrink-0" />
                )}
                {item.status === 'done' && (
                  <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                )}
                {item.status === 'error' && (
                  <AlertCircle size={12} className="text-red-400 shrink-0" />
                )}
                <span className="flex-1 min-w-0 truncate text-[11px] text-[var(--text-primary)]">
                  {item.name}
                </span>
                {item.status === 'uploading' && (
                  <span className="text-[10px] text-[var(--text-tertiary)] shrink-0">
                    {item.progress}%
                  </span>
                )}
                {item.status !== 'uploading' && (
                  <button
                    type="button"
                    onClick={() =>
                      setUploadItems((prev) => prev.filter((i) => i.id !== item.id))
                    }
                    className="p-0.5 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors rounded"
                    title="Dismiss"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
              {item.status === 'uploading' && (
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              )}
              {item.status === 'error' && item.error && (
                <p className="mt-1 text-[10px] text-red-400 break-words">{item.error}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
          Project Files &amp; Links{totalCount > 0 ? ` (${totalCount})` : ''}
        </span>
      </div>

      {/* File List */}
      <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-[var(--text-tertiary)]">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <AlertCircle size={24} className="text-red-400" />
            <p className="text-[11px] text-[var(--text-tertiary)]">{loadErrorMessage}</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] transition-colors"
            >
              Retry
            </button>
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Paperclip size={24} className="text-[var(--text-tertiary)] mb-2" />
            <p className="text-[11px] text-[var(--text-tertiary)]">No files uploaded yet.</p>
          </div>
        ) : (
          listItems.map((item) => {
            if (item.kind === 'link') {
              const link = item.link;
              const isDeletingLink = deletingLinkId === link.id;
              const linkHost = formatLinkHost(link.url);
              const metadataLabel = link.title === linkHost ? 'External link' : linkHost;

              return (
                <div
                  key={`link-${link.id}`}
                  className="flex items-center justify-between gap-2 p-3 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg group"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg border border-violet-500/20 bg-violet-500/10 flex items-center justify-center flex-shrink-0">
                      <Link2 size={14} className="text-violet-400" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] truncate"
                        title={`${link.title}\n${link.url}`}
                      >
                        {link.title}
                      </a>
                      <span
                        className="text-[9px] text-[var(--text-tertiary)] truncate"
                        title={link.url}
                      >
                        {metadataLabel} · {link.creator?.name || 'Unknown'} ·{' '}
                        {formatUploadDate(link.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-[var(--text-tertiary)] hover:text-[var(--accent)] transition-colors rounded"
                      title="Open link"
                      aria-label={`Open ${link.title}`}
                    >
                      <ExternalLink size={13} />
                    </a>
                    {!isArchived && link.canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteLink(link)}
                        disabled={isDeletingLink}
                        className="p-1.5 text-[var(--text-tertiary)] hover:text-red-400 disabled:opacity-40 transition-colors rounded"
                        title="Delete link"
                        aria-label={`Delete ${link.title}`}
                      >
                        {isDeletingLink ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Trash2 size={13} />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const file = item.file;
            const { Icon, iconClass, bgClass } = getFileIconStyle(file);
            const isDownloading = downloadingId === file.id;
            const isDeleting = deletingId === file.id;

            return (
              <div
                key={file.id}
                className="flex items-center justify-between gap-2 p-3 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg group"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 ${bgClass}`}
                  >
                    <Icon size={14} className={iconClass} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span
                      className="text-[11px] font-semibold text-[var(--text-primary)] truncate"
                      title={file.originalName}
                    >
                      {file.originalName}
                    </span>
                    <span className="text-[9px] text-[var(--text-tertiary)] truncate">
                      {formatFileSize(file.size)} · {file.uploader?.name || 'Unknown'} ·{' '}
                      {formatUploadDate(file.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleDownload(file)}
                    disabled={isDownloading || isDeleting}
                    className="p-1.5 text-[var(--text-tertiary)] hover:text-[var(--accent)] disabled:opacity-40 transition-colors rounded"
                    title="Download"
                    aria-label={`Download ${file.originalName}`}
                  >
                    {isDownloading ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                  </button>
                  {!isArchived && file.canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(file)}
                      disabled={isDeleting || isDownloading}
                      className="p-1.5 text-[var(--text-tertiary)] hover:text-red-400 disabled:opacity-40 transition-colors rounded"
                      title="Delete"
                      aria-label={`Delete ${file.originalName}`}
                    >
                      {isDeleting ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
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
