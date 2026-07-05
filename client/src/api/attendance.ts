import { apiClient } from './client';

export interface DayRecord {
  date: string;
  present: boolean;
  status: string | null;
}

export interface TodayAttendance {
  id: string;
  checkIn: string | null;
  checkOut: string | null;
  status: string;
  note: string | null;
}

export interface AttendanceStreak {
  streak: number;
  lastSevenDays: DayRecord[];
  today: TodayAttendance | null;
}

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'HALF_DAY';

export interface AttendanceRecord {
  id: string;
  date: string;          // ISO string (midnight UTC)
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  note: string | null;
}

export const attendanceApi = {
  // GET /api/attendance/me/streak  (used by Team Dashboard)
  getMyStreak: async (): Promise<AttendanceStreak> => {
    const { data } = await apiClient.get<AttendanceStreak>('/api/attendance/me/streak');
    return data;
  },

  // POST /api/attendance/checkin  (used by Team Dashboard)
  checkIn: async (): Promise<TodayAttendance> => {
    const { data } = await apiClient.post<TodayAttendance>('/api/attendance/checkin');
    return data;
  },

  // POST /api/attendance/checkout  (used by Team Dashboard)
  checkOut: async (summaryNote: string): Promise<TodayAttendance> => {
    const { data } = await apiClient.post<TodayAttendance>('/api/attendance/checkout', {
      summaryNote,
    });
    return data;
  },

  // GET /api/attendance/me/history?month=YYYY-MM  (used by Attendance History page)
  getMyHistory: async (month: string): Promise<AttendanceRecord[]> => {
    const { data } = await apiClient.get<AttendanceRecord[]>('/api/attendance/me/history', {
      params: { month },
    });
    return data;
  },
};
