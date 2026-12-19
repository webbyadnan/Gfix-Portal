import { apiClient } from './client';

// Mirrors the NotificationType enum in server/prisma/schema.prisma.
export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'ANNOUNCEMENT'
  | 'REVIEW'
  | 'CHAT_MESSAGE'
  | 'CHAT_MENTION'
  | 'MEETING_SCHEDULED'
  | 'ACCOUNT_SUSPENDED'
  | 'SUPPORT_TICKET'
  | 'SUPPORT_MESSAGE'
  | 'PROJECT_FILE';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  data: AppNotification[];
  unreadCount: number;
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export const notificationsApi = {
  getAll: async (page = 1): Promise<NotificationsResponse> => {
    const { data } = await apiClient.get<NotificationsResponse>('/api/notifications', {
      params: { page, pageSize: 20 },
    });
    return data;
  },

  getUnreadCount: async (): Promise<number> => {
    const { data } = await apiClient.get<{ count: number }>('/api/notifications/unread-count');
    return data.count;
  },

  markAsRead: async (id: string): Promise<AppNotification> => {
    const { data } = await apiClient.patch<AppNotification>(`/api/notifications/${id}/read`);
    return data;
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.post('/api/notifications/read-all');
  },

  // Clears notifications for one entity — called when its page is opened.
  markEntityRead: async (entityId: string): Promise<void> => {
    await apiClient.post('/api/notifications/read-entity', { entityId });
  },

  clearAll: async (): Promise<void> => {
    await apiClient.delete('/api/notifications');
  },
};
