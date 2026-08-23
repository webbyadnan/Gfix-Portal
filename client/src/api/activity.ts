import { apiClient } from './client';

export interface ActivityActor {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
}

export interface ActivityLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  summary: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: ActivityActor | null;
}

export interface ActivityLogResponse {
  items: ActivityLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ActivityFilters {
  actors: ActivityActor[];
  actionTypes: { value: string; label: string }[];
  roles?: string[];
}

export interface ActivityStats {
  totalToday: number;
  totalCount: number;
  loginToday: number;
  activeUsersCount: number;
  topActors: { user: ActivityActor; count: number }[];
}

export interface ActivityQuery {
  actorId?: string;
  action?: string;
  search?: string;
  role?: string;
  from?: string; // YYYY-MM-DD
  to?: string;   // YYYY-MM-DD
  page?: number;
  pageSize?: number;
}

export const activityApi = {
  getLog: async (q: ActivityQuery = {}): Promise<ActivityLogResponse> => {
    const params = new URLSearchParams();
    if (q.actorId)  params.set('actorId', q.actorId);
    if (q.action)   params.set('action', q.action);
    if (q.search)   params.set('search', q.search);
    if (q.role)     params.set('role', q.role);
    if (q.from)     params.set('from', q.from);
    if (q.to)       params.set('to', q.to);
    if (q.page)     params.set('page', String(q.page));
    if (q.pageSize) params.set('pageSize', String(q.pageSize));
    const { data } = await apiClient.get<ActivityLogResponse>(`/api/activity?${params.toString()}`);
    return data;
  },

  getFilters: async (): Promise<ActivityFilters> => {
    const { data } = await apiClient.get<ActivityFilters>('/api/activity/filters');
    return data;
  },

  getStats: async (): Promise<ActivityStats> => {
    const { data } = await apiClient.get<ActivityStats>('/api/activity/stats');
    return data;
  },
};

