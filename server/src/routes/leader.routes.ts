import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import { requireLeaderOrCoLeader } from '../middleware/requireLeader';
import {
  getLeaderDashboard, getTeamMembers, inviteTeamMember, updateTeamMember, removeTeamMember,
  getDeptTasks, getLeaderTask, updateLeaderTask, createLeaderTask, deleteLeaderTask,
  getLeaderReviewsOverview, createLeaderReview, getMemberDetail, approveTask, rejectTask,
  listCoLeadersForLeader, assignCoLeaderForLeader, revokeCoLeaderForLeader,
} from '../controllers/leader.controller';
import { getLeaderProjects, getLeaderProjectDetail, createLeaderProjectTask, updateLeaderProjectTask, updateLeaderProjectStatus, addLeaderProjectMember, removeLeaderProjectMember } from '../controllers/leaderProjects.controller';

const router = Router();

// Every leader route requires a valid token. Beyond that, routes split into
// two tiers: LEADER-only (team management, reviews, projects, Co-Leader
// appointment) and Leader-or-Co-Leader (task management) — see
// requireLeaderOrCoLeader for why this isn't one blanket router.use() guard.
router.use(verifyToken);

// GET /api/leader/dashboard
router.get('/dashboard', requireRole(['LEADER']), getLeaderDashboard);

// GET /api/leader/team/members — read access needed by Co-Leaders too (assignee picker)
router.get('/team/members', requireLeaderOrCoLeader, getTeamMembers);

// POST /api/leader/team/invite
router.post('/team/invite', requireRole(['LEADER']), inviteTeamMember);

// PATCH /api/leader/team/:userId
router.patch('/team/:userId', requireRole(['LEADER']), updateTeamMember);

// DELETE /api/leader/team/:userId
router.delete('/team/:userId', requireRole(['LEADER']), removeTeamMember);

// GET /api/leader/team/:userId
router.get('/team/:userId', requireRole(['LEADER']), getMemberDetail);

// ── Co-Leader appointment — the department's own Leader, not Co-Leaders themselves ──
// GET /api/leader/co-leaders
router.get('/co-leaders', requireRole(['LEADER']), listCoLeadersForLeader);
// POST /api/leader/co-leaders/:userId
router.post('/co-leaders/:userId', requireRole(['LEADER']), assignCoLeaderForLeader);
// DELETE /api/leader/co-leaders/:userId
router.delete('/co-leaders/:userId', requireRole(['LEADER']), revokeCoLeaderForLeader);

// ── Tasks — Leader or Co-Leader ──────────────────────────────────────────
// GET /api/leader/tasks
router.get('/tasks', requireLeaderOrCoLeader, getDeptTasks);

// POST /api/leader/tasks
router.post('/tasks', requireLeaderOrCoLeader, createLeaderTask);

// GET /api/leader/tasks/:id
router.get('/tasks/:id', requireLeaderOrCoLeader, getLeaderTask);

// PATCH /api/leader/tasks/:id
router.patch('/tasks/:id', requireLeaderOrCoLeader, updateLeaderTask);

// DELETE /api/leader/tasks/:id
router.delete('/tasks/:id', requireLeaderOrCoLeader, deleteLeaderTask);

// PATCH /api/leader/tasks/:id/approve
router.patch('/tasks/:id/approve', requireLeaderOrCoLeader, approveTask);

// PATCH /api/leader/tasks/:id/reject
router.patch('/tasks/:id/reject', requireLeaderOrCoLeader, rejectTask);



// GET /api/leader/reviews/overview
router.get('/reviews/overview', requireRole(['LEADER']), getLeaderReviewsOverview);

// POST /api/leader/reviews
router.post('/reviews', requireRole(['LEADER']), createLeaderReview);

// GET /api/leader/projects
router.get('/projects', requireRole(['LEADER']), getLeaderProjects);

// GET /api/leader/projects/:id
router.get('/projects/:id', requireRole(['LEADER']), getLeaderProjectDetail);

router.post('/projects/:id/members', requireRole(['LEADER']), addLeaderProjectMember);
router.delete('/projects/:id/members/:userId', requireRole(['LEADER']), removeLeaderProjectMember);

// POST /api/leader/projects/:id/tasks
router.post('/projects/:id/tasks', requireRole(['LEADER']), createLeaderProjectTask);

// PATCH /api/leader/projects/:id/tasks/:taskId
router.patch('/projects/:id/tasks/:taskId', requireRole(['LEADER']), updateLeaderProjectTask);

// PATCH /api/leader/projects/:id/status
router.patch('/projects/:id/status', requireRole(['LEADER']), updateLeaderProjectStatus);

export default router;
