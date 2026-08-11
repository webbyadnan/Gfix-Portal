import { apiClient } from './client';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'INVITED';
  points: number;
  /** Tasks currently IN_PROGRESS for this member. */
  activeTasks: number;
  lastAttendance: string | null;
  isPending: boolean;
  /** Absent on pending-invite rows. */
  role?: 'TEAM' | 'LEADER';
  /** Task-only leader powers, appointed by this Leader or the CEO. */
  isCoLeader?: boolean;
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

  updateMember: async (userId: string, name: string): Promise<TeamMember> => {
    const { data } = await apiClient.patch<TeamMember>(`/api/leader/team/${userId}`, { name });
    return data;
  },

  removeMember: async (userId: string, isInvite?: boolean): Promise<{ message: string }> => {
    const { data } = await apiClient.delete<{ message: string }>(`/api/leader/team/${userId}${isInvite ? '?type=invite' : ''}`);
    return data;
  },
};
