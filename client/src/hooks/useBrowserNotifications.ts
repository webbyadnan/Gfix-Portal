import { useEffect } from 'react';
import { useAuth } from './useAuth';
import { useToast } from '../components/ui/Toast';
import type { AppNotification } from '../api/notifications';
import { isPushSupported, subscribeToPush } from '../lib/push';

export function useBrowserNotifications() {
  const { token, user } = useAuth();
  const { info } = useToast();

  useEffect(() => {
    if (!token || !user) return;
    if (!isPushSupported()) return;

    // If the user has already granted permission, (re)register this device for
    // web push silently — covers new logins / new devices. First-time opt-in is
    // driven by the explicit "Enable notifications" button in the Topbar so the
    // permission prompt fires from a real user gesture (required by Safari/iOS).
    if (Notification.permission === 'granted') {
      subscribeToPush().catch(() => {});
    }
  }, [token, user]);

  useEffect(() => {
    if (!token) return;

    const handleNotification = (e: Event) => {
      const notification = (e as CustomEvent).detail as AppNotification;

      // In-app toast when the tab is visible. Chat messages are already on
      // screen when the user is in a chat, so a redundant toast is skipped
      // (the unread badge and notification list still update).
      const isChatNotif =
        notification.type === 'CHAT_MESSAGE' || notification.type === 'CHAT_MENTION';
      const isOnChatPage = window.location.pathname.includes('/chat');

      if (!document.hidden && !(isOnChatPage && isChatNotif)) {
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
