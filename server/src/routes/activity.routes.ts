import { Router } from 'express';
import { verifyToken, AuthRequest } from '../middleware/auth';
import { getActivityLog, getActivityFilters, getActivityStats } from '../controllers/activity.controller';

const router = Router();

function requireActivityAccess(req: AuthRequest, res: any, next: any) {
  if (req.userRole === 'CEO' || req.userRole === 'MD' || req.isOM || req.isSubOM) {
    return next();
  }
  return res.status(403).json({ message: 'Forbidden: Insufficient permissions' });
}

router.get('/', verifyToken, requireActivityAccess, getActivityLog);
router.get('/filters', verifyToken, requireActivityAccess, getActivityFilters);
router.get('/stats', verifyToken, requireActivityAccess, getActivityStats);

export default router;

