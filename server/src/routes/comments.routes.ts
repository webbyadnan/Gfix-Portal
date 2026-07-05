import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getTaskComments, createTaskComment } from '../controllers/comments.controller';

const router = Router();

router.get('/:taskId/comments', verifyToken, getTaskComments);
router.post('/:taskId/comments', verifyToken, createTaskComment);

export default router;
