import { apiClient } from './client';

export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type LeaveType = 'SICK' | 'VACATION' | 'PERSONAL' | 'OTHER';

export interface LeaveRequest {
  id: string;
  userId: string;
  startDate: string; // ISO 8601
  endDate: string;
  type: LeaveType;
  status: LeaveStatus;
  reason: string;
  reviewerId: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
}

export interface CreateLeavePayload {
  startDate: string;
  endDate: string;
  type: LeaveType;
  reason: string;
}

export interface UpdateLeaveStatusPayload {
  status: LeaveStatus;
  reviewNote?: string;
}

export const leaveApi = {
  getMyLeaves: async (): Promise<LeaveRequest[]> => {
    const { data } = await apiClient.get<LeaveRequest[]>('/api/leave/my');
    return data;
  },

  getDepartmentLeaves: async (): Promise<LeaveRequest[]> => {
    const { data } = await apiClient.get<LeaveRequest[]>('/api/leave/department');
    return data;
  },
  
  getOrgLeaves: async (): Promise<LeaveRequest[]> => {
    const { data } = await apiClient.get<LeaveRequest[]>('/api/leave/org');
    return data;
  },

  createLeave: async (payload: CreateLeavePayload): Promise<LeaveRequest> => {
    const { data } = await apiClient.post<LeaveRequest>('/api/leave', payload);
    return data;
  },

  updateStatus: async (id: string, payload: UpdateLeaveStatusPayload): Promise<LeaveRequest> => {
    const { data } = await apiClient.patch<LeaveRequest>(`/api/leave/${id}/status`, payload);
    return data;
  },
};
