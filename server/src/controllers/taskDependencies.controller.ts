import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";

// Assignee OR creator — the same two roles the rest of the system notifies
// about a task (see comments.controller.ts and tasks.controller.ts). Anything
// narrower strands those notifications on an access-denied page.
function canAccessTask(task: { assigneeId: string | null; createdById: string | null }, userId: string): boolean {
  return task.assigneeId === userId || task.createdById === userId;
}

// GET /api/tasks/:id/subtasks
export async function getSubtasks(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const parent = await prisma.task.findUnique({ where: { id }, select: { assigneeId: true, createdById: true } });
    if (!parent) { res.status(404).json({ message: "Task not found" }); return; }
    if (!canAccessTask(parent, userId)) { res.status(403).json({ message: "Access denied" }); return; }
    const subtasks = await prisma.task.findMany({ where: { parentTaskId: id }, include: { assignee: { select: { id: true, name: true, avatarUrl: true } }, createdBy: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } });
    res.json(subtasks);
  } catch (err) { console.error("[taskDeps/getSubtasks]", err); res.status(500).json({ message: "Internal server error" }); }
}

// POST /api/tasks/:id/subtasks
export async function createSubtask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const parentTaskId = req.params.id as string;
    const { title, description, assigneeId, dueDate, priority } = req.body as { title: string; description?: string; assigneeId?: string; dueDate?: string; priority?: number };
    if (!title?.trim()) { res.status(400).json({ message: "Title is required" }); return; }
    const parent = await prisma.task.findUnique({ where: { id: parentTaskId } });
    if (!parent) { res.status(404).json({ message: "Parent task not found" }); return; }
    if (!canAccessTask(parent, userId)) { res.status(403).json({ message: "Access denied" }); return; }
    const subtask = await prisma.task.create({ data: { title: title.trim(), description: description || null, parentTaskId, createdById: userId, assigneeId: assigneeId || parent.assigneeId || undefined, departmentId: parent.departmentId || undefined, priority: priority ?? 1, dueDate: dueDate ? new Date(dueDate) : null }, include: { assignee: { select: { id: true, name: true, avatarUrl: true } }, createdBy: { select: { id: true, name: true } } } });
    res.status(201).json(subtask);
  } catch (err) { console.error("[taskDeps/createSubtask]", err); res.status(500).json({ message: "Internal server error" }); }
}

// GET /api/tasks/:id/dependencies
export async function getDependencies(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const userId = req.userId!;
    const task = await prisma.task.findUnique({ where: { id }, select: { blockedBy: true, assigneeId: true, createdById: true } });
    if (!task) { res.status(404).json({ message: "Task not found" }); return; }
    if (!canAccessTask(task, userId)) { res.status(403).json({ message: "Access denied" }); return; }
    if (!task.blockedBy.length) { res.json([]); return; }
    const blockers = await prisma.task.findMany({ where: { id: { in: task.blockedBy } }, select: { id: true, title: true, status: true, priority: true, assignee: { select: { id: true, name: true, avatarUrl: true } } } });
    res.json(blockers);
  } catch (err) { console.error("[taskDeps/getDependencies]", err); res.status(500).json({ message: "Internal server error" }); }
}

// POST /api/tasks/:id/dependencies
export async function addDependency(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const userId = req.userId!;
    const { blockerTaskId } = req.body as { blockerTaskId: string };
    if (!blockerTaskId) { res.status(400).json({ message: "blockerTaskId is required" }); return; }
    if (blockerTaskId === id) { res.status(400).json({ message: "A task cannot depend on itself" }); return; }
    const blocker = await prisma.task.findUnique({ where: { id: blockerTaskId }, select: { blockedBy: true } });
    if (!blocker) { res.status(404).json({ message: "Blocker task not found" }); return; }
    if (blocker.blockedBy.includes(id)) { res.status(400).json({ message: "Circular dependency detected" }); return; }
    const task = await prisma.task.findUnique({ where: { id }, select: { blockedBy: true, assigneeId: true, createdById: true } });
    if (!task) { res.status(404).json({ message: "Task not found" }); return; }
    if (!canAccessTask(task, userId)) { res.status(403).json({ message: "Access denied" }); return; }
    if (task.blockedBy.includes(blockerTaskId)) { res.status(409).json({ message: "Dependency already exists" }); return; }
    const updated = await prisma.task.update({ where: { id }, data: { blockedBy: { push: blockerTaskId } }, select: { id: true, blockedBy: true } });
    res.json(updated);
  } catch (err) { console.error("[taskDeps/addDependency]", err); res.status(500).json({ message: "Internal server error" }); }
}

