// Web Push (VAPID) sender. Configured from env; a no-op if keys are absent so
// the app runs fine in environments where push isn't set up.
import webpush from 'web-push';
import { prisma } from './prisma';

const PUBLIC = process.env.VAPID_PUBLIC_KEY || '';
const PRIVATE = process.env.VAPID_PRIVATE_KEY || '';
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:notifications@gfixdigital.com';

let configured = false;
if (PUBLIC && PRIVATE) {
  try {
    webpush.setVapidDetails(SUBJECT, PUBLIC, PRIVATE);
    configured = true;
  } catch (err) {
    console.error('[webpush] invalid VAPID config:', (err as Error).message);
  }
}

export function isPushConfigured(): boolean {
  return configured;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

// Send a push to every device a user has registered. Fire-and-forget from the
// caller's perspective; dead subscriptions (404/410) are pruned automatically.
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  if (!configured) return;

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { notificationsEnabled: true } });
  if (!user || !user.notificationsEnabled) return;

  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  if (subs.length === 0) return;

  const data = JSON.stringify(payload);
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          data
        );
      } catch (err: any) {
        const code = err?.statusCode;
        if (code === 404 || code === 410) {
          // Subscription is gone (uninstalled / permission revoked) — remove it.
          await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        } else {
          console.error('[webpush] send failed:', code, err?.body || err?.message);
        }
      }
    })
  );
}
