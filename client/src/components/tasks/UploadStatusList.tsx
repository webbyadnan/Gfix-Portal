import React from 'react';
import { CheckCircle2, AlertCircle, Loader2, RotateCcw, X, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface UploadStatusItem {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  progress: number; // 0 to 100
  status: 'uploading' | 'success' | 'error';
  errorMessage?: string;
}

interface UploadStatusListProps {
  items: UploadStatusItem[];
  onRetry: (id: string) => void;
  onDismiss: (id: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Real-time Attachment Upload Status List.
 * Renders live loading progress, success indicators, and error failure states with retry options.
 */
export function UploadStatusList({ items, onRetry, onDismiss }: UploadStatusListProps) {
  if (items.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
      <AnimatePresence>
        {items.map((item) => {
          const isUploading = item.status === 'uploading';
          const isSuccess = item.status === 'success';
          const isError = item.status === 'error';

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: isSuccess
                  ? 'var(--success-muted)'
                  : isError
                  ? 'var(--danger-muted)'
                  : 'var(--bg-surface-2)',
                border: `1px solid ${
                  isSuccess
                    ? 'var(--success)'
                    : isError
                    ? 'var(--danger)'
                    : 'var(--border)'
                }`,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {/* Top row: icon, file name, status pill, close button */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                  {/* Status Icon */}
                  {isUploading && (
                    <div style={{ color: 'var(--accent)', display: 'flex', alignItems: 'center' }}>
                      <Loader2 size={16} className="animate-spin" />
                    </div>
                  )}
                  {isSuccess && (
                    <div style={{ color: 'var(--success)', display: 'flex', alignItems: 'center' }}>
                      <CheckCircle2 size={16} />
                    </div>
                  )}
                  {isError && (
                    <div style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center' }}>
                      <AlertCircle size={16} />
                    </div>
                  )}

                  {/* File info */}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.fileName}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                        ({formatBytes(item.fileSize)})
                      </span>
                    </div>

                    {/* Status Subtext */}
                    <div style={{ fontSize: 11, marginTop: 2 }}>
                      {isUploading && (
                        <span style={{ color: 'var(--accent)', fontWeight: 500 }}>
                          Uploading file… {item.progress}%
                        </span>
                      )}
                      {isSuccess && (
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                          ✓ File uploaded successfully!
                        </span>
                      )}
                      {isError && (
                        <span style={{ color: 'var(--danger)', fontWeight: 500 }}>
                          Upload failed: {item.errorMessage || 'Server error'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right side actions (Retry / Dismiss) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {isError && (
                    <button
                      type="button"
                      onClick={() => onRetry(item.id)}
                      className="tasks-btn tasks-btn--ghost"
                      style={{
                        padding: '3px 8px',
                        fontSize: 11,
                        height: 26,
                        color: 'var(--danger)',
                        borderColor: 'var(--danger)',
                      }}
                      title="Retry upload"
                    >
                      <RotateCcw size={12} />
                      Retry
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDismiss(item.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-tertiary)',
                      cursor: 'pointer',
                      padding: 4,
                      display: 'flex',
                      alignItems: 'center',
                    }}
                    title="Dismiss notification"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              {/* Progress bar during active upload */}
              {isUploading && (
                <div
                  style={{
                    height: 3,
                    width: '100%',
                    borderRadius: 2,
                    background: 'var(--bg-surface-3)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${item.progress}%`,
                      background: 'var(--accent)',
                      borderRadius: 2,
                      transition: 'width 250ms ease-out',
                    }}
                  />
                </div>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export default UploadStatusList;
