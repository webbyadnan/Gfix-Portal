import { apiClient } from './client';

export interface AnnouncementAuthor {
  name: string;
  avatarUrl: string | null;
}

export interface Announcement {
  id:           string;
  title:        string;
  body:         string;
  isPinned:     boolean;
  departmentId: string | null;
  authorId:     string;
  readBy:       string[];
  clearedBy:    string[];
  createdAt:    string;
  updatedAt:    string;
  author:       AnnouncementAuthor;
}

export interface AnnouncementsResponse {
  data: Announcement[];
  meta: {
    page:       number;
    pageSize:   number;
    total:      number;
    totalPages: number;
  };
}

export const announcementsApi = {
  getMyList: async (page: number = 1, pageSize: number = 20): Promise<AnnouncementsResponse> => {
    const { data } = await apiClient.get<AnnouncementsResponse>('/api/announcements/me', {
      params: { page, pageSize },
    });
    return data;
  },

  getById: async (id: string): Promise<Announcement> => {
    const { data } = await apiClient.get<Announcement>(`/api/announcements/${id}`);
    return data;
  },

  create: async (payload: { title: string; body: string; pinned?: boolean; audience?: 'ORG' | 'DEPARTMENT'; departmentId?: string }): Promise<Announcement> => {
    const { data } = await apiClient.post<Announcement>('/api/announcements', payload);
    return data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/announcements/${id}`);
  },

  markAsRead: async (id: string): Promise<void> => {
    await apiClient.post(`/api/announcements/${id}/read`);
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.post('/api/announcements/read-all');
  },

  clearAll: async (): Promise<void> => {
    await apiClient.delete('/api/announcements');
  },

  togglePin: async (id: string): Promise<Announcement> => {
    const { data } = await apiClient.patch<Announcement>(`/api/announcements/${id}/pin`);
    return data;
  },
};
