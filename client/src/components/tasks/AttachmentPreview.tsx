import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, ExternalLink, Download, X, Trash2 } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

export function isImage(fileName: string) {
  return /\.(jpg|jpeg|png|webp|avif|gif|svg)$/i.test(fileName);
}

interface UploadedBy {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

interface Attachment {
  id: string;
  fileName: string;
  fileUrl?: string | null;
  driveLink?: string | null;
  uploadedById?: string | null;
  uploadedBy?: UploadedBy | null;
  uploadedAt?: string;
}

export function AttachmentItem({ att, onDelete }: { att: Attachment; onDelete?: (id: string) => void }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const imagePreview = att.fileUrl && isImage(att.fileName);

  // Framer Motion drives transforms from JS, so the global
  // @media (prefers-reduced-motion) block in index.css does NOT reach it.
  const reduceMotion = useReducedMotion();

  const handleClick = () => {
    if (imagePreview) {
      // Open immediately. There was a setTimeout(…, 300) here that played a
      // glow first — an artificial delay before a user-initiated action reads
      // as lag, not polish. The zoom-in carries the transition on its own.
      setPreviewOpen(true);
    } else if (att.fileUrl) {
      window.open(att.fileUrl, '_blank', 'noopener noreferrer');
    } else if (att.driveLink) {
      window.open(att.driveLink, '_blank', 'noopener noreferrer');
    }
  };

  const handleDownload = async () => {
    try {
      const res = await fetch(att.fileUrl!);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = att.fileName;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      window.open(att.fileUrl!, '_blank');
    }
  };

  // Radix Dialog used to provide Esc-to-close for free; this lightbox is now a
  // plain motion.div, so it has to be wired up explicitly.
  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPreviewOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [previewOpen]);

  return (
    <>
      <div
        className="att-item"
        onClick={handleClick}
        style={{ cursor: 'pointer' }}
      >
        {/* Compact thumbnail (Bug 12 — small preview) */}
        {imagePreview ? (
          <div className="att-thumb att-thumb--img">
            <img src={att.fileUrl!} alt={att.fileName} className="att-thumb__img" />
          </div>
        ) : (
          <div className="att-thumb att-thumb--file">
            <FileText size={18} />
          </div>
        )}

        <div className="att-info">
          <p className="att-info__name">{att.fileName}</p>
          <p className="att-info__meta">
            {imagePreview ? 'Image · click to preview' : att.driveLink ? 'Google Drive link' : 'File'}
          </p>
          {att.uploadedBy && (
            <div className="att-info__uploader">
              <GAvatar src={att.uploadedBy.avatarUrl} name={att.uploadedBy.name} size="xs" />
              <span>by {att.uploadedBy.name}</span>
            </div>
          )}
        </div>

        <div className="att-actions">
          {att.fileUrl && !imagePreview && (
            <a
              href={att.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="att-action-btn"
              onClick={e => e.stopPropagation()}
              title="Open in new tab"
            >
              <ExternalLink size={14} />
            </a>
          )}
          {att.driveLink && (
            <a
              href={att.driveLink}
              target="_blank"
              rel="noopener noreferrer"
              className="att-action-btn"
              onClick={e => e.stopPropagation()}
              title="Open Drive Link"
            >
              <ExternalLink size={14} />
            </a>
          )}
          {onDelete && (
            <button
              className="att-action-btn att-action-btn--danger"
              onClick={e => { e.stopPropagation(); onDelete(att.id); }}
              title="Remove attachment"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Full-screen image preview.
       *
       * Portalled to <body> deliberately. `position: fixed` resolves against
       * the nearest ancestor that establishes a containing block, and MANY
       * things do that: `transform` (which Framer Motion sets on every
       * animating element — the dashboard and task list both wrap content in
       * animated motion.div now), `filter`, `perspective`, `will-change`, and
       * `contain: layout|paint`. Any one of them silently drags a full-screen
       * overlay out of the viewport. Rendering into <body> removes the whole
       * class of bug rather than playing whack-a-mole with ancestors. */}
      {createPortal(
      <AnimatePresence>
        {imagePreview && previewOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            style={{
              position: 'fixed', inset: 0,
              width: '100vw', height: '100vh',
              background: 'rgba(0,0,0,0.85)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              zIndex: 9999,
            }}
            onClick={() => setPreviewOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label={`Preview of ${att.fileName}`}
          >
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 20 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                width: '100%',
                height: '100%',
              }}
            >
              {/* Top bar — sits above the image in normal flow, so it can
                  never overlap or hide file content. */}
              <div className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 pb-2">
                <p className="min-w-0 truncate text-[13px] sm:text-sm font-medium text-white/80">
                  {att.fileName}
                </p>
                <div className="flex shrink-0 items-center gap-2.5">
                  <button
                    onClick={handleDownload}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-white/15 px-4 py-2 text-sm font-medium text-white backdrop-blur-md transition-all duration-200 hover:bg-white/25"
                    title="Download image"
                  >
                    <Download size={16} />
                    <span className="hidden sm:inline">Download</span>
                  </button>
                  <button
                    onClick={() => setPreviewOpen(false)}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/40 text-white backdrop-blur-md transition-all duration-200 hover:bg-black/60"
                    title="Close"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Image area — flex-1 confines the image between the bars */}
              <div className="relative z-0 flex min-h-0 flex-1 items-center justify-center px-4 sm:px-8">
                <img
                  src={att.fileUrl!}
                  alt={att.fileName}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    width: 'auto',
                    height: 'auto',
                    objectFit: 'contain',
                    borderRadius: 12,
                    boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
                  }}
                />
              </div>

              {/* Bottom bar — uploader credit */}
              {att.uploadedBy && (
                <div className="relative z-10 flex items-center justify-center px-6 pb-4 pt-2">
                  <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-black/60 px-4 py-2 text-sm text-white backdrop-blur-md">
                    <GAvatar src={att.uploadedBy.avatarUrl} name={att.uploadedBy.name} size="xs" />
                    <span className="opacity-90">Uploaded by <strong className="font-semibold">{att.uploadedBy.name}</strong></span>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </>
  );
}
