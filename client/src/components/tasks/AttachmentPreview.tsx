import { useState } from 'react';
import { Dialog, DialogContent } from '../ui/dialog';
import { FileText, ExternalLink, Download, X, Trash2 } from 'lucide-react';
import { Button } from '../ui/button';
import { GAvatar } from '../ui/GAvatar';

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
  const [glowing, setGlowing] = useState(false);
  const imagePreview = att.fileUrl && isImage(att.fileName);

  const handleClick = () => {
    if (imagePreview) {
      // Glow animation then open preview (Bug 11)
      setGlowing(true);
      setTimeout(() => { setGlowing(false); setPreviewOpen(true); }, 300);
    } else if (att.fileUrl) {
      window.open(att.fileUrl, '_blank', 'noopener noreferrer');
    } else if (att.driveLink) {
      window.open(att.driveLink, '_blank', 'noopener noreferrer');
    }
  };

  return (
    <>
      <div
        className={`att-item${glowing ? ' att-item--glow' : ''}`}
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

      {/* Full-screen image preview (Bug 9) */}
      {imagePreview && previewOpen && (
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent
            showCloseButton={false}
            style={{
              position: 'fixed', inset: 0,
              width: '100vw', height: '100vh',
              maxWidth: '100vw', maxHeight: '100vh',
              background: 'rgba(0,0,0,0.85)',
              border: 'none', boxShadow: 'none', padding: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transform: 'none', borderRadius: 0,
              zIndex: 1000,
            }}
          >
            <button
              onClick={() => setPreviewOpen(false)}
              style={{
                position: 'absolute', top: 16, right: 16, zIndex: 10,
                width: 40, height: 40,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: 8, background: 'rgba(255,255,255,0.15)', color: '#fff',
                border: 'none', cursor: 'pointer', backdropFilter: 'blur(4px)',
              }}
            >
              <X size={22} />
            </button>

            <div style={{ position: 'relative', display: 'inline-flex', maxWidth: '92vw', maxHeight: '88vh' }}
                 className="group">
              <img
                src={att.fileUrl!}
                alt={att.fileName}
                style={{
                  maxWidth: '92vw', maxHeight: '88vh',
                  width: 'auto', height: 'auto',
                  objectFit: 'contain',
                  borderRadius: 8,
                  boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
                }}
              />
              <div
                style={{
                  position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)',
                  display: 'flex', gap: 8,
                  opacity: 0, transition: 'opacity 0.2s',
                }}
                className="group-hover:opacity-100"
              >
                <Button
                  variant="secondary"
                  size="sm"
                  style={{
                    gap: 6, background: 'rgba(0,0,0,0.7)', color: '#fff',
                    border: 'none', backdropFilter: 'blur(8px)',
                  }}
                  onClick={async (e) => {
                    e.stopPropagation();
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
                  }}
                >
                  <Download size={14} /> Download
                </Button>
              </div>
            </div>

            {att.uploadedBy && (
              <div style={{
                position: 'absolute', bottom: 16, left: 16,
                display: 'flex', alignItems: 'center', gap: 8,
                background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
                padding: '6px 12px', borderRadius: 8, color: '#fff', fontSize: 12,
              }}>
                <GAvatar src={att.uploadedBy.avatarUrl} name={att.uploadedBy.name} size="xs" />
                Uploaded by {att.uploadedBy.name}
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
