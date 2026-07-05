import { apiClient } from './client';
import type { TaskComment } from '../types';

export const taskCommentsApi = {
  getComments: async (taskId: string): Promise<TaskComment[]> => {
    const { data } = await apiClient.get<TaskComment[]>(`/api/tasks/${taskId}/comments`);
    return data;
  },

  createComment: async (taskId: string, body: string): Promise<TaskComment> => {
    const { data } = await apiClient.post<TaskComment>(`/api/tasks/${taskId}/comments`, { body });
    return data;
  },
};
