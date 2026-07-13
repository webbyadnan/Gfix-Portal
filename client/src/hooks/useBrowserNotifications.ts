import { useEffect } from 'react';
import { useAuth } from './useAuth';
import { useToast } from '../components/ui/Toast';
import type { AppNotification } from '../api/notifications';

export function useBrowserNotifications() {
  const { token, user } = useAuth();
  const { info } = useToast();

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

      // In-app toast when the tab is visible
      if (!document.hidden) {
        info(`${notification.title}: ${notification.body}`);
      }

      // OS browser notification when the tab is hidden
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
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
      }
    };

    window.addEventListener('new_notification', handleNotification);
    return () => {
      window.removeEventListener('new_notification', handleNotification);
    };
  }, [token, info]);
}
