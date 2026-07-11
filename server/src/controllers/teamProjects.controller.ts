import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';

// Helper to compute and update project progress
async function recomputeProjectProgress(tx: any, projectId: string): Promise<number> {
  const totalTasks = await tx.projectTask.count({
    where: { projectId }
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
    const status = req.query.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE';

    const projects = await prisma.project.findMany({
      where: {
        status,
        members: {
          some: {
            userId
          }
        }
      },
      include: {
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
          where: { assigneeId: userId },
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

    // 403 guard: check if user is a ProjectMember
    const isMember = project.members.some(m => m.userId === userId);
    if (!isMember) {
      res.status(403).json({ message: 'Access denied: You are not a member of this project' });
      return;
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

    if (!newStatus || !['TODO', 'IN_PROGRESS', 'DONE'].includes(newStatus)) {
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

    // 403 guard: check if user is a member
    const isMember = project.members.some(m => m.userId === userId);
    if (!isMember) {
      res.status(403).json({ message: 'Access denied: You are not a member of this project' });
      return;
    }

    if (project.status === 'ARCHIVED') {
      res.status(400).json({ message: 'Cannot edit tasks of an archived project' });
      return;
    }

    const task = await prisma.projectTask.findUnique({
      where: { id: taskId }
    });

    if (!task || task.projectId !== id) {
      res.status(404).json({ message: 'Task not found in this project' });
      return;
    }

    // Validate assigneeId ownership: 403 if trying to move someone else's task
    if (task.assigneeId !== userId) {
      res.status(403).json({ message: 'Access denied: You can only update tasks assigned to you' });
      return;
    }

    // Validate sequential changes: TODO -> IN_PROGRESS -> DONE (no skipping)
    if (task.status !== newStatus) {
      if (task.status === 'TODO' && newStatus !== 'IN_PROGRESS') {
        res.status(400).json({ message: 'Tasks must move sequentially from TODO to IN_PROGRESS' });
        return;
      }
      if (task.status === 'IN_PROGRESS' && newStatus !== 'DONE') {
        res.status(400).json({ message: 'Tasks must move sequentially from IN_PROGRESS to DONE' });
        return;
      }
      if (task.status === 'DONE') {
        res.status(400).json({ message: 'Completed tasks cannot be moved' });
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

    res.json(updatedTask);
  } catch (err) {
    console.error('[team/updateTeamProjectTaskStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
