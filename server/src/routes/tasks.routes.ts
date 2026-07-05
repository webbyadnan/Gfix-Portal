import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyTasks, getTaskById, updateTaskStatus } from '../controllers/tasks.controller';

const router = Router();

// GET  /api/tasks                  — list (dashboard + task list page)
router.get('/',              verifyToken, getMyTasks);

// GET  /api/tasks/:id              — single task detail (ownership checked inside)
router.get('/:id',           verifyToken, getTaskById);

// PATCH /api/tasks/:id/status      — move status forward, creates PointsLog if Done
router.patch('/:id/status',  verifyToken, updateTaskStatus);

export default router;
