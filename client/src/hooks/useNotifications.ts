import { useEffect } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { notificationsApi, type AppNotification } from '../api/notifications';
import { useAuth } from './useAuth';

// Shape of the getAll() response — used by every cache patch below so all
// updates are typed the same way.
type NotifsPage = Awaited<ReturnType<typeof notificationsApi.getAll>>;

export function useNotifications() {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.getAll(1),
    enabled: !!token,
    staleTime: 15_000,
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
  });

  // ── markAsRead — patch the single item's readAt in place, decrement unread ──
  // Previously: click → wait for API → invalidate → wait for refetch → visual
  // update (two full round-trips of latency). Now: instant visual, API fires
  // in the background, and if it fails we roll back — never a full refetch.
  const markAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAsRead,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const prev = queryClient.getQueryData<NotifsPage>(['notifications']);
      if (!prev) return { prev };
      const nowIso = new Date().toISOString();
      const wasUnread = prev.data.some((n) => n.id === id && !n.readAt);
      queryClient.setQueryData<NotifsPage>(['notifications'], {
        ...prev,
        unreadCount: Math.max(0, prev.unreadCount - (wasUnread ? 1 : 0)),
        data: prev.data.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? nowIso } : n)),
      });
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['notifications'], ctx.prev);
    },
  });

  // ── markAllAsRead — zero unread, stamp every readAt, no refetch needed ────
  const markAllAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAllAsRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const prev = queryClient.getQueryData<NotifsPage>(['notifications']);
      if (!prev) return { prev };
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<NotifsPage>(['notifications'], {
        ...prev,
        unreadCount: 0,
        data: prev.data.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })),
      });
      return { prev };
    },
    onError: (_err, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['notifications'], ctx.prev);
    },
  });

  useEffect(() => {
    if (!token) return;

    const handleNewNotification = (e: Event) => {
      const notification = (e as CustomEvent).detail as AppNotification;
      queryClient.setQueryData<NotifsPage>(['notifications'], (old) => {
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

    window.addEventListener('new_notification', handleNewNotification);
    return () => {
      window.removeEventListener('new_notification', handleNewNotification);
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
