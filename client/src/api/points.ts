import { apiClient } from './client';

export interface PointsSummary {
  weeklyPoints: number;
  tasksCompleted: number;
  weekStart: string;
  weekEnd: string;
}

export interface MonthlyPointsSummary {
  monthlyPoints: number;
  tasksCompleted: number;
  /** YYYY-MM cycle key — format with `formatMonthCycle` for display. */
  month: string;
  cycleStart: string;
  cycleEnd: string;
}

export const pointsApi = {
  // GET /api/points/me/summary
  getMySummary: async (): Promise<PointsSummary> => {
    const { data } = await apiClient.get<PointsSummary>('/api/points/me/summary');
    return data;
  },

  // GET /api/points/me/monthly — 14th → 13th cycle, matches the leaderboard.
  getMyMonthlySummary: async (): Promise<MonthlyPointsSummary> => {
    const { data } = await apiClient.get<MonthlyPointsSummary>('/api/points/me/monthly');
    return data;
  },
};
