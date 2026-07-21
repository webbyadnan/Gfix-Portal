import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

// POST /api/presence/heartbeat — the client calls this every ~30s while the app
// is open/visible. Online status is derived from how recently lastSeenAt was set.
export async function heartbeat(req: AuthRequest, res: Response): Promise<void> {
  try {
    await prisma.user.update({
      where: { id: req.userId! },
      data: { lastSeenAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('[presence/heartbeat]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/presence?userIds=a,b,c — last-seen timestamps for the given users.
// Used to keep the open chat header's online/last-seen state fresh.
export async function getPresence(req: AuthRequest, res: Response): Promise<void> {
  try {
    const ids = String(req.query.userIds || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length === 0) {
      res.json({});
      return;
    }
    const users = await prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, lastSeenAt: true },
    });
    const map: Record<string, string | null> = {};
    for (const u of users) map[u.id] = u.lastSeenAt ? u.lastSeenAt.toISOString() : null;
    res.json(map);
  } catch (err) {
    console.error('[presence/get]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
