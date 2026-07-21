// Shared presence formatting. "Online" = seen within the last minute; otherwise
// a human "last seen …" label.
const ONLINE_WINDOW_MS = 60_000;

export function isOnlineFrom(lastSeenAt: string | null | undefined): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < ONLINE_WINDOW_MS;
}

export function lastSeenLabel(lastSeenAt: string | null | undefined): string {
  if (!lastSeenAt) return 'Offline';
  const ms = Date.now() - new Date(lastSeenAt).getTime();
  if (ms < ONLINE_WINDOW_MS) return 'Online';
  const m = Math.floor(ms / 60000);
  if (m < 60) return `last seen ${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `last seen ${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `last seen ${d}d ago`;
  return `last seen ${new Date(lastSeenAt).toLocaleDateString([], { day: '2-digit', month: 'short' })}`;
}
