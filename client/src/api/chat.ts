import { apiClient } from './client';

export type ChannelType = 'DEPARTMENT' | 'DM' | 'ORG' | 'PROJECT';

export interface LastMessage {
  content: string;
  createdAt: string;
  authorName: string;
}

export interface ChatChannelPreview {
  id: string;
  type: ChannelType;
  displayName: string;
  displayAvatar: string | null;
  memberIds?: string[];
  lastMessage: LastMessage | null;
  updatedAt: string;
  unreadCount?: number;
}

export interface MessageableUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  department: { id: string; name: string; color: string } | null;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  body: string;
  fileUrl?: string;
  createdAt: string;
  isSending?: boolean;
  author: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  replyTo?: {
    id: string;
    body: string | null;
    author: { id: string; name: string };
  } | null;
  reactions?: {
    id: string;
    emoji: string;
    userId: string;
    user: { id: string; name: string };
  }[];
}

export interface ThreadResponse {
  channelName: string;
  messages: ChatMessage[];
  hasMore: boolean;
  members?: { userId: string; lastReadAt: string | null }[];
}

export const chatApi = {
  getMyChannels: async (): Promise<ChatChannelPreview[]> => {
    const { data } = await apiClient.get<ChatChannelPreview[]>('/api/chat/channels/me');
    return data;
  },

  getMessages: async (channelId: string, before?: string): Promise<ThreadResponse> => {
    const { data } = await apiClient.get<ThreadResponse>(`/api/chat/channels/${channelId}/messages`, {
      params: before ? { before } : {},
    });
    return data;
  },

  postMessage: async (channelId: string, content: string, fileUrl?: string, replyToId?: string): Promise<ChatMessage> => {
    const { data } = await apiClient.post<ChatMessage>(`/api/chat/channels/${channelId}/messages`, { content, fileUrl, replyToId });
    return data;
  },

  markChannelRead: async (channelId: string): Promise<void> => {
    await apiClient.patch(`/api/chat/channels/${channelId}/read`);
  },

  getUnreadTotal: async (): Promise<number> => {
    // Count unread from the Conversation system — that's what the active chat UI
    // reads and marks-as-read. The legacy /api/chat/unread-total counts the old
    // ChatMember/ChatMessage tables, which the UI never updates, so its count
    // could never be cleared by reading (stale phantom badge).
    const { data } = await apiClient.get<{ total: number }>('/api/conversations/unread/total');
    return data.total;
  },

  getMessageableUsers: async (): Promise<MessageableUser[]> => {
    const { data } = await apiClient.get<MessageableUser[]>('/api/chat/users');
    return data;
  },

  createOrGetDm: async (targetUserId: string): Promise<{ channelId: string }> => {
    const { data } = await apiClient.post<{ channelId: string }>('/api/chat/dm', { targetUserId });
    return data;
  },

  addReaction: async (messageId: string, emoji: string): Promise<void> => {
    await apiClient.post(`/api/chat/messages/${messageId}/reactions`, { emoji });
  },

  removeReaction: async (messageId: string, emoji: string): Promise<void> => {
    await apiClient.delete(`/api/chat/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`);
  },

  clearMessages: async (channelId: string): Promise<void> => {
    await apiClient.delete(`/api/chat/channels/${channelId}/messages`);
  },

  leaveChannel: async (channelId: string): Promise<void> => {
    await apiClient.delete(`/api/chat/channels/${channelId}/members`);
  },

  deleteMessage: async (messageId: string): Promise<void> => {
    await apiClient.delete(`/api/chat/messages/${messageId}`);
  },

  deleteMessageForMe: async (messageId: string): Promise<void> => {
    await apiClient.post(`/api/chat/messages/${messageId}/delete-for-me`);
  },
};
