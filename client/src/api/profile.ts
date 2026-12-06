import { apiClient } from './client';

export const profileApi = {
  getMyProfile: async () => {
    const { data } = await apiClient.get('/api/profile/me');
    return data;
  },

  updateMyProfile: async (payload: { name?: string; avatarUrl?: string; email?: string; notificationsEnabled?: boolean; timeFormat?: 'auto' | '12' | '24' }) => {
    const { data } = await apiClient.patch('/api/profile/me', payload);
    return data;
  },

  changePassword: async (payload: { currentPassword: string; newPassword: string }) => {
    const { data } = await apiClient.post('/api/profile/change-password', payload);
    return data;
  },
};
