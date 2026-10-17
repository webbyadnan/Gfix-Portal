import { apiClient } from './client';

export interface PenaltySettings {
  tier1Enabled: boolean;
  tier1ReminderHours: number;
  tier2Enabled: boolean;
  tier2PointsPerDay: number;
  tier2MaxPointsPerTask: number;
  tier2LateCompletionDecay: boolean;
  tier3Enabled: boolean;
  tier3OverdueTaskThreshold: number;
  tier3StrictLock: boolean;
  tier4Enabled: boolean;
  tier4FineAmount: number;
  tier4Currency: string;
}

export interface TaskPenaltyUser {
  id: string;
  name: string;
  role: string;
  email: string;
  avatarUrl: string | null;
}

export interface TaskPenaltyRecord {
  id: string;
  userId: string;
  taskId: string | null;
  projectTaskId: string | null;
  penaltyType: 'POINTS_DEDUCTION' | 'MONETARY_FINE' | 'OVERDUE_STRIKE';
  amount: number | null;
  currency: string | null;
  status: 'APPLIED' | 'WAIVED' | 'PAID' | 'DISPUTED';
  reason: string;
  taskTitle: string | null;
  daysOverdue: number;
  waivedAt: string | null;
  waivedBy: string | null;
  waivedReason: string | null;
  createdAt: string;
  updatedAt: string;
  user?: TaskPenaltyUser;
}

export interface PenaltyStats {
  totalDeductedPoints: number;
  totalFinesAmount: number;
  activeStrikes: number;
  waivedCount: number;
}

export interface PenaltiesListResponse {
  penalties: TaskPenaltyRecord[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  stats: PenaltyStats;
}

export interface UserOverdueStatus {
  userId: string;
  overdueCount: number;
  threshold: number;
  hasActiveStrike: boolean;
  canBeAssigned: boolean;
  strictLock: boolean;
  overdueTasks: Array<{
    id: string;
    title: string;
    dueDate: string;
    type: 'TASK' | 'PROJECT_TASK';
  }>;
}

export interface SweepResult {
  tier1Nudges: number;
  tier2Penalties: number;
  tier2PointsDeducted: number;
  tier3StrikesApplied: number;
  tier3StrikesCleared: number;
  tier4FinesApplied: number;
  tier4TotalFineAmount: number;
  errors: string[];
}

export const penaltiesApi = {
  // Settings
  getSettings: async (): Promise<PenaltySettings> => {
    const { data } = await apiClient.get<PenaltySettings>('/api/ceo/penalties/settings');
    return data;
  },

  updateSettings: async (settings: Partial<PenaltySettings>): Promise<PenaltySettings> => {
    const { data } = await apiClient.patch<PenaltySettings>('/api/ceo/penalties/settings', settings);
    return data;
  },

  // Penalties log & statistics
  getPenalties: async (params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    penaltyType?: string;
    userId?: string;
  }): Promise<PenaltiesListResponse> => {
    const { data } = await apiClient.get<PenaltiesListResponse>('/api/ceo/penalties', { params });
    return data;
  },

  // Waive a penalty
  waivePenalty: async (id: string, reason?: string): Promise<{ success: boolean; penalty: TaskPenaltyRecord }> => {
    const { data } = await apiClient.post<{ success: boolean; penalty: TaskPenaltyRecord }>(
      `/api/ceo/penalties/${id}/waive`,
      { reason }
    );
    return data;
  },

  // Trigger manual sweep
  runSweep: async (): Promise<{ success: boolean; results: SweepResult }> => {
    const { data } = await apiClient.post<{ success: boolean; results: SweepResult }>('/api/ceo/penalties/run-sweep');
    return data;
  },

  // Check user overdue status (accessible to any authenticated assigner)
  getUserOverdueStatus: async (userId: string): Promise<UserOverdueStatus> => {
    const { data } = await apiClient.get<UserOverdueStatus>(`/api/tasks/users/${userId}/overdue-status`);
    return data;
  },
};
