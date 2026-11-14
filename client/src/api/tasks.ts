import { apiClient } from './client';
import type { Task, Paginated } from '../types';

export interface TaskListParams {
  status?: string;
  page?: number;
  pageSize?: number;
  scope?: 'expo';
}

export const tasksApi = {
  // Used by Team Dashboard — due today, returns just the array
  getMyTasksDueToday: async (): Promise<Task[]> => {
    const { data } = await apiClient.get<Paginated<Task>>('/api/tasks', {
      params: { assignedTo: 'me', dueToday: 'true' },
    });
    return data.data;
  },

  // Used by Task List page — paginated + status-filterable
  getMyTasks: async (params: TaskListParams): Promise<Paginated<Task>> => {
    const { data } = await apiClient.get<Paginated<Task>>('/api/tasks', {
      params: { assignedTo: 'me', ...params },
    });
    return data;
  },

  // Used by Task Detail page — GET /api/tasks/:id
  getById: async (id: string): Promise<Task> => {
    const { data } = await apiClient.get<Task>(`/api/tasks/${id}`);
    return data;
  },

  // Used by Task Detail page — PATCH /api/tasks/:id/status
  updateStatus: async (id: string, status: Task['status']): Promise<{ id: string; status: Task['status']; updatedAt: string }> => {
    const { data } = await apiClient.patch(`/api/tasks/${id}/status`, { status });
    return data;
  },

  // Cancel with a required reason — PATCH /api/tasks/:id/cancel
  cancel: async (id: string, reason: string): Promise<{ id: string; status: Task['status']; cancelReason: string }> => {
    const { data } = await apiClient.patch(`/api/tasks/${id}/cancel`, { reason });
    return data;
  },

  // Bulk status change — PATCH /api/tasks/bulk/status
  // Server returns a per-task result so we can show partial-success cases.
  bulkUpdateStatus: async (
    taskIds: string[],
    status: Task['status'],
  ): Promise<{
    results: { id: string; ok: boolean; reason?: string; from?: string; to?: string }[];
    updated: number;
    skipped: number;
  }> => {
    const { data } = await apiClient.patch(`/api/tasks/bulk/status`, { taskIds, status });
    return data;
  },
};
