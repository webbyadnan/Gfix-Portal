import { apiClient } from './client';
import type { Task } from '../types';
import type { TaskCounts } from '../types';

export interface CeoTaskItem {
  id: string;
  title: string;
  status: 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'OVERDUE' | 'CANCELLED';
  dueDate: string | null;
  assignedAt?: string | null;
  submittedAt?: string | null;
  points: number;
  assignee: {
    id: string;
    name: string;
    avatarUrl: string | null;
    role?: string;
    isCoLeader?: boolean;
    isOM?: boolean;
    isSubOM?: boolean;
    isSupportAgent?: boolean;
  } | null;
  createdBy?: {
    id: string;
    name: string;
    avatarUrl: string | null;
    role?: string;
    isCoLeader?: boolean;
    isOM?: boolean;
    isSubOM?: boolean;
    isSupportAgent?: boolean;
  } | null;
  createdAt?: string;
  updatedAt?: string;
  isExpoTask?: boolean;
  expoLegacyTaskId?: string | null;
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
  completedCount?: number;
  doneCount?: number;
  counts?: TaskCounts;
  month?: string;
  availableMonths?: string[];
  dateRange?: { from: string | null; to: string | null } | null;
  expoCount?: number;
}

export type CeoTaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface CreateCeoTaskPayload {
  title:         string;
  description?:  string;
  dueDate:       string;
  points:        number;
  priority:      CeoTaskPriority;
  assigneeId?:   string;
  assigneeIds?:  string[];
  departmentId?: string;
  isExpoTask?:   boolean;
}

export interface UpdateCeoTaskPayload {
  title?:       string;
  description?: string;
  dueDate?:     string | null;
  points?:      number;
  priority?:    CeoTaskPriority;
  status?:      string;
  assigneeId?:  string | null;
  departmentId?: string | null;
}

export const ceoTasksApi = {
  getTasks: async (
    params: { status?: string; departmentId?: string; assigneeId?: string; page: number; pageSize: number; month?: string; scope?: 'expo' }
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

    if (params.assigneeId && params.assigneeId !== 'all') {
      query.append('assigneeId', params.assigneeId);
    }

    if (params.month && params.month !== 'all') {
      query.append('month', params.month);
    }

    if (params.scope === 'expo') query.append('scope', 'expo');

    const { data } = await apiClient.get<CeoTasksResponse>(`/api/ceo/tasks?${query.toString()}`);
    return data;
  },
  getById: async (id: string): Promise<Task> => {
    const { data } = await apiClient.get<Task>(`/api/ceo/tasks/${id}`);
    return data;
  },
  createTask: async (payload: CreateCeoTaskPayload): Promise<Task> => {
    const { data } = await apiClient.post<Task>('/api/ceo/tasks', payload);
    return data;
  },
  updateTask: async (id: string, payload: UpdateCeoTaskPayload): Promise<Task> => {
    const { data } = await apiClient.patch<Task>(`/api/ceo/tasks/${id}`, payload);
    return data;
  },
  deleteTask: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/ceo/tasks/${id}`);
  },
  approveTask: async (id: string): Promise<Task> => {
    const { data } = await apiClient.patch<Task>(`/api/ceo/tasks/${id}/approve`);
    return data;
  },
  rejectTask: async (id: string, reason: string): Promise<Task> => {
    const { data } = await apiClient.patch<Task>(`/api/ceo/tasks/${id}/reject`, { reason });
    return data;
  }
};

