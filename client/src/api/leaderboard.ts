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
  top:             LeaderboardEntry[];
  currentUser:     CurrentUserPosition;
  month:           string;
  availableMonths: string[];
  dateRange:       { from: string | null; to: string | null } | null;
}

export const leaderboardApi = {
  // GET /api/leaderboard?scope=department&month=YYYY-MM
  get: async (scope?: 'department', departmentId?: string, month?: string): Promise<LeaderboardData> => {
    const params: Record<string, string> = {};
    if (scope) params.scope = scope;
    if (departmentId && departmentId !== 'all') params.departmentId = departmentId;
    if (month) params.month = month;

    const { data } = await apiClient.get<LeaderboardData>('/api/leaderboard', { params });
    return data;
  },
};

