import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth';
import {
  getCeoDashboard,
  getDepartments,
  createDepartment,
  getDepartmentDetail,
  updateDepartment,
  deleteDepartment,
  assignLead,
  getPeople,
  inviteUser,
  updateUserStatus,
  updateUser,
  deleteUser,
  getTasks,
  getTaskById,
  createCeoTask,
  updateCeoTask,
  deleteCeoTask,
  approveCeoTask,
  rejectCeoTask,


  getReviews,
  getReviewById,
  getChannels,
  getAllActiveUsers,
  getCeoProjects,
  createProject,
  getProjectDetail,
  updateProject,
  updateProjectStatus,
  addProjectMember,
  removeProjectMember,
  changeProjectLeader,
  createProjectTask,
  updateProjectTask,
  getCurrentOM,
  assignOM,
  revokeOM,
  listSubOMs,
  assignSubOM,
  revokeSubOM,
  listSupportAgents,
  assignSupportAgent,
  revokeSupportAgent,
  listCoLeaders,
  assignCoLeader,
  revokeCoLeader,
  getMaintenanceStatus,
  setMaintenanceStatus,
  deleteProject,
} from '../controllers/ceo.controller';
import {
  getSlackSettings,
  updateSlackSettings,
  testSlackConnection,
} from '../controllers/slack.controller';

const router = Router();

// Apply token verification to all routes first
router.use(verifyToken);

// Dashboard is accessible to CEO and MD
router.get('/dashboard', requireRole(['CEO', 'MD']), getCeoDashboard);

// The rest of the routes are accessible to CEO and MD
const execAuth = requireRole(['CEO', 'MD']);
const execOrOM = (req: any, res: any, next: any) => {
  if (req.userRole === 'CEO' || req.userRole === 'MD' || req.isOM || req.isSubOM) {
    next();
  } else {
    res.status(403).json({ message: 'Forbidden: Insufficient permissions' });
  }
};

// GET /api/ceo/departments
router.get('/departments', execOrOM, getDepartments);

// POST /api/ceo/departments
router.post('/departments', execAuth, createDepartment);

// GET /api/ceo/departments/:id
router.get('/departments/:id', execAuth, getDepartmentDetail);

// PATCH /api/ceo/departments/:id
router.patch('/departments/:id', execAuth, updateDepartment);

// DELETE /api/ceo/departments/:id
router.delete('/departments/:id', execAuth, deleteDepartment);

// POST /api/ceo/departments/:id/assign-lead
// Judgment call: MD is permitted to assign leads. Since MD has cross-departmental operational oversight, managing department leadership falls squarely in their purview.
router.post('/departments/:id/assign-lead', execAuth, assignLead);

// GET /api/ceo/people
router.get('/people', execAuth, getPeople);

// POST /api/ceo/people/invite
router.post('/people/invite', execAuth, inviteUser);

// PATCH /api/ceo/people/:userId/status
router.patch('/people/:userId/status', execAuth, updateUserStatus);

// PATCH /api/ceo/people/:userId
router.patch('/people/:userId', execAuth, updateUser);

// DELETE /api/ceo/people/:userId
router.delete('/people/:userId', execAuth, deleteUser);

// GET /api/ceo/tasks
router.get('/tasks', execOrOM, getTasks);

// POST /api/ceo/tasks
router.post('/tasks', execOrOM, createCeoTask);

// GET /api/ceo/tasks/:id
router.get('/tasks/:id', execOrOM, getTaskById);

// PATCH /api/ceo/tasks/:id
router.patch('/tasks/:id', execOrOM, updateCeoTask);

// DELETE /api/ceo/tasks/:id
router.delete('/tasks/:id', execOrOM, deleteCeoTask);

// PATCH /api/ceo/tasks/:id/approve
router.patch('/tasks/:id/approve', execOrOM, approveCeoTask);

// PATCH /api/ceo/tasks/:id/reject
router.patch('/tasks/:id/reject', execOrOM, rejectCeoTask);




// GET /api/ceo/reviews
router.get('/reviews', execAuth, getReviews);

// GET /api/ceo/reviews/:id
router.get('/reviews/:id', execAuth, getReviewById);

// GET /api/ceo/chat/channels
router.get('/chat/channels', execAuth, getChannels);

// ─── Projects ───────────────────────────────────────────────────────────────
router.get('/users/all', execAuth, getAllActiveUsers);
router.get('/projects', execAuth, getCeoProjects);
router.post('/projects', execAuth, createProject);
router.get('/projects/:id', execAuth, getProjectDetail);
router.patch('/projects/:id', execAuth, updateProject);
router.patch('/projects/:id/status', execAuth, updateProjectStatus);
router.post('/projects/:id/members', execAuth, addProjectMember);
router.delete('/projects/:id/members/:userId', execAuth, removeProjectMember);
router.patch('/projects/:id/leader', execAuth, changeProjectLeader);
router.post('/projects/:id/tasks', execAuth, createProjectTask);
router.patch('/projects/:id/tasks/:taskId', execAuth, updateProjectTask);
router.delete('/projects/:id', execAuth, deleteProject);

// ─── Operations Manager (CEO-only) ──────────────────────────────────────────
const ceoOnly = requireRole(['CEO']);
router.get('/om/current',   ceoOnly, getCurrentOM);
router.patch('/om/assign',  ceoOnly, assignOM);
router.patch('/om/revoke',  ceoOnly, revokeOM);
router.get('/sub-om/list',     ceoOnly, listSubOMs);
router.patch('/sub-om/assign', ceoOnly, assignSubOM);
router.patch('/sub-om/revoke', ceoOnly, revokeSubOM);

// Support Agents: the queue only, appointed by the CEO for cover.
router.get('/support-agent/list',     ceoOnly, listSupportAgents);
router.patch('/support-agent/assign', ceoOnly, assignSupportAgent);
router.patch('/support-agent/revoke', ceoOnly, revokeSupportAgent);

// Co-Leaders: task-only leader powers, scoped to one department. The
// department's own Leader can also appoint/revoke these — see
// /api/leader/co-leaders in leader.routes.ts.
router.get('/co-leader/list',     ceoOnly, listCoLeaders);
router.patch('/co-leader/assign', ceoOnly, assignCoLeader);
router.patch('/co-leader/revoke', ceoOnly, revokeCoLeader);

// ─── Settings / Maintenance ─────────────────────────────────────────────────
router.get('/settings/maintenance', execAuth, getMaintenanceStatus);
router.post('/settings/maintenance', execAuth, setMaintenanceStatus);

// ─── Settings / Slack Integration ───────────────────────────────────────────
router.get('/settings/slack', execAuth, getSlackSettings);
router.post('/settings/slack', execAuth, updateSlackSettings);
router.post('/settings/slack/test', execAuth, testSlackConnection);

// ─── Settings / Overdue & Penalties (Tiers 1, 2, 3, 4) ──────────────────────
import {
  getPenaltySettingsController,
  updatePenaltySettingsController,
  getPenaltiesListController,
  waivePenaltyController,
  runOverdueSweepController,
  getUserOverdueStatusController,
} from '../controllers/penalties.controller';

router.get('/penalties/settings', execAuth, getPenaltySettingsController);
router.patch('/penalties/settings', execAuth, updatePenaltySettingsController);
router.get('/penalties', execAuth, getPenaltiesListController);
router.patch('/penalties/:id/waive', execAuth, waivePenaltyController);
router.post('/penalties/run-sweep', execAuth, runOverdueSweepController);
router.get('/users/:userId/overdue-status', execAuth, getUserOverdueStatusController);

export default router;
