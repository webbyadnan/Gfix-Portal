import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

// POST /api/push/subscribe — store (or refresh) this device's push subscription.
// Body is the JSON from PushSubscription.toJSON(): { endpoint, keys: { p256dh, auth } }.
export async function subscribe(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { endpoint, keys } = req.body as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
    };

    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      res.status(400).json({ message: 'Invalid subscription payload' });
      return;
    }

    // endpoint is unique — upsert so re-subscribing (or a subscription that moved
    // to a different user on a shared device) is handled cleanly.
    await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: {
        userId,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: (req.headers['user-agent'] as string) || null,
      },
      update: {
        userId,
        p256dh: keys.p256dh,
        auth: keys.auth,
      },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('[push/subscribe]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/push/unsubscribe — remove a subscription (e.g. user turned push off).
export async function unsubscribe(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { endpoint } = req.body as { endpoint?: string };
    if (endpoint) {
      await prisma.pushSubscription.deleteMany({ where: { endpoint } });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[push/unsubscribe]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
