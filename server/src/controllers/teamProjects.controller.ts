import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { sendTaskAssignmentEmail } from '../lib/mailer';
import { logActivity, ACTIVITY_ACTIONS } from '../lib/activityLog';
import { createNotification, roleBasePath } from '../lib/notifications';

// Helper to compute and update project progress
async function recomputeProjectProgress(tx: any, projectId: string): Promise<number> {
  const totalTasks = await tx.projectTask.count({
    where: { projectId, status: { not: 'CANCELLED' } }
  });

  if (totalTasks === 0) {
    await tx.project.update({
      where: { id: projectId },
      data: { progress: 0 }
    });
    return 0;
  }

  const doneTasks = await tx.projectTask.count({
    where: { projectId, status: 'DONE' }
  });

  const progress = Math.round((doneTasks / totalTasks) * 100);
  await tx.project.update({
    where: { id: projectId },
    data: { progress }
  });
  return progress;
}

// GET /api/team/projects
export async function getTeamProjects(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId as string;
    const status = req.query.status === 'ARCHIVED' ? 'ARCHIVED' : req.query.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE';

    const projects = await prisma.project.findMany({
      where: {
        status,
        OR: [
          { leaderId: userId },
          { members: { some: { userId } } }
        ]
      },
      include: {
        phases: true,
        leader: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            department: { select: { name: true, color: true } }
          }
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                role: true,
                department: { select: { name: true, color: true } }
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(projects);
  } catch (err) {
    console.error('[team/getTeamProjects]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/team/projects/:id
export async function getTeamProjectDetail(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const userId = req.userId as string;

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        phases: true,
        leader: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            role: true,
            department: { select: { name: true, color: true } }
          }
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                role: true,
                department: { select: { name: true, color: true } }
              }
            }
          }
        },
        tasks: {
          include: {
            assignee: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                role: true,
                department: { select: { name: true, color: true } }
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    const isMember = project.members.some(m => m.userId === userId);
    const isLeader = project.leaderId === userId;

    if (!isMember && !isLeader) {
      res.status(403).json({ message: 'Access denied: You are not a member of this project' });
      return;
    }

    if (!isLeader) {
      project.tasks = project.tasks.filter(t => t.assigneeId === userId);
    }

    res.json(project);
  } catch (err) {
    console.error('[team/getTeamProjectDetail]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/team/projects/:id/tasks/:taskId/status
export async function updateTeamProjectTaskStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const taskId = req.params.taskId as string;
    const userId = req.userId as string;
    const { status: newStatus } = req.body as { status: string };

    if (!newStatus || !['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'].includes(newStatus)) {
      res.status(400).json({ message: 'Invalid status' });
      return;
    }

    const project = await prisma.project.findUnique({
      where: { id },
      include: { members: true }
    });

    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    const isMember = project.members.some(m => m.userId === userId);
    const isLeader = project.leaderId === userId;

    if (!isMember && !isLeader) {
      res.status(403).json({ message: 'Access denied: You are not a member of this project' });
      return;
    }

    if (project.status !== 'ACTIVE') {
      res.status(400).json({ message: 'Cannot edit tasks of an archived or completed project' });
      return;
    }

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId }
    });

    if (!task || task.projectId !== id) {
      res.status(404).json({ message: 'Task not found in this project' });
      return;
    }

    if (task.assigneeId !== userId && !isLeader) {
      res.status(403).json({ message: 'Access denied: You can only update tasks assigned to you' });
      return;
    }

    if (task.status !== newStatus) {
      if (!isLeader) {
        if (task.status === 'TODO' && newStatus !== 'IN_PROGRESS') {
          res.status(400).json({ message: 'Tasks must move sequentially from TODO to IN_PROGRESS' });
          return;
        }
        if (task.status === 'IN_PROGRESS' && newStatus !== 'DONE' && newStatus !== 'PENDING_APPROVAL') {
          res.status(400).json({ message: 'Tasks must move sequentially from IN_PROGRESS' });
          return;
        }
        if (task.status === 'PENDING_APPROVAL' && newStatus !== 'DONE') {
          res.status(403).json({ message: 'Only leaders can approve tasks' });
          return;
        }
        if (task.status === 'DONE') {
          res.status(400).json({ message: 'Completed tasks cannot be moved' });
          return;
        }
      }
    }

    // Submitting for approval requires at least one attachment uploaded by the
    // submitter (files shared by others don't count).
    if (newStatus === 'PENDING_APPROVAL') {
      const ownAttachments = await prisma.projectTaskAttachment.count({ where: { taskId, uploadedById: userId } });
      if (ownAttachments === 0) {
        res.status(400).json({ message: 'Upload your own file before submitting for approval.' });
        return;
      }
    }

    const updatedTask = await prisma.$transaction(async (tx) => {
      const updated = await tx.projectTask.update({
        where: { id: taskId },
        data: { status: newStatus as any },
        include: {
          assignee: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              role: true,
              department: { select: { name: true, color: true } }
            }
          }
        }
      });

      await recomputeProjectProgress(tx, id);
      return updated;
    });

    if (task.status !== newStatus) {
      await logActivity({
        actorId: userId,
        action: ACTIVITY_ACTIONS.TASK_STATUS_CHANGED,
        targetType: 'PROJECT_TASK',
        targetId: taskId,
        summary: `Changed task "${updatedTask.title}" from ${task.status} to ${newStatus}`,
        metadata: { taskTitle: updatedTask.title, projectId: id, from: task.status, to: newStatus },
      });
    }

    res.json(updatedTask);
  } catch (err) {
    console.error('[team/updateTeamProjectTaskStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/team/projects/:id/tasks
export async function createTeamProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const userId = req.userId as string;
    const { title, description, priority, dueDate, assigneeId, phaseId } = req.body as {
      title: string;
      description?: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH';
      dueDate?: string | null;
      assigneeId: string;
      phaseId?: string;
    };

    if (!title || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ message: 'Task title is required' });
      return;
    }

    if (!assigneeId) {
      res.status(400).json({ message: 'Assignee is required' });
      return;
    }

    if (!priority || !['LOW', 'MEDIUM', 'HIGH'].includes(priority)) {
      res.status(400).json({ message: 'Valid priority is required' });
      return;
    }

    const project = await prisma.project.findUnique({
      where: { id },
      include: { members: true }
    });

    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    // 403 guard: check if the logged-in user is the project leader
    if (project.leaderId !== userId) {
      res.status(403).json({ message: 'Access denied: You are not the leader of this project' });
      return;
    }

    if (project.status !== 'ACTIVE') {
      res.status(400).json({ message: 'Cannot add tasks to an archived or completed project' });
      return;
    }

    const isMember = project.members.some(m => m.userId === assigneeId);
    if (!isMember) {
      res.status(400).json({ message: 'Assignee must be a project member' });
      return;
    }

    const newTask = await prisma.$transaction(async (tx) => {
      const task = await tx.projectTask.create({
        data: {
          projectId: id,
          title: title.trim(),
          description: description?.trim() || null,
          priority,
          dueDate: dueDate ? new Date(dueDate) : null,
          assigneeId,
          phaseId: phaseId || null,
          status: 'TODO'
        },
        include: {
          assignee: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
              role: true,
              department: { select: { name: true, color: true } }
            }
          }
        }
      });

      await recomputeProjectProgress(tx, id);
      return task;
    });

    if (newTask.assignee) {
      // Both in-app + email notify — email was recently added on this branch,
      // but the in-app notification was still missing so users got the email
      // but no bell notification.
      createNotification({
        userId: newTask.assignee.id,
        type: 'TASK_ASSIGNED',
        title: 'New project task assigned to you',
        body: newTask.title,
        linkPath: `${roleBasePath(newTask.assignee.role)}/projects/${id}`,
        entityId: newTask.id,
      }).catch(err => console.error('Failed to create project task notification:', err));

      sendTaskAssignmentEmail({
        toEmail: newTask.assignee.email,
        toName: newTask.assignee.name,
        taskTitle: newTask.title,
        taskDescription: newTask.description,
        taskDeadline: newTask.dueDate,
        taskPriority: newTask.priority,
        taskId: newTask.id,
        taskRole: newTask.assignee.role,
        projectId: id,
      }).catch(err => console.error('Failed to send project task assignment email:', err));
    }

    res.status(201).json(newTask);
  } catch (err) {
    console.error('[team/createTeamProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/team/projects/:id/tasks/:taskId
export async function updateTeamProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const taskId = req.params.taskId as string;
    const userId = req.userId as string;
    const { title, description, priority, dueDate, assigneeId, status, phaseId } = req.body as {
      title?: string;
      description?: string | null;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH';
      dueDate?: string | null;
      assigneeId?: string;
      status?: 'TODO' | 'IN_PROGRESS' | 'DONE';
      phaseId?: string | null;
    };

    const project = await prisma.project.findUnique({
      where: { id },
      include: { members: true }
    });

    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (project.status !== 'ACTIVE') {
      res.status(400).json({ message: 'Cannot edit tasks of an archived or completed project' });
      return;
    }

    const task = await prisma.projectTask.findUnique({ where: { id: taskId } });
    if (!task || task.projectId !== id) {
      res.status(404).json({ message: 'Task not found in this project' });
      return;
    }

    const isProjectManager = project.leaderId === userId;
    const isAssignee = task.assigneeId === userId;

    if (!isProjectManager && !isAssignee) {
      res.status(403).json({ message: 'Access denied: You are not the project manager or task assignee' });
      return;
    }

    const data: any = {};
    
    // Only Project Managers can update core fields
    if (isProjectManager) {
      if (title !== undefined) {
        if (!title.trim()) {
          res.status(400).json({ message: 'Task title cannot be empty' });
          return;
        }
        data.title = title.trim();
      }
      if (description !== undefined) {
        data.description = description ? description.trim() : null;
      }
      if (priority !== undefined) {
        if (!['LOW', 'MEDIUM', 'HIGH'].includes(priority)) {
          res.status(400).json({ message: 'Invalid priority' });
          return;
        }
        data.priority = priority;
      }
      if (dueDate !== undefined) {
        data.dueDate = dueDate ? new Date(dueDate) : null;
      }
      if (assigneeId !== undefined) {
        const isMember = project.members.some(m => m.userId === assigneeId);
        if (!isMember) {
          res.status(400).json({ message: 'Assignee must be a project member' });
          return;
        }
        data.assigneeId = assigneeId;
      }
      if (phaseId !== undefined) {
        data.phaseId = phaseId;
      }
    }

    // Both PM and Assignee can update status
    if (status !== undefined) {
      if (!['TODO', 'IN_PROGRESS', 'DONE'].includes(status)) {
        res.status(400).json({ message: 'Invalid status' });
        return;
      }
      data.status = status;
    }

    const updatedTask = await prisma.$transaction(async (tx) => {
      const updated = await tx.projectTask.update({
        where: { id: taskId },
        data,
        include: {
          assignee: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
              role: true,
              department: { select: { name: true, color: true } }
            }
          }
        }
      });

      await recomputeProjectProgress(tx, id);
      return updated;
    });

    if (assigneeId && assigneeId !== task.assigneeId && updatedTask.assignee) {
      sendTaskAssignmentEmail({
        toEmail: updatedTask.assignee.email,
        toName: updatedTask.assignee.name,
        taskTitle: updatedTask.title,
        taskDescription: updatedTask.description,
        taskDeadline: updatedTask.dueDate,
        taskPriority: updatedTask.priority,
        taskId: updatedTask.id,
        taskRole: updatedTask.assignee.role,
        projectId: id,
      }).catch(err => console.error('Failed to send project task assignment email:', err));
    }

    res.json(updatedTask);
  } catch (err) {
    console.error('[team/updateTeamProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
