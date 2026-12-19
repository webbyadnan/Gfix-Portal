import { apiClient, uploadClient } from './client';

export interface ProjectFileUploader {
  id: string;
  name: string;
  avatarUrl: string | null;
  role?: string;
}

export interface ProjectFileRecord {
  id: string;
  projectId: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
  uploader: ProjectFileUploader;
  canDelete: boolean;
}

export interface ProjectFilesUploadResponse {
  files: ProjectFileRecord[];
  message?: string;
}

export interface ProjectFileDeleteResponse {
  success: boolean;
  message?: string;
}

export interface ProjectFileLinkRecord {
  id: string;
  projectId: string;
  title: string;
  url: string;
  createdBy: string;
  createdAt: string;
  creator: ProjectFileUploader;
  canDelete: boolean;
}

export interface ProjectFileLinkCreateResponse {
  link: ProjectFileLinkRecord;
  message?: string;
}

export interface ProjectFileLinkDeleteResponse {
  success: boolean;
  message?: string;
}

export const projectFilesApi = {
  /** List uploaded files for a project. */
  getFiles: async (projectId: string): Promise<ProjectFileRecord[]> => {
    const { data } = await apiClient.get<ProjectFileRecord[]>(
      `/api/projects/${projectId}/files`,
    );
    return data;
  },

  /** Upload one file with per-request progress (0–100). */
  uploadFile: async (
    projectId: string,
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<ProjectFilesUploadResponse> => {
    const form = new FormData();
    form.append('files', file, file.name);

    const { data } = await uploadClient.request<ProjectFilesUploadResponse>({
      method: 'post',
      url: `/api/projects/${projectId}/files`,
      data: form,
      headers: { 'Content-Type': false as unknown as string },
      onUploadProgress: (event) => {
        if (!onProgress) return;
        const total = event.total && event.total > 0 ? event.total : file.size;
        const percent = total > 0 ? Math.min(99, Math.round((event.loaded / total) * 100)) : 0;
        onProgress(percent);
      },
    });

    return data;
  },

  /** Download the private file bytes through the authenticated endpoint. */
  downloadFile: async (projectId: string, fileId: string): Promise<Blob> => {
    const { data } = await apiClient.get<Blob>(
      `/api/projects/${projectId}/files/${fileId}/download`,
      { responseType: 'blob' },
    );
    return data;
  },

  /** Delete a file (server enforces uploader/leader/exec permissions). */
  deleteFile: async (projectId: string, fileId: string): Promise<ProjectFileDeleteResponse> => {
    const { data } = await apiClient.delete<ProjectFileDeleteResponse>(
      `/api/projects/${projectId}/files/${fileId}`,
    );
    return data;
  },

  /** List external links attached to the project's FILES area. */
  getLinks: async (projectId: string): Promise<ProjectFileLinkRecord[]> => {
    const { data } = await apiClient.get<ProjectFileLinkRecord[]>(
      `/api/projects/${projectId}/file-links`,
    );
    return data;
  },

  /** Add an external http/https link with an optional title. */
  addLink: async (
    projectId: string,
    payload: { url: string; title?: string },
  ): Promise<ProjectFileLinkCreateResponse> => {
    const { data } = await apiClient.post<ProjectFileLinkCreateResponse>(
      `/api/projects/${projectId}/file-links`,
      payload,
    );
    return data;
  },

  /** Delete an external link (creator/leader/exec only). */
  deleteLink: async (
    projectId: string,
    linkId: string,
  ): Promise<ProjectFileLinkDeleteResponse> => {
    const { data } = await apiClient.delete<ProjectFileLinkDeleteResponse>(
      `/api/projects/${projectId}/file-links/${linkId}`,
    );
    return data;
  },
};
