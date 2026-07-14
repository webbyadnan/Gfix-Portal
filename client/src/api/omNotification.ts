import { apiClient } from './client';

export interface OmNotificationUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: string;
}

export interface OmSentNotification {
  id: string;
  sentById: string;
  sentToId: string;
  title: string;
  body: string;
  sentAt: string;
  sentTo?: {
    name: string;
    email: string;
    avatarUrl: string | null;
    role: string;
  };
}

export interface OmSentNotificationsResponse {
  notifications: OmSentNotification[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export const omNotificationApi = {
  getUsers: async (): Promise<OmNotificationUser[]> => {
    const { data } = await apiClient.get<OmNotificationUser[]>('/api/om/users');
    return data;
  },

  getDepartments: async (): Promise<any[]> => {
    const { data } = await apiClient.get<any[]>('/api/om/departments');
    return data;
  },

  sendNotification: async (payload: {
    recipientType: 'ALL' | 'DEPARTMENT' | 'USER';
    targetId?: string;
    targetIds?: string[];
    title: string;
    body: string;
  }) => {
    const { data } = await apiClient.post<{ sent: boolean; count: number }>('/api/om/notifications/send', payload);
    return data;
  },

  getSentNotifications: async (page = 1, pageSize = 10): Promise<OmSentNotificationsResponse> => {
    const { data } = await apiClient.get<OmSentNotificationsResponse>('/api/om/notifications/sent', {
      params: { page, pageSize }
    });
    return data;
  }
};
