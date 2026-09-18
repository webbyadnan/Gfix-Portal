import { apiClient } from './client';

export interface MyDepartmentInfo {
  departmentId: string | null;
  departmentName: string | null;
  departmentColor: string | null;
  memberCount: number;
}

export interface DepartmentItem {
  id: string;
  name: string;
  color: string;
  _count?: { users: number };
}

export interface DepartmentMember {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
}

export const departmentsApi = {
  getMyDepartment: async (): Promise<MyDepartmentInfo> => {
    const { data } = await apiClient.get<MyDepartmentInfo>('/api/departments/my');
    return data;
  },
  getAll: async (): Promise<DepartmentItem[]> => {
    const { data } = await apiClient.get<DepartmentItem[]>('/api/departments');
    return data;
  },
  getMembers: async (departmentId: string): Promise<DepartmentMember[]> => {
    const { data } = await apiClient.get<DepartmentMember[]>(`/api/departments/${departmentId}/members`);
    return data;
  },
};
