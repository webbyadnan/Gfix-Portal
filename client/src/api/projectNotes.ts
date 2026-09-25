import { apiClient } from './client';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ProjectNoteType = 'MESSAGE' | 'ACCESS' | 'ENV_FILE';

export interface ProjectNoteAuthor {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface ProjectNote {
  id: string;
  projectId: string;
  authorId: string;
  type: ProjectNoteType;
  title: string | null;
  body: string | null;
  fileUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  author: ProjectNoteAuthor;
}

export interface CreateProjectNotePayload {
  type: ProjectNoteType;
  title?: string;
  body?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
}

export interface UpdateProjectNotePayload {
  title?: string | null;
  body?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
}

// ─── API ─────────────────────────────────────────────────────────────────────

export const projectNotesApi = {
  /** Fetch all notes for a project, optionally filtered by type. */
  getNotes: async (projectId: string, type?: ProjectNoteType): Promise<ProjectNote[]> => {
    const params = type ? `?type=${type}` : '';
    const { data } = await apiClient.get<ProjectNote[]>(`/api/projects/${projectId}/notes${params}`);
    return data;
  },

  /** Create a new project note (message, access credential, or env file). */
  create: async (projectId: string, payload: CreateProjectNotePayload): Promise<ProjectNote> => {
    const { data } = await apiClient.post<ProjectNote>(`/api/projects/${projectId}/notes`, payload);
    return data;
  },

  /** Update an existing project note. */
  update: async (projectId: string, noteId: string, payload: UpdateProjectNotePayload): Promise<ProjectNote> => {
    const { data } = await apiClient.patch<ProjectNote>(`/api/projects/${projectId}/notes/${noteId}`, payload);
    return data;
  },

  /** Delete a project note. */
  delete: async (projectId: string, noteId: string): Promise<void> => {
    await apiClient.delete(`/api/projects/${projectId}/notes/${noteId}`);
  },

  /** Toggle pin status of a project note. */
  togglePin: async (projectId: string, noteId: string): Promise<ProjectNote> => {
    const { data } = await apiClient.patch<ProjectNote>(`/api/projects/${projectId}/notes/${noteId}/pin`);
    return data;
  },
};
