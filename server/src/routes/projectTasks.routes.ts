import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getProjectTaskDetail,
  updateProjectTaskStatus,
  approveProjectTask,
  rejectProjectTask,
  getProjectTaskComments,
  createProjectTaskComment,
  toggleProjectTaskCommentReaction,
  editProjectTaskComment,
  deleteProjectTaskComment,
  getProjectTaskAttachments,
  uploadProjectTaskAttachment,
  addProjectTaskDriveLink,
  deleteProjectTaskAttachment,
  cancelProjectTask,
  deleteProjectTask,
} from '../controllers/projectTasks.controller';
import { upload } from '../lib/upload';

const router = Router();

router.use(verifyToken);

// Task detail
router.get('/:taskId',                          getProjectTaskDetail);
router.delete('/:taskId',                       deleteProjectTask);

// Status (assignee moves TODO→IN_PROGRESS→PENDING_APPROVAL; leader approves/rejects/cancels)
router.patch('/:taskId/status',                 updateProjectTaskStatus);
router.patch('/:taskId/approve',                approveProjectTask);
router.patch('/:taskId/reject',                 rejectProjectTask);
router.patch('/:taskId/cancel',                 cancelProjectTask);

// Comments
router.get('/:taskId/comments',                 getProjectTaskComments);
router.post('/:taskId/comments',                createProjectTaskComment);
router.patch('/:taskId/comments/:commentId/react', toggleProjectTaskCommentReaction);
router.patch('/:taskId/comments/:commentId',       editProjectTaskComment);
router.delete('/:taskId/comments/:commentId',      deleteProjectTaskComment);

// Attachments
router.get('/:taskId/attachments',              getProjectTaskAttachments);
router.post('/:taskId/attachments/upload',      upload.single('file'), uploadProjectTaskAttachment);
router.post('/:taskId/attachments/drive-link',  addProjectTaskDriveLink);
router.delete('/:taskId/attachments/:id',       deleteProjectTaskAttachment);

export default router;
