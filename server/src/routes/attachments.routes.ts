import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getTaskAttachments, uploadTaskAttachment, addDriveLink, deleteTaskAttachment } from '../controllers/taskAttachments.controller';
import { upload } from '../lib/upload';

const router = Router();

router.get('/:taskId/attachments', verifyToken, getTaskAttachments);
router.post('/:taskId/attachments/upload', verifyToken, upload.single('file'), uploadTaskAttachment);
router.post('/:taskId/attachments/drive-link', verifyToken, addDriveLink);
router.delete('/:taskId/attachments/:id', verifyToken, deleteTaskAttachment);

export default router;
