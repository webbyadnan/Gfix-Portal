import { apiClient } from './client';

export interface LeaderReviewOverviewItem {
  userId: string;
  name: string;
  avatarUrl: string | null;
  lastPeriod: string | null;
  lastScore: number | null;
}

export interface CreateReviewPayload {
  revieweeId: string;
  period: string;
  ratings: {
    communication: number;
    qualityOfWork: number;
    ownership: number;
    teamwork: number;
    punctuality: number;
  };
  comments: string;
}

export const leaderReviewsApi = {
  getOverview: async (): Promise<LeaderReviewOverviewItem[]> => {
    const { data } = await apiClient.get<LeaderReviewOverviewItem[]>('/api/leader/reviews/overview');
    return data;
  },

  create: async (payload: CreateReviewPayload) => {
    const { data } = await apiClient.post('/api/leader/reviews', payload);
    return data;
  },
};
