import { apiClient } from './client';
import type { Project, ProjectTask } from './ceoProjects';

export const leaderProjectsApi = {
  getProjects: async (status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED'): Promise<Project[]> => {
    const { data } = await apiClient.get<Project[]>(`/api/leader/projects?status=${status}`);
    return data;
  },

  updateProjectStatus: async (id: string, status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED'): Promise<Project> => {
    const { data } = await apiClient.patch<Project>(`/api/leader/projects/${id}/status`, { status });
    return data;
  },

  getProjectDetail: async (id: string): Promise<Project> => {
    const { data } = await apiClient.get<Project>(`/api/leader/projects/${id}`);
    return data;
  },

  addMember: async (id: string, userId: string): Promise<void> => { await apiClient.post(`/api/leader/projects/${id}/members`, { userId }); },
  removeMember: async (id: string, userId: string, reason: string): Promise<void> => { await apiClient.delete(`/api/leader/projects/${id}/members/${userId}`, { data: { reason } }); },

  createTask: async (
    id: string,
    payload: { title: string; description?: string; priority: 'LOW' | 'MEDIUM' | 'HIGH'; dueDate?: string | null; assigneeId: string; phaseId?: string | null }
  ): Promise<ProjectTask> => {
    const { data } = await apiClient.post<ProjectTask>(`/api/leader/projects/${id}/tasks`, payload);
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
      assigneeId?: string;
      status?: 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'CANCELLED';
      phaseId?: string | null;
    }
  ): Promise<ProjectTask> => {
    const { data } = await apiClient.patch<ProjectTask>(`/api/leader/projects/${id}/tasks/${taskId}`, payload);
    return data;
  },

  cancelTask: async (taskId: string, reason: string): Promise<ProjectTask> => {
    const { data } = await apiClient.patch<ProjectTask>(`/api/project-tasks/${taskId}/cancel`, { reason });
    return data;
  },

  deleteTask: async (taskId: string): Promise<void> => {
    await apiClient.delete(`/api/project-tasks/${taskId}`);
  },
};
