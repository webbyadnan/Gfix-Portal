import { useBrowserNotifications } from './useBrowserNotifications';
import { usePresenceHeartbeat } from './usePresenceHeartbeat';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';

/** Mount once inside AuthProvider to wire global realtime side-effects. */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useBrowserNotifications();
  usePresenceHeartbeat();

  const { token } = useAuth();
  const queryClient = useQueryClient();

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
