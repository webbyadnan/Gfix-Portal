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

    const handleNewNotification = () => {
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['ceo', 'chat', 'channels'] });
    };

    window.addEventListener('new_notification', handleNewNotification);

    return () => {
      window.removeEventListener('new_notification', handleNewNotification);
    };
  }, [token, queryClient]);

  return children;
}
