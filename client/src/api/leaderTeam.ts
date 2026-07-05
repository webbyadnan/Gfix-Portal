import { apiClient } from './client';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'INVITED';
  points: number;
  lastAttendance: string | null;
  isPending: boolean;
}

export const leaderTeamApi = {
  getMembers: async (): Promise<TeamMember[]> => {
    const { data } = await apiClient.get<TeamMember[]>('/api/leader/team/members');
    return data;
  },

  inviteMember: async (name: string, email: string): Promise<{ message: string }> => {
    const { data } = await apiClient.post<{ message: string }>('/api/leader/team/invite', { name, email });
    return data;
  },
};
