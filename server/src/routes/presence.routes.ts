import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { heartbeat, getPresence } from '../controllers/presence.controller';

const router = Router();

// POST /api/presence/heartbeat — mark the caller as active now
router.post('/heartbeat', verifyToken, heartbeat);
// GET  /api/presence?userIds=a,b — last-seen timestamps for the given users
router.get('/', verifyToken, getPresence);

export default router;
