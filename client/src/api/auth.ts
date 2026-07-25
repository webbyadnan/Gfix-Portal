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

  forgotPassword: async (email: string): Promise<{ message: string }> => {
    const { data } = await apiClient.post<{ message: string }>('/api/auth/forgot-password', { email });
    return data;
  },

  resetPassword: async (token: string, password: string): Promise<{ message: string }> => {
    const { data } = await apiClient.post<{ message: string }>('/api/auth/reset-password', { token, password });
    return data;
  },

  verifyResetToken: async (token: string): Promise<{ message: string }> => {
    const { data } = await apiClient.post<{ message: string }>('/api/auth/verify-reset-token', { token });
    return data;
  },
};
