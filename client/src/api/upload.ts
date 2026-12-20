import { uploadClient } from './client';
import { UISound } from '../lib/animatedUi';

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
    UISound.upload();
    try {
      // Use `.request` (not `.post`) so axios doesn't inject its own
      // `multipart/form-data` / urlencoded header. `false` removes the header
      // entirely, letting the browser set `multipart/form-data; boundary=...`.
      const { data } = await uploadClient.request<UploadResult>({
        method: 'post',
        url: '/api/upload',
        data: form,
        headers: { 'Content-Type': false as unknown as string },
      });
      UISound.uploaded();
      return data;
    } catch (err) {
      UISound.error();
      throw err;
    }
  },
};
