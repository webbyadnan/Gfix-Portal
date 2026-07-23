import { apiClient } from './client';

export interface UploadResult {
  url: string;
  fileId: string;
  name: string;
  size: number;
}

export const uploadApi = {
  // Upload a file/blob to ImageKit via the server; returns the hosted URL.
  uploadFile: async (file: File | Blob, name?: string): Promise<UploadResult> => {
    const form = new FormData();
    form.append('file', file, name || (file as File).name || 'upload');
    const { data } = await apiClient.post<UploadResult>('/api/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
};
