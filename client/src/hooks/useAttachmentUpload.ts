import { useCallback, useRef, useState } from 'react';
import { uploadApi } from '../api/upload';
import type { SupportAttachment } from '../api/support';

/**
 * Pick, paste and upload files, returning attachments ready to send.
 *
 * The same picker/paste logic already exists inline inside ConversationChat
 * (`uploadAndQueue` / `handlePaste`). It is duplicated here rather than
 * extracted from there because the chat version is load bearing and heavily
 * used, and refactoring it is a bigger, riskier change than this feature
 * warrants. If chat is ever touched for another reason, it should adopt this
 * hook and the copy should go.
 */

const MAX_ATTACHMENTS = 4;
/** Mirrors the server's multer limit, so an oversized file fails instantly
 *  rather than after a slow upload that was always going to be rejected. */
const MAX_BYTES = 20 * 1024 * 1024;

export function useAttachmentUpload(onError?: (message: string) => void) {
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [uploading, setUploading] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const fail = useCallback(
    (msg: string) => {
      if (onError) onError(msg);
      else console.error('[attachments]', msg);
    },
    [onError],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;

      // Counted against what is already queued, not just this batch.
      const room = MAX_ATTACHMENTS - attachments.length;
      if (room <= 0) {
        fail(`You can attach up to ${MAX_ATTACHMENTS} files.`);
        return;
      }
      const batch = files.slice(0, room);
      if (files.length > room) fail(`Only the first ${room} file(s) were added.`);

      for (const file of batch) {
        if (file.size > MAX_BYTES) {
          fail(`"${file.name}" is larger than 20MB.`);
          continue;
        }
        setUploading((n) => n + 1);
        try {
          const res = await uploadApi.uploadFile(file, file.name);
          setAttachments((prev) => [
            ...prev,
            { url: res.url, type: file.type || 'application/octet-stream', name: res.name || file.name },
          ]);
        } catch (err: any) {
          // The server explains *why* (blocked extension, too large); surfacing
          // its message beats a generic failure the user cannot act on.
          fail(err?.response?.data?.message ?? `Could not upload "${file.name}".`);
        } finally {
          setUploading((n) => n - 1);
        }
      }
    },
    [attachments.length, fail],
  );

  /** Screenshots arrive via paste with no filename, so one is synthesised. */
  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const files = [...(e.clipboardData?.items ?? [])]
        .filter((i) => i.kind === 'file')
        .map((i) => i.getAsFile())
        .filter((f): f is File => !!f);
      if (files.length === 0) return;
      e.preventDefault();
      void addFiles(
        files.map((f) =>
          f.name && f.name !== 'image.png'
            ? f
            : new File([f], `screenshot-${Date.now()}.${(f.type.split('/')[1] || 'png')}`, {
                type: f.type,
              }),
        ),
      );
    },
    [addFiles],
  );

  const openPicker = useCallback(() => inputRef.current?.click(), []);

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      void addFiles([...(e.target.files ?? [])]);
      // Reset so picking the same file twice in a row still fires a change.
      e.target.value = '';
    },
    [addFiles],
  );

  const remove = useCallback((url: string) => {
    setAttachments((prev) => prev.filter((a) => a.url !== url));
  }, []);

  const clear = useCallback(() => setAttachments([]), []);

  return {
    attachments,
    uploading: uploading > 0,
    inputRef,
    openPicker,
    onInputChange,
    handlePaste,
    remove,
    clear,
    full: attachments.length >= MAX_ATTACHMENTS,
  };
}
