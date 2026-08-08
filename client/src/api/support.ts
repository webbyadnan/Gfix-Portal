import { apiClient } from './client';

export type SupportCategory =
  | 'PORTAL_ISSUE'
  | 'TASK'
  | 'ATTENDANCE'
  | 'PERFORMANCE'
  | 'GENERAL'
  | 'OTHER';

export type SupportTicketStatus = 'WAITING' | 'IN_PROGRESS' | 'CLOSED' | 'CANCELLED';

/** Labels for the form dropdown and every badge — one source so they can't drift. */
export const SUPPORT_CATEGORIES: { value: SupportCategory; label: string }[] = [
  { value: 'PORTAL_ISSUE', label: 'Portal Issue' },
  { value: 'TASK',         label: 'Task / Assignment' },
  { value: 'ATTENDANCE',   label: 'Attendance / Leave' },
  { value: 'PERFORMANCE',  label: 'Performance / Review' },
  { value: 'GENERAL',      label: 'General Query' },
  { value: 'OTHER',        label: 'Other' },
];

export function categoryLabel(c: SupportCategory): string {
  return SUPPORT_CATEGORIES.find((x) => x.value === c)?.label ?? 'Other';
}

export interface SupportUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  isOM: boolean;
  isSubOM: boolean;
}

export interface SupportAgent extends SupportUser {
  /** "Operations Manager" / "Sub Operations Manager" — shown under the name. */
  title: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  category: SupportCategory;
  description: string;
  status: SupportTicketStatus;
  aiChatContext: string | null;
  createdAt: string;
  acceptedAt: string | null;
  closedAt: string | null;
  closedById: string | null;
  user: SupportUser;
  assignedTo: SupportAgent | null;
  rating: { stars: number; note: string | null; createdAt: string } | null;
  queuePosition?: number | null;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderRole: 'user' | 'support';
  message: string;
  createdAt: string;
  sender?: SupportUser;
}

export interface SupportTicketDetail extends SupportTicket {
  messages: SupportMessage[];
}

export interface AgentRatingSummary {
  totalRatings: number;
  averageStars: number | null;
  ticketsHandled: number;
  breakdown: { stars: number; count: number }[];
  ratings: {
    id: string;
    stars: number;
    note: string | null;
    createdAt: string;
    user: SupportUser;
    ticket: { id: string; ticketNumber: string; subject: string; category: SupportCategory; closedAt: string | null };
  }[];
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const supportApi = {
  // ── AI ──────────────────────────────────────────────────
  askAi: async (messages: AiChatMessage[]): Promise<string> => {
    const { data } = await apiClient.post<{ answer: string }>('/api/support/ai/ask', { messages });
    return data.answer;
  },

  // ── User side ───────────────────────────────────────────
  createTicket: async (payload: {
    subject: string;
    category: SupportCategory;
    description: string;
    aiChatContext?: string;
  }): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>('/api/support/tickets', payload);
    return data;
  },

  myTickets: async (): Promise<SupportTicket[]> => {
    const { data } = await apiClient.get<SupportTicket[]>('/api/support/tickets/mine');
    return data;
  },

  /** The open ticket to restore the widget into, or null. */
  activeTicket: async (): Promise<SupportTicket | null> => {
    const { data } = await apiClient.get<SupportTicket | null>('/api/support/tickets/active');
    return data;
  },

  getTicket: async (id: string): Promise<SupportTicketDetail> => {
    const { data } = await apiClient.get<SupportTicketDetail>(`/api/support/tickets/${id}`);
    return data;
  },

  cancelTicket: async (id: string): Promise<void> => {
    await apiClient.post(`/api/support/tickets/${id}/cancel`);
  },

  // ── Shared ──────────────────────────────────────────────
  sendMessage: async (id: string, message: string): Promise<SupportMessage> => {
    const { data } = await apiClient.post<SupportMessage>(`/api/support/tickets/${id}/messages`, { message });
    return data;
  },

  closeTicket: async (id: string): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>(`/api/support/tickets/${id}/close`);
    return data;
  },

  rateTicket: async (id: string, stars: number, note?: string) => {
    const { data } = await apiClient.post(`/api/support/tickets/${id}/rating`, { stars, note });
    return data;
  },

  // ── OM / Sub-OM ─────────────────────────────────────────
  getQueue: async (): Promise<{ tickets: SupportTicket[]; waitingCount: number }> => {
    const { data } = await apiClient.get<{ tickets: SupportTicket[]; waitingCount: number }>('/api/support/queue');
    return data;
  },

  getQueueHistory: async (): Promise<SupportTicket[]> => {
    const { data } = await apiClient.get<SupportTicket[]>('/api/support/queue/history');
    return data;
  },

  acceptTicket: async (id: string): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>(`/api/support/tickets/${id}/accept`);
    return data;
  },

  myAgentRatings: async (): Promise<AgentRatingSummary> => {
    const { data } = await apiClient.get<AgentRatingSummary>('/api/support/agents/me/ratings');
    return data;
  },
};
