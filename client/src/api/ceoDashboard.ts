import { apiClient } from './client';

export interface CeoDashboardDepartment {
  departmentId: string;
  name: string;
  color: string;
  leadName: string;
  memberCount: number;
  activeTaskCount: number;
  attendanceToday: number;
}

export interface CeoDashboardTopPerformer {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  departmentName: string | null;
  points: number;
}

export interface CeoDashboardActiveProject {
  id: string;
  title: string;
  progress: number;
  deadline: string | null;
}

export interface CeoDashboardResponse {
  orgAttendanceToday: number;
  activeTasks: number;
  departments: CeoDashboardDepartment[];
  topPerformers: CeoDashboardTopPerformer[];
  activeProjectsCount: number;
  activeProjects: CeoDashboardActiveProject[];
}

export const ceoDashboardApi = {
  getDashboard: async (): Promise<CeoDashboardResponse> => {
    const { data } = await apiClient.get<CeoDashboardResponse>('/api/ceo/dashboard');
    return data;
  },
};
