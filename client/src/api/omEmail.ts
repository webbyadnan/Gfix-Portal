import { apiClient } from './client';

export interface OmEmailUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: string;
  department?: {
    name: string;
    color: string;
  } | null;
}

export interface OmSentEmail {
  id: string;
  sentById: string;
  recipients: string[];
  subject: string;
  body: string;
  sentAt: string;
  sentBy?: {
    name: string;
    email: string;
    avatarUrl: string | null;
  };
}

export interface OmSentEmailsResponse {
  emails: OmSentEmail[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export const omEmailApi = {
  getUsers: async (): Promise<OmEmailUser[]> => {
    const { data } = await apiClient.get<OmEmailUser[]>('/api/om/users');
    return data;
  },

  sendEmail: async (payload: { recipients: string[]; subject: string; body: string }) => {
    const { data } = await apiClient.post<{ sent: boolean; messageId?: string; emailId?: string }>('/api/om/email/send', payload);
    return data;
  },

  getSentEmails: async (page = 1, pageSize = 10): Promise<OmSentEmailsResponse> => {
    const { data } = await apiClient.get<OmSentEmailsResponse>('/api/om/email/sent', {
      params: { page, pageSize }
    });
    return data;
  }
};
