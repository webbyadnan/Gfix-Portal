import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabaseClient';
import { useQueryClient } from '@tanstack/react-query';
import { conversationsApi } from '../api/conversations';
import { notificationsApi } from '../api/notifications';
import { isViewingConversation } from '../lib/chatViewing';
import { isViewingEntity } from '../lib/entityViewing';

interface ChatContextValue {
  socket: null;
  connected: boolean;
  typingUsers: Record<string, boolean>;
  chatSend: (
    conversationId: string,
    content?: string,
    replyTo?: { id: string; senderId: string; content: string } | null,
    attachments?: { url: string; type: string; name: string }[]
  ) => Promise<void>;
  chatTyping: (conversationId: string, isTyping: boolean) => void;
  chatMarkRead: (conversationId: string) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);


/**
 * Supabase Realtime delivers the raw Postgres row. These DateTime columns are
 * `timestamp without time zone` holding UTC, so the value arrives looking like
 * "2026-08-05 00:29:13.123" — no zone marker — and `new Date()` parses that as
 * LOCAL time. The REST API serialises the same instant as "…Z".
 *
 * At UTC+5 that made a just-sent message read five hours old: it sorted above
 * recent messages and jumped up the thread until the next poll replaced it
 * with the REST version. Reactions hit the same path through the UPDATE event,
 * which is why reacting moved messages too.
 */
const TIMESTAMP_FIELDS = ['createdAt', 'editedAt', 'pinnedAt'] as const;

