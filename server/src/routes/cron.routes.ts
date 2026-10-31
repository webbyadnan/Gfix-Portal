import { Router, Request, Response } from 'express';
import { logger } from '../lib/logger';
import { runInactivityCheck } from '../jobs/inactivityCheck';
import { runSupportAutoClose } from '../jobs/supportAutoClose';
import { runExpoOverdueCheck } from '../jobs/expoOverdue';
import { runExpoReminders } from '../jobs/expoReminders';

const router = Router();

/**
 * Serverless replacement for the setInterval-based schedulers in index.ts.
 *
 * On a persistent process (Render/Railway) those jobs self-schedule from
 * within the running server. Vercel has no persistent process — each request
 * is a fresh, short-lived invocation — so instead an external scheduler
 * (Vercel Cron on Pro, or a free service like cron-job.org / a GitHub Actions
 * schedule on Hobby) calls these routes on a timer. Both underlying jobs are
 * pure DB read/write with guarded UPDATEs, so being called more than once
 * concurrently, or slightly early/late, is safe by design — see the comments
 * in jobs/inactivityCheck.ts and jobs/supportAutoClose.ts.
 *
 * Protected by a shared secret rather than requireRole/verifyToken — the
 * caller here is a scheduler, not a logged-in user. Vercel's own Cron Jobs
 * send this same `Authorization: Bearer $CRON_SECRET` header automatically
 * when CRON_SECRET is set as an env var; an external scheduler needs it
 * configured as a custom header on the request it sends.
 */
function requireCronSecret(req: Request, res: Response, next: () => void): void {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    // Fails closed: an unconfigured secret must never mean "open to anyone".
    logger.error('[cron] CRON_SECRET is not set — refusing all cron requests');
    res.status(500).json({ message: 'Cron endpoint is not configured.' });
    return;
  }
  const header = req.headers.authorization;
  if (header !== `Bearer ${expected}`) {
    res.status(401).json({ message: 'Unauthorized' });
    return;
  }
  next();
}

router.use(requireCronSecret);

// POST/GET /api/cron/inactivity-check — call once a day
router.all('/inactivity-check', async (_req: Request, res: Response) => {
  try {
    await runInactivityCheck();
    res.json({ ok: true, job: 'inactivity-check', ranAt: new Date().toISOString() });
  } catch (err) {
    logger.error({ err }, '[cron] inactivity-check failed');
    res.status(500).json({ ok: false, message: 'Job failed' });
  }
});

// POST/GET /api/cron/support-auto-close — call every 60s
router.all('/support-auto-close', async (_req: Request, res: Response) => {
  try {
    await runSupportAutoClose();
    res.json({ ok: true, job: 'support-auto-close', ranAt: new Date().toISOString() });
  } catch (err) {
    logger.error({ err }, '[cron] support-auto-close failed');
    res.status(500).json({ ok: false, message: 'Job failed' });
  }
});
router.all('/expo-overdue', async (_req: Request, res: Response) => {
  try { await runExpoOverdueCheck(); res.json({ ok: true, job: 'expo-overdue' }); }
  catch (err) { logger.error({ err }, '[cron] expo-overdue failed'); res.status(500).json({ ok: false }); }
});
router.all('/expo-reminders', async (_req: Request, res: Response) => {
  try { await runExpoReminders(); res.json({ ok: true, job: 'expo-reminders' }); }
  catch (err) { logger.error({ err }, '[cron] expo-reminders failed'); res.status(500).json({ ok: false }); }
});

export default router;
