import { apiClient } from './client';

export interface ProjectTaskComment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
  editedAt?: string | null;
  author: { id: string; name: string; avatarUrl: string | null };
  replyToId?: string | null;
  reactions?: Record<string, string[]> | null;
}

export interface ProjectTaskAttachment {
  id: string;
  taskId: string;
  fileName: string;
  fileUrl: string | null;
  driveLink: string | null;
  fileSize: number | null;
  uploadedAt: string;
  uploadedById?: string | null;
  uploadedBy?: { id: string; name: string; avatarUrl: string | null } | null;
}

export interface ProjectTaskFull {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'CANCELLED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  assigneeId: string;
  dueDate: string | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  cancelledById?: string | null;
  createdAt: string;
  updatedAt: string;
  assignee: { id: string; name: string; avatarUrl: string | null; role: string; email: string };
  comments: ProjectTaskComment[];
  attachments: ProjectTaskAttachment[];
  project?: { leaderId: string; members?: { userId: string }[] };
}

export const projectTasksApi = {
  getTask: async (taskId: string): Promise<ProjectTaskFull> => {
    const { data } = await apiClient.get<ProjectTaskFull>(`/api/project-tasks/${taskId}`);
    return data;
  },

  updateStatus: async (
    taskId: string,
    status: 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'CANCELLED'
  ): Promise<ProjectTaskFull> => {
    const { data } = await apiClient.patch<ProjectTaskFull>(`/api/project-tasks/${taskId}/status`, { status });
    return data;
  },

  approve: async (taskId: string): Promise<ProjectTaskFull> => {
    const { data } = await apiClient.patch<ProjectTaskFull>(`/api/project-tasks/${taskId}/approve`, {});
    return data;
  },

  reject: async (taskId: string, reason?: string): Promise<ProjectTaskFull> => {
    const { data } = await apiClient.patch<ProjectTaskFull>(`/api/project-tasks/${taskId}/reject`, { reason });
    return data;
  },

  cancel: async (taskId: string, reason: string): Promise<ProjectTaskFull> => {
    const { data } = await apiClient.patch<ProjectTaskFull>(`/api/project-tasks/${taskId}/cancel`, { reason });
    return data;
  },

  deleteTask: async (taskId: string): Promise<void> => {
    await apiClient.delete(`/api/project-tasks/${taskId}`);
  },

  // Comments
  getComments: async (taskId: string): Promise<ProjectTaskComment[]> => {
    const { data } = await apiClient.get<ProjectTaskComment[]>(`/api/project-tasks/${taskId}/comments`);
    return data;
  },

  createComment: async (taskId: string, body: string, replyToId?: string): Promise<ProjectTaskComment> => {
    const { data } = await apiClient.post<ProjectTaskComment>(`/api/project-tasks/${taskId}/comments`, { body, replyToId });
    return data;
  },

  toggleReaction: async (taskId: string, commentId: string, emoji: string): Promise<ProjectTaskComment> => {
    const { data } = await apiClient.patch<ProjectTaskComment>(`/api/project-tasks/${taskId}/comments/${commentId}/react`, { emoji });
    return data;
  },

  editComment: async (taskId: string, commentId: string, body: string): Promise<ProjectTaskComment> => {
    const { data } = await apiClient.patch<ProjectTaskComment>(`/api/project-tasks/${taskId}/comments/${commentId}`, { body });
    return data;
  },

  deleteComment: async (taskId: string, commentId: string): Promise<void> => {
    await apiClient.delete(`/api/project-tasks/${taskId}/comments/${commentId}`);
  },

  // Attachments
  getAttachments: async (taskId: string): Promise<ProjectTaskAttachment[]> => {
    const { data } = await apiClient.get<ProjectTaskAttachment[]>(`/api/project-tasks/${taskId}/attachments`);
    return data;
  },

  uploadFile: async (taskId: string, file: File): Promise<ProjectTaskAttachment> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post<ProjectTaskAttachment>(
      `/api/project-tasks/${taskId}/attachments/upload`,
      form,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return data;
  },

  addDriveLink: async (taskId: string, fileName: string, driveLink: string): Promise<ProjectTaskAttachment> => {
    const { data } = await apiClient.post<ProjectTaskAttachment>(
      `/api/project-tasks/${taskId}/attachments/drive-link`,
      { fileName, driveLink }
    );
    return data;
  },

  deleteAttachment: async (taskId: string, attachmentId: string): Promise<void> => {
    await apiClient.delete(`/api/project-tasks/${taskId}/attachments/${attachmentId}`);
  },
};
