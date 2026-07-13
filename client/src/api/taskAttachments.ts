import { apiClient } from './client';
import type { TaskAttachment } from '../types';

export const taskAttachmentsApi = {
  getAttachments: async (taskId: string): Promise<TaskAttachment[]> => {
    const { data } = await apiClient.get<TaskAttachment[]>(`/api/tasks/${taskId}/attachments`);
    return data;
  },

  uploadFile: async (taskId: string, file: File): Promise<TaskAttachment> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post<TaskAttachment>(
      `/api/tasks/${taskId}/attachments/upload`,
      form,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return data;
  },

  addDriveLink: async (taskId: string, fileName: string, driveLink: string): Promise<TaskAttachment> => {
    const { data } = await apiClient.post<TaskAttachment>(`/api/tasks/${taskId}/attachments/drive-link`, { fileName, driveLink });
    return data;
  },

  deleteAttachment: async (taskId: string, attachmentId: string): Promise<void> => {
    await apiClient.delete(`/api/tasks/${taskId}/attachments/${attachmentId}`);
  },
};
