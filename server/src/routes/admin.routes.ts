import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import type { AuthRequest } from '../middleware/auth';
import {
  assignRegId,
  updateBatch,
  listCertUsers,
  listLeaders,
  addCertificateReview,
  getCertificateReviews,
  deleteCertificateReview,
} from '../controllers/certificate.controller';

const router = Router();

// All admin certificate routes require authentication
router.use(verifyToken);

// Guard: CEO, MD, OM, or Sub-OM can manage certificates
const certAdmin = (req: AuthRequest, res: any, next: any) => {
  if (req.userRole === 'CEO' || req.userRole === 'MD' || req.isOM || req.isSubOM) {
    next();
  } else {
    res.status(403).json({ message: 'Forbidden: Certificate management requires CEO, MD, OM, or Sub-OM access.' });
  }
};

// Guard: Leaders, OM, CEO, MD can write certificate reviews
const canReview = (req: AuthRequest, res: any, next: any) => {
  if (req.userRole === 'CEO' || req.userRole === 'MD' || req.userRole === 'LEADER' || req.isOM) {
    next();
  } else {
    res.status(403).json({ message: 'Forbidden: Only Leaders, OM, CEO, and MD can write certificate reviews.' });
  }
};

// ─── Cert Management (CEO/MD/OM only) ───────────────────────────────────────

// GET  /api/admin/cert-users        — list all users with cert status
router.get('/cert-users', certAdmin, listCertUsers);

// GET  /api/admin/leaders           — list potential leaders for dropdown
router.get('/leaders', certAdmin, listLeaders);

// POST /api/admin/assign-reg-id     — generate and assign reg_id to a user
router.post('/assign-reg-id', certAdmin, assignRegId);

// PATCH /api/admin/update-batch     — set batch dates and leader for a user
router.patch('/update-batch', certAdmin, updateBatch);

// ─── Certificate Reviews (Leader/OM/CEO/MD) ─────────────────────────────────

// POST /api/admin/certificate-review      — add a new review
router.post('/certificate-review', canReview, addCertificateReview);

// GET  /api/admin/certificate-reviews/:userId — get reviews for a user
router.get('/certificate-reviews/:userId', canReview, getCertificateReviews);

// DELETE /api/admin/certificate-review/:reviewId — delete a review
router.delete('/certificate-review/:reviewId', canReview, deleteCertificateReview);

export default router;
