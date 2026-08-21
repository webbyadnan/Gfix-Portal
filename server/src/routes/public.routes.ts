import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { verifyCertificate } from '../controllers/certificate.controller';

const router = Router();

// Rate limit: 30 requests per 15 minutes per IP — protects against scraping
// and brute-forcing reg_ids while being generous enough for real verification.
const verifyLimiter = rateLimit({
  standardHeaders: 'draft-8' as const,
  legacyHeaders: false,
  windowMs: 15 * 60 * 1000,  // 15 min rolling window
  limit: 30,
  message: {
    error: 'Too many verification requests. Please try again later.',
  },
});

// GET /api/public/verify/:regId
// No auth required — this is called by the main website (gfixdigital.com).
router.get('/verify/:regId', verifyLimiter, verifyCertificate);

export default router;
