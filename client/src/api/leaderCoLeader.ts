import { apiClient } from './client';

// A Leader can appoint a Co-Leader from their own team — task-only leader
// powers (assign, approve/reject, change status) for that department. The
// CEO has an org-wide equivalent under Settings.
export interface CoLeaderSummary {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export const leaderCoLeaderApi = {
  list: async (): Promise<CoLeaderSummary[]> => {
    const { data } = await apiClient.get<CoLeaderSummary[]>('/api/leader/co-leaders');
    return data;
  },

  assign: async (userId: string): Promise<{ message: string }> => {
    const { data } = await apiClient.post<{ message: string }>(`/api/leader/co-leaders/${userId}`);
    return data;
  },

  revoke: async (userId: string): Promise<{ message: string }> => {
    const { data } = await apiClient.delete<{ message: string }>(`/api/leader/co-leaders/${userId}`);
    return data;
  },
};
