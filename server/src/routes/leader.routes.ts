import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import { getLeaderDashboard, getTeamMembers, inviteTeamMember, getDeptTasks, getLeaderTask, updateLeaderTask, createLeaderTask, getLeaderAttendance, getLeaderReviewsOverview, createLeaderReview, getMemberDetail, approveTask, rejectTask } from '../controllers/leader.controller';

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

// PATCH /api/leader/tasks/:id/approve
router.patch('/tasks/:id/approve', approveTask);

// PATCH /api/leader/tasks/:id/reject
router.patch('/tasks/:id/reject', rejectTask);

// GET /api/leader/attendance
router.get('/attendance', getLeaderAttendance);

// GET /api/leader/reviews/overview
router.get('/reviews/overview', getLeaderReviewsOverview);

// POST /api/leader/reviews
router.post('/reviews', createLeaderReview);

export default router;
