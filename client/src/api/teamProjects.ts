import { apiClient } from './client';
import type { Project, ProjectTask } from './ceoProjects';

export const teamProjectsApi = {
  getProjects: async (status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED'): Promise<Project[]> => {
    const { data } = await apiClient.get<Project[]>(`/api/team/projects?status=${status}`);
    return data;
  },

  getProjectDetail: async (id: string): Promise<Project> => {
    const { data } = await apiClient.get<Project>(`/api/team/projects/${id}`);
    return data;
  },

  updateTaskStatus: async (
    id: string,
    taskId: string,
    status: 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE'
  ): Promise<ProjectTask> => {

    const { data } = await apiClient.patch<ProjectTask>(`/api/team/projects/${id}/tasks/${taskId}/status`, { status });
    return data;
  },

  createTask: async (
    id: string,
    payload: { title: string; description?: string; priority: 'LOW' | 'MEDIUM' | 'HIGH'; dueDate?: string | null; assigneeId: string; phaseId?: string | null }
  ): Promise<ProjectTask> => {
    const { data } = await apiClient.post<ProjectTask>(`/api/team/projects/${id}/tasks`, payload);
    return data;
  },

  updateTask: async (
    id: string,
    taskId: string,
    payload: {
      title?: string;
      description?: string | null;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH';
      dueDate?: string | null;
      status?: 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'CANCELLED';
      phaseId?: string | null;
      assigneeId?: string;
    }
  ): Promise<ProjectTask> => {
    const { data } = await apiClient.patch<ProjectTask>(`/api/team/projects/${id}/tasks/${taskId}`, payload);
    return data;
  },

  cancelTask: async (taskId: string, reason: string): Promise<ProjectTask> => {
    const { data } = await apiClient.patch<ProjectTask>(`/api/project-tasks/${taskId}/cancel`, { reason });
    return data;
  },
};

