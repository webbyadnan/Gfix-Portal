import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth';

interface ChatContextValue {
  socket: Socket | null;
  connected: boolean;
  typingUsers: Record<string, boolean>;
  chatSend: (conversationId: string, content?: string, replyTo?: { id: string; senderId: string; content: string } | null, attachments?: { url: string; type: string; name: string }[]) => void;
  chatTyping: (conversationId: string, isTyping: boolean) => void;
  chatMarkRead: (conversationId: string) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function ChatProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (!token) return;

    const s = io(SOCKET_URL, {
      auth: { token },
      reconnection: true,
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    setSocket(s);

    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token]);

  useEffect(() => {
    if (!socket) return;

    const onChatTyping = (payload: { conversationId: string; userId: string; isTyping: boolean }) => {
      const key = `${payload.conversationId}:${payload.userId}`;
      if (payload.isTyping) {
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
    };

    const onChatMessage = (payload: { conversationId: string; message: unknown }) => {
      window.dispatchEvent(new CustomEvent('chat:message', { detail: payload }));
    };

    socket.on('chat:typing', onChatTyping);
    socket.on('chat:message', onChatMessage);

    return () => {
      socket.off('chat:typing', onChatTyping);
      socket.off('chat:message', onChatMessage);
      Object.values(typingTimers.current).forEach(t => clearTimeout(t));
    };
  }, [socket]);

  const chatSend = useCallback((conversationId: string, content?: string, replyTo?: { id: string; senderId: string; content: string } | null, attachments?: { url: string; type: string; name: string }[]) => {
    socket?.emit('chat:send', { conversationId, content, replyTo, attachments });
  }, [socket]);

  const chatTyping = useCallback((conversationId: string, isTyping: boolean) => {
    socket?.emit('chat:typing', { conversationId, isTyping });
  }, [socket]);

  const chatMarkRead = useCallback((conversationId: string) => {
    socket?.emit('chat:markRead', { conversationId });
  }, [socket]);

  return (
    <ChatContext.Provider value={{ socket, connected, typingUsers, chatSend, chatTyping, chatMarkRead }}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
