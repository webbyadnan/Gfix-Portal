import { useEffect } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { notificationsApi, type AppNotification } from '../api/notifications';
import { getSocket } from '../lib/socketClient';
import { useAuth } from './useAuth';

export function useNotifications() {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.getAll(1),
    enabled: !!token,
    staleTime: 30_000,
  });

  const markAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAllAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  useEffect(() => {
    if (!token) return;

    const socket = getSocket();
    if (!socket) return;

    const handleNewNotification = (notification: AppNotification) => {
      queryClient.setQueryData(['notifications'], (old: Awaited<ReturnType<typeof notificationsApi.getAll>> | undefined) => {
        if (!old) return old;
        const exists = old.data.some((n) => n.id === notification.id);
        if (exists) return old;
        return {
          ...old,
          unreadCount: old.unreadCount + 1,
          data: [notification, ...old.data].slice(0, 20),
        };
      });
    };

    socket.on('new_notification', handleNewNotification);
    return () => {
      socket.off('new_notification', handleNewNotification);
    };
  }, [token, queryClient]);

  return {
    notifications: query.data?.data ?? [],
    unreadCount: query.data?.unreadCount ?? 0,
    isLoading: query.isLoading,
    markAsRead: markAsReadMutation.mutate,
    markAllAsRead: markAllAsReadMutation.mutate,
    refetch: query.refetch,
  };
}
