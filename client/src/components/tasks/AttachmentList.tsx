import { useMemo, useState } from 'react';
import { AttachmentItem, isImage, type Attachment } from './AttachmentPreview';
import { ImageLightbox, type LightboxImage } from '../ui/ImageLightbox';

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
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const { mine, others, imageAtts } = useMemo(() => {
    const mineList = attachments.filter((a) => a.uploadedById && a.uploadedById === currentUserId);
    const othersList = attachments.filter((a) => !a.uploadedById || a.uploadedById !== currentUserId);
    const imgs = [...mineList, ...othersList].filter(
      (a): a is Attachment & { fileUrl: string } => Boolean(a.fileUrl && isImage(a.fileName)),
    );
    return { mine: mineList, others: othersList, imageAtts: imgs };
  }, [attachments, currentUserId]);

  const lightboxImages: LightboxImage[] = useMemo(
    () => imageAtts.map((a) => ({ url: a.fileUrl, name: a.fileName, uploadedBy: a.uploadedBy })),
    [imageAtts],
  );

  const openPreview = (attId: string) => {
    const idx = imageAtts.findIndex((a) => a.id === attId);
    if (idx >= 0) setLightboxIndex(idx);
  };

  if (attachments.length === 0) {
    return <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No attachments yet.</p>;
  }

  return (
    <>
      <div className="att-groups">
        {mine.length > 0 && (
          <section className="att-group">
            <h4 className="att-group__title">
              Your uploads <span className="att-group__count">{mine.length}</span>
            </h4>
            <div className="att-group__items">
              {mine.map((att) => (
                <AttachmentItem
                  key={att.id}
                  att={att}
                  onDelete={onDelete}
                  onPreview={att.fileUrl && isImage(att.fileName) ? () => openPreview(att.id) : undefined}
                />
              ))}
            </div>
          </section>
        )}

        {others.length > 0 && (
          <section className="att-group">
            <h4 className="att-group__title">
              Shared by others <span className="att-group__count">{others.length}</span>
            </h4>
            <div className="att-group__items">
              {others.map((att) => (
                <AttachmentItem
                  key={att.id}
                  att={att}
                  onDelete={onDelete}
                  onPreview={att.fileUrl && isImage(att.fileName) ? () => openPreview(att.id) : undefined}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <ImageLightbox
        images={lightboxImages}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
      />
    </>
  );
}
