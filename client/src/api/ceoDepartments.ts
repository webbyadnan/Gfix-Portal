import { apiClient } from './client';

export interface CeoDepartmentHead {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface CeoDepartmentMemberAvatar {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface CeoDepartmentListItem {
  id: string;
  name: string;
  color: string;
  lead: CeoDepartmentHead | null;
  /** Legacy display fallback ("Unassigned" when no lead). */
  leadName: string;
  memberCount: number;
  /** Up to 4 active TEAM/LEADER members for the avatar stack. */
  memberAvatars: CeoDepartmentMemberAvatar[];
  activeProjectCount: number;
  openTaskCount: number;
}

export const ceoDepartmentsApi = {
  getDepartments: async (): Promise<CeoDepartmentListItem[]> => {
    const { data } = await apiClient.get<CeoDepartmentListItem[]>('/api/ceo/departments');
    return data;
  },

  createDepartment: async (name: string, color?: string): Promise<void> => {
    await apiClient.post('/api/ceo/departments', { name, color });
  },

  updateDepartment: async (id: string, payload: { name?: string; color?: string }): Promise<void> => {
    await apiClient.patch(`/api/ceo/departments/${id}`, payload);
  },

  deleteDepartment: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/ceo/departments/${id}`);
  },
};
