import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  addProjectFileLink,
  deleteProjectFile,
  deleteProjectFileLink,
  downloadProjectFile,
  getProjectFileLinks,
  getProjectFiles,
  loadProjectAccess,
  projectFilesUpload,
  uploadProjectFiles,
} from '../controllers/projectFiles.controller';

const router = Router({ mergeParams: true });

router.get('/:projectId/files', verifyToken, loadProjectAccess, getProjectFiles);
router.post(
  '/:projectId/files',
  verifyToken,
  loadProjectAccess,
  projectFilesUpload,
  uploadProjectFiles,
);
router.get(
  '/:projectId/files/:fileId/download',
  verifyToken,
  loadProjectAccess,
  downloadProjectFile,
);
router.delete('/:projectId/files/:fileId', verifyToken, loadProjectAccess, deleteProjectFile);

router.get('/:projectId/file-links', verifyToken, loadProjectAccess, getProjectFileLinks);
router.post('/:projectId/file-links', verifyToken, loadProjectAccess, addProjectFileLink);
router.delete(
  '/:projectId/file-links/:linkId',
  verifyToken,
  loadProjectAccess,
  deleteProjectFileLink,
);

export default router;
