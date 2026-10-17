import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { getMyTasks, getTaskById, updateTaskStatus, bulkUpdateTaskStatus, cancelTask } from '../controllers/tasks.controller';

const router = Router();

// GET  /api/tasks                  — list (dashboard + task list page)
router.get('/',              verifyToken, getMyTasks);

// PATCH /api/tasks/bulk/status     — bulk move for many tasks in one call
// (Must be declared before '/:id/status' so it isn't shadowed by the :id param.)
router.patch('/bulk/status', verifyToken, bulkUpdateTaskStatus);

// GET  /api/tasks/:id              — single task detail (ownership checked inside)
router.get('/:id',           verifyToken, getTaskById);

// PATCH /api/tasks/:id/status      — move status forward, creates PointsLog if Done
router.patch('/:id/status',  verifyToken, updateTaskStatus);

// PATCH /api/tasks/:id/cancel     — cancel with a required reason
router.patch('/:id/cancel',  verifyToken, cancelTask);

// GET /api/tasks/users/:userId/overdue-status
import { getUserOverdueStatusController } from '../controllers/penalties.controller';
router.get('/users/:userId/overdue-status', verifyToken, getUserOverdueStatusController);

export default router;
