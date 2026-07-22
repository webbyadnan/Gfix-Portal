// Client-side Web Push subscription flow.
//
// The VAPID public key is safe to embed (it's public by design). It can be
// overridden per-environment via VITE_VAPID_PUBLIC_KEY, otherwise the baked-in
// default is used so push works without extra Vercel config.
import { apiClient } from '../api/client';

const VAPID_PUBLIC_KEY =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ||
  'BG_z_fq4SzXNotwZDG1w3U20oqn_3DA9Fwzaem3UxarWOExqqzJSUBSUf41JujNV-H1YwvFj8uqwf_3udT7L9AQ';

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

// VAPID keys are URL-safe base64; PushManager wants a Uint8Array.
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

// Subscribe this device and send the subscription to the server. Assumes
// permission is already granted. Throws on real errors so callers can surface
// them (silent failure is what left iOS with zero subscriptions).
export async function subscribeToPush(): Promise<boolean> {
  if (!isPushSupported() || !VAPID_PUBLIC_KEY) return false;

  // Ensure a service worker is active before subscribing. On a freshly-installed
  // iOS PWA the initial registration may not have happened yet, so register it
  // here if needed, then wait until it's actually ready.
  let reg = await navigator.serviceWorker.getRegistration();
  if (!reg) {
    reg = await navigator.serviceWorker.register('/sw.js');
  }
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      // Cast: TS 6's generic Uint8Array<ArrayBufferLike> isn't structurally
      // assignable to BufferSource, but the value is a valid application key.
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
    });
  }

  await apiClient.post('/api/push/subscribe', sub.toJSON());
  return true;
}

// Ask for permission (if not decided) and subscribe when granted.
// Returns both the permission and whether a subscription was actually created,
// so the UI can tell the truth instead of always saying "enabled".
export async function ensurePushSubscribed(): Promise<{ permission: NotificationPermission; subscribed: boolean }> {
  if (!isPushSupported()) return { permission: 'denied', subscribed: false };

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  let subscribed = false;
  if (permission === 'granted') {
    subscribed = await subscribeToPush(); // may throw — caller catches
  }
  return { permission, subscribed };
}

export async function unsubscribeFromPush(): Promise<void> {
  if (!isPushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => {});
    await apiClient.post('/api/push/unsubscribe', { endpoint }).catch(() => {});
  }
}
