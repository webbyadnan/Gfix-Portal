import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import { getActivityLog, getActivityFilters } from '../controllers/activity.controller';

const router = Router();

// Audit log is CEO/MD only.
router.get('/', verifyToken, requireRole(['CEO', 'MD']), getActivityLog);
router.get('/filters', verifyToken, requireRole(['CEO', 'MD']), getActivityFilters);

export default router;
