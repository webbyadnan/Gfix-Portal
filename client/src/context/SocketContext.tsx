import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabaseClient';
import { useQueryClient } from '@tanstack/react-query';
import { conversationsApi } from '../api/conversations';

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

    // Update conversations list cache for last message preview
    queryClient.invalidateQueries({ queryKey: ['conversations'] });

    // Bump tab unread if page is not visible and message is not ours
    if (!isMine && document.visibilityState !== 'visible') {
      bumpTabUnread();
    }
  }, [queryClient, bumpTabUnread]);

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

      return { id: senderId, name: 'Unknown', avatarUrl: null };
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
          const newMsg = payload.new;
          if (!newMsg) return;

          const sender = resolveSender(newMsg.senderId);
          const messageWithSender = { ...newMsg, sender };

          dispatchMessage(newMsg.conversationId, messageWithSender, newMsg.senderId === user.id);
        }
      )
      .subscribe((status) => {
        console.log('[Supabase] messages channel status:', status);
      });

    // 3. Supabase Realtime — listen for conversation updates
    //    Table name must match @@map → "Conversation" has no @@map so default is "Conversation"
    //    Check actual DB table name — Prisma capitalised models map to lowercase by default in postgres
    const convChannel = supabase
      .channel('gfix-conversations-rt')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'Conversation' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['conversations'] });
        }
      )
      .subscribe();

    // 4. Notifications channel — table mapped to 'notifications' via @@map in schema.prisma
    const notifChannel = supabase
      .channel('gfix-notifications-rt')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const n = payload.new;
          if (n && n.userId === user.id) {
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['conversations-unread-total'] });
            window.dispatchEvent(new CustomEvent('new_notification', { detail: n }));
            // Bump tab title
            bumpTabUnread();
          }
        }
      )
      .subscribe();

    return () => {
      typingChannel.unsubscribe();
      messagesChannel.unsubscribe();
      convChannel.unsubscribe();
      notifChannel.unsubscribe();
      typingChannelRef.current = null;
      setConnected(false);
    };
  }, [token, user, queryClient, dispatchMessage]);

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
