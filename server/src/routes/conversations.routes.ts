import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getMyConversations,
  getUnreadTotal,
  createOrGetConversation,
  createOrGetDepartmentConversation,
  getMessages,
  getConversation,
  sendMessage,
  markRead,
  clearConversation,
} from '../controllers/conversations.controller';

const router = Router();

router.get('/', verifyToken, getMyConversations);
router.get('/unread/total', verifyToken, getUnreadTotal);
router.post('/', verifyToken, createOrGetConversation);
router.post('/department', verifyToken, createOrGetDepartmentConversation);
router.get('/:id', verifyToken, getConversation);
router.get('/:id/messages', verifyToken, getMessages);
router.post('/:id/messages', verifyToken, sendMessage);
router.patch('/:id/read', verifyToken, markRead);
router.delete('/:id/clear', verifyToken, clearConversation);

export default router;
