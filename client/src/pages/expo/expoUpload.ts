import { expoApiClient } from '../../api/client';

const allowedExtensions = new Set(['txt', 'docx', 'doc', 'xls', 'pdf']);
const taskAttachmentExtensions = new Set([...allowedExtensions, 'jpg', 'jpeg', 'png', 'webp']);
const maxBytes = 10 * 1024 * 1024;

export async function uploadExpoReference(file: File): Promise<{ url: string; name: string }> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !allowedExtensions.has(extension)) throw new Error('Choose a .txt, .docx, .doc, .xls or .pdf file.');
  if (file.size > maxBytes) throw new Error('File must be 10 MB or smaller.');
  const form = new FormData();
  form.append('file', file);
  const { data } = await expoApiClient.post<{ url: string; name: string }>('/api/expo/reference-upload', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  return data;
}

export async function uploadExpoTaskAttachment(file: File): Promise<{ url: string; name: string }> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !taskAttachmentExtensions.has(extension)) throw new Error('Choose a JPG, PNG, WebP, TXT, DOCX, DOC, XLS or PDF file.');
  if (file.size > maxBytes) throw new Error('File must be 10 MB or smaller.');
  const form = new FormData();
  form.append('file', file);
  const { data } = await expoApiClient.post<{ url: string; name: string }>('/api/expo/task-attachment-upload', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  return data;
}
