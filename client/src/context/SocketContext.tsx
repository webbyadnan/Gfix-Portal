import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabaseClient';
import { useQueryClient } from '@tanstack/react-query';
import { conversationsApi } from '../api/conversations';

interface ChatContextValue {
  socket: null;
  connected: boolean;
  typingUsers: Record<string, boolean>;
  chatSend: (conversationId: string, content?: string, replyTo?: { id: string; senderId: string; content: string } | null, attachments?: { url: string; type: string; name: string }[]) => void;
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

  useEffect(() => {
    if (!token || !user) {
      setConnected(false);
      return;
    }

    setConnected(true);

    // 1. Subscribe to typing broadcast events via Supabase Realtime broadcast channel
    const typingChannel = supabase.channel('typing-indicator', {
      config: {
        broadcast: { self: false }
      }
    });

    typingChannel.on('broadcast', { event: 'typing' }, ({ payload }) => {
      const { conversationId, userId, isTyping } = payload;
      const key = `${conversationId}:${userId}`;

      if (isTyping) {
        setTypingUsers(prev => ({ ...prev, [key]: true }));
        if (typingTimers.current[key]) clearTimeout(typingTimers.current[key]);
        typingTimers.current[key] = setTimeout(() => {
          setTypingUsers(prev => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }, 3000);
      } else {
        setTypingUsers(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        if (typingTimers.current[key]) clearTimeout(typingTimers.current[key]);
      }
    });

    typingChannel.subscribe();
    typingChannelRef.current = typingChannel;

    // Helper to resolve sender details for new incoming messages
    const resolveSender = (senderId: string) => {
      if (senderId === user.id) {
        return { id: user.id, name: user.name, avatarUrl: user.avatarUrl };
      }

      // Try to find in conversations list
      const conversations = queryClient.getQueryData<any[]>(['conversations']);
      if (conversations) {
        for (const conv of conversations) {
          const found = conv.otherUsers?.find((u: any) => u.id === senderId);
          if (found) return { id: found.id, name: found.name, avatarUrl: found.avatarUrl };
        }
      }

      // Try to find in chat-members list
      const members = queryClient.getQueryData<any[]>(['chat-members']);
      if (members) {
        const found = members.find((u: any) => u.id === senderId);
        if (found) return { id: found.id, name: found.name, avatarUrl: found.avatarUrl };
      }

      return { id: senderId, name: 'User', avatarUrl: null };
    };

    // 2. Subscribe to DB insertions on the "messages" table
    const messagesChannel = supabase
      .channel('db-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload) => {
          const newMsg = payload.new;
          if (!newMsg) return;

          const sender = resolveSender(newMsg.senderId);
          const messageWithSender = {
            ...newMsg,
            sender,
          };

          window.dispatchEvent(
            new CustomEvent('chat:message', {
              detail: {
                conversationId: newMsg.conversationId,
                message: messageWithSender,
              },
            })
          );
        }
      )
      .subscribe();

    // 3. Subscribe to DB updates on the "Conversation" table
    const conversationChannel = supabase
      .channel('db-conversation')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'Conversation' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['conversations'] });
        }
      )
      .subscribe();

    // 4. Subscribe to DB insertions on the "notifications" table
    const notificationsChannel = supabase
      .channel('db-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const newNotify = payload.new;
          if (newNotify && newNotify.userId === user.id) {
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['conversations/unread/total'] });

            window.dispatchEvent(
              new CustomEvent('new_notification', { detail: newNotify })
            );
          }
        }
      )
      .subscribe();

    return () => {
      typingChannel.unsubscribe();
      messagesChannel.unsubscribe();
      conversationChannel.unsubscribe();
      notificationsChannel.unsubscribe();
      typingChannelRef.current = null;
      setConnected(false);
    };
  }, [token, user, queryClient]);

  const chatSend = useCallback(async (
    conversationId: string,
    content?: string,
    replyTo?: { id: string; senderId: string; content: string } | null,
    attachments?: { url: string; type: string; name: string }[]
  ) => {
    try {
      await conversationsApi.sendMessage(conversationId, content, replyTo, attachments);
    } catch (err) {
      console.error('[SupabaseRealtime] failed to sendMessage:', err);
    }
  }, []);

  const chatTyping = useCallback((conversationId: string, isTyping: boolean) => {
    if (typingChannelRef.current && user) {
      typingChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: {
          conversationId,
          userId: user.id,
          isTyping,
        }
      });
    }
  }, [user]);

  const chatMarkRead = useCallback(async (conversationId: string) => {
    try {
      await conversationsApi.markRead(conversationId);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({ queryKey: ['conversations/unread/total'] });
    } catch (err) {
      console.error('[SupabaseRealtime] failed to markRead:', err);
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
