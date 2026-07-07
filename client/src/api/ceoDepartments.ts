import { apiClient } from './client';

export interface CeoDepartmentListItem {
  id: string;
  name: string;
  color: string;
  leadName: string;
  memberCount: number;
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
  }
};
