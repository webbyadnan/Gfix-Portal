import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyProfile, updateMyProfile, changePassword } from '../controllers/profile.controller';

const router = Router();

router.get('/me', verifyToken, getMyProfile);
router.patch('/me', verifyToken, updateMyProfile);
router.post('/change-password', verifyToken, changePassword);

export default router;
