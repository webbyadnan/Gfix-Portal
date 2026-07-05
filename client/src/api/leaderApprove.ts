import { apiClient } from './client';

export const leaderApproveApi = {
  approve: async (taskId: string) => {
    const { data } = await apiClient.patch(`/api/leader/tasks/${taskId}/approve`);
    return data;
  },

  reject: async (taskId: string, reason?: string) => {
    const { data } = await apiClient.patch(`/api/leader/tasks/${taskId}/reject`, { reason });
    return data;
  },
};
