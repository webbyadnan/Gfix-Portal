import { AttachmentItem } from './AttachmentPreview';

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

interface AttachmentListProps {
  attachments: Attachment[];
  /** Current viewer — used to split "yours" from everyone else's. */
  currentUserId: string;
  onDelete?: (id: string) => void;
}

/**
 * Renders task attachments split into two labelled groups: the viewer's own
 * uploads and everyone else's. Older attachments have no `uploadedById` on
 * record — those fall into the shared group rather than being hidden.
 */
export function AttachmentList({ attachments, currentUserId, onDelete }: AttachmentListProps) {
  if (attachments.length === 0) {
    return <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No attachments yet.</p>;
  }

  const mine   = attachments.filter((a) => a.uploadedById && a.uploadedById === currentUserId);
  const others = attachments.filter((a) => !a.uploadedById || a.uploadedById !== currentUserId);

  // With nothing to separate, a single ungrouped list reads cleaner than a
  // lone header over every row.
  if (mine.length === 0 || others.length === 0) {
    return (
      <div className="att-group__items">
        {attachments.map((att) => (
          <AttachmentItem key={att.id} att={att} onDelete={onDelete} />
        ))}
      </div>
    );
  }

  return (
    <div className="att-groups">
      <section className="att-group">
        <h4 className="att-group__title">
          Your uploads <span className="att-group__count">{mine.length}</span>
        </h4>
        <div className="att-group__items">
          {mine.map((att) => (
            <AttachmentItem key={att.id} att={att} onDelete={onDelete} />
          ))}
        </div>
      </section>

      <section className="att-group">
        <h4 className="att-group__title">
          Shared by others <span className="att-group__count">{others.length}</span>
        </h4>
        <div className="att-group__items">
          {others.map((att) => (
            <AttachmentItem key={att.id} att={att} onDelete={onDelete} />
          ))}
        </div>
      </section>
    </div>
  );
}
