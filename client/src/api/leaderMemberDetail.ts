import { apiClient } from './client';
import type { Task } from '../types';

export interface LeaderMemberDetailResponse {
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    status: 'ACTIVE' | 'INACTIVE' | 'INVITED';
    createdAt: string;
  };
  stats: {
    activeTaskCount: number;
    allTimePoints: number;
    attendanceMonthPercent: number;
  };
  activeTasks: Array<{
    id: string;
    title: string;
    status: Task['status'];
    dueDate: string;
  }>;
  latestReview: {
    period: string;
    score: number | null;
    reviewerName: string | undefined;
  } | null;
}

export const leaderMemberDetailApi = {
  getMemberDetail: async (userId: string): Promise<LeaderMemberDetailResponse> => {
    const { data } = await apiClient.get<LeaderMemberDetailResponse>(`/api/leader/team/${userId}`);
    return data;
  },
};
