import { apiClient } from './client';

export type FeatureFlags = Record<string, boolean>;

export interface FlagMeta {
  key: string;
  label: string;
  description: string;
  default: boolean;
  value: boolean;
}

export const flagsApi = {
  // Public read — client uses to guard UI.
  getAll: async (): Promise<FeatureFlags> => {
    const { data } = await apiClient.get<FeatureFlags>('/api/flags');
    return data;
  },
  // Admin — CEO/MD only.
  getAdmin: async (): Promise<{ items: FlagMeta[] }> => {
    const { data } = await apiClient.get<{ items: FlagMeta[] }>('/api/flags/admin');
    return data;
  },
  set: async (key: string, value: boolean): Promise<{ key: string; value: boolean }> => {
    const { data } = await apiClient.patch<{ key: string; value: boolean }>('/api/flags/admin', { key, value });
    return data;
  },
};
