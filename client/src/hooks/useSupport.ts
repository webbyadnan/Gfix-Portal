import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './useAuth';
import { playSupportAlert } from '../lib/supportSound';
import { setViewingTicket } from '../lib/supportViewing';
import {
  supportApi,
  type SupportAttachment,
  type SupportTicket,
  type SupportTicketDetail,
} from '../api/support';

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
    mutationFn: ({
      message,
      replyToId,
      attachments,
    }: {
      message: string;
      replyToId?: string;
      attachments?: SupportAttachment[];
    }) => supportApi.sendMessage(ticketId as string, message, { replyToId, attachments }),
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

/** Agent-only note. Refetches the ticket so the note appears in the thread. */
export function useAddSupportNote(ticketId: string | null | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: string) => supportApi.addNote(ticketId as string, body),
    onSuccess: () => {
      if (ticketId) queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticketId) });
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

/**
 * Waiting-ticket count for ops, kept live app-wide.
 *
 * Separate from useSupportQueue so the dashboard card and sidebar badge can
 * watch the queue without pulling the full ticket list on every page.
 */
export function useSupportWaitingCount(enabled: boolean) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: supportKeys.queue,
    queryFn: supportApi.getQueue,
    enabled,
    staleTime: 0,
    select: (d) => d.waitingCount,
  });

  useEffect(() => {
    if (!enabled) return;
    const channel = supabase
      .channel('support-queue-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, () =>
        queryClient.invalidateQueries({ queryKey: supportKeys.queue }),
      )
      .subscribe();
    return () => { channel.unsubscribe(); };
  }, [enabled, queryClient]);

  return query;
}

/**
 * Beeps and raises a desktop/PWA notification when the queue grows.
 *
 * Fires on an *increase* only. Reacting to any change would also alert when a
 * colleague accepts a ticket, which is the queue shrinking and the opposite of
 * something needing attention.
 */
export function useSupportQueueAlerts(waitingCount: number | undefined, enabled: boolean) {
  const previous = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || waitingCount == null) return;

    const prev = previous.current;
    previous.current = waitingCount;

    // First reading establishes the baseline; alerting on it would fire on
    // every page load whenever the queue happened to be non-empty.
    if (prev === null || waitingCount <= prev) return;

    playSupportAlert();

    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification('New support request', {
        body: `${waitingCount} ${waitingCount === 1 ? 'user is' : 'users are'} waiting in the support queue.`,
        icon: '/favicon.ico',
        // Stable tag so a burst of tickets collapses into one entry rather
        // than stacking a notification per ticket.
        tag: 'gfix-support-queue',
      });
      n.onclick = () => {
        window.focus();
        window.location.href = '/support-dashboard';
        n.close();
      };
    }
  }, [waitingCount, enabled]);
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
  return !!(user?.isOM || user?.isSubOM || user?.isSupportAgent);
}

/**
 * True for a Support Agent who holds no Operations role.
 *
 * Used to hide management-only surfaces. The team analytics rollup is a
 * manager's view of the whole support operation, not something a person
 * appointed purely to answer tickets needs, and the endpoint behind it refuses
 * them anyway.
 */
export function useIsSupportOnly(): boolean {
  const { user } = useAuth();
  return !!user?.isSupportAgent && !user?.isOM && !user?.isSubOM;
}

// ─── Read receipts, reactions, canned replies ────────────────────────────────

/** Must stay below the server's VIEWING_WINDOW_MS (45s) with room to spare. */
const VIEWING_PING_MS = 20_000;

/**
 * Marks the other party's messages read, and keeps the "I am looking at this
 * chat" heartbeat alive.
 *
 * The heartbeat is what stops the server notifying someone about a message
 * they are watching arrive. It has to tick on a timer rather than only when
 * unread messages appear: a participant sitting in a quiet chat is still
 * present, and without a recent ping the next message would notify them.
 *
 * The visibility check is load-bearing twice over. A background tab is not
 * someone reading, so marking messages read there would make the receipt a
 * lie, and treating it as "watching" would swallow the notification that is
 * the whole point of a backgrounded tab.
 */
export function useMarkSupportRead(
  ticketId: string | null | undefined,
  unreadFromOther: number,
  enabled: boolean,
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!ticketId || !enabled) return;

    // Publish immediately, before the first network round trip, so a message
    // arriving in that window is still recognised as one we are watching.
    setViewingTicket(ticketId);

    let cancelled = false;

    const ping = (refetchAfter: boolean) => {
      if (document.visibilityState !== 'visible') return;
      supportApi
        .markRead(ticketId)
        .then(() => {
          if (!cancelled && refetchAfter) {
            queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticketId) });
          }
        })
        .catch(() => {
          /* A failed receipt is cosmetic; the next tick retries it. */
        });
    };

    // Immediately on open and whenever unread changes, then on a timer to hold
    // the heartbeat. Only the first refetches — the periodic ping changes
    // nothing worth re-rendering for.
    ping(unreadFromOther > 0);
    const timer = setInterval(() => ping(false), VIEWING_PING_MS);

    // Coming back to the tab should re-establish presence at once rather than
    // waiting out the interval.
    const onVisible = () => ping(true);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      setViewingTicket(null);
    };
  }, [ticketId, unreadFromOther, enabled, queryClient]);
}

export function useReactToSupportMessage(ticketId: string | null | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      supportApi.react(messageId, emoji),
    onSuccess: (updated) => {
      if (!ticketId) return;
      // Patch just the one message rather than refetching the transcript — a
      // reaction must not make the whole thread flicker.
      queryClient.setQueryData<SupportTicketDetail>(supportKeys.ticket(ticketId), (old) =>
        old
          ? { ...old, messages: old.messages.map((m) => (m.id === updated.id ? updated : m)) }
          : old,
      );
    },
  });
}

export function useCannedReplies(enabled: boolean) {
  return useQuery({
    queryKey: ['support', 'canned-replies'],
    queryFn: supportApi.cannedReplies,
    enabled,
    // Static server-side copy; no reason to refetch during a session.
    staleTime: Infinity,
  });
}

/**
 * Re-renders on an interval so relative timestamps advance on their own.
 *
 * Without this a card rendered once reads "just now" until something unrelated
 * happens to re-render it, which is exactly what made queue entries look stuck.
 */
export function useTicker(intervalMs = 30_000): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return tick;
}
