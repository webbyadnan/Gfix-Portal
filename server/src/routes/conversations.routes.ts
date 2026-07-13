import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getMyConversations,
  getUnreadTotal,
  createOrGetConversation,
  createOrGetDepartmentConversation,
  getMessages,
  getConversation,
} from '../controllers/conversations.controller';

const router = Router();

router.get('/', verifyToken, getMyConversations);
router.get('/unread/total', verifyToken, getUnreadTotal);
router.post('/', verifyToken, createOrGetConversation);
router.post('/department', verifyToken, createOrGetDepartmentConversation);
router.get('/:id', verifyToken, getConversation);
router.get('/:id/messages', verifyToken, getMessages);

export default router;
