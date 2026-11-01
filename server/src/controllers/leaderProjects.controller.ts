import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { sendTaskAssignmentEmail } from '../lib/mailer';
import { createNotification, roleBasePath } from '../lib/notifications';
import { logActivity, ACTIVITY_ACTIONS } from '../lib/activityLog';
import { computeContributions } from '../lib/projectContribution';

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

// GET /api/leader/projects
export async function getLeaderProjects(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId as string;
    const status = req.query.status === 'ARCHIVED' ? 'ARCHIVED' : req.query.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE';

    const projects = await prisma.project.findMany({
      where: {
        status,
        OR: [
          { leaderId },
          { members: { some: { userId: leaderId } } }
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
    console.error('[leader/getLeaderProjects]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/leader/projects/:id
export async function getLeaderProjectDetail(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const leaderId = req.userId as string;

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

    // 403 guard: check if the logged-in leader is the project leader or a member
    const isMember = project.members.some(m => m.userId === leaderId);
    if (project.leaderId !== leaderId && !isMember) {
      res.status(403).json({ message: 'Access denied: You are not a member or leader of this project' });
      return;
    }

    // Contribution is computed from the FULL task list, before the privacy
    // filter below trims it — otherwise a non-leader's view would divide by
    // their own tasks alone and every share would read 100%.
    const contribution = computeContributions(
      project.tasks,
      project.members.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        avatarUrl: m.user.avatarUrl,
        role: m.user.role,
      })),
    );

    // Task Privacy Rule: If not the project manager, only show their own tasks
    if (project.leaderId !== leaderId) {
      project.tasks = project.tasks.filter(task => task.assigneeId === leaderId);
    }

    // Only the project leader gets the breakdown. It is performance data about
    // other people, and this page already hides their tasks from non-leaders —
    // handing over the same information as percentages would undo that.
    const isProjectLeader = project.leaderId === leaderId;

    res.json({ ...project, contribution: isProjectLeader ? contribution : null });
  } catch (err) {
    console.error('[leader/getLeaderProjectDetail]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/leader/projects/:id/members
export async function addLeaderProjectMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = String(req.params.id), leaderId = req.userId!;
    const userId = String(req.body.userId || '');
    if (!userId) return void res.status(400).json({ message: 'Choose a team member.' });
    const [project, leader, member] = await Promise.all([
      prisma.project.findUnique({ where: { id: projectId }, include: { members: true } }),
      prisma.user.findUnique({ where: { id: leaderId }, select: { departmentId: true } }),
      prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, isActive: true, departmentId: true } }),
    ]);
    if (!project) return void res.status(404).json({ message: 'Project not found.' });
    if (project.leaderId !== leaderId) return void res.status(403).json({ message: 'Only the project leader can manage project members.' });
    if (project.status !== 'ACTIVE') return void res.status(400).json({ message: 'Members cannot be changed after a project is closed.' });
    if (!member?.isActive || !leader?.departmentId || member.departmentId !== leader.departmentId || !['TEAM', 'LEADER'].includes(member.role)) return void res.status(400).json({ message: 'Choose an active member of your department.' });
    if (project.members.some(item => item.userId === userId)) return void res.status(400).json({ message: 'This user is already on the project.' });
    await prisma.projectMember.create({ data: { projectId, userId } });
    await logActivity({ actorId: leaderId, action: ACTIVITY_ACTIONS.PROJECT_MEMBER_ADDED, targetType: 'PROJECT', targetId: projectId, summary: `Leader added ${member.name} to project "${project.title}"`, metadata: { addedUserId: userId, addedName: member.name } });
    res.status(201).json({ ok: true });
  } catch (error) { console.error('[leader/addProjectMember]', error); res.status(500).json({ message: 'Could not add project member.' }); }
}

