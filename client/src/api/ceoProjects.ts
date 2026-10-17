import { apiClient } from './client';

export interface ProjectLeader {
  id: string;
  name: string;
  avatarUrl: string | null;
  role?: string;
  department: { name: string; color: string; } | null;
}

export interface ProjectMemberUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  department: { name: string; color: string; } | null;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  user: ProjectMemberUser;
}

export interface ProjectPhase {
  id: string;
  projectId: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'CANCELLED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  assigneeId: string;
  phaseId?: string | null;
  dueDate: string | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  cancelledById?: string | null;
  createdAt: string;
  updatedAt: string;
  assignee: ProjectMemberUser;
}

export interface Project {
  id: string;
  title: string;
  description: string | null;
  deadline: string | null;
  status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED';
  progress: number;
  leaderId: string;
  chatChannelId: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  leader: ProjectLeader;
  members: ProjectMember[];
  phases?: ProjectPhase[];
  tasks: ProjectTask[];
  /**
   * Per-member share of delivered work. Only sent to the project leader — it's
   * performance data about other people, and the API already hides other
   * members' tasks from non-leaders.
   */
  contribution?: ProjectContribution | null;
}

export interface ProjectContributor {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  assigned: number;
  completed: number;
  /** Still to do — excludes DONE and cancelled. Drives the workload read. */
  open: number;
  /** null — not 0 — when the project has delivered nothing yet. */
  contributionPct: number | null;
}

export interface ProjectContribution {
  contributors: ProjectContributor[];
  totalCompleted: number;
  totalOpen: number;
  unattributedCompleted: number;
}

export interface ProjectUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  department: {
    id: string;
    name: string;
    color: string;
  } | null;
}

export interface CreateProjectPayload {
  title: string;
  description?: string;
  deadline?: string | null;
  leaderId: string;
  memberIds: string[];
  phases?: { title: string; startDate?: string | null; endDate?: string | null }[];
}

export const ceoProjectsApi = {
  getProjects: async (status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED'): Promise<Project[]> => {
    const { data } = await apiClient.get<Project[]>(`/api/ceo/projects?status=${status}`);
    return data;
  },

  getAllUsers: async (): Promise<ProjectUser[]> => {
    const { data } = await apiClient.get<ProjectUser[]>('/api/ceo/users/all');
    return data;
  },

  createProject: async (payload: CreateProjectPayload): Promise<Project> => {
    const { data } = await apiClient.post<Project>('/api/ceo/projects', payload);
    return data;
  },

  getProjectDetail: async (id: string): Promise<Project> => {
    const { data } = await apiClient.get<Project>(`/api/ceo/projects/${id}`);
    return data;
  },

  updateProject: async (
    id: string,
    payload: { title?: string; description?: string | null; deadline?: string | null }
  ): Promise<Project> => {
    const { data } = await apiClient.patch<Project>(`/api/ceo/projects/${id}`, payload);
    return data;
  },

  updateProjectStatus: async (id: string, status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED'): Promise<Project> => {
    const { data } = await apiClient.patch<Project>(`/api/ceo/projects/${id}/status`, { status });
    return data;
  },

  addMember: async (id: string, userId: string): Promise<Project> => {
    const { data } = await apiClient.post<Project>(`/api/ceo/projects/${id}/members`, { userId });
    return data;
  },

  removeMember: async (id: string, userId: string): Promise<Project> => {
    const { data } = await apiClient.delete<Project>(`/api/ceo/projects/${id}/members/${userId}`);
    return data;
  },

  changeLeader: async (id: string, leaderId: string): Promise<Project> => {
    const { data } = await apiClient.patch<Project>(`/api/ceo/projects/${id}/leader`, { leaderId });
    return data;
  },

  createTask: async (
    id: string,
    payload: { title: string; description?: string; priority: 'LOW' | 'MEDIUM' | 'HIGH'; dueDate?: string | null; assigneeId: string; phaseId?: string | null }
  ): Promise<ProjectTask> => {
    const { data } = await apiClient.post<ProjectTask>(`/api/ceo/projects/${id}/tasks`, payload);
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
    const { data } = await apiClient.patch<ProjectTask>(`/api/ceo/projects/${id}/tasks/${taskId}`, payload);
    return data;
  },

  cancelTask: async (taskId: string, reason: string): Promise<ProjectTask> => {
    const { data } = await apiClient.patch<ProjectTask>(`/api/project-tasks/${taskId}/cancel`, { reason });
    return data;
  },

  deleteTask: async (taskId: string): Promise<void> => {
    await apiClient.delete(`/api/project-tasks/${taskId}`);
  },

  deleteProject: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/ceo/projects/${id}`);
  },
};
