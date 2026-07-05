import { apiClient } from './client';
import type { ChatChannelPreview } from './chat';

export const ceoChatApi = {
  getChannels: async (): Promise<ChatChannelPreview[]> => {
    const { data } = await apiClient.get<ChatChannelPreview[]>('/api/ceo/chat/channels');
    return data;
  }
};
