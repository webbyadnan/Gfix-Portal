import { useEffect } from 'react';
import { useAuth } from './useAuth';
import { useToast } from '../components/ui/Toast';
import type { AppNotification } from '../api/notifications';
import { isPushSupported, subscribeToPush } from '../lib/push';
import { isViewingTicket } from '../lib/supportViewing';
import { isViewingConversation } from '../lib/chatViewing';
import { isViewingEntity } from '../lib/entityViewing';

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
      // screen when the user is actively viewing that specific conversation,
      // so a redundant toast is suppressed.
      const isChatNotif =
        notification.type === 'CHAT_MESSAGE' || notification.type === 'CHAT_MENTION';
      const isWatchedChat = isChatNotif && isViewingConversation(notification.entityId);

      // Same reasoning for support: if this tab has that exact ticket open,
      // the message is already visible in the transcript.
      const isWatchedSupportMsg =
        notification.type === 'SUPPORT_MESSAGE' && isViewingTicket(notification.entityId);

      // Activity/comment on an entity the user is currently viewing on screen.
      const isWatchedEntity = isViewingEntity(notification.entityId);

      const isSuppressed = isWatchedChat || isWatchedSupportMsg || isWatchedEntity;

      if (!document.hidden && !isSuppressed) {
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

