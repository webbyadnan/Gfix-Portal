import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getMyConversations,
  getUnreadTotal,
  createOrGetConversation,
  createOrGetDepartmentConversation,
  createGroupConversation,
  deleteGroupConversation,
  updateGroupConversation,
  addGroupMembers,
  removeGroupMember,
  leaveGroupConversation,
  promoteGroupAdmin,
  demoteGroupAdmin,
  getMessages,
  getConversation,
  sendMessage,
  editMessage,
  markRead,
  clearForMe,
  deleteForMe,
  clearConversation,
  reactToMessage,
  deleteMessage,
  deleteMessageForMe,
  searchMessages,
  togglePinMessage,
  getPinnedMessages,
} from '../controllers/conversations.controller';

const router = Router();

router.get('/', verifyToken, getMyConversations);
router.get('/unread/total', verifyToken, getUnreadTotal);
router.post('/', verifyToken, createOrGetConversation);
router.post('/department', verifyToken, createOrGetDepartmentConversation);
router.post('/groups', verifyToken, createGroupConversation);
router.patch('/:id', verifyToken, updateGroupConversation);
router.delete('/:id', verifyToken, deleteGroupConversation);
router.post('/:id/members', verifyToken, addGroupMembers);
router.delete('/:id/members/:userId', verifyToken, removeGroupMember);
router.post('/:id/leave', verifyToken, leaveGroupConversation);
router.post('/:id/admins', verifyToken, promoteGroupAdmin);
router.delete('/:id/admins/:userId', verifyToken, demoteGroupAdmin);
router.get('/:id', verifyToken, getConversation);
router.get('/:id/messages', verifyToken, getMessages);
router.get('/:id/messages/search', verifyToken, searchMessages);
router.get('/:id/pinned', verifyToken, getPinnedMessages);
router.post('/:id/messages', verifyToken, sendMessage);
router.patch('/:id/messages/:messageId', verifyToken, editMessage);
router.post('/:id/messages/:messageId/pin', verifyToken, togglePinMessage);
router.post('/:id/messages/:messageId/react', verifyToken, reactToMessage);
router.delete('/:id/messages/:messageId', verifyToken, deleteMessage);
router.post('/:id/messages/:messageId/delete-for-me', verifyToken, deleteMessageForMe);
router.patch('/:id/read', verifyToken, markRead);
router.post('/:id/clear-for-me', verifyToken, clearForMe);
router.post('/:id/delete-for-me', verifyToken, deleteForMe);
router.delete('/:id/clear', verifyToken, clearConversation);

export default router;