// DELETE /api/tasks/:id/dependencies/:blockerId
export async function removeDependency(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const blockerId = req.params.blockerId as string;
    const userId = req.userId!;
    const task = await prisma.task.findUnique({ where: { id }, select: { blockedBy: true, assigneeId: true, createdById: true } });
    if (!task) { res.status(404).json({ message: "Task not found" }); return; }
    if (!canAccessTask(task, userId)) { res.status(403).json({ message: "Access denied" }); return; }
    const updated = await prisma.task.update({ where: { id }, data: { blockedBy: task.blockedBy.filter((bid) => bid !== blockerId) }, select: { id: true, blockedBy: true } });
    res.json(updated);
  } catch (err) { console.error("[taskDeps/removeDependency]", err); res.status(500).json({ message: "Internal server error" }); }
}

// GET /api/project-tasks/:id/subtasks
export async function getProjectSubtasks(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const subtasks = await prisma.projectTask.findMany({ where: { parentTaskId: id }, include: { assignee: { select: { id: true, name: true, avatarUrl: true } } }, orderBy: { createdAt: "asc" } });
    res.json(subtasks);
  } catch (err) { console.error("[taskDeps/getProjectSubtasks]", err); res.status(500).json({ message: "Internal server error" }); }
}

// POST /api/project-tasks/:id/subtasks
export async function createProjectSubtask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const parentTaskId = req.params.id as string;
    const { title, description, assigneeId, dueDate, priority } = req.body as { title: string; description?: string; assigneeId?: string; dueDate?: string; priority?: string };
    if (!title?.trim()) { res.status(400).json({ message: "Title is required" }); return; }
    const parent = await prisma.projectTask.findUnique({ where: { id: parentTaskId } });
    if (!parent) { res.status(404).json({ message: "Parent task not found" }); return; }
    const subtask = await prisma.projectTask.create({ data: { title: title.trim(), description: description || null, parentTaskId, projectId: parent.projectId, assigneeId: assigneeId || parent.assigneeId, priority: (priority as any) || parent.priority, dueDate: dueDate ? new Date(dueDate) : null }, include: { assignee: { select: { id: true, name: true, avatarUrl: true } } } });
    res.status(201).json(subtask);
  } catch (err) { console.error("[taskDeps/createProjectSubtask]", err); res.status(500).json({ message: "Internal server error" }); }
}

// GET /api/project-tasks/:id/dependencies
export async function getProjectDependencies(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const task = await prisma.projectTask.findUnique({ where: { id }, select: { blockedBy: true } });
    if (!task) { res.status(404).json({ message: "Task not found" }); return; }
    if (!task.blockedBy.length) { res.json([]); return; }
    const blockers = await prisma.projectTask.findMany({ where: { id: { in: task.blockedBy } }, select: { id: true, title: true, status: true, priority: true, assignee: { select: { id: true, name: true, avatarUrl: true } } } });
    res.json(blockers);
  } catch (err) { console.error("[taskDeps/getProjectDependencies]", err); res.status(500).json({ message: "Internal server error" }); }
}

// POST /api/project-tasks/:id/dependencies
export async function addProjectDependency(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const { blockerTaskId } = req.body as { blockerTaskId: string };
    if (!blockerTaskId || blockerTaskId === id) { res.status(400).json({ message: "Invalid blockerTaskId" }); return; }
    const blocker = await prisma.projectTask.findUnique({ where: { id: blockerTaskId }, select: { blockedBy: true } });
    if (!blocker) { res.status(404).json({ message: "Blocker task not found" }); return; }
    if (blocker.blockedBy.includes(id)) { res.status(400).json({ message: "Circular dependency detected" }); return; }
    const task = await prisma.projectTask.findUnique({ where: { id }, select: { blockedBy: true } });
    if (!task) { res.status(404).json({ message: "Task not found" }); return; }
    if (task.blockedBy.includes(blockerTaskId)) { res.status(409).json({ message: "Dependency already exists" }); return; }
    const updated = await prisma.projectTask.update({ where: { id }, data: { blockedBy: { push: blockerTaskId } }, select: { id: true, blockedBy: true } });
    res.json(updated);
  } catch (err) { console.error("[taskDeps/addProjectDependency]", err); res.status(500).json({ message: "Internal server error" }); }
}

// DELETE /api/project-tasks/:id/dependencies/:blockerId
export async function removeProjectDependency(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const blockerId = req.params.blockerId as string;
    const task = await prisma.projectTask.findUnique({ where: { id }, select: { blockedBy: true } });
    if (!task) { res.status(404).json({ message: "Task not found" }); return; }
    const updated = await prisma.projectTask.update({ where: { id }, data: { blockedBy: task.blockedBy.filter((bid) => bid !== blockerId) }, select: { id: true, blockedBy: true } });
    res.json(updated);
  } catch (err) { console.error("[taskDeps/removeProjectDependency]", err); res.status(500).json({ message: "Internal server error" }); }
}
