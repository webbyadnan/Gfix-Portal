import { apiClient } from './client';

// ─── Types ──────────────────────────────────────────────────────────────────────

export interface CertUser {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  regId: string | null;
  batchStart: string | null;
  batchEnd: string | null;
  leaderId: string | null;
  leader: { id: string; name: string; role: string; avatarUrl: string | null } | null;
  department: { id: string; name: string } | null;
  createdAt: string;
}

export interface CertUsersResponse {
  withRegId: CertUser[];
  withoutRegId: CertUser[];
}

export interface LeaderOption {
  id: string;
  name: string;
  role: string;
  avatarUrl: string | null;
  isOM: boolean;
}

export interface CertReview {
  id: string;
  userId: string;
  reviewerId: string;
  reviewText: string;
  rating: number;
  createdAt: string;
  reviewer: {
    name: string;
    role: string;
    avatarUrl: string | null;
  };
}

// ─── API ────────────────────────────────────────────────────────────────────────

export const certificatesApi = {
  /** List all users with their cert data (split by has/doesn't have regId) */
  getCertUsers: async (): Promise<CertUsersResponse> => {
    const { data } = await apiClient.get<CertUsersResponse>('/api/admin/cert-users');
    return data;
  },

  /** List potential leaders for the dropdown */
  getLeaders: async (): Promise<LeaderOption[]> => {
    const { data } = await apiClient.get<LeaderOption[]>('/api/admin/leaders');
    return data;
  },

  /** Assign a reg_id to a user */
  assignRegId: async (userId: string): Promise<{ success: boolean; regId: string }> => {
    const { data } = await apiClient.post('/api/admin/assign-reg-id', { userId });
    return data;
  },

  /** Update batch dates, leader, and/or regId for a user */
  updateBatch: async (payload: {
    userId: string;
    regId?: string | null;
    batchStart?: string | null;
    batchEnd?: string | null;
    leaderId?: string | null;
  }): Promise<{ success: boolean }> => {
    const { data } = await apiClient.patch('/api/admin/update-batch', payload);
    return data;
  },

  /** Add a certificate review */
  addReview: async (payload: {
    userId: string;
    reviewText: string;
    rating: number;
  }): Promise<{ success: boolean; review: CertReview }> => {
    const { data } = await apiClient.post('/api/admin/certificate-review', payload);
    return data;
  },

  /** Get all reviews for a user */
  getReviews: async (userId: string): Promise<CertReview[]> => {
    const { data } = await apiClient.get<CertReview[]>(`/api/admin/certificate-reviews/${userId}`);
    return data;
  },

  /** Delete a certificate review */
  deleteReview: async (reviewId: string): Promise<void> => {
    await apiClient.delete(`/api/admin/certificate-review/${reviewId}`);
  },
};
