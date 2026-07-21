import { useEffect } from 'react';
import { useAuth } from './useAuth';
import { presenceApi } from '../api/presence';

const INTERVAL_MS = 30_000;

// Pings the server every 30s (and on focus/visibility) while the app is open,
// so other users can see this user as online. No-op when the tab is hidden.
export function usePresenceHeartbeat() {
  const { token } = useAuth();

  useEffect(() => {
    if (!token) return;

    const beat = () => {
      if (!document.hidden) presenceApi.heartbeat().catch(() => {});
    };

    beat(); // announce immediately on mount / login
    const id = setInterval(beat, INTERVAL_MS);
    const onVisible = () => { if (!document.hidden) beat(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', beat);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', beat);
    };
  }, [token]);
}
