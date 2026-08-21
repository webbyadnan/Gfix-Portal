import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { verifyCertificate, listPublicCertificates } from '../controllers/certificate.controller';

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

// Master All Certificates List Endpoint
// GET /api/public/certificates
router.get('/certificates', verifyLimiter, listPublicCertificates);

// Master Single Verification Endpoint (Query param e.g. ?id=... or ?email=...)
// GET /api/public/verify
router.get('/verify', verifyLimiter, verifyCertificate);

// Master Single Verification Endpoint (Path param e.g. /verify/GFX-2026-0001 or /verify/user@gfixdigital.com)
// GET /api/public/verify/:identifier
router.get('/verify/:identifier', verifyLimiter, verifyCertificate);

export default router;
