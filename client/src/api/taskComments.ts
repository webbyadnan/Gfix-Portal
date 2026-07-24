import { apiClient } from './client';
import type { TaskComment } from '../types';

export const taskCommentsApi = {
  getComments: async (taskId: string): Promise<TaskComment[]> => {
    const { data } = await apiClient.get<TaskComment[]>(`/api/tasks/${taskId}/comments`);
    return data;
  },

  createComment: async (taskId: string, body: string, replyToId?: string): Promise<TaskComment> => {
    const { data } = await apiClient.post<TaskComment>(`/api/tasks/${taskId}/comments`, { body, replyToId });
    return data;
  },

  toggleReaction: async (taskId: string, commentId: string, emoji: string): Promise<TaskComment> => {
    const { data } = await apiClient.patch<TaskComment>(`/api/tasks/${taskId}/comments/${commentId}/react`, { emoji });
    return data;
  },

  editComment: async (taskId: string, commentId: string, body: string): Promise<TaskComment> => {
    const { data } = await apiClient.patch<TaskComment>(`/api/tasks/${taskId}/comments/${commentId}`, { body });
    return data;
  },

  deleteComment: async (taskId: string, commentId: string): Promise<void> => {
    await apiClient.delete(`/api/tasks/${taskId}/comments/${commentId}`);
  },
};

