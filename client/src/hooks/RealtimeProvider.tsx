import { useBrowserNotifications } from './useBrowserNotifications';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket } from '../lib/socketClient';
import { useAuth } from './useAuth';

/** Mount once inside AuthProvider to wire global realtime side-effects. */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useBrowserNotifications();

  const { token } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!token) return;
    const socket = getSocket();
    if (!socket) return;

    const invalidateUnread = () => {
      queryClient.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['ceo', 'chat', 'channels'] });
    };

    socket.on('channel_updated', invalidateUnread);
    socket.on('new_notification', invalidateUnread);

    return () => {
      socket.off('channel_updated', invalidateUnread);
      socket.off('new_notification', invalidateUnread);
    };
  }, [token, queryClient]);

  return children;
}
