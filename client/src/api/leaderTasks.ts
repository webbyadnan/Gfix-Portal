import { apiClient } from './client';
import type { TaskCounts } from '../types';

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'OVERDUE' | 'CANCELLED';

export interface DeptTask {
  id: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  submittedAt: string | null;
  assignedAt?: string | null;
  points: number;
  priority: 1 | 2 | 3;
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
}

export interface DeptTasksResponse {
  data: DeptTask[];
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

export const leaderTasksApi = {
  getDeptTasks: async (params: {
    status?: string;
    assigneeId?: string;
    page?: number;
    pageSize?: number;
    month?: string;
    scope?: 'expo';
  }): Promise<DeptTasksResponse> => {
    const { data } = await apiClient.get<DeptTasksResponse>('/api/leader/tasks', {
      params: {
        ...(params.status   ? { status:   params.status   } : {}),
        ...(params.assigneeId && params.assigneeId !== 'all' ? { assigneeId: params.assigneeId } : {}),
        ...(params.page     ? { page:     params.page     } : {}),
        ...(params.pageSize ? { pageSize: params.pageSize } : {}),
        ...(params.month && params.month !== 'all' ? { month: params.month } : {}),
        ...(params.scope === 'expo' ? { scope: 'expo' } : {}),
      },
    });
    return data;
  },
  updateTask: async (taskId: string, payload: { status: TaskStatus }) => {
    const { data } = await apiClient.patch(`/api/leader/tasks/${taskId}`, payload);
    return data;
  },
  deleteTask: async (taskId: string): Promise<void> => {
    await apiClient.delete(`/api/leader/tasks/${taskId}`);
  },
};
