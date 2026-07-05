import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyProfile, updateMyProfile } from '../controllers/profile.controller';

const router = Router();

router.get('/me', verifyToken, getMyProfile);
router.patch('/me', verifyToken, updateMyProfile);

export default router;
