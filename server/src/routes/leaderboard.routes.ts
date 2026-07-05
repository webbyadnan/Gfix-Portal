import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getLeaderboard } from '../controllers/leaderboard.controller';

const router = Router();

// GET /api/leaderboard
router.get('/', verifyToken, getLeaderboard);

export default router;
