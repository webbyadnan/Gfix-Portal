// Feature flags API:
//   GET  /api/flags            — everyone reads (client uses to hide features)
//   GET  /api/flags/admin      — CEO/MD: full list with labels + descriptions
//   PATCH /api/flags/admin     — CEO/MD: toggle a flag

import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import { FEATURE_FLAGS, getAllFlags, setFlag, findFlagNameByKey } from '../lib/featureFlags';
import type { AuthRequest } from '../middleware/auth';

const router = Router();

// Public (authed) — just { key: bool } so the client can guard UI cheaply.
router.get('/', verifyToken, async (_req: AuthRequest, res, next) => {
  try {
    res.json(await getAllFlags());
  } catch (err) { next(err); }
});

// Admin-only — full metadata for the settings page.
router.get('/admin', verifyToken, requireRole(['CEO', 'MD']), async (_req: AuthRequest, res, next) => {
  try {
    const values = await getAllFlags();
    const items = Object.values(FEATURE_FLAGS).map((meta) => ({
      key: meta.key,
      label: meta.label,
      description: meta.description,
      default: meta.default,
      value: values[meta.key],
    }));
    res.json({ items });
  } catch (err) { next(err); }
});

router.patch('/admin', verifyToken, requireRole(['CEO', 'MD']), async (req: AuthRequest, res, next) => {
  try {
    const { key, value } = req.body as { key: string; value: boolean };
    if (typeof key !== 'string' || typeof value !== 'boolean') {
      res.status(400).json({ message: 'key (string) and value (boolean) are required.' });
      return;
    }
    const name = findFlagNameByKey(key);
    if (!name) {
      res.status(404).json({ message: 'Unknown feature flag key.' });
      return;
    }
    await setFlag(name, value);
    res.json({ key, value });
  } catch (err) { next(err); }
});

export default router;
