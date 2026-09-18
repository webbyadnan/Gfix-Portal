import { apiClient } from "./client";

export interface TaskDep {
  id: string;
  title: string;
  status: string;
  priority?: number | string;
  assignee?: { id: string; name: string; avatarUrl: string | null } | null;
}

export interface SubTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: number;
  dueDate: string | null;
  parentTaskId: string | null;
  createdAt: string;
  updatedAt: string;
  assignee?: { id: string; name: string; avatarUrl: string | null } | null;
  createdBy?: { id: string; name: string } | null;
}

export const taskDepsApi = {
  // Regular tasks
  getSubtasks: (taskId: string) =>
    apiClient.get<SubTask[]>(`/api/tasks/${taskId}/subtasks`),

  createSubtask: (taskId: string, data: { title: string; description?: string; assigneeId?: string; dueDate?: string; priority?: number }) =>
    apiClient.post<SubTask>(`/api/tasks/${taskId}/subtasks`, data),

  getDependencies: (taskId: string) =>
    apiClient.get<TaskDep[]>(`/api/tasks/${taskId}/dependencies`),

  addDependency: (taskId: string, blockerTaskId: string) =>
    apiClient.post<{ id: string; blockedBy: string[] }>(`/api/tasks/${taskId}/dependencies`, { blockerTaskId }),

  removeDependency: (taskId: string, blockerId: string) =>
    apiClient.delete<{ id: string; blockedBy: string[] }>(`/api/tasks/${taskId}/dependencies/${blockerId}`),

  // Project tasks
  getProjectSubtasks: (taskId: string) =>
    apiClient.get<SubTask[]>(`/api/project-tasks/${taskId}/subtasks`),

  createProjectSubtask: (taskId: string, data: { title: string; description?: string; assigneeId?: string; dueDate?: string; priority?: string }) =>
    apiClient.post<SubTask>(`/api/project-tasks/${taskId}/subtasks`, data),

  getProjectDependencies: (taskId: string) =>
    apiClient.get<TaskDep[]>(`/api/project-tasks/${taskId}/dependencies`),

  addProjectDependency: (taskId: string, blockerTaskId: string) =>
    apiClient.post<{ id: string; blockedBy: string[] }>(`/api/project-tasks/${taskId}/dependencies`, { blockerTaskId }),

  removeProjectDependency: (taskId: string, blockerId: string) =>
    apiClient.delete<{ id: string; blockedBy: string[] }>(`/api/project-tasks/${taskId}/dependencies/${blockerId}`),
};
