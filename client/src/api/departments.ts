import { apiClient } from './client';

export interface MyDepartmentInfo {
  departmentId: string | null;
  departmentName: string | null;
  departmentColor: string | null;
  memberCount: number;
}

export const departmentsApi = {
  getMyDepartment: async (): Promise<MyDepartmentInfo> => {
    const { data } = await apiClient.get<MyDepartmentInfo>('/api/departments/my');
    return data;
  },
};
