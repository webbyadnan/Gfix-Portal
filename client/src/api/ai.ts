import { apiClient } from './client';

export type TaskGenLanguage = 'en' | 'ur';

export interface GeneratedTask {
  title: string;
  priority: 'Low' | 'Medium' | 'High';
  description: string;
  requirements: string[];
  deadline_days: number;
}

export const aiApi = {
  summarizeTask: async (taskId: string): Promise<{ summary: string }> => {
    const { data } = await apiClient.get<{ summary: string }>(`/api/ai/tasks/${taskId}/summary`);
    return data;
  },
  askTaskQuestion: async (taskId: string, question: string): Promise<{ answer: string }> => {
    const { data } = await apiClient.post<{ answer: string }>(`/api/ai/tasks/${taskId}/ask`, { question });
    return data;
  },
  // AI Task Generator — returns structured task fields, or throws on failure so
  // the caller can show a "Try again" toast (server returns { error } on failure).
  generateTask: async (params: {
    problem_description: string;
    language: TaskGenLanguage;
    assignee_id?: string;
  }): Promise<GeneratedTask> => {
    const { data } = await apiClient.post<GeneratedTask | { error: string }>(
      '/api/ai/tasks/generate',
      params,
    );
    if (data && typeof data === 'object' && 'error' in data) {
      throw new Error(String((data as { error: string }).error));
    }
    return data as GeneratedTask;
  },
};
