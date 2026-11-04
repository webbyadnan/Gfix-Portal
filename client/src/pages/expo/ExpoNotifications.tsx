import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, X } from 'lucide-react';
import { useNotifications } from '../../hooks/useNotifications';
import { useToast } from '../../components/ui/Toast';
import { ensurePushSubscribed, isPushSupported } from '../../lib/push';
import { notificationsApi, type AppNotification } from '../../api/notifications';

export default function ExpoNotifications() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>(() => typeof Notification === 'undefined' ? 'denied' : Notification.permission);
  const [pushError, setPushError] = useState('');
  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } = useNotifications();

  // Optimistic: empty the list instantly, fire the API in the background,
  // restore it if the request fails.
  const clearAllMutation = useMutation({
    mutationFn: notificationsApi.clearAll,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const prev = queryClient.getQueryData(['notifications']);
      queryClient.setQueryData(['notifications'], { data: [], unreadCount: 0, meta: { totalPages: 0 } });
      setOpen(false);
      toast.success('All notifications cleared.');
      return { prev };
    },
    onError: (_err, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['notifications'], ctx.prev);
      toast.error('Failed to clear notifications — restored.');
    },
  });

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const openNotification = (item: AppNotification) => {
    if (!item.readAt) markAsRead(item.id);
    setOpen(false);
    if (item.linkPath) navigate(item.linkPath);
  };

  const enablePush = async () => {
    try {
      const result = await ensurePushSubscribed();
      setPushPermission(result.permission);
      setPushError(result.subscribed ? '' : 'Push notifications could not be enabled on this device.');
    } catch { setPushError('Push notifications could not be enabled. Try again from the portal settings.'); }
  };

  return <div className="expo-notifications" ref={root}>
    <button className="expo-notifications-trigger" type="button" onClick={() => setOpen(value => !value)} aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open}><Bell size={19}/>{unreadCount > 0 && <span>{unreadCount > 99 ? '99+' : unreadCount}</span>}</button>
    {open && <div className="expo-notifications-menu" role="dialog" aria-label="Notifications">
      <div className="expo-notifications-head"><strong>Notifications</strong><div>{unreadCount > 0 && <button type="button" onClick={() => { markAllAsRead(); toast.success('All notifications marked as read.'); }}>Mark all as read</button>}{notifications.length > 0 && <button type="button" className="expo-notifications-clear" disabled={clearAllMutation.isPending} onClick={() => clearAllMutation.mutate()}>{clearAllMutation.isPending ? 'Clearing…' : 'Clear all'}</button>}<button type="button" onClick={() => setOpen(false)} aria-label="Close notifications"><X size={16}/></button></div></div>
      {isPushSupported() && pushPermission !== 'granted' && <button className="expo-notifications-push" type="button" onClick={enablePush}>Enable PWA push notifications</button>}
      {pushError && <p className="expo-notifications-error" role="alert">{pushError}</p>}
      <div className="expo-notifications-list">{isLoading && <p>Loading notifications…</p>}{!isLoading && notifications.length === 0 && <p>All caught up.</p>}{notifications.map(item => <button key={item.id} type="button" className={!item.readAt ? 'unread' : ''} onClick={() => openNotification(item)}><strong>{item.title}</strong><span>{item.body}</span><small>{new Date(item.createdAt).toLocaleString('en-PK', { day:'numeric',month:'short',hour:'numeric',minute:'2-digit' })}</small></button>)}</div>
      <button className="expo-notifications-all" type="button" onClick={() => { setOpen(false); navigate('/notifications'); }}>View all notifications</button>
    </div>}
  </div>;
}
