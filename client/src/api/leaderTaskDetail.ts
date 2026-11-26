import { apiClient } from './client';
import type { TaskStatus } from './leaderTasks';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface LeaderTaskDetail {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null;
  points: number;
  assigneeId: string | null;
  createdById: string;
  departmentId: string | null;
  createdAt: string;
  updatedAt: string;
  isExpoTask?: boolean;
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
}

export interface UpdateTaskPayload {
  title?:       string;
  description?: string;
  dueDate?:     string | null;
  points?:      number;
  priority?:    Priority;
  status?:      TaskStatus;
  assigneeId?:  string | null;
}

export interface CreateTaskPayload {
  title:        string;
  description?: string;
  dueDate:      string;
  points:       number;
  priority:     Priority;
  assigneeId?:  string;
  assigneeIds?: string[];
  isExpoTask?:  boolean;
}

export const leaderTaskDetailApi = {
  getTask: async (id: string): Promise<LeaderTaskDetail> => {
    const { data } = await apiClient.get<LeaderTaskDetail>(`/api/leader/tasks/${id}`);
    return data;
  },

  updateTask: async (id: string, payload: UpdateTaskPayload): Promise<LeaderTaskDetail> => {
    const { data } = await apiClient.patch<LeaderTaskDetail>(`/api/leader/tasks/${id}`, payload);
    return data;
  },

  createTask: async (payload: CreateTaskPayload): Promise<LeaderTaskDetail> => {
    const { data } = await apiClient.post<LeaderTaskDetail>('/api/leader/tasks', payload);
    return data;
  },
};
