import { apiClient } from './client';

export interface TopPerformer {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  points: number;
}

export interface LeaderDashboardData {
  departmentName: string;
  attendanceToday: number;   // percentage 0-100
  checkedInCount: number;
  totalMembers: number;
  activeTasks: number;
  topPerformers: TopPerformer[];
}

export const leaderApi = {
  getDashboard: async (): Promise<LeaderDashboardData> => {
    const { data } = await apiClient.get<LeaderDashboardData>('/api/leader/dashboard');
    return data;
  },
};
