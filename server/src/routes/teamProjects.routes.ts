import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import { getTeamProjects, getTeamProjectDetail, updateTeamProjectTaskStatus } from '../controllers/teamProjects.controller';

const router = Router();

// Require TEAM or LEADER role
router.use(verifyToken);
router.use(requireRole(['TEAM', 'LEADER']));

// GET /api/team/projects
router.get('/', getTeamProjects);

// GET /api/team/projects/:id
router.get('/:id', getTeamProjectDetail);

// PATCH /api/team/projects/:id/tasks/:taskId/status
router.patch('/:id/tasks/:taskId/status', updateTeamProjectTaskStatus);

export default router;
