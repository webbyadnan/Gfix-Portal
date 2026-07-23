import { apiClient } from './client';

export const profileApi = {
  getMyProfile: async () => {
    const { data } = await apiClient.get('/api/profile/me');
    return data;
  },

  updateMyProfile: async (payload: { name?: string; avatarUrl?: string; email?: string; notificationsEnabled?: boolean }) => {
    const { data } = await apiClient.patch('/api/profile/me', payload);
    return data;
  },
};
