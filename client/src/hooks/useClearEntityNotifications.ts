import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '../api/notifications';

/**
 * Clears any unread notifications pointing at this entity once its page opens.
 *
 * Viewing the thing a notification is about is what "reading" it means. Without
 * this the bell kept a badge for a task or announcement the user had already
 * opened, and the only way to clear it was to hunt down that exact row in the
 * notifications list.
 */
export function useClearEntityNotifications(entityId?: string) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!entityId) return;
    let cancelled = false;

    notificationsApi
      .markEntityRead(entityId)
      .then(() => {
        // Only refresh the badge if something was actually cleared-ish; the
        // call is cheap and idempotent, so refreshing unconditionally is fine
        // and avoids a stale count.
        if (cancelled) return;
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
      })
      // A failure here must never disrupt the page the user came to read.
      .catch(() => {});

    return () => { cancelled = true; };
  }, [entityId, qc]);
}
