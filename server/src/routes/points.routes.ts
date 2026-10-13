import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyPointsSummary, getMyMonthlyPoints } from '../controllers/points.controller';

const router = Router();

// GET /api/points/me/summary
router.get('/me/summary', verifyToken, getMyPointsSummary);

// GET /api/points/me/monthly
router.get('/me/monthly', verifyToken, getMyMonthlyPoints);

export default router;
