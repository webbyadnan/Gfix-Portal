import { useState } from 'react';
import { FileText, ExternalLink, Trash2 } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { ImageLightbox } from '../ui/ImageLightbox';

export function isImage(fileName: string) {
  return /\.(jpg|jpeg|png|webp|avif|gif|svg)$/i.test(fileName);
}

interface UploadedBy {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface Attachment {
  id: string;
  fileName: string;
  fileUrl?: string | null;
  driveLink?: string | null;
  uploadedById?: string | null;
  uploadedBy?: UploadedBy | null;
  uploadedAt?: string;
}

export function AttachmentItem({
  att,
  onDelete,
  onPreview,
}: {
  att: Attachment;
  onDelete?: (id: string) => void;
  onPreview?: () => void;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const imagePreview = Boolean(att.fileUrl && isImage(att.fileName));

  const handleClick = () => {
    if (imagePreview) {
      if (onPreview) onPreview();
      else setPreviewOpen(true);
    } else if (att.fileUrl) {
      window.open(att.fileUrl, '_blank', 'noopener noreferrer');
    } else if (att.driveLink) {
      window.open(att.driveLink, '_blank', 'noopener noreferrer');
    }
  };

  return (
    <>
      <div
        className="att-item"
        onClick={handleClick}
        style={{ cursor: 'pointer' }}
      >
        {/* Compact thumbnail */}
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

      {/* Standalone fallback when AttachmentItem is rendered outside AttachmentList. */}
      {!onPreview && imagePreview && (
        <ImageLightbox
          images={[{ url: att.fileUrl!, name: att.fileName, uploadedBy: att.uploadedBy }]}
          index={previewOpen ? 0 : null}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </>
  );
}
