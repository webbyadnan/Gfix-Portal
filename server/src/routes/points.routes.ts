import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyPointsSummary } from '../controllers/points.controller';

const router = Router();

// GET /api/points/me/summary
router.get('/me/summary', verifyToken, getMyPointsSummary);

export default router;
