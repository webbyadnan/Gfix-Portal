import { apiClient } from './client';

export interface LeaderboardEntry {
  rank:       number;
  userId:     string;
  name:       string;
  avatarUrl:  string | null;
  department: string | null;
  points:     number;
}

export interface CurrentUserPosition {
  rank:       number;
  points:     number;
  name:       string;
  avatarUrl:  string | null;
  department: string | null;
  inTop20:    boolean;
}

export interface LeaderboardData {
  top:         LeaderboardEntry[];
  currentUser: CurrentUserPosition;
}

export const leaderboardApi = {
  // GET /api/leaderboard?scope=department
  get: async (scope?: 'department', departmentId?: string): Promise<LeaderboardData> => {
    const params: any = {};
    if (scope) params.scope = scope;
    if (departmentId && departmentId !== 'all') params.departmentId = departmentId;

    const { data } = await apiClient.get<LeaderboardData>('/api/leaderboard', { params });
    return data;
  },
};
