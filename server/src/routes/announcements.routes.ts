import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyAnnouncements, getAnnouncementById, createAnnouncement, deleteAnnouncement } from '../controllers/announcements.controller';

const router = Router();

// GET /api/announcements/me
router.get('/me', verifyToken, getMyAnnouncements);

// GET /api/announcements/:id
router.get('/:id', verifyToken, getAnnouncementById);

// POST /api/announcements (Currently LEADER only for department announcements)
router.post('/', verifyToken, createAnnouncement);

// DELETE /api/announcements/:id
router.delete('/:id', verifyToken, deleteAnnouncement);

export default router;
