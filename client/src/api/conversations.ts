import { apiClient } from './client';

export interface Conversation {
  id: string;
  type: string; // "dm" | "department" | "group"
  name: string | null;
  departmentId: string | null;
  participants: string[];
  createdById?: string | null;
  admins?: string[];
  lastMessage: { content: string; senderId: string; createdAt: string } | null;
  unreadCount: Record<string, number>;
  readReceipts?: Record<string, string> | null;
  mutedBy: string[];
  deletedBy: string[];
  clearedBy: string[];
  createdAt: string;
  updatedAt: string;
  otherUsers: { id: string; name: string; avatarUrl: string | null; role: string; lastSeenAt?: string | null }[];
  department: { id: string; name: string; color: string } | null;
}

export interface MessageData {
  id: string;
  conversationId: string;
  senderId: string;
  content: string | null;
  attachments: { url: string; type: string; name: string }[] | null;
  replyTo: { id: string; senderId: string; content: string } | null;
  deleted: boolean;
  deletedFor: string[];
  createdAt: string;
  editedAt?: string | null;
  mentions?: string[];
  reactions?: Record<string, string[]> | null;
  pinned?: boolean;
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  sender: { id: string; name: string; avatarUrl: string | null } | null;
}

export const conversationsApi = {
  // Returns raw array — access via .data on Axios response
  getList: () =>
    apiClient.get<Conversation[]>('/api/conversations'),

  getUnreadTotal: () =>
    apiClient.get<{ total: number }>('/api/conversations/unread/total'),

  createOrGet: (participantId: string) =>
    apiClient.post<Conversation>('/api/conversations', { participantId }),

  createOrGetDepartment: (departmentId: string) =>
    apiClient.post<Conversation>('/api/conversations/department', { departmentId }),

  createGroup: (name: string, participantIds: string[]) =>
    apiClient.post<Conversation>('/api/conversations/groups', { name, participantIds }),

  deleteGroup: (id: string) =>
    apiClient.delete<{ ok: boolean }>(`/api/conversations/${id}`),

  renameGroup: (id: string, name: string) =>
    apiClient.patch<Conversation>(`/api/conversations/${id}`, { name }),

  addGroupMembers: (id: string, userIds: string[]) =>
    apiClient.post<Conversation>(`/api/conversations/${id}/members`, { userIds }),

  removeGroupMember: (id: string, userId: string) =>
    apiClient.delete<Conversation>(`/api/conversations/${id}/members/${userId}`),

  leaveGroup: (id: string) =>
    apiClient.post<{ ok: boolean }>(`/api/conversations/${id}/leave`),

  promoteGroupAdmin: (id: string, userId: string) =>
    apiClient.post<Conversation>(`/api/conversations/${id}/admins`, { userId }),

  demoteGroupAdmin: (id: string, userId: string) =>
    apiClient.delete<Conversation>(`/api/conversations/${id}/admins/${userId}`),

  getById: (id: string) =>
    apiClient.get<Conversation>(`/api/conversations/${id}`),

  getMessages: (id: string, cursor?: string) =>
    apiClient.get<{ messages: MessageData[]; nextCursor: string | null }>(
      `/api/conversations/${id}/messages${cursor ? `?cursor=${cursor}` : ''}`
    ),

  sendMessage: (
    id: string,
    content?: string,
    replyTo?: { id: string; senderId: string; content: string } | null,
    attachments?: { url: string; type: string; name: string }[]
  ) =>
    apiClient.post<MessageData>(`/api/conversations/${id}/messages`, {
      content,
      replyTo,
      attachments,
    }),

  editMessage: (id: string, messageId: string, content: string) =>
    apiClient.patch<MessageData>(`/api/conversations/${id}/messages/${messageId}`, { content }),

  reactToMessage: (id: string, messageId: string, emoji: string) =>
    apiClient.post<{ id: string; reactions: Record<string, string[]> | null }>(
      `/api/conversations/${id}/messages/${messageId}/react`,
      { emoji }
    ),

  // Delete for everyone (sender/CEO only).
  deleteMessage: (id: string, messageId: string) =>
    apiClient.delete<{ success: boolean }>(`/api/conversations/${id}/messages/${messageId}`),

  // Hide a single message for the current user only.
  deleteMessageForMe: (id: string, messageId: string) =>
    apiClient.post<{ success: boolean }>(`/api/conversations/${id}/messages/${messageId}/delete-for-me`),

  markRead: (id: string) =>
    apiClient.patch<{ success: boolean }>(`/api/conversations/${id}/read`),

  clearConversation: (id: string) =>
    apiClient.delete<{ success: boolean }>(`/api/conversations/${id}/clear`),

  clearForMe: (id: string) =>
    apiClient.post<{ success: boolean }>(`/api/conversations/${id}/clear-for-me`),

  deleteForMe: (id: string) =>
    apiClient.post<{ success: boolean }>(`/api/conversations/${id}/delete-for-me`),

  searchMessages: (id: string, q: string) =>
    apiClient.get<{ messages: MessageData[] }>(`/api/conversations/${id}/messages/search?q=${encodeURIComponent(q)}`),

  getPinnedMessages: (id: string) =>
    apiClient.get<{ messages: MessageData[] }>(`/api/conversations/${id}/pinned`),

  togglePinMessage: (id: string, messageId: string) =>
    apiClient.post<MessageData>(`/api/conversations/${id}/messages/${messageId}/pin`),
};
