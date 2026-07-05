import { apiClient } from './client';
import type { AuthUser, LoginResponse } from '../types';

export const authApi = {
  login: async (email: string, password: string): Promise<LoginResponse> => {
    const { data } = await apiClient.post<LoginResponse>('/api/auth/login', { email, password });
    return data;
  },

  acceptInvite: async (token: string, name: string, password: string): Promise<LoginResponse> => {
    const { data } = await apiClient.post<LoginResponse>('/api/auth/accept-invite', {
      token,
      name,
      password,
    });
    return data;
  },

  me: async (): Promise<AuthUser> => {
    const { data } = await apiClient.get<AuthUser>('/api/auth/me');
    return data;
  },
};
