import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import { getLeaderDashboard, getTeamMembers, inviteTeamMember, updateTeamMember, removeTeamMember, getDeptTasks, getLeaderTask, updateLeaderTask, createLeaderTask, deleteLeaderTask, getLeaderReviewsOverview, createLeaderReview, getMemberDetail, approveTask, rejectTask } from '../controllers/leader.controller';
import { getLeaderProjects, getLeaderProjectDetail, createLeaderProjectTask, updateLeaderProjectTask, updateLeaderProjectStatus } from '../controllers/leaderProjects.controller';

const router = Router();

// Apply verifyToken and requireRole to all leader routes
router.use(verifyToken);
router.use(requireRole(['LEADER']));

// GET /api/leader/dashboard
router.get('/dashboard', getLeaderDashboard);

// GET /api/leader/team/members
router.get('/team/members', getTeamMembers);

// POST /api/leader/team/invite
router.post('/team/invite', inviteTeamMember);

// PATCH /api/leader/team/:userId
router.patch('/team/:userId', updateTeamMember);

// DELETE /api/leader/team/:userId
router.delete('/team/:userId', removeTeamMember);

// GET /api/leader/team/:userId
router.get('/team/:userId', getMemberDetail);

// GET /api/leader/tasks
router.get('/tasks', getDeptTasks);

// POST /api/leader/tasks
router.post('/tasks', createLeaderTask);

// GET /api/leader/tasks/:id
router.get('/tasks/:id', getLeaderTask);

// PATCH /api/leader/tasks/:id
router.patch('/tasks/:id', updateLeaderTask);

// DELETE /api/leader/tasks/:id
router.delete('/tasks/:id', deleteLeaderTask);

// PATCH /api/leader/tasks/:id/approve
router.patch('/tasks/:id/approve', approveTask);

// PATCH /api/leader/tasks/:id/reject
router.patch('/tasks/:id/reject', rejectTask);



// GET /api/leader/reviews/overview
router.get('/reviews/overview', getLeaderReviewsOverview);

// POST /api/leader/reviews
router.post('/reviews', createLeaderReview);

// GET /api/leader/projects
router.get('/projects', getLeaderProjects);

// GET /api/leader/projects/:id
router.get('/projects/:id', getLeaderProjectDetail);

// POST /api/leader/projects/:id/tasks
router.post('/projects/:id/tasks', createLeaderProjectTask);

// PATCH /api/leader/projects/:id/tasks/:taskId
router.patch('/projects/:id/tasks/:taskId', updateLeaderProjectTask);

// PATCH /api/leader/projects/:id/status
router.patch('/projects/:id/status', updateLeaderProjectStatus);

export default router;