// DELETE /api/leader/projects/:id/members/:userId
export async function removeLeaderProjectMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = String(req.params.id), userId = String(req.params.userId), leaderId = req.userId!;
    const reason = String(req.body?.reason || '').trim().slice(0, 1000);
    if (reason.length < 10) return void res.status(400).json({ message: 'Give a clear removal reason of at least 10 characters.' });
    const project = await prisma.project.findUnique({ where: { id: projectId }, include: { members: { include: { user: { select: { name: true } } } } } });
    if (!project) return void res.status(404).json({ message: 'Project not found.' });
    if (project.leaderId !== leaderId) return void res.status(403).json({ message: 'Only the project leader can manage project members.' });
    if (project.status !== 'ACTIVE') return void res.status(400).json({ message: 'Members cannot be changed after a project is closed.' });
    if (userId === leaderId) return void res.status(400).json({ message: 'The project leader cannot be removed.' });
    const member = project.members.find(item => item.userId === userId);
    if (!member) return void res.status(404).json({ message: 'This user is not on the project.' });
    await prisma.$transaction(async tx => {
      await tx.projectMember.delete({ where: { projectId_userId: { projectId, userId } } });
      if (project.chatChannelId) await tx.chatMember.deleteMany({ where: { channelId: project.chatChannelId, userId } });
    });
    await logActivity({ actorId: leaderId, action: ACTIVITY_ACTIONS.PROJECT_MEMBER_REMOVED, targetType: 'PROJECT', targetId: projectId, summary: `Leader removed ${member.user.name} from project "${project.title}": ${reason}`, metadata: { removedUserId: userId, removedName: member.user.name, reason } });
    res.json({ ok: true });
  } catch (error) { console.error('[leader/removeProjectMember]', error); res.status(500).json({ message: 'Could not remove project member.' }); }
}

// POST /api/leader/projects/:id/tasks
export async function createLeaderProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const leaderId = req.userId as string;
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

    // 403 guard: check if the logged-in leader is the project leader
    if (project.leaderId !== leaderId) {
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
      // In-app notification — was missing.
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
    console.error('[leader/createLeaderProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/leader/projects/:id/tasks/:taskId
export async function updateLeaderProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const taskId = req.params.taskId as string;
    const leaderId = req.userId as string;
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

    const isProjectManager = project.leaderId === leaderId;
    const isAssignee = task.assigneeId === leaderId;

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
      // In-app notification on reassignment.
      createNotification({
        userId: updatedTask.assignee.id,
        type: 'TASK_ASSIGNED',
        title: 'Project task assigned to you',
        body: updatedTask.title,
        linkPath: `${roleBasePath(updatedTask.assignee.role)}/projects/${id}`,
        entityId: updatedTask.id,
      }).catch(err => console.error('Failed to create project task notification:', err));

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
    console.error('[leader/updateLeaderProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/leader/projects/:id/status
export async function updateLeaderProjectStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const leaderId = req.userId as string;
    const id = req.params.id as string;
    const { status } = req.body as { status: 'ACTIVE' | 'ARCHIVED' | 'COMPLETED' };

    if (!status || (status !== 'ACTIVE' && status !== 'ARCHIVED' && status !== 'COMPLETED')) {
      res.status(400).json({ message: 'Invalid status' });
      return;
    }

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (project.leaderId !== leaderId) {
      res.status(403).json({ message: 'Access denied: You are not the leader of this project' });
      return;
    }

    const updated = await prisma.project.update({
      where: { id },
      data: { status },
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
        },
        phases: true
      }
    });

    const action = status === 'ARCHIVED' 
      ? ACTIVITY_ACTIONS.PROJECT_ARCHIVED 
      : status === 'COMPLETED' 
      ? ACTIVITY_ACTIONS.PROJECT_COMPLETED 
      : ACTIVITY_ACTIONS.PROJECT_RESTORED;
    const summaryVerb = status === 'ARCHIVED' 
      ? 'Archived' 
      : status === 'COMPLETED' 
      ? 'Completed' 
      : 'Restored';

    await logActivity({
      actorId: leaderId,
      action,
      targetType: 'PROJECT',
      targetId: id,
      summary: `${summaryVerb} project "${updated.title}"`,
      metadata: { title: updated.title, newStatus: status },
    });

    res.json(updated);
  } catch (err) {
    console.error('[leader/updateLeaderProjectStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
