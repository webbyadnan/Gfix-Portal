import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getMyAnnouncements,
  getAnnouncementById,
  createAnnouncement,
  deleteAnnouncement,
  markAllAsRead,
  markAnnouncementAsRead,
  clearAll,
  togglePinAnnouncement,
} from '../controllers/announcements.controller';

const router = Router();

// GET /api/announcements/me
router.get('/me', verifyToken, getMyAnnouncements);

// POST /api/announcements/read-all
router.post('/read-all', verifyToken, markAllAsRead);

// DELETE /api/announcements (clear all for current user)
router.delete('/', verifyToken, clearAll);

// GET /api/announcements/:id
router.get('/:id', verifyToken, getAnnouncementById);

// POST /api/announcements/:id/read
router.post('/:id/read', verifyToken, markAnnouncementAsRead);
router.patch('/:id/read', verifyToken, markAnnouncementAsRead);

// POST /api/announcements (Currently LEADER only for department announcements)
router.post('/', verifyToken, createAnnouncement);

// DELETE /api/announcements/:id
router.delete('/:id', verifyToken, deleteAnnouncement);

// PATCH /api/announcements/:id/pin
router.patch('/:id/pin', verifyToken, togglePinAnnouncement);

export default router;
