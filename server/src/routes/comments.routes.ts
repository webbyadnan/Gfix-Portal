import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getTaskComments, createTaskComment, toggleTaskCommentReaction } from '../controllers/comments.controller';

const router = Router();

router.get('/:taskId/comments', verifyToken, getTaskComments);
router.post('/:taskId/comments', verifyToken, createTaskComment);
router.patch('/:taskId/comments/:commentId/react', verifyToken, toggleTaskCommentReaction);

export default router;
