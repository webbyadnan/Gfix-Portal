import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getMyChannels,
  getMessages,
  postMessage,
  markChannelRead,
  getUnreadTotal,
  getMessageableUsers,
  createOrGetDm,
  addReaction,
  removeReaction,
  getReactions,
  clearChannelMessages,
  leaveChannel,
  deleteMessage,
  deleteMessageForMe,
} from '../controllers/chat.controller';

const router = Router();

router.get('/channels/me', verifyToken, getMyChannels);
router.get('/unread-total', verifyToken, getUnreadTotal);
router.get('/users', verifyToken, getMessageableUsers);
router.post('/dm', verifyToken, createOrGetDm);
router.get('/channels/:channelId/messages', verifyToken, getMessages);
router.post('/channels/:channelId/messages', verifyToken, postMessage);
router.patch('/channels/:channelId/read', verifyToken, markChannelRead);
router.delete('/channels/:channelId/messages', verifyToken, clearChannelMessages);
router.delete('/channels/:channelId/members', verifyToken, leaveChannel);
router.delete('/messages/:messageId', verifyToken, deleteMessage);
router.post('/messages/:messageId/delete-for-me', verifyToken, deleteMessageForMe);

router.get('/messages/:messageId/reactions', verifyToken, getReactions);
router.post('/messages/:messageId/reactions', verifyToken, addReaction);
router.delete('/messages/:messageId/reactions/:emoji', verifyToken, removeReaction);

export default router;
