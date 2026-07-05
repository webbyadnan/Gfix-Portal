import { apiClient } from './client';

export interface CeoReviewData {
  id: string;
  period: string;
  overallScore: number;
  createdAt: string;
  reviewee: {
    id: string;
    name: string;
    avatarUrl: string | null;
    department: {
      name: string;
      color: string;
    } | null;
  };
  reviewer: {
    name: string;
  };
}

export interface CeoReviewsResponse {
  data: CeoReviewData[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export const ceoReviewsApi = {
  getReviews: async (params: { departmentId?: string; page?: number; pageSize?: number }): Promise<CeoReviewsResponse> => {
    const query = new URLSearchParams();
    if (params.departmentId && params.departmentId !== 'all') query.append('departmentId', params.departmentId);
    if (params.page) query.append('page', params.page.toString());
    if (params.pageSize) query.append('pageSize', params.pageSize.toString());
    
    const { data } = await apiClient.get<CeoReviewsResponse>(`/api/ceo/reviews?${query.toString()}`);
    return data;
  },

  getReviewById: async (id: string): Promise<CeoReviewData & { ratings: any; comments: string | null }> => {
    const { data } = await apiClient.get<CeoReviewData & { ratings: any; comments: string | null }>(`/api/ceo/reviews/${id}`);
    return data;
  }
};
