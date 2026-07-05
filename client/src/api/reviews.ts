import { apiClient } from './client';

export interface Ratings {
  communication: number;
  qualityOfWork: number;
  ownership:     number;
  teamwork:      number;
  punctuality:   number;
}

export interface Review {
  id:         string;
  period:     string;
  score:      number | null;
  ratings:    Ratings | null;
  comments:   string | null;
  reviewer:   { name: string };
  createdAt:  string;
}

export interface ReviewsResponse {
  data: Review[];
  meta: {
    page:       number;
    pageSize:   number;
    total:      number;
    totalPages: number;
  };
}

export const reviewsApi = {
  getMyList: async (page: number = 1, pageSize: number = 20): Promise<ReviewsResponse> => {
    const { data } = await apiClient.get<ReviewsResponse>('/api/reviews/me', {
      params: { page, pageSize },
    });
    return data;
  },
};
