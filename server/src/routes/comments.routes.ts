import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getTaskComments, createTaskComment, toggleTaskCommentReaction, editTaskComment, deleteTaskComment } from '../controllers/comments.controller';

const router = Router();

router.get('/:taskId/comments', verifyToken, getTaskComments);
router.post('/:taskId/comments', verifyToken, createTaskComment);
router.patch('/:taskId/comments/:commentId', verifyToken, editTaskComment);
router.delete('/:taskId/comments/:commentId', verifyToken, deleteTaskComment);
router.patch('/:taskId/comments/:commentId/react', verifyToken, toggleTaskCommentReaction);

export default router;
