import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  acknowledgeSecurityNotice,
  changePassword,
  getMyProfile,
  getSecurityNoticeStatus,
  updateMyProfile,
} from '../controllers/profile.controller';

const router = Router();

router.get('/me', verifyToken, getMyProfile);
router.patch('/me', verifyToken, updateMyProfile);
router.post('/change-password', verifyToken, changePassword);
router.get('/notices/security-update-2026-11', verifyToken, getSecurityNoticeStatus);
router.post('/notices/security-update-2026-11/acknowledge', verifyToken, acknowledgeSecurityNotice);

export default router;
