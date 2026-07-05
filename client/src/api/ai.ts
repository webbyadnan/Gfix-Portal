import { apiClient } from './client';

export const aiApi = {
  summarizeTask: async (taskId: string): Promise<{ summary: string }> => {
    const { data } = await apiClient.get<{ summary: string }>(`/api/ai/tasks/${taskId}/summary`);
    return data;
  },
  askTaskQuestion: async (taskId: string, question: string): Promise<{ answer: string }> => {
    const { data } = await apiClient.post<{ answer: string }>(`/api/ai/tasks/${taskId}/ask`, { question });
    return data;
  }
};
