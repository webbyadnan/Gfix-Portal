import { apiClient } from './client';

export interface UserListItem {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: 'CEO' | 'MD' | 'LEADER' | 'TEAM';
  /**
   * Co-Leader is a flag stacked on the TEAM role rather than its own enum
   * value. When true and `role === 'TEAM'`, this member should be presented
   * and edited as "Co-Leader".
   */
  isCoLeader?: boolean;
  departmentId?: string | null;
  departmentName: string | null;
  departmentColor: string | null;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
}

export interface CeoInvitePayload {
  name: string;
  email: string;
  role: 'LEADER' | 'TEAM';
  departmentId: string;
}

export const ceoPeopleApi = {
  getPeople: async (departmentId?: string): Promise<UserListItem[]> => {
    const params = departmentId && departmentId !== 'all' ? { departmentId } : {};
    const { data } = await apiClient.get<UserListItem[]>('/api/ceo/people', { params });
    return data;
  },
  
  inviteUser: async (payload: CeoInvitePayload): Promise<void> => {
    await apiClient.post('/api/ceo/people/invite', payload);
  },

  updateUserStatus: async (userId: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void> => {
    await apiClient.patch(`/api/ceo/people/${userId}/status`, { status });
  },

  updateUser: async (userId: string, payload: {
    name?: string;
    email?: string;
    avatarUrl?: string | null;
    password?: string;
    role?: 'CEO' | 'MD' | 'LEADER' | 'TEAM' | 'CO-LEADER';
    departmentId?: string | null;
    status?: 'ACTIVE' | 'SUSPENDED';
  }): Promise<void> => {
    await apiClient.patch(`/api/ceo/people/${userId}`, payload);
  },

  deleteUser: async (userId: string): Promise<void> => {
    await apiClient.delete(`/api/ceo/people/${userId}`);
  }
};
