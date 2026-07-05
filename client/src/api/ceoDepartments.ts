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
  
  createDepartment: async (name: string): Promise<void> => {
    await apiClient.post('/api/ceo/departments', { name });
  }
};
