import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { subscribe, unsubscribe } from '../controllers/push.controller';

const router = Router();

// POST /api/push/subscribe   — register this device for push
router.post('/subscribe', verifyToken, subscribe);
// POST /api/push/unsubscribe — remove a device
router.post('/unsubscribe', verifyToken, unsubscribe);

export default router;
