import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyStreak, checkIn, checkOut, getMyHistory } from '../controllers/attendance.controller';

const router = Router();

// GET  /api/attendance/me/streak   — dashboard 7-day dots + today's state
router.get('/me/streak',   verifyToken, getMyStreak);

// GET  /api/attendance/me/history  — history page, filtered by month
router.get('/me/history',  verifyToken, getMyHistory);

// POST /api/attendance/checkin
router.post('/checkin',    verifyToken, checkIn);

// POST /api/attendance/checkout
router.post('/checkout',   verifyToken, checkOut);

export default router;
