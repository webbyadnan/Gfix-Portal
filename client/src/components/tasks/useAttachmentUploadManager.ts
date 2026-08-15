import { useState, useCallback } from 'react';
import type { UploadStatusItem } from './UploadStatusList';
import { getApiErrorMessage } from '../../lib/apiError';

/**
 * Custom React hook to manage attachment upload states:
 * - Real-time loading progress
 * - Success indicators
 * - Failure error indicators with 1-click Retry functionality
 */
export function useAttachmentUploadManager(
  uploadFn: (file: File) => Promise<any>,
  onSuccess?: () => void
) {
  const [uploadItems, setUploadItems] = useState<UploadStatusItem[]>([]);

  const uploadFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const newItems: UploadStatusItem[] = list.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        file,
        fileName: file.name,
        fileSize: file.size,
        progress: 15,
        status: 'uploading',
      }));

      setUploadItems((prev) => [...prev, ...newItems]);

      for (const item of newItems) {
        try {
          // Simulate progress increment
          setUploadItems((prev) =>
            prev.map((i) => (i.id === item.id ? { ...i, progress: 65 } : i))
          );

          await uploadFn(item.file);

          setUploadItems((prev) =>
            prev.map((i) => (i.id === item.id ? { ...i, progress: 100, status: 'success' } : i))
          );

          if (onSuccess) onSuccess();

          // Auto-dismiss success indicator after 4 seconds
          setTimeout(() => {
            setUploadItems((prev) => prev.filter((i) => i.id !== item.id));
          }, 4000);
        } catch (err: unknown) {
          const errMsg = getApiErrorMessage(err, 'Upload failed');
          setUploadItems((prev) =>
            prev.map((i) =>
              i.id === item.id
                ? { ...i, status: 'error', errorMessage: errMsg }
                : i
            )
          );
        }
      }
    },
    [uploadFn, onSuccess]
  );

  const retryUpload = useCallback(
    async (id: string) => {
      const target = uploadItems.find((i) => i.id === id);
      if (!target) return;

      setUploadItems((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, status: 'uploading', progress: 20, errorMessage: undefined } : i
        )
      );

      try {
        setUploadItems((prev) =>
          prev.map((i) => (i.id === id ? { ...i, progress: 65 } : i))
        );

        await uploadFn(target.file);

        setUploadItems((prev) =>
          prev.map((i) => (i.id === id ? { ...i, progress: 100, status: 'success' } : i))
        );

        if (onSuccess) onSuccess();

        setTimeout(() => {
          setUploadItems((prev) => prev.filter((i) => i.id !== id));
        }, 4000);
      } catch (err: unknown) {
        const errMsg = getApiErrorMessage(err, 'Retry failed');
        setUploadItems((prev) =>
          prev.map((i) =>
            i.id === id
              ? { ...i, status: 'error', errorMessage: errMsg }
              : i
          )
        );
      }
    },
    [uploadItems, uploadFn, onSuccess]
  );

  const dismissUpload = useCallback((id: string) => {
    setUploadItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  return {
    uploadItems,
    isUploading: uploadItems.some((i) => i.status === 'uploading'),
    uploadFiles,
    retryUpload,
    dismissUpload,
  };
}

export default useAttachmentUploadManager;
