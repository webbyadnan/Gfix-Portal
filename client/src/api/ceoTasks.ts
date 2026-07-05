import { apiClient } from './client';
import type { Task } from '../types';

export interface CeoTaskItem {
  id: string;
  title: string;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE';
  dueDate: string | null;
  points: number;
  assignee: {
    id: string;
    name: string;
    avatarUrl: string | null;
  } | null;
  department: {
    name: string;
    color: string;
  } | null;
}

export interface CeoTasksResponse {
  data: CeoTaskItem[];
  total: number;
  page: number;
  pageSize: number;
}

export const ceoTasksApi = {
  getTasks: async (
    params: { status?: string; departmentId?: string; page: number; pageSize: number }
  ): Promise<CeoTasksResponse> => {
    const query = new URLSearchParams();
    query.append('page', params.page.toString());
    query.append('pageSize', params.pageSize.toString());
    
    if (params.status && params.status !== 'ALL') {
      query.append('status', params.status);
    }
    
    if (params.departmentId && params.departmentId !== 'all') {
      query.append('departmentId', params.departmentId);
    }
    
    const { data } = await apiClient.get<CeoTasksResponse>(`/api/ceo/tasks?${query.toString()}`);
    return data;
  },
  getById: async (id: string): Promise<Task> => {
    const { data } = await apiClient.get<Task>(`/api/ceo/tasks/${id}`);
    return data;
  }
};
