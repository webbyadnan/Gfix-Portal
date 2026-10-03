import { useRef, useState } from 'react';
import { Paperclip, X, Loader2, FileText } from 'lucide-react';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(1))} ${sizes[i]}`;
}

interface TaskAttachmentsFieldProps {
  /** Files staged for upload (not yet persisted). */
  files: File[];
  onFilesChange: (files: File[]) => void;
  /** Block interaction while the parent saves or the drawer is read-only. */
  disabled?: boolean;
  /** Show a spinner on the label while the parent is uploading. */
  uploading?: boolean;
}

/**
 * Dropzone + staged-file chips used inside the project task assignment drawer.
 * Files are collected here and uploaded by the parent once the task exists.
 */
export function TaskAttachmentsField({
  files,
  onFilesChange,
  disabled = false,
  uploading = false,
}: TaskAttachmentsFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const addFiles = (incoming: FileList | File[] | null | undefined) => {
    if (!incoming || disabled) return;
    const next = Array.from(incoming);
    if (next.length === 0) return;
    onFilesChange([...files, ...next]);
  };

  const removeFile = (index: number) => {
    if (disabled) return;
    onFilesChange(files.filter((_, i) => i !== index));
  };

  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase flex items-center gap-1.5">
        <Paperclip size={13} className="text-blue-500" />
        Attachments
        {files.length > 0 && (
          <span className="text-[var(--text-tertiary)] font-normal normal-case">
            ({files.length})
          </span>
        )}
        {uploading && <Loader2 size={12} className="animate-spin text-[var(--text-tertiary)]" />}
      </label>

      <div
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          if (disabled) return;
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!disabled && !uploading) inputRef.current?.click();
        }}
        className="p-4 rounded-xl border border-dashed flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
        style={{
          borderColor: dragging ? 'var(--accent)' : 'var(--border-bright, var(--border))',
          background: dragging ? 'var(--accent-muted)' : 'var(--bg-base)',
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          disabled={disabled}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
          style={{ display: 'none' }}
        />
        {uploading ? (
          <Loader2 size={18} className="animate-spin text-[var(--text-tertiary)]" />
        ) : (
          <Paperclip size={18} className="text-[var(--text-tertiary)]" />
        )}
        <div className="text-xs font-medium text-[var(--text-primary)]">
          {uploading ? 'Uploading files…' : 'Click or drag files here to attach'}
        </div>
        <div className="text-[10px] text-[var(--text-tertiary)]">
          Supports images, PDFs, spreadsheets, and documents · max 20MB each
        </div>
      </div>

      {files.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-1">
          {files.map((f, idx) => (
            <div
              key={`${f.name}-${idx}`}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] text-xs"
            >
              <FileText size={12} className="shrink-0 text-[var(--text-tertiary)]" />
              <span className="font-medium text-[var(--text-primary)] truncate max-w-[150px]">
                {f.name}
              </span>
              <span className="text-[10px] text-[var(--text-tertiary)] whitespace-nowrap">
                {formatBytes(f.size)}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile(idx);
                }}
                disabled={disabled || uploading}
                title="Remove file"
                className="text-[var(--text-tertiary)] hover:text-red-500 p-0.5 transition-colors"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default TaskAttachmentsField;
