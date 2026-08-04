import { apiClient } from './client';

export interface OmContributor {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  assigned: number;
  completed: number;
  /** null when the project has delivered nothing yet — not 0. */
  contributionPct: number | null;
}

export interface OmProjectRow {
  id: string;
  title: string;
  status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED';
  deadline: string | null;
  progress: number;
  createdAt: string;
  leader: { id: string; name: string; avatarUrl: string | null } | null;
  phaseCount: number;
  memberCount: number;
  taskCounts: {
    total: number; todo: number; inProgress: number;
    pendingApproval: number; done: number; overdue: number;
  };
  contributors: OmContributor[];
  unattributedCompleted: number;
}

export interface OmProjectsResponse {
  projects: OmProjectRow[];
  totals: {
    projects: number; active: number; completed: number;
    archived: number; overdueTasks: number;
  };
}

export const omProjectsApi = {
  list: async (params: { status?: string; leaderId?: string; q?: string } = {}): Promise<OmProjectsResponse> => {
    const { data } = await apiClient.get<OmProjectsResponse>('/api/om/projects', { params });
    return data;
  },
};
