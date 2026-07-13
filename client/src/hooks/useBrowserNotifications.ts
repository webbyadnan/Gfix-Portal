import { useEffect } from 'react';
import { getSocket } from '../lib/socketClient';
import { useAuth } from './useAuth';
import type { AppNotification } from '../api/notifications';

export function useBrowserNotifications() {
  const { token, user } = useAuth();

  useEffect(() => {
    if (!token || !user) return;
    if (!('Notification' in window)) return;

    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, [token, user]);

  useEffect(() => {
    if (!token) return;

    const handleNotification = (e: Event) => {
      const notification = (e as CustomEvent).detail as AppNotification;
      if (!('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      if (!document.hidden) return;

      const n = new Notification(notification.title, {
        body: notification.body,
        icon: '/favicon.ico',
        tag: notification.id,
      });

      n.onclick = () => {
        window.focus();
        if (notification.linkPath) {
          window.location.href = notification.linkPath;
        }
        n.close();
      };
    };

    window.addEventListener('new_notification', handleNotification);
    return () => {
      window.removeEventListener('new_notification', handleNotification);
    };
  }, [token]);
}
