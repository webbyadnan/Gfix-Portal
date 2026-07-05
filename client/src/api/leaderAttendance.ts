import { apiClient } from './client';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY';

export interface LeaderAttendanceRecord {
  id: string;
  userId: string;
  date: string; // ISO date string
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  note: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
}

export const leaderAttendanceApi = {
  getAttendance: async (month: string): Promise<LeaderAttendanceRecord[]> => {
    // month should be YYYY-MM
    const { data } = await apiClient.get<LeaderAttendanceRecord[]>('/api/leader/attendance', {
      params: { month },
    });
    return data;
  },
};
