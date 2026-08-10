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
  /** Heartbeat timestamp; `isOnline` below turns it into a dot. */
  lastSeenAt: string | null;
}

/** The heartbeat runs every ~60s, so a 2-minute window tolerates one miss. */
const ONLINE_WINDOW_MS = 2 * 60 * 1000;

export function isOnline(user?: { lastSeenAt?: string | null } | null): boolean {
  if (!user?.lastSeenAt) return false;
  return Date.now() - new Date(user.lastSeenAt).getTime() < ONLINE_WINDOW_MS;
}

export const SUPPORT_REACTIONS = ['👍', '❤️', '😂', '🎉', '😮', '🙏'] as const;
export type SupportReaction = (typeof SUPPORT_REACTIONS)[number];

export interface CannedReply {
  id: string;
  label: string;
  text: string;
}

export interface SupportAgent extends SupportUser {
  /** "Operations Manager" / "Sub Operations Manager" — shown under the name. */
  title: string;
}

export type SupportPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export const SUPPORT_PRIORITIES: { value: SupportPriority; label: string }[] = [
  { value: 'LOW',    label: 'Low' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH',   label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];

export interface SupportAttachment {
  url: string;
  type: string;
  name: string;
}

/** Images render inline; everything else becomes a download chip. */
export function isImageAttachment(a: SupportAttachment): boolean {
  return a.type.startsWith('image/');
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  category: SupportCategory;
  description: string;
  status: SupportTicketStatus;
  priority: SupportPriority;
  attachments: SupportAttachment[];
  /** Set once the SLA sweep flagged a long unanswered wait. */
  escalatedAt: string | null;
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
  /** Null means delivered but unread — the single vs double tick. */
  readAt: string | null;
  replyToId: string | null;
  reactions: Record<string, string[]> | null;
  attachments: SupportAttachment[] | null;
  sender?: SupportUser;
  replyTo?: {
    id: string;
    message: string;
    senderId: string;
    sender: { id: string; name: string };
  } | null;
}

/**
 * Agent-only note, from its own table.
 *
 * Never populated for the ticket owner: the server only queries the table for
 * ops, and the table is deliberately absent from the realtime publication, so
 * no note ever reaches a user's browser even as a discarded websocket payload.
 */
export interface SupportNote {
  id: string;
  ticketId: string;
  authorId: string;
  body: string;
  createdAt: string;
  author?: SupportUser;
}

export interface SupportTicketDetail extends SupportTicket {
  messages: SupportMessage[];
  /** Always empty for the ticket owner. */
  notes: SupportNote[];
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

export interface SupportAnalytics {
  days: number;
  since: string;
  totals: {
    raised: number;
    closed: number;
    cancelled: number;
    /** Snapshot of right now, not scoped to the window. */
    openNow: number;
    /** Raised after an AI chat, so a proxy for what the assistant could not deflect. */
    aiEscalated: number;
  };
  /** null means no data in range, which is not the same as zero seconds. */
  timings: {
    avgWaitSeconds: number | null;
    avgFirstResponseSeconds: number | null;
    avgResolutionSeconds: number | null;
  };
  ratings: { count: number; average: number | null };
  volume: { date: string; raised: number; closed: number }[];
  categories: { category: SupportCategory; count: number }[];
  closeReasons: { reason: string; count: number }[];
  agents: {
    id: string;
    name: string;
    avatarUrl: string | null;
    handled: number;
    avgResolutionSeconds: number | null;
    ratingCount: number;
    avgStars: number | null;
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
    priority?: SupportPriority;
    attachments?: SupportAttachment[];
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
  sendMessage: async (
    id: string,
    message: string,
    opts?: { replyToId?: string; attachments?: SupportAttachment[] },
  ): Promise<SupportMessage> => {
    const { data } = await apiClient.post<SupportMessage>(
      `/api/support/tickets/${id}/messages`,
      { message, ...opts },
    );
    return data;
  },

  /** Ops only. Leaves an agent-only note the ticket owner never receives. */
  addNote: async (id: string, body: string): Promise<SupportNote> => {
    const { data } = await apiClient.post<SupportNote>(
      `/api/support/tickets/${id}/notes`,
      { body },
    );
    return data;
  },

  setPriority: async (id: string, priority: SupportPriority): Promise<SupportTicket> => {
    const { data } = await apiClient.patch<SupportTicket>(
      `/api/support/tickets/${id}/priority`,
      { priority },
    );
    return data;
  },

  /** Whether any agent is around, for the ticket form. Every role may call it. */
  onlineAgents: async (): Promise<{ online: number; names: string[] }> => {
    const { data } = await apiClient.get<{ online: number; names: string[] }>(
      '/api/support/agents/online',
    );
    return data;
  },

  markRead: async (id: string): Promise<void> => {
    await apiClient.post(`/api/support/tickets/${id}/read`);
  },

  react: async (messageId: string, emoji: string): Promise<SupportMessage> => {
    const { data } = await apiClient.post<SupportMessage>(
      `/api/support/messages/${messageId}/react`,
      { emoji },
    );
    return data;
  },

  cannedReplies: async (): Promise<CannedReply[]> => {
    const { data } = await apiClient.get<CannedReply[]>('/api/support/canned-replies');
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

  /** Hand a claimed ticket back to the queue without closing it on the user. */
  releaseTicket: async (id: string): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>(`/api/support/tickets/${id}/release`);
    return data;
  },

  acceptTicket: async (id: string): Promise<SupportTicket> => {
    const { data } = await apiClient.post<SupportTicket>(`/api/support/tickets/${id}/accept`);
    return data;
  },

  /** Team-wide rollup. Reachable by ops and by CEO/MD. */
  analytics: async (days: number): Promise<SupportAnalytics> => {
    const { data } = await apiClient.get<SupportAnalytics>('/api/support/analytics', {
      params: { days },
    });
    return data;
  },

  myAgentRatings: async (): Promise<AgentRatingSummary> => {
    const { data } = await apiClient.get<AgentRatingSummary>('/api/support/agents/me/ratings');
    return data;
  },
};
