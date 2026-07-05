import { apiClient } from './client';

export interface PointsSummary {
  weeklyPoints: number;
  tasksCompleted: number;
  weekStart: string;
  weekEnd: string;
}

export const pointsApi = {
  // GET /api/points/me/summary
  getMySummary: async (): Promise<PointsSummary> => {
    const { data } = await apiClient.get<PointsSummary>('/api/points/me/summary');
    return data;
  },
};
