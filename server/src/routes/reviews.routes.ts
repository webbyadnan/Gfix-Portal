import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyReviews } from '../controllers/reviews.controller';

const router = Router();

// GET /api/reviews/me
router.get('/me', verifyToken, getMyReviews);

export default router;
