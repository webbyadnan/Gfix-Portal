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
  totalMembers: number;
  activeTasks: number;
  overdueTasks: number;
  pendingApprovalTasks: number;
  tasksByStatus: {
    todo: number;
    inProgress: number;
    pendingApproval: number;
    done: number;
  };
  topPerformers: TopPerformer[];
}

export const leaderApi = {
  getDashboard: async (): Promise<LeaderDashboardData> => {
    const { data } = await apiClient.get<LeaderDashboardData>('/api/leader/dashboard');
    return data;
  },
};
