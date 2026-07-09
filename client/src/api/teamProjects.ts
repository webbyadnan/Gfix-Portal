import { apiClient } from './client';
import type { Project, ProjectTask } from './ceoProjects';

export const teamProjectsApi = {
  getProjects: async (status: 'ACTIVE' | 'ARCHIVED'): Promise<Project[]> => {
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
    status: 'TODO' | 'IN_PROGRESS' | 'DONE'
  ): Promise<ProjectTask> => {
    const { data } = await apiClient.patch<ProjectTask>(`/api/team/projects/${id}/tasks/${taskId}/status`, { status });
    return data;
  },
};
