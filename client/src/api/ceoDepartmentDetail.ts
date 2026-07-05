import { apiClient } from './client';

export interface CeoDepartmentMember {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: 'LEADER' | 'TEAM';
  isActive: boolean;
}

export interface CeoDepartmentDetailResponse {
  id: string;
  name: string;
  color: string;
  leadName: string;
  members: CeoDepartmentMember[];
}

export const ceoDepartmentDetailApi = {
  getDepartmentDetail: async (id: string): Promise<CeoDepartmentDetailResponse> => {
    const { data } = await apiClient.get<CeoDepartmentDetailResponse>(`/api/ceo/departments/${id}`);
    return data;
  },
  
  updateDepartment: async (id: string, name: string): Promise<void> => {
    await apiClient.patch(`/api/ceo/departments/${id}`, { name });
  },

  assignLead: async (id: string, userId: string): Promise<void> => {
    await apiClient.post(`/api/ceo/departments/${id}/assign-lead`, { userId });
  }
};
