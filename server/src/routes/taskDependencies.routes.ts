import { Router } from "express";
import { verifyToken } from "../middleware/auth";
import {
  getSubtasks, createSubtask, getDependencies, addDependency, removeDependency,
} from "../controllers/taskDependencies.controller";
import {
  getProjectSubtasks, createProjectSubtask, getProjectDependencies,
  addProjectDependency, removeProjectDependency,
} from "../controllers/taskDependencies.controller";

const router = Router();
router.use(verifyToken);

// Regular tasks
router.get("/tasks/:id/subtasks", getSubtasks);
router.post("/tasks/:id/subtasks", createSubtask);
router.get("/tasks/:id/dependencies", getDependencies);
router.post("/tasks/:id/dependencies", addDependency);
router.delete("/tasks/:id/dependencies/:blockerId", removeDependency);

// Project tasks
router.get("/project-tasks/:id/subtasks", getProjectSubtasks);
router.post("/project-tasks/:id/subtasks", createProjectSubtask);
router.get("/project-tasks/:id/dependencies", getProjectDependencies);
router.post("/project-tasks/:id/dependencies", addProjectDependency);
router.delete("/project-tasks/:id/dependencies/:blockerId", removeProjectDependency);

export default router;
