import { useEffect } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './useAuth';
import { supportApi, type SupportTicket, type SupportTicketDetail } from '../api/support';

/**
 * Realtime for the support system.
 *
 * Every subscription here reacts by invalidating a React Query key rather than
 * merging the raw row into the cache. The raw postgres_changes payload has no
 * joined `sender` / `assignedTo`, and its timestamps arrive as naive strings
 * that `new Date()` reads as local time (the bug documented at length in
 * SocketContext). Re-reading through REST sidesteps both, and support traffic
 * is far too low for the extra round trip to matter.
 */

export const supportKeys = {
  active: ['support', 'active-ticket'] as const,
  mine: ['support', 'my-tickets'] as const,
  queue: ['support', 'queue'] as const,
  history: ['support', 'queue-history'] as const,
  ticket: (id: string) => ['support', 'ticket', id] as const,
  agentRatings: ['support', 'agent-ratings'] as const,
};

// ─── User side ───────────────────────────────────────────────────────────────

/**
 * The signed-in user's open ticket, kept live.
 *
 * Subscribed with `id=eq.<ticketId>` rather than table-wide: an unfiltered
 * listener would push every other person's support row to this browser.
 */
export function useMyActiveTicket(enabled: boolean) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const query = useQuery({
    queryKey: supportKeys.active,
    queryFn: supportApi.activeTicket,
    enabled: enabled && !!user,
    staleTime: 0,
  });

  const ticketId = query.data?.id;

  useEffect(() => {
    if (!ticketId) return;

    const channel = supabase
      .channel(`support-ticket-${ticketId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'support_tickets', filter: `id=eq.${ticketId}` },
        () => {
          // Accepted, or closed by the agent — both change which screen shows.
          queryClient.invalidateQueries({ queryKey: supportKeys.active });
          queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticketId) });
          queryClient.invalidateQueries({ queryKey: supportKeys.mine });
        },
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [ticketId, queryClient]);

  // While waiting, the position only moves when *other* people's tickets are
  // accepted or cancelled — events this user's filtered subscription above
  // never sees. A slow poll is the honest way to track it.
  useEffect(() => {
    if (query.data?.status !== 'WAITING') return;
    const t = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: supportKeys.active });
    }, 10_000);
    return () => clearInterval(t);
  }, [query.data?.status, queryClient]);

  return query;
}

export function useMyTickets(enabled: boolean) {
  return useQuery({
    queryKey: supportKeys.mine,
    queryFn: supportApi.myTickets,
    enabled,
  });
}

// ─── Ticket detail + live chat (both sides) ──────────────────────────────────

/** Full ticket with transcript, live on new messages and status changes. */
export function useSupportTicket(ticketId: string | null | undefined, enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery<SupportTicketDetail>({
    queryKey: supportKeys.ticket(ticketId ?? ''),
    queryFn: () => supportApi.getTicket(ticketId as string),
    enabled: enabled && !!ticketId,
  });

  useEffect(() => {
    if (!ticketId || !enabled) return;

    const channel = supabase
      .channel(`support-chat-${ticketId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `ticketId=eq.${ticketId}` },
        () => queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticketId) }),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'support_tickets', filter: `id=eq.${ticketId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticketId) });
          queryClient.invalidateQueries({ queryKey: supportKeys.active });
        },
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [ticketId, enabled, queryClient]);

  return query;
}

/** Sends a chat message and shows it without waiting for the realtime echo. */
export function useSendSupportMessage(ticketId: string | null | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (message: string) => supportApi.sendMessage(ticketId as string, message),
    onSuccess: (saved) => {
      if (!ticketId) return;
      queryClient.setQueryData<SupportTicketDetail>(supportKeys.ticket(ticketId), (old) => {
        if (!old) return old;
        // The sender's own INSERT event also arrives over realtime; guard on id
        // so the message can't be listed twice.
        if (old.messages.some((m) => m.id === saved.id)) return old;
        return { ...old, messages: [...old.messages, saved] };
      });
    },
  });
}

// ─── OM / Sub-OM queue ───────────────────────────────────────────────────────

/**
 * The shared queue. Ops staff are entitled to see every ticket, so this one
 * subscription is deliberately table-wide.
 */
export function useSupportQueue(enabled: boolean) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: supportKeys.queue,
    queryFn: supportApi.getQueue,
    enabled,
    staleTime: 0,
  });

  useEffect(() => {
    if (!enabled) return;

    const channel = supabase
      .channel('support-queue')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'support_tickets' },
        () => {
          queryClient.invalidateQueries({ queryKey: supportKeys.queue });
          queryClient.invalidateQueries({ queryKey: supportKeys.history });
        },
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [enabled, queryClient]);

  return query;
}

export function useSupportQueueHistory(enabled: boolean) {
  return useQuery<SupportTicket[]>({
    queryKey: supportKeys.history,
    queryFn: supportApi.getQueueHistory,
    enabled,
  });
}

export function useMyAgentRatings(enabled: boolean) {
  return useQuery({
    queryKey: supportKeys.agentRatings,
    queryFn: supportApi.myAgentRatings,
    enabled,
  });
}

/** True when the signed-in user may reach the Support Dashboard. */
export function useIsSupportAgent(): boolean {
  const { user } = useAuth();
  return !!(user?.isOM || user?.isSubOM);
}
