import { apiClient } from './client';

export interface OmDashboardMeeting {
  id: string;
  title: string;
  scheduledAt: string;
  meetUrl: string;
  createdBy: { id: string; name: string; avatarUrl: string | null };
  _count: { invitees: number };
}

export interface OmDashboardPendingLeave {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  reason: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    avatarUrl: string | null;
    role: string;
    department: { name: string; color: string } | null;
  };
}

export interface OmDashboardData {
  pendingLeaves: number;
  approvedThisWeek: number;
  rejectedThisWeek: number;
  meetingsToday: number;
  notificationsSentWeek: number;
  emailsSentWeek: number;
  totalActiveUsers: number;
  upcomingMeetings: OmDashboardMeeting[];
  recentPending: OmDashboardPendingLeave[];
}

export const omApi = {
  getDashboard: async (): Promise<OmDashboardData> => {
    const { data } = await apiClient.get<OmDashboardData>('/api/om/dashboard');
    return data;
  },
};
