import { apiClient } from './client';

export interface CeoAttendanceRecord {
  id: string;
  date: string;
  status: 'PRESENT' | 'LATE' | 'ABSENT';
  checkIn: string | null;
  checkOut: string | null;
  note: string | null;
  user: {
    id: string;
    name: string;
    avatarUrl: string | null;
    department: {
      name: string;
      color: string;
    } | null;
  };
}

export const ceoAttendanceApi = {
  getAttendance: async (params: { month?: string; departmentId?: string }): Promise<CeoAttendanceRecord[]> => {
    const query = new URLSearchParams();
    if (params.month) query.append('month', params.month);
    if (params.departmentId && params.departmentId !== 'all') query.append('departmentId', params.departmentId);
    
    const { data } = await apiClient.get<CeoAttendanceRecord[]>(`/api/ceo/attendance?${query.toString()}`);
    return data;
  }
};
