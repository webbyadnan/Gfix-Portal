import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import {
  getProjectNotes,
  createProjectNote,
  updateProjectNote,
  deleteProjectNote,
  togglePinProjectNote,
} from '../controllers/projectNotes.controller';

const router = Router({ mergeParams: true });

router.get('/:projectId/notes', verifyToken, getProjectNotes);
router.post('/:projectId/notes', verifyToken, createProjectNote);
router.patch('/:projectId/notes/:noteId', verifyToken, updateProjectNote);
router.delete('/:projectId/notes/:noteId', verifyToken, deleteProjectNote);
router.patch('/:projectId/notes/:noteId/pin', verifyToken, togglePinProjectNote);

export default router;
