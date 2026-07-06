import { useBrowserNotifications } from './useBrowserNotifications';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket } from '../lib/socketClient';
import { useAuth } from './useAuth';
import type { ChatChannelPreview } from '../api/chat';

interface ChannelUpdatePayload {
  id: string;
  lastMessage: {
    content: string;
    createdAt: string;
    authorName: string;
  } | null;
  authorId?: string;
  updatedAt: string;
  type?: string;
}

/** Mount once inside AuthProvider to wire global realtime side-effects. */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useBrowserNotifications();

  const { token, user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? '';

  useEffect(() => {
    if (!token) return;
    const socket = getSocket();
    if (!socket) return;

    const handleChannelUpdate = (payload: ChannelUpdatePayload) => {
      // Optimistically increment the sidebar total for genuinely new non-self messages
      if (payload.lastMessage && payload.authorId && payload.authorId !== userId) {
        const channels = queryClient.getQueryData<ChatChannelPreview[]>(['chat', 'channels', 'me']);
        const existing = channels?.find((c) => c.id === payload.id);
        const isNew = !existing?.lastMessage || existing.lastMessage.createdAt !== payload.lastMessage.createdAt;
        if (isNew) {
          queryClient.setQueryData<number>(['chat', 'unread-total'], (old = 0) => old + 1);
        }
      }

      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['ceo', 'chat', 'channels'] });
    };

    socket.on('channel_updated', handleChannelUpdate);

    const handleNewNotification = () => {
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['ceo', 'chat', 'channels'] });
    };
    socket.on('new_notification', handleNewNotification);

    return () => {
      socket.off('channel_updated', handleChannelUpdate);
      socket.off('new_notification', handleNewNotification);
    };
  }, [token, queryClient, userId]);

  return children;
}