function toUtcIso(value: unknown): unknown {
  if (typeof value !== 'string' || !value) return value;
  // Already carries a zone (…Z or ±HH:MM) — leave it alone.
  if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return value;
  // Postgres uses a space separator; ISO needs T. Appending Z states the
  // intent explicitly: the stored value is UTC.
  const d = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

/** Normalises the timestamp columns on a raw realtime row. */
function normaliseRow<T extends Record<string, any>>(row: T): T {
  const out: Record<string, any> = { ...row };
  for (const field of TIMESTAMP_FIELDS) {
    if (field in out) out[field] = toUtcIso(out[field]);
  }
  return out as T;
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const queryClient = useQueryClient();
  const typingChannelRef = useRef<any>(null);
  const originalTitle = useRef(document.title);
  const unreadRef = useRef(0);

  // ── Tab title unread badge ───────────────────────────────────
  const bumpTabUnread = useCallback(() => {
    unreadRef.current += 1;
    document.title = `(${unreadRef.current}) ${originalTitle.current}`;
  }, []);

  useEffect(() => {
    const resetTitle = () => {
      if (document.visibilityState === 'visible') {
        unreadRef.current = 0;
        document.title = originalTitle.current;
      }
    };
    document.addEventListener('visibilitychange', resetTitle);
    return () => document.removeEventListener('visibilitychange', resetTitle);
  }, []);

  // ── Helper: dispatch chat:message event ──────────────────────
  const dispatchMessage = useCallback((conversationId: string, message: any, isMine: boolean) => {
    window.dispatchEvent(
      new CustomEvent('chat:message', {
        detail: { conversationId, message },
      })
    );

    // Patch the conversations-list cache in place (last message preview + reorder
    // + unread bump) instead of invalidating, which would refetch the whole list
    // — an expensive query — on every single incoming message.
    let patched = false;
    queryClient.setQueryData(['conversations'], (old: any) => {
      const list: any[] = old?.data ?? (Array.isArray(old) ? old : []);
      const idx = list.findIndex((c) => c.id === conversationId);
      if (idx === -1) return old; // unknown conversation → fall through to invalidate
      patched = true;

      const conv = list[idx];
      const unread = { ...(conv.unreadCount ?? {}) };
      if (!isMine && user) unread[user.id] = (unread[user.id] ?? 0) + 1;

      const updatedConv = {
        ...conv,
        lastMessage: {
          content: message.content ?? '',
          senderId: message.senderId,
          createdAt: message.createdAt,
        },
        unreadCount: unread,
        updatedAt: message.createdAt ?? new Date().toISOString(),
      };

      // Move the touched conversation to the top of the list.
      const next = [updatedConv, ...list.slice(0, idx), ...list.slice(idx + 1)];
      return old?.data ? { ...old, data: next } : next;
    });

    // Only hit the network if the conversation wasn't already in cache (e.g. a
    // brand-new DM); the periodic poll reconciles everything else.
    if (!patched) {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    }

    // Keep the sidebar unread badge in sync for incoming messages.
    if (!isMine) {
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      if (document.visibilityState !== 'visible') bumpTabUnread();
    }
  }, [queryClient, bumpTabUnread, user]);

  useEffect(() => {
    if (!token || !user) {
      setConnected(false);
      return;
    }

    setConnected(true);

    // ── Helper: resolve sender from cache ──────────────────────
    const resolveSender = (senderId: string) => {
      if (senderId === user.id) {
        return { id: user.id, name: user.name, avatarUrl: user.avatarUrl };
      }

      const convCache = queryClient.getQueryData<any>(['conversations']);
      const convList: any[] = convCache?.data ?? (Array.isArray(convCache) ? convCache : []);
      for (const conv of convList) {
        const found = conv.otherUsers?.find((u: any) => u.id === senderId);
        if (found) return { id: found.id, name: found.name, avatarUrl: found.avatarUrl };
      }

      const members = queryClient.getQueryData<any[]>(['chat-members']);
      if (members) {
        const found = members.find((u: any) => u.id === senderId);
        if (found) return { id: found.id, name: found.name, avatarUrl: found.avatarUrl };
      }

      // Trigger a background refresh of chat-members so the next message resolves correctly
      queryClient.invalidateQueries({ queryKey: ['chat-members'] });

      return { id: senderId, name: '', avatarUrl: null };
    };

    // 1. Typing indicators via Supabase broadcast
    const typingChannel = supabase.channel('gfix-typing', {
      config: { broadcast: { self: false } },
    });

    typingChannel.on('broadcast', { event: 'typing' }, ({ payload }) => {
      const { conversationId, userId, isTyping } = payload;
      const key = `${conversationId}:${userId}`;

      if (isTyping) {
        setTypingUsers((prev) => ({ ...prev, [key]: true }));
        if (typingTimers.current[key]) clearTimeout(typingTimers.current[key]);
        typingTimers.current[key] = setTimeout(() => {
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }, 3000);
      } else {
        setTypingUsers((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        if (typingTimers.current[key]) clearTimeout(typingTimers.current[key]);
      }
    });

    typingChannel.subscribe();
    typingChannelRef.current = typingChannel;

    // 2. Supabase Realtime — listen for new messages on the `messages` table
    //    This fires for ALL users in real-time via Supabase postgres_changes
    //    Table name must match @@map in schema.prisma → "messages"
    const messagesChannel = supabase
      .channel('gfix-messages-rt')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload) => {
          const newMsg = payload.new ? normaliseRow(payload.new) : null;
          if (!newMsg || newMsg.deleted) return;
          if (Array.isArray(newMsg.deletedFor) && newMsg.deletedFor.includes(user.id)) return;

          const sender = resolveSender(newMsg.senderId);
          const messageWithSender = { ...newMsg, sender };

          dispatchMessage(newMsg.conversationId, messageWithSender, newMsg.senderId === user.id);
        }
      )
      .on(
        // Edits (and any other message updates) — patch the message in place for
        // everyone with that conversation open, without bumping unread counts.
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        (payload) => {
          const m = payload.new ? normaliseRow(payload.new) : null;
          if (!m) return;
          if (m.deleted) {
            window.dispatchEvent(
              new CustomEvent('chat:message-deleted', {
                detail: { conversationId: m.conversationId, messageId: m.id },
              })
            );
            queryClient.invalidateQueries({ queryKey: ['conversation-messages', m.conversationId] });
            queryClient.invalidateQueries({ queryKey: ['conversations'] });
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
            queryClient.invalidateQueries({ queryKey: ['notifications', 'all'] });
            return;
          }
          // Clear-for-me / delete-for-me rewrites deletedFor. That row is no
          // longer visible to this user, so drop it instead of adding it back
          // into the message cache (which caused cleared history to flash).
          if (Array.isArray(m.deletedFor) && m.deletedFor.includes(user.id)) {
            window.dispatchEvent(
              new CustomEvent('chat:message-deleted', {
                detail: { conversationId: m.conversationId, messageId: m.id },
              })
            );
            queryClient.invalidateQueries({ queryKey: ['conversations'] });
            return;
          }
          const sender = resolveSender(m.senderId);
          window.dispatchEvent(
            new CustomEvent('chat:message', {
              detail: { conversationId: m.conversationId, message: { ...m, sender } },
            })
          );
        }
      )
      .on(
        // Message deletions (hard deleted from DB)
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const oldMsg = payload.old ? normaliseRow(payload.old) : null;
          const messageId = oldMsg?.id || (payload.old as any)?.id;
          const conversationId = oldMsg?.conversationId || (payload.old as any)?.conversation_id;
          if (messageId) {
            window.dispatchEvent(
              new CustomEvent('chat:message-deleted', {
                detail: { conversationId, messageId },
              })
            );
          }
          if (conversationId) {
            queryClient.invalidateQueries({ queryKey: ['conversation-messages', conversationId] });
          } else {
            queryClient.invalidateQueries({ queryKey: ['conversation-messages'] });
          }
          queryClient.invalidateQueries({ queryKey: ['conversations'] });
          queryClient.invalidateQueries({ queryKey: ['notifications'] });
          queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
          queryClient.invalidateQueries({ queryKey: ['notifications', 'all'] });
        }
      )
      .subscribe((status) => {
        console.log('[Supabase] messages channel status:', status);
      });

    // 3. Notifications channel — table mapped to 'notifications' via @@map in schema.prisma
    const notifChannel = supabase
      .channel('gfix-notifications-rt')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const n = payload.new;
          if (n && n.userId === user.id) {
            const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
            const isWatchedChat =
              (n.type === 'CHAT_MESSAGE' || n.type === 'CHAT_MENTION') &&
              isViewingConversation(n.entityId);
            const isWatchedEntity = isViewingEntity(n.entityId);
            const isActivelyWatched = isVisible && (isWatchedChat || isWatchedEntity);

            if (isActivelyWatched && n.entityId) {
              // User is actively in this chat or entity: auto-clear it immediately on server
              notificationsApi.markEntityRead(n.entityId).catch(() => {});
            }

            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
            queryClient.invalidateQueries({ queryKey: ['notifications', 'all'] });
            // Correct key — the sidebar badge query is ['chat', 'unread-total'].
            queryClient.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
            window.dispatchEvent(new CustomEvent('new_notification', { detail: n }));

            // Bump tab title only if not actively watching the chat/entity
            if (!isActivelyWatched && !isVisible) {
              bumpTabUnread();
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'notifications' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['notifications'] });
          queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
          queryClient.invalidateQueries({ queryKey: ['notifications', 'all'] });
        }
      )
      .subscribe();

    return () => {
      typingChannel.unsubscribe();
      messagesChannel.unsubscribe();
      notifChannel.unsubscribe();
      typingChannelRef.current = null;
      setConnected(false);
    };
  }, [token, user, queryClient, dispatchMessage, bumpTabUnread]);

  // ── chatSend: POST to REST, then immediately dispatch the message ──
  // We do NOT rely solely on postgres_changes because Supabase RLS might
  // block the realtime event for the sender. We dispatch immediately on success.
  const chatSend = useCallback(async (
    conversationId: string,
    content?: string,
    replyTo?: { id: string; senderId: string; content: string } | null,
    attachments?: { url: string; type: string; name: string }[]
  ) => {
    if (!user) return;
    try {
      const res = await conversationsApi.sendMessage(conversationId, content, replyTo, attachments);
      const savedMessage = res.data;
      // Immediately inject into the cache — don't wait for postgres_changes
      dispatchMessage(conversationId, savedMessage, true);
    } catch (err) {
      console.error('[Chat] sendMessage failed:', err);
    }
  }, [user, dispatchMessage]);

  const chatTyping = useCallback((conversationId: string, isTyping: boolean) => {
    if (typingChannelRef.current && user) {
      typingChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { conversationId, userId: user.id, isTyping },
      });
    }
  }, [user]);

  const chatMarkRead = useCallback(async (conversationId: string) => {
    try {
      await conversationsApi.markRead(conversationId);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      // Refresh sidebar unread badge and notification bell badge
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'all'] });
    } catch (err) {
      console.error('[Chat] markRead failed:', err);
    }
  }, [queryClient]);

  return (
    <ChatContext.Provider value={{ socket: null, connected, typingUsers, chatSend, chatTyping, chatMarkRead }}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
