import { useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { notificationsApi, type AppNotification } from '../api/notifications';
import { setViewingEntity } from '../lib/entityViewing';

/**
 * Clears any unread notifications pointing at this entity once its page opens
 * and while the user remains actively viewing it.
 *
 * Viewing the entity counts as reading it. Whenever the user is on the entity page,
 * returns to the tab, or receives a new activity notification for this entity,
 * it is automatically marked as read and the badge count is updated.
 */
export function useClearEntityNotifications(entityId?: string) {
  const qc = useQueryClient();

  const clearNotifications = useCallback(() => {
    if (!entityId) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    notificationsApi
      .markEntityRead(entityId)
      .then(() => {
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'all'] });
      })
      .catch(() => {});
  }, [entityId, qc]);

  useEffect(() => {
    if (!entityId) return;

    setViewingEntity(entityId);
    clearNotifications();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        clearNotifications();
      }
    };

    const onNewNotification = (e: Event) => {
      const n = (e as CustomEvent).detail as AppNotification;
      if (n && n.entityId === entityId) {
        clearNotifications();
      }
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('new_notification', onNewNotification);

    return () => {
      setViewingEntity(null);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('new_notification', onNewNotification);
    };
  }, [entityId, clearNotifications]);
}

