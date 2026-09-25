import { apiClient } from './client';

export interface SlackEventToggles {
  tasks: boolean;
  projects: boolean;
  announcements: boolean;
  leaves: boolean;
  support: boolean;
  serviceRequests: boolean;
}

export interface SlackSettingsResponse {
  enabled: boolean;
  webhookUrl: string;
  maskedWebhookUrl: string;
  hasWebhook: boolean;
  botToken: string;
  hasBotToken: boolean;
  defaultChannel: string;
  events: SlackEventToggles;
}

export interface UpdateSlackSettingsPayload {
  enabled?: boolean;
  webhookUrl?: string;
  botToken?: string;
  defaultChannel?: string;
  events?: Partial<SlackEventToggles>;
}

export interface TestSlackPayload {
  webhookUrl?: string;
  botToken?: string;
  channel?: string;
}

export const slackApi = {
  getSettings: async (): Promise<SlackSettingsResponse> => {
    const { data } = await apiClient.get<SlackSettingsResponse>('/api/ceo/settings/slack');
    return data;
  },

  updateSettings: async (payload: UpdateSlackSettingsPayload): Promise<{ success: boolean; message: string }> => {
    const { data } = await apiClient.post<{ success: boolean; message: string }>('/api/ceo/settings/slack', payload);
    return data;
  },

  testConnection: async (payload: TestSlackPayload): Promise<{ success: boolean; message: string }> => {
    const { data } = await apiClient.post<{ success: boolean; message: string }>('/api/ceo/settings/slack/test', payload);
    return data;
  },
};
