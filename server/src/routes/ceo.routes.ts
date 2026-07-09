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
  getAttendance,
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
  updateProjectTask
} from '../controllers/ceo.controller';

const router = Router();

// Apply token verification to all routes first
router.use(verifyToken);

// Dashboard is accessible to CEO and MD
router.get('/dashboard', requireRole(['CEO', 'MD']), getCeoDashboard);

// The rest of the routes are accessible to CEO and MD
const execAuth = requireRole(['CEO', 'MD']);

// GET /api/ceo/departments
router.get('/departments', execAuth, getDepartments);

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
router.get('/tasks', execAuth, getTasks);

// GET /api/ceo/tasks/:id
router.get('/tasks/:id', execAuth, getTaskById);

// GET /api/ceo/attendance
router.get('/attendance', execAuth, getAttendance);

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

export default router;
