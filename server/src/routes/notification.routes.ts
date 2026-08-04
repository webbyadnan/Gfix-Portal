import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  markEntityRead,
  clearAll,
} from '../controllers/notification.controller';

const router = Router();

router.get('/', verifyToken, getNotifications);
router.get('/unread-count', verifyToken, getUnreadCount);
router.patch('/:id/read', verifyToken, markAsRead);
router.post('/read-all', verifyToken, markAllAsRead);
router.post('/read-entity', verifyToken, markEntityRead);
router.delete('/', verifyToken, clearAll);

export default router;
