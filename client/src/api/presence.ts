import { apiClient } from './client';

export const presenceApi = {
  // Mark the current user active now.
  heartbeat: () => apiClient.post('/api/presence/heartbeat'),
  // Last-seen timestamps for a set of users → { [userId]: ISO | null }.
  get: (userIds: string[]) =>
    apiClient.get<Record<string, string | null>>(
      `/api/presence?userIds=${encodeURIComponent(userIds.join(','))}`
    ),
};
