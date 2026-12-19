import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { computeUnreadCount } from '../lib/chatHelpers';
import { aggregateRanks, getCurrentCycleDates } from '../lib/rankHelper';
import { createAndSendInvite } from '../lib/inviteHelper';
import { fetchTaskList } from '../lib/taskQuery';

import { Role, TaskStatus } from '@prisma/client';
import { createNotification, roleBasePath } from '../lib/notifications';
import { sendProjectAssignmentEmail, sendTaskAssignmentEmail } from '../lib/mailer';
import { awardTaskPoints, readTzOffset } from '../lib/taskPoints';
import { logActivity, ACTIVITY_ACTIONS } from '../lib/activityLog';
import { rejectIfSuspended } from '../lib/assignGuard';
import { invalidate as invalidateCache } from '../lib/cache';
import { computeContributions } from '../lib/projectContribution';
import { deleteStoredProjectFiles } from '../lib/projectFileStorage';
import {
  normalizeDepartmentColor,
  pickDepartmentColor,
} from '../lib/departmentPalette';


// GET /api/ceo/dashboard
export async function getCeoDashboard(req: AuthRequest, res: Response): Promise<void> {
  try {
    // 1. Org-wide active task count — "active" means currently being worked on
    // (IN_PROGRESS), so the number matches what the task list shows.
    const activeTasks = await prisma.task.count({
      where: { status: 'IN_PROGRESS' },
    });

    // 2. Departments breakdown
    const depts = await prisma.department.findMany({
      include: {
        members: {
          where: { isActive: true, role: { in: ['TEAM', 'LEADER'] } },
          select: { id: true, role: true, name: true }
        },
        tasks: {
          where: { status: 'IN_PROGRESS' },
          select: { id: true }
        }
      }
    });

    const departments = depts.map(dept => {
      const memberCount = dept.members.length;
      const activeTaskCount = dept.tasks.length;
      const lead = dept.members.find(u => u.role === 'LEADER');
      const leadName = lead ? lead.name : 'No Leader';

      return {
        departmentId: dept.id,
        name: dept.name,
        color: dept.color,
        leadName,
        memberCount,
        activeTaskCount,
      };
    });

    // 3. Top 5 performers org-wide (Current Cycle only)
    const { from, to } = getCurrentCycleDates();
    const ranked = await aggregateRanks(undefined, from, to);
    const top5 = ranked.slice(0, 5);
    const top5UserIds = top5.map((r) => r.userId);

    const top5Users = await prisma.user.findMany({
      where: { id: { in: top5UserIds } },
      select: { id: true, name: true, avatarUrl: true, department: { select: { name: true } } },
    });
    const userMap = new Map(top5Users.map((u) => [u.id, u]));

    const topPerformers = top5.map((r) => {
      const u = userMap.get(r.userId);
      return {
        rank: r.rank,
        userId: r.userId,
        name: u?.name ?? 'Unknown',
        avatarUrl: u?.avatarUrl ?? null,
        departmentName: u?.department?.name ?? null,
        points: r.points,
      };
    });

    const activeProjectsCount = await prisma.project.count({
      where: { status: 'ACTIVE' },
    });

    const activeProjects = await prisma.project.findMany({
      where: { status: 'ACTIVE' },
      take: 3,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        progress: true,
        deadline: true,
      },
    });

    res.json({
      activeTasks,
      departments,
      topPerformers,
      activeProjectsCount,
      activeProjects,
    });
  } catch (err) {
    console.error('[ceo/getCeoDashboard]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Departments ─────────────────────────────────────────────────────────────

// GET /api/ceo/departments
export async function getDepartments(req: AuthRequest, res: Response): Promise<void> {
  try {
    // Two lightweight queries total (no per-card requests): one department
    // query with filtered relations/counts, and one active-project leader
    // grouping used to attribute active projects to departments.
    const [depts, activeProjects] = await Promise.all([
      prisma.department.findMany({
        include: {
          members: {
            where: { isActive: true, role: { in: ['TEAM', 'LEADER'] } },
            select: { id: true, name: true, avatarUrl: true, role: true },
            orderBy: { name: 'asc' },
          },
          _count: {
            select: {
              tasks: { where: { status: { notIn: ['DONE', 'CANCELLED'] } } },
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.project.findMany({
        where: { status: 'ACTIVE' },
        select: { leader: { select: { departmentId: true } } },
      }),
    ]);

    const activeProjectsByDept = new Map<string, number>();
    for (const project of activeProjects) {
      const deptId = project.leader?.departmentId;
      if (!deptId) continue;
      activeProjectsByDept.set(deptId, (activeProjectsByDept.get(deptId) ?? 0) + 1);
    }

    const fallbackColors = pickDistinctFallbackColors(depts.map((d) => d.color));

    const formatted = depts.map((dept, index) => {
      const lead = dept.members.find((m) => m.role === 'LEADER') ?? null;
      return {
        id: dept.id,
        name: dept.name,
        color: fallbackColors[index],
        lead: lead ? { id: lead.id, name: lead.name, avatarUrl: lead.avatarUrl } : null,
        leadName: lead ? lead.name : 'Unassigned',
        memberCount: dept.members.length,
        memberAvatars: dept.members.slice(0, 4).map((m) => ({
          id: m.id,
          name: m.name,
          avatarUrl: m.avatarUrl,
        })),
        activeProjectCount: activeProjectsByDept.get(dept.id) ?? 0,
        openTaskCount: dept._count.tasks,
      };
    });

    res.json(formatted);
  } catch (err) {
    console.error('[ceo/getDepartments]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

/**
 * Guarantees a distinct approved accent for every department in list order:
 * keeps an approved stored color when it has not been used yet, otherwise
 * assigns the next unused palette color.
 */
function pickDistinctFallbackColors(colors: Array<string | null | undefined>): string[] {
  const used = new Set<string>();
  return colors.map((raw) => {
    const normalized = normalizeDepartmentColor(raw);
    if (normalized && !used.has(normalized)) {
      used.add(normalized);
      return normalized;
    }
    const next = pickDepartmentColor([...used]);
    used.add(next);
    return next;
  });
}

// POST /api/ceo/departments
export async function createDepartment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { name, color } = req.body;
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      res.status(400).json({ message: 'Department name is required.' });
      return;
    }

    const existing = await prisma.department.findUnique({
      where: { name: name.trim() }
    });
    if (existing) {
      res.status(409).json({ message: 'A department with this name already exists.' });
      return;
    }

    let deptColor: string;
    if (color !== undefined && color !== null && color !== '') {
      const approved = normalizeDepartmentColor(color);
      if (!approved) {
        res.status(400).json({ message: 'Choose a color from the approved department palette.' });
        return;
      }
      deptColor = approved;
    } else {
      const existingColors = await prisma.department.findMany({ select: { color: true } });
      deptColor = pickDepartmentColor(existingColors.map((d) => d.color));
    }

    const dept = await prisma.department.create({
      data: { name: name.trim(), color: deptColor }
    });

    invalidateCache('om:departments');
    res.status(201).json(dept);
  } catch (err) {
    console.error('[ceo/createDepartment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/ceo/departments/:id
export async function getDepartmentDetail(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    
    const dept = await prisma.department.findUnique({
      where: { id },
      include: {
        members: {
          select: { id: true, name: true, email: true, avatarUrl: true, role: true, isActive: true },
          orderBy: [{ role: 'asc' }, { name: 'asc' }]
        }
      }
    });

    if (!dept) {
      res.status(404).json({ message: 'Department not found.' });
      return;
    }

    // Filter to only TEAM or LEADER, maybe some support is there but we mostly care about TEAM/LEADER.
    // The prompt says "A table of all department members (both the LEADER, if any, and all TEAM members)"
    const members = dept.members.filter(m => m.role === 'TEAM' || m.role === 'LEADER');
    const lead = members.find(m => m.role === 'LEADER');

    res.json({
      id: dept.id,
      name: dept.name,
      color: dept.color,
      leadName: lead ? lead.name : 'Unassigned',
      members,
    });
  } catch (err) {
    console.error('[ceo/getDepartmentDetail]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/departments/:id
export async function updateDepartment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const { name, color } = req.body;

    const dataToUpdate: any = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length === 0) {
        res.status(400).json({ message: 'Department name is required.' });
        return;
      }
      const existing = await prisma.department.findUnique({
        where: { name: name.trim() }
      });
      if (existing && existing.id !== id) {
        res.status(409).json({ message: 'A department with this name already exists.' });
        return;
      }
      dataToUpdate.name = name.trim();
    }

    if (color !== undefined) {
      const approved = normalizeDepartmentColor(color);
      if (!approved) {
        res.status(400).json({ message: 'Choose a color from the approved department palette.' });
        return;
      }
      dataToUpdate.color = approved;
    }

    const dept = await prisma.department.update({
      where: { id },
      data: dataToUpdate
    });

    invalidateCache('om:departments');
    res.json(dept);
  } catch (err) {
    console.error('[ceo/updateDepartment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/ceo/departments/:id
export async function deleteDepartment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;

    const dept = await prisma.department.findUnique({ where: { id } });
    if (!dept) {
      res.status(404).json({ message: 'Department not found.' });
      return;
    }

    // Unassign members first
    await prisma.user.updateMany({
      where: { departmentId: id },
      data: { departmentId: null },
    });

    await prisma.department.delete({ where: { id } });

    invalidateCache('om:departments');
    invalidateCache('chat:users:', true);
    invalidateCache('om:users:active');
    res.json({ message: 'Department deleted.' });
  } catch (err) {
    console.error('[ceo/deleteDepartment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/ceo/departments/:id/assign-lead
export async function assignLead(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const { userId } = req.body;

    if (!userId) {
      res.status(400).json({ message: 'User ID is required.' });
      return;
    }

    // Verify department exists
    const dept = await prisma.department.findUnique({
      where: { id },
      include: {
        members: {
          where: { role: 'LEADER' }
        }
      }
    });

    if (!dept) {
      res.status(404).json({ message: 'Department not found.' });
      return;
    }

    // Verify user is a TEAM member of THIS department
    const targetUser = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!targetUser || targetUser.departmentId !== id) {
      res.status(400).json({ message: 'User does not belong to this department.' });
      return;
    }
    
    if (targetUser.role !== 'TEAM') {
      res.status(400).json({ message: 'Target user must have the TEAM role to be promoted.' });
      return;
    }

    const currentLeaderId = dept.members.length > 0 ? dept.members[0].id : null;

    // Execute swap in a transaction
    await prisma.$transaction(async (tx) => {
      // 1. Demote current leader back to TEAM (if exists)
      if (currentLeaderId) {
        await tx.user.update({
          where: { id: currentLeaderId },
          data: { role: 'TEAM' }
        });
      }
      
      // 2. Promote target user to LEADER
      await tx.user.update({
        where: { id: userId },
        data: { role: 'LEADER' }
      });
    });

    res.json({ message: 'Lead assigned successfully.' });
  } catch (err) {
    console.error('[ceo/assignLead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── People Directory ────────────────────────────────────────────────────────

// GET /api/ceo/people?departmentId=<optional>
export async function getPeople(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { departmentId } = req.query;

    const whereClause: any = { deletedAt: null };
    if (departmentId && typeof departmentId === 'string' && departmentId !== 'all') {
      whereClause.departmentId = departmentId;
    }

    const users = await prisma.user.findMany({
      where: whereClause,
      include: {
        department: { select: { name: true, color: true } }
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }]
    });

    const pendingInvites = await prisma.inviteToken.findMany({
      where: {
        usedAt: null,
        expiresAt: { gt: new Date() },
        ...(whereClause.departmentId ? { departmentId: whereClause.departmentId } : {})
      },
      include: {
        department: { select: { name: true, color: true } }
      }
    });

    const memberRows = users.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      role: u.role,
      isCoLeader: u.isCoLeader,
      departmentId: u.departmentId || null,
      departmentName: u.department?.name || null,
      departmentColor: u.department?.color || null,
      status: u.isActive ? 'ACTIVE' : 'SUSPENDED',
    }));

    const inviteRows = pendingInvites.map(inv => ({
      id: inv.id,
      name: inv.name ?? inv.email,
      email: inv.email,
      avatarUrl: null,
      role: inv.role,
      isCoLeader: false,
      departmentId: inv.departmentId || null,
      departmentName: inv.department?.name || null,
      departmentColor: inv.department?.color || null,
      status: 'INVITED',
    }));

    res.json([...memberRows, ...inviteRows]);
  } catch (err) {
    console.error('[ceo/getPeople]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/ceo/people/invite
export async function inviteUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const ceoId = req.userId!;
    const { name, email, role, departmentId } = req.body as { name: string; email: string; role: Role; departmentId: string };

    if (!name?.trim() || !email?.trim() || !role || !departmentId) {
      res.status(400).json({ message: 'Name, email, role, and departmentId are required.' });
      return;
    }

    if (role !== 'LEADER' && role !== 'TEAM') {
      res.status(400).json({ message: 'Invalid role. Can only invite LEADER or TEAM.' });
      return;
    }

    const dept = await prisma.department.findUnique({ where: { id: departmentId } });
    if (!dept) {
      res.status(404).json({ message: 'Department not found.' });
      return;
    }

    try {
      await createAndSendInvite({
        email,
        name,
        role,
        departmentId,
        creatorId: ceoId,
      });
      invalidateCache('chat:users:', true);
      invalidateCache('om:users:active');
      res.status(201).json({ message: `Invite sent to ${email.trim()}` });
    } catch (err: any) {
      if (err.message === 'A user with this email already exists.' || err.message === 'An active invite for this email already exists.') {
        res.status(409).json({ message: err.message });
        return;
      }
      throw err;
    }
  } catch (err: any) {
    console.error('[ceo/inviteUser]', err);
    if (err.message?.includes('Failed to send invite email')) {
      res.status(502).json({ message: `Could not send email. ${err.message}` });
      return;
    }
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/people/:userId/status
export async function updateUserStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const ceoId = req.userId!;
    const targetUserId = req.params.userId as string;
    const { status } = req.body;

    if (ceoId === targetUserId) {
      res.status(400).json({ message: 'You cannot suspend your own account.' });
      return;
    }

    if (status !== 'ACTIVE' && status !== 'SUSPENDED') {
      res.status(400).json({ message: 'Invalid status. Must be ACTIVE or SUSPENDED.' });
      return;
    }

    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser) {
      // Maybe this id refers to a pending invite token instead of a user
      const invite = await prisma.inviteToken.findUnique({ where: { id: targetUserId } });
      if (invite) {
        // Delete the pending invite
        await prisma.inviteToken.delete({ where: { id: targetUserId } });
        res.json({ message: 'Pending invite deleted successfully.' });
        return;
      }

      res.status(404).json({ message: 'User not found.' });
      return;
    }

    const activating = status === 'ACTIVE';

    await prisma.user.update({
      where: { id: targetUserId },
      data: {
        isActive: activating,
        ...(activating
          ? { deletedAt: null, suspendedAt: null, inactivityWarningSentAt: null, lastSeenAt: new Date() }
          : { suspendedAt: new Date() }),
      },
    });

    await logActivity({
      actorId: ceoId,
      action: activating ? ACTIVITY_ACTIONS.USER_REACTIVATED : ACTIVITY_ACTIONS.USER_SUSPENDED,
      targetType: 'USER',
      targetId: targetUserId,
      summary: `${activating ? 'Reactivated' : 'Suspended'} user ${targetUser.name}`,
      metadata: { targetName: targetUser.name, newStatus: status },
    });

    // Notify the user by email. Fire-and-forget — a mail outage must not fail
    // the suspension itself, which has already taken effect. verifyToken
    // rejects their existing token on the next request, so access stops
    // regardless of whether this email lands.
    (async () => {
      const { sendAccountSuspendedEmail, sendAccountReactivatedEmail } = await import('../lib/mailer');
      if (activating) {
        await sendAccountReactivatedEmail({ toEmail: targetUser.email, toName: targetUser.name });
      } else {
        await sendAccountSuspendedEmail({ toEmail: targetUser.email, toName: targetUser.name });
      }
    })().catch((err) => console.error('[ceo/updateUserStatus] email failed:', err));

    // Drop caches derived from the users list so filter dropdowns update.
    invalidateCache('chat:users:', true);
    invalidateCache('om:users:active');

    res.json({ message: `User status updated to ${status}` });
  } catch (err) {
    console.error('[ceo/updateUserStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/people/:userId
export async function updateUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const ceoId = req.userId!;
    const targetUserId = req.params.userId as string;
    const { name, email, avatarUrl, password, role, departmentId, status } = req.body;

    let targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    let isInvite = false;
    let inviteRecord: any = null;
    if (!targetUser) {
      inviteRecord = await prisma.inviteToken.findUnique({ where: { id: targetUserId } });
      if (!inviteRecord) {
        res.status(404).json({ message: 'User not found.' });
        return;
      }
      isInvite = true;
    }

    const dataToUpdate: any = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ message: 'Name cannot be empty.' });
        return;
      }
      dataToUpdate.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== 'string' || !email.trim()) {
        res.status(400).json({ message: 'Email cannot be empty.' });
        return;
      }
      const existingUser = await prisma.user.findUnique({ where: { email: email.trim() } });
      if (existingUser && existingUser.id !== targetUserId) {
        res.status(409).json({ message: 'A user with this email already exists.' });
        return;
      }
      dataToUpdate.email = email.trim();
    }

    if (avatarUrl !== undefined) {
      dataToUpdate.avatarUrl = avatarUrl === '' ? null : avatarUrl;
    }

    if (password !== undefined && password !== '') {
      if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({ message: 'Password must be at least 6 characters.' });
        return;
      }
      dataToUpdate.passwordHash = await bcrypt.hash(password, 12);
    }

    // Department is resolved before role so the Co-Leader checks below can see
    // the department that will actually be in effect after this update.
    if (departmentId !== undefined) {
      if (departmentId === null || departmentId === '') {
        dataToUpdate.departmentId = null;
      } else {
        const dept = await prisma.department.findUnique({ where: { id: departmentId } });
        if (!dept) {
          res.status(404).json({ message: 'Department not found.' });
          return;
        }
        dataToUpdate.departmentId = departmentId;
      }
    }

    if (role !== undefined) {
      if (role !== 'CEO' && role !== 'MD' && role !== 'LEADER' && role !== 'TEAM' && role !== 'CO-LEADER') {
        res.status(400).json({ message: 'Invalid role.' });
        return;
      }

      // Co-Leader is deliberately a flag stacked on the TEAM role rather than
      // its own Role enum value (see schema User.isCoLeader): task-only leader
      // powers scoped to their department — no team management, reviews,
      // projects, or leave.
      const wantsCoLeader = role === 'CO-LEADER';

      if (wantsCoLeader) {
        if (isInvite) {
          res.status(400).json({
            message: 'Co-Leader can only be assigned once the member has joined. Invite them as a Team Member first.',
          });
          return;
        }
        const effectiveDeptId =
          departmentId !== undefined
            ? (departmentId === null || departmentId === '' ? null : departmentId)
            : (targetUser?.departmentId ?? null);
        if (!effectiveDeptId) {
          res.status(400).json({
            message: 'Co-Leader powers are scoped to a department — assign a department first.',
          });
          return;
        }
        // Mirrors assignCoLeader: an OM/Sub-OM already has org-wide access, so
        // stacking a dept-scoped task role on top would change nothing.
        if (targetUser?.isOM || targetUser?.isSubOM) {
          res.status(400).json({
            message: 'Operations Managers cannot also be Co-Leaders.',
          });
          return;
        }
      }

      dataToUpdate.role = wantsCoLeader ? 'TEAM' : role;
      dataToUpdate.isCoLeader = wantsCoLeader;
    }

    if (status !== undefined) {
      if (status !== 'ACTIVE' && status !== 'SUSPENDED') {
        res.status(400).json({ message: 'Invalid status. Must be ACTIVE or SUSPENDED.' });
        return;
      }
      if (ceoId === targetUserId && status === 'SUSPENDED') {
        res.status(400).json({ message: 'You cannot suspend your own account.' });
        return;
      }
      dataToUpdate.isActive = status === 'ACTIVE';
      if (status === 'ACTIVE') {
        dataToUpdate.deletedAt = null;
        dataToUpdate.lastSeenAt = new Date();
      }
    }

    if (isInvite) {
      const updatedInvite = await prisma.inviteToken.update({
        where: { id: targetUserId },
        data: {
          email: dataToUpdate.email ?? inviteRecord.email,
          name: dataToUpdate.name ?? inviteRecord.name,
          role: dataToUpdate.role ?? inviteRecord.role,
          departmentId: dataToUpdate.departmentId ?? inviteRecord.departmentId,
        },
        include: { department: { select: { name: true, color: true } } }
      });

      res.json({
        message: 'Pending invite updated successfully.',
        user: {
          id: updatedInvite.id,
          name: updatedInvite.name,
          email: updatedInvite.email,
          avatarUrl: null,
          role: updatedInvite.role,
          departmentName: updatedInvite.department?.name || null,
          departmentColor: updatedInvite.department?.color || null,
          status: 'INVITED',
        }
      });
      return;
    }

    const updatedUser = await prisma.user.update({
      where: { id: targetUserId },
      data: dataToUpdate,
      include: {
        department: { select: { name: true, color: true } }
      }
    });

    // Audit: role change and/or Co-Leader appointment/revocation
    const displayRole = (r: string, coLeader?: boolean) =>
      coLeader && r === 'TEAM' ? 'CO-LEADER' : r;

    if (targetUser && dataToUpdate.isCoLeader !== undefined && dataToUpdate.isCoLeader !== targetUser.isCoLeader) {
      await logActivity({
        actorId: ceoId,
        action: dataToUpdate.isCoLeader
          ? ACTIVITY_ACTIONS.CO_LEADER_ASSIGNED
          : ACTIVITY_ACTIONS.CO_LEADER_REVOKED,
        targetType: 'USER',
        targetId: targetUserId,
        summary: dataToUpdate.isCoLeader
          ? `Appointed ${updatedUser.name} as Co-Leader of ${updatedUser.department?.name ?? 'their department'}`
          : `Revoked Co-Leader role from ${updatedUser.name}`,
        metadata: {
          targetName: updatedUser.name,
          departmentId: updatedUser.departmentId,
        },
      });
    }

    if (targetUser && dataToUpdate.role !== undefined && dataToUpdate.role !== targetUser.role) {
      const from = displayRole(targetUser.role, targetUser.isCoLeader);
      const to = displayRole(dataToUpdate.role, dataToUpdate.isCoLeader);
      await logActivity({
        actorId: ceoId,
        action: ACTIVITY_ACTIONS.USER_ROLE_CHANGED,
        targetType: 'USER',
        targetId: targetUserId,
        summary: `Changed ${updatedUser.name}'s role from ${from} to ${to}`,
        metadata: { targetName: updatedUser.name, from, to },
      });
    }
    if (targetUser && dataToUpdate.isActive !== undefined && dataToUpdate.isActive !== targetUser.isActive) {
      await logActivity({
        actorId: ceoId,
        action: dataToUpdate.isActive ? ACTIVITY_ACTIONS.USER_ACTIVATED : ACTIVITY_ACTIONS.USER_DEACTIVATED,
        targetType: 'USER',
        targetId: targetUserId,
        summary: `${dataToUpdate.isActive ? 'Activated' : 'Deactivated'} user ${updatedUser.name}`,
        metadata: { targetName: updatedUser.name, newStatus: dataToUpdate.isActive ? 'ACTIVE' : 'SUSPENDED' },
      });
    }

    invalidateCache('chat:users:', true);
    invalidateCache('om:users:active');

    res.json({
      message: 'User updated successfully.',
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        avatarUrl: updatedUser.avatarUrl,
        role: updatedUser.role,
        isCoLeader: updatedUser.isCoLeader,
        departmentName: updatedUser.department?.name || null,
        departmentColor: updatedUser.department?.color || null,
        status: updatedUser.isActive ? 'ACTIVE' : 'SUSPENDED',
      }
    });
  } catch (err) {
    console.error('[ceo/updateUser]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── All Tasks ─────────────────────────────────────────────────────────────

// GET /api/ceo/tasks?status=&departmentId=&page=&pageSize=
export async function getTasks(req: AuthRequest, res: Response): Promise<void> {
  try {
    const page     = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.max(1, parseInt(req.query.pageSize as string) || 20);
    const status   = req.query.status as string | undefined;
    const departmentId = req.query.departmentId as string | undefined;
    const assigneeId = req.query.assigneeId as string | undefined;
    const month = req.query.month as string | undefined;
    const search = req.query.q as string | undefined;
    const priority = req.query.priority ? parseInt(req.query.priority as string, 10) : undefined;
    const scope = req.query.scope === 'expo' ? 'expo' : undefined;
    const createdById = req.query.ownership === 'created' ? req.userId : undefined;

    const tzOffsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);

    const result = await fetchTaskList({
      departmentId,
      status,
      assigneeId,
      page,
      pageSize,
      tzOffsetMinutes,
      month,
      search,
      priority,
      scope,
      createdById,
    });

    // Done count for the current scope.
    const doneCount = result.counts.done;

    res.json({
      data: result.tasks,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      doneCount,
      counts: result.counts,
      month: result.month,
      availableMonths: result.availableMonths,
      dateRange: result.dateRange,
      expoCount: result.expoCount,
    });
  } catch (err) {
    console.error('[ceo/getTasks]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/ceo/tasks/:id
export async function getTaskById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };

    const userRoleSelect = { id: true, name: true, avatarUrl: true, role: true, isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true };

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        assignee: { select: userRoleSelect },
        createdBy: { select: userRoleSelect },
        department: { select: { name: true, color: true } },
        attachments: {
          orderBy: { uploadedAt: 'desc' },
          include: {
            uploadedBy: { select: { id: true, name: true, avatarUrl: true } },
          },
        },
        subtasks: {
          include: { assignee: { select: { id: true, name: true, avatarUrl: true } } },
          orderBy: { createdAt: 'asc' },
        },
        parentTask: { select: { id: true, title: true, status: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    // Resolve blockedBy task details
    let blockedByTasks: { id: string; title: string; status: string }[] = [];
    if (task.blockedBy.length > 0) {
      blockedByTasks = await prisma.task.findMany({
        where: { id: { in: task.blockedBy } },
        select: { id: true, title: true, status: true },
      });
    }

    res.json({ ...task, blockedByTasks });
  } catch (err) {
    console.error('[ceo/getTaskById]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Attendance ─────────────────────────────────────────────────────────────



// ─── Reviews ────────────────────────────────────────────────────────────────

// GET /api/ceo/reviews?departmentId=&page=&pageSize=
export async function getReviews(req: AuthRequest, res: Response): Promise<void> {
  try {
    const departmentId = req.query.departmentId as string | undefined;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.max(1, parseInt(req.query.pageSize as string) || 20);

    const whereClause: any = {};
    if (departmentId && departmentId !== 'all') {
      whereClause.reviewee = { departmentId };
    }

    const [total, reviews] = await Promise.all([
      prisma.review.count({ where: whereClause }),
      prisma.review.findMany({
        where: whereClause,
        include: {
          reviewee: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              department: { select: { name: true, color: true } }
            }
          },
          reviewer: {
            select: { name: true }
          }
        },
        orderBy: [
          { period: 'desc' },
          { createdAt: 'desc' }
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      })
    ]);

    res.json({
      data: reviews,
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize)
      }
    });
  } catch (err) {
    console.error('[ceo/getReviews]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/ceo/reviews/:id
export async function getReviewById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };

    const review = await prisma.review.findUnique({
      where: { id },
      include: {
        reviewee: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            department: { select: { name: true, color: true } }
          }
        },
        reviewer: {
          select: { name: true }
        }
      }
    });

    if (!review) {
      res.status(404).json({ message: 'Review not found' });
      return;
    }

    res.json(review);
  } catch (err) {
    console.error('[ceo/getReviewById]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Chat ───────────────────────────────────────────────────────────────────

// GET /api/ceo/chat/channels
export async function getChannels(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    // 1. Fetch ALL department channels org-wide
    const deptChannels = await prisma.chatChannel.findMany({
      where: { type: 'DEPARTMENT' },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, avatarUrl: true, isActive: true } } }
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { author: { select: { name: true } } }
        }
      }
    });

    // 2. Fetch the CEO's personal DM channels
    const dmChannels = await prisma.chatChannel.findMany({
      where: {
        type: 'DM',
        members: { some: { userId } }
      },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, avatarUrl: true, isActive: true } } }
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { author: { select: { name: true } } }
        }
      }
    });

    // 3. Fetch the user's project channels
    const projectChannels = await prisma.chatChannel.findMany({
      where: {
        type: 'PROJECT',
        members: { some: { userId } }
      },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, avatarUrl: true } } }
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { author: { select: { name: true } } }
        }
      }
    });

    let allChannels = [...deptChannels, ...dmChannels, ...projectChannels];

    // Filter out DM channels where the other member is no longer active
    allChannels = allChannels.filter((ch) => {
      if (ch.type !== 'DM') return true;
      const otherMember = ch.members?.find((m) => m.userId !== userId);
      if (!otherMember) return true;
      return otherMember.user.isActive;
    });

    const ceoMemberships = await prisma.chatMember.findMany({
      where: { userId, channelId: { in: allChannels.map((c) => c.id) } },
      select: { channelId: true, lastReadAt: true },
    });
    const readMap = new Map(ceoMemberships.map((m) => [m.channelId, m.lastReadAt]));

    const formatted = await Promise.all(
      allChannels.map(async (ch) => {
        let displayName = ch.name ?? 'Unknown Channel';
        let displayAvatar = null;

        if (ch.type === 'DM') {
          const otherMember = ch.members?.find((m) => m.userId !== userId);
          if (otherMember) {
            displayName = otherMember.user.name;
            displayAvatar = otherMember.user.avatarUrl;
          } else {
            displayName = 'Just You';
          }
        }

        const lastMessage = ch.messages[0]
          ? {
              content: ch.messages[0].body,
              createdAt: ch.messages[0].createdAt,
              authorName: ch.messages[0].author.name,
            }
          : null;

        const lastRead = readMap.get(ch.id) ?? null;
        const unreadCount = readMap.has(ch.id)
          ? await computeUnreadCount(ch.id, userId, lastRead)
          : 0;

        return {
          id: ch.id,
          type: ch.type,
          displayName,
          displayAvatar,
          lastMessage,
          updatedAt: lastMessage ? lastMessage.createdAt : ch.createdAt,
          unreadCount,
        };
      })
    );

    // Sort by latest activity desc
    formatted.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    res.json(formatted);
  } catch (err) {
    console.error('[ceo/getChannels]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/ceo/people/:userId
export async function deleteUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const ceoId = req.userId!;
    const targetUserId = req.params.userId as string;

    if (ceoId === targetUserId) {
      res.status(400).json({ message: 'You cannot delete your own account.' });
      return;
    }

    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser) {
      // If not a user, maybe it's a pending invite — delete the invite token
      const invite = await prisma.inviteToken.findUnique({ where: { id: targetUserId } });
      if (invite) {
        await prisma.inviteToken.delete({ where: { id: targetUserId } });
        res.json({ message: 'Pending invite deleted successfully.' });
        return;
      }

      res.status(404).json({ message: 'User not found.' });
      return;
    }

    await prisma.user.update({
      where: { id: targetUserId },
      data: { isActive: false, departmentId: null, deletedAt: new Date() },
    });

    res.json({ message: 'User deleted successfully.' });
  } catch (err) {
    console.error('[ceo/deleteUser]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/ceo/users/all
export async function getAllActiveUsers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        role: true,
        department: {
          select: {
            id: true,
            name: true,
            color: true
          }
        }
      },
      orderBy: { name: 'asc' }
    });
    res.json(users);
  } catch (err) {
    console.error('[ceo/getAllActiveUsers]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/ceo/projects?status=ACTIVE|ARCHIVED|COMPLETED
export async function getCeoProjects(req: AuthRequest, res: Response): Promise<void> {
  try {
    const queryStatus = req.query.status as string;
    const status = queryStatus === 'ARCHIVED' ? 'ARCHIVED' : queryStatus === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE';
    
    const projects = await prisma.project.findMany({
      where: { status },
      include: {
        leader: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            department: { select: { name: true, color: true } }
          }
        },
        phases: true,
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
    console.error('[ceo/getCeoProjects]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/ceo/projects
export async function createProject(req: AuthRequest, res: Response): Promise<void> {
  try {
    const createdById = req.userId!;
    const { title, description, deadline, leaderId, memberIds, phases } = req.body as {
      title: string;
      description?: string;
      deadline?: string | null;
      leaderId: string;
      memberIds: string[];
      phases?: { title: string; startDate?: string | null; endDate?: string | null }[];
    };

    if (!title || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ message: 'Project title is required.' });
      return;
    }

    if (!leaderId) {
      res.status(400).json({ message: 'Project leader is required.' });
      return;
    }

    // Combine leader and memberIds, removing duplicates
    const allMemberIds = Array.from(new Set([leaderId, ...memberIds]));

    if (allMemberIds.length < 2) {
      res.status(400).json({ message: 'At least 2 members total are required (including the leader).' });
      return;
    }

    // Run in a transaction
    const newProject = await prisma.$transaction(async (tx) => {
      // 1. Create the ChatChannel of type 'PROJECT'
      const channel = await tx.chatChannel.create({
        data: {
          name: title.trim(),
          type: 'PROJECT',
          members: {
            create: allMemberIds.map((userId) => ({
              userId,
            })),
          },
        },
      });

      // 2. Create the Project
      const project = await tx.project.create({
        data: {
          title: title.trim(),
          description: description?.trim() || null,
          deadline: deadline ? new Date(deadline) : null,
          status: 'ACTIVE',
          progress: 0,
          leaderId,
          createdById,
          chatChannelId: channel.id,
          members: {
            create: allMemberIds.map((userId) => ({
              userId,
            })),
          },
          phases: phases?.length ? {
            create: phases.map(p => ({
              title: p.title.trim(),
              startDate: p.startDate ? new Date(p.startDate) : null,
              endDate: p.endDate ? new Date(p.endDate) : null
            }))
          } : undefined,
        },
        include: {
          phases: true,
          leader: {
            select: {
              id: true,
              name: true,
              email: true,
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
                  email: true,
                  avatarUrl: true,
                  role: true,
                  department: { select: { name: true, color: true } }
                }
              }
            }
          }
        }
      });

      return project;
    }, {
      timeout: 15000
    });

    // Dispatch notifications and emails in the background
    Promise.resolve().then(async () => {
      try {
        const leaderName = newProject.leader.name;
        for (const member of newProject.members) {
          const u = member.user;
          const isLeader = u.id === leaderId;
          const roleLabel = isLeader ? 'Project Lead' : 'Project Member';

          // Determine navigation path based on member's role
          let linkPath = `/team/projects/${newProject.id}`;
          if (isLeader && u.role === 'LEADER') {
            linkPath = `/leader/projects/${newProject.id}`;
          } else if (u.role === 'CEO' || u.role === 'MD') {
            linkPath = `/ceo/projects/${newProject.id}`;
          }

          // Send web notification
          await createNotification({
            userId: u.id,
            type: 'ANNOUNCEMENT',
            title: 'New Project Assignment',
            body: `You have been added to the project: ${newProject.title} (${roleLabel})`,
            linkPath,
            entityId: newProject.id
          }).catch(err => console.error(`Failed to notify user ${u.id}:`, err));

          // Send email
          await sendProjectAssignmentEmail({
            toEmail: u.email,
            toName: u.name,
            projectTitle: newProject.title,
            projectDescription: newProject.description || undefined,
            projectDeadline: newProject.deadline ? newProject.deadline.toISOString() : null,
            projectLeaderName: leaderName,
            projectRole: roleLabel,
            projectId: newProject.id
          }).catch(err => console.error(`Failed to email user ${u.email}:`, err));
        }
      } catch (asyncErr) {
        console.error('Error in post-project-creation background tasks:', asyncErr);
      }
    });

    await logActivity({
      actorId: createdById,
      action: ACTIVITY_ACTIONS.PROJECT_CREATED,
      targetType: 'PROJECT',
      targetId: newProject.id,
      summary: `Created project "${newProject.title}"`,
      metadata: { title: newProject.title, leaderName: newProject.leader.name, memberCount: newProject.members.length },
    });

    res.status(201).json(newProject);
  } catch (err) {
    console.error('[ceo/createProject]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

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

// GET /api/ceo/projects/:id
export async function getProjectDetail(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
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

    const contribution = computeContributions(
      project.tasks,
      project.members.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        avatarUrl: m.user.avatarUrl,
        role: m.user.role,
      })),
    );

    res.json({ ...project, contribution });
  } catch (err) {
    console.error('[ceo/getProjectDetail]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/projects/:id
export async function updateProject(req: AuthRequest, res: Response): Promise<void> {
  try {
    const actorId = req.userId!;
    const id = req.params.id as string;
    const { title, description, deadline } = req.body as {
      title?: string;
      description?: string | null;
      deadline?: string | null;
    };

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (project.status !== 'ACTIVE') {
      res.status(400).json({ message: 'Archived or completed projects cannot be edited' });
      return;
    }

    const data: any = {};
    if (title !== undefined) {
      if (!title.trim()) {
        res.status(400).json({ message: 'Title cannot be empty' });
        return;
      }
      data.title = title.trim();
    }
    if (description !== undefined) {
      data.description = description ? description.trim() : null;
    }
    if (deadline !== undefined) {
      data.deadline = deadline ? new Date(deadline) : null;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.project.update({
        where: { id },
        data,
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
          }
        }
      });

      if (title !== undefined && p.chatChannelId) {
        await tx.chatChannel.update({
          where: { id: p.chatChannelId },
          data: { name: title.trim() }
        });
      }

      return p;
    });

    await logActivity({
      actorId,
      action: ACTIVITY_ACTIONS.PROJECT_UPDATED,
      targetType: 'PROJECT',
      targetId: id,
      summary: `Updated project "${updated.title}"`,
      metadata: { title: updated.title, fields: Object.keys(data) },
    });

    res.json(updated);
  } catch (err) {
    console.error('[ceo/updateProject]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/projects/:id/status
export async function deleteProject(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        files: { select: { storedName: true } },
      },
    });

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    // Optionally delete chat channel if there is one
    if (project.chatChannelId) {
      await prisma.chatChannel.delete({
        where: { id: project.chatChannelId }
      });
    }

    // Delete project itself, prisma cascade takes care of members, tasks, phases, files
    await prisma.project.delete({
      where: { id }
    });

    // Remove private FILES uploads belonging to the deleted project.
    await deleteStoredProjectFiles(project.files.map((file) => file.storedName));

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.PROJECT_DELETED,
      targetType: 'PROJECT',
      targetId: id,
      summary: `Deleted project "${project.title}"`
    });

    res.json({ success: true });
  } catch (err: any) {
    console.error('[ceo/deleteProject]', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function updateProjectStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const actorId = req.userId!;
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
        }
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
      actorId,
      action,
      targetType: 'PROJECT',
      targetId: id,
      summary: `${summaryVerb} project "${updated.title}"`,
      metadata: { title: updated.title, newStatus: status },
    });

    res.json(updated);
  } catch (err) {
    console.error('[ceo/updateProjectStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/ceo/projects/:id/members
export async function addProjectMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const actorId = req.userId!;
    const id = req.params.id as string;
    const { userId } = req.body as { userId: string };

    if (!userId) {
      res.status(400).json({ message: 'User ID is required' });
      return;
    }

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (project.status !== 'ACTIVE') {
      res.status(400).json({ message: 'Cannot modify members of an archived or completed project' });
      return;
    }

    const existingMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: id,
          userId,
        }
      }
    });

    if (existingMember) {
      res.status(400).json({ message: 'User is already a member of this project' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.projectMember.create({
        data: {
          projectId: id,
          userId,
        }
      });

      if (project.chatChannelId) {
        const chMember = await tx.chatMember.findUnique({
          where: {
            channelId_userId: {
              channelId: project.chatChannelId,
              userId
            }
          }
        });
        if (!chMember) {
          await tx.chatMember.create({
            data: {
              channelId: project.chatChannelId,
              userId
            }
          });
        }
      }
    });

    const updatedProject = await prisma.project.findUnique({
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

    // Dispatch notification and email for the new member
    Promise.resolve().then(async () => {
      try {
        const u = await prisma.user.findUnique({ where: { id: userId } });
        if (u) {
          const isLeader = u.id === updatedProject?.leaderId;
          const roleLabel = isLeader ? 'Project Lead' : 'Project Member';

          let linkPath = `/team/projects/${id}`;
          if (isLeader && u.role === 'LEADER') {
            linkPath = `/leader/projects/${id}`;
          } else if (u.role === 'CEO' || u.role === 'MD') {
            linkPath = `/ceo/projects/${id}`;
          }

          // Web notification
          await createNotification({
            userId: u.id,
            type: 'ANNOUNCEMENT',
            title: 'New Project Assignment',
            body: `You have been added to the project: ${updatedProject?.title} (${roleLabel})`,
            linkPath,
            entityId: id
          }).catch(err => console.error(`Failed to notify user ${u.id}:`, err));

          // Email notification
          await sendProjectAssignmentEmail({
            toEmail: u.email,
            toName: u.name,
            projectTitle: updatedProject?.title || 'Unknown Project',
            projectDescription: updatedProject?.description || undefined,
            projectDeadline: updatedProject?.deadline ? updatedProject.deadline.toISOString() : null,
            projectLeaderName: updatedProject?.leader.name || 'Unknown',
            projectRole: roleLabel,
            projectId: id
          }).catch(err => console.error(`Failed to email user ${u.email}:`, err));
        }
      } catch (asyncErr) {
        console.error('Error in post-project-member-add background tasks:', asyncErr);
      }
    });

    const addedName = updatedProject?.members.find((m) => m.userId === userId)?.user.name ?? 'a member';
    await logActivity({
      actorId,
      action: ACTIVITY_ACTIONS.PROJECT_MEMBER_ADDED,
      targetType: 'PROJECT',
      targetId: id,
      summary: `Added ${addedName} to project "${updatedProject?.title ?? ''}"`,
      metadata: { projectTitle: updatedProject?.title, addedUserId: userId, addedName },
    });

    res.json(updatedProject);
  } catch (err) {
    console.error('[ceo/addProjectMember]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/ceo/projects/:id/members/:userId
export async function removeProjectMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const userId = req.params.userId as string;

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (project.status !== 'ACTIVE') {
      res.status(400).json({ message: 'Cannot modify members of an archived or completed project' });
      return;
    }

    if (project.leaderId === userId) {
      res.status(400).json({ message: 'Cannot remove the project leader. Change the leader first.' });
      return;
    }

    const member = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: id,
          userId,
        }
      }
    });

    if (!member) {
      res.status(404).json({ message: 'Member not found in project' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.projectMember.delete({
        where: {
          projectId_userId: {
            projectId: id,
            userId,
          }
        }
      });

      if (project.chatChannelId) {
        await tx.chatMember.deleteMany({
          where: {
            channelId: project.chatChannelId,
            userId,
          }
        });
      }
    });

    const updatedProject = await prisma.project.findUnique({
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

    res.json(updatedProject);
  } catch (err) {
    console.error('[ceo/removeProjectMember]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/projects/:id/leader
export async function changeProjectLeader(req: AuthRequest, res: Response): Promise<void> {
  try {
    const actorId = req.userId!;
    const id = req.params.id as string;
    const { leaderId } = req.body as { leaderId: string };

    if (!leaderId) {
      res.status(400).json({ message: 'Leader ID is required' });
      return;
    }

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (project.status !== 'ACTIVE') {
      res.status(400).json({ message: 'Cannot modify leader of an archived or completed project' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id },
        data: { leaderId }
      });

      const member = await tx.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId: id,
            userId: leaderId
          }
        }
      });
      if (!member) {
        await tx.projectMember.create({
          data: {
            projectId: id,
            userId: leaderId
          }
        });
      }

      if (project.chatChannelId) {
        const chMember = await tx.chatMember.findUnique({
          where: {
            channelId_userId: {
              channelId: project.chatChannelId,
              userId: leaderId
            }
          }
        });
        if (!chMember) {
          await tx.chatMember.create({
            data: {
              channelId: project.chatChannelId,
              userId: leaderId
            }
          });
        }
      }
    });

    const updatedProject = await prisma.project.findUnique({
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

    await logActivity({
      actorId,
      action: ACTIVITY_ACTIONS.PROJECT_LEADER_CHANGED,
      targetType: 'PROJECT',
      targetId: id,
      summary: `Changed leader of project "${updatedProject?.title ?? ''}" to ${updatedProject?.leader.name ?? ''}`,
      metadata: { projectTitle: updatedProject?.title, newLeaderId: leaderId, newLeaderName: updatedProject?.leader.name },
    });

    res.json(updatedProject);
  } catch (err) {
    console.error('[ceo/changeProjectLeader]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/ceo/projects/:id/tasks
export async function createProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const actorId = req.userId!;
    const id = req.params.id as string;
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
      // In-app notification — was missing, so users only got email.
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

    await logActivity({
      actorId,
      action: ACTIVITY_ACTIONS.TASK_CREATED,
      targetType: 'PROJECT_TASK',
      targetId: newTask.id,
      summary: `Created task "${newTask.title}" for ${newTask.assignee?.name ?? 'a member'}`,
      metadata: { taskTitle: newTask.title, projectId: id, assigneeName: newTask.assignee?.name },
    });

    res.status(201).json(newTask);
  } catch (err) {
    console.error('[ceo/createProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/projects/:id/tasks/:taskId
export async function updateProjectTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const actorId = req.userId!;
    const id = req.params.id as string;
    const taskId = req.params.taskId as string;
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

    const data: any = {};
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
    if (status !== undefined) {
      if (!['TODO', 'IN_PROGRESS', 'DONE'].includes(status)) {
        res.status(400).json({ message: 'Invalid status' });
        return;
      }
      data.status = status;
    }
    if (phaseId !== undefined) {
      data.phaseId = phaseId;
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

    if (status !== undefined && status !== task.status) {
      await logActivity({
        actorId,
        action: ACTIVITY_ACTIONS.TASK_STATUS_CHANGED,
        targetType: 'PROJECT_TASK',
        targetId: taskId,
        summary: `Changed task "${updatedTask.title}" from ${task.status} to ${status}`,
        metadata: { taskTitle: updatedTask.title, projectId: id, from: task.status, to: status },
      });
    }

    res.json(updatedTask);
  } catch (err) {
    console.error('[ceo/updateProjectTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Operations Manager endpoints ─────────────────────────────────────────────
// ALL three are CEO-only (enforced at the route level via requireRole(['CEO'])).

// GET /api/ceo/om/current
export async function getCurrentOM(_req: AuthRequest, res: Response): Promise<void> {
  try {
    const om = await prisma.user.findFirst({
      where: { isOM: true, isActive: true },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true },
    });
    res.json(om ?? null);
  } catch (err) {
    console.error('[ceo/getCurrentOM]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/om/assign  — body: { userId }
export async function assignOM(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    // 409 guard: only one OM at a time
    const existing = await prisma.user.findFirst({ where: { isOM: true, isActive: true } });
    if (existing) {
      res.status(409).json({
        message: 'An Operations Manager is already assigned. Revoke the current OM first.',
      });
      return;
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true, isActive: true },
    });
    if (!target || !target.isActive) { res.status(404).json({ message: 'User not found or inactive' }); return; }

    await prisma.user.update({ where: { id: userId }, data: { isOM: true } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.OM_ASSIGNED,
      targetType: 'USER',
      targetId: userId,
      summary: `Assigned ${target.name} as Operations Manager`,
      metadata: { targetName: target.name },
    });

    res.json({ ...target, isOM: true });
  } catch (err) {
    console.error('[ceo/assignOM]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/om/revoke  — body: { userId }
export async function revokeOM(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    if (!target) { res.status(404).json({ message: 'User not found' }); return; }

    await prisma.user.update({ where: { id: userId }, data: { isOM: false } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.OM_REVOKED,
      targetType: 'USER',
      targetId: userId,
      summary: `Revoked Operations Manager role from ${target.name}`,
      metadata: { targetName: target.name },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[ceo/revokeOM]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Sub-OM ────────────────────────────────────────────────────────────────
// Same Operations section as the OM minus Leave Requests. Unlike the OM there
// is no single-holder rule — the CEO can appoint several Sub-OMs.

// GET /api/ceo/sub-om/list
export async function listSubOMs(_req: AuthRequest, res: Response): Promise<void> {
  try {
    const subOMs = await prisma.user.findMany({
      where: { isSubOM: true, isActive: true },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true },
      orderBy: { name: 'asc' },
    });
    res.json(subOMs);
  } catch (err) {
    console.error('[ceo/listSubOMs]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/sub-om/assign — body: { userId }
export async function assignSubOM(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true, isActive: true, isOM: true },
    });
    if (!target || !target.isActive) { res.status(404).json({ message: 'User not found or inactive' }); return; }

    // The full OM already has everything a Sub-OM does; stacking both would
    // only create an ambiguous state to reason about later.
    if (target.isOM) {
      res.status(409).json({ message: 'This user is already the Operations Manager.' });
      return;
    }

    await prisma.user.update({ where: { id: userId }, data: { isSubOM: true } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.SUB_OM_ASSIGNED,
      targetType: 'USER',
      targetId: userId,
      summary: `Appointed ${target.name} as Sub Operations Manager`,
      metadata: { targetName: target.name },
    });

    res.json({ ...target, isSubOM: true });
  } catch (err) {
    console.error('[ceo/assignSubOM]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/sub-om/revoke — body: { userId }
export async function revokeSubOM(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    if (!target) { res.status(404).json({ message: 'User not found' }); return; }

    await prisma.user.update({ where: { id: userId }, data: { isSubOM: false } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.SUB_OM_REVOKED,
      targetType: 'USER',
      targetId: userId,
      summary: `Revoked Sub Operations Manager role from ${target.name}`,
      metadata: { targetName: target.name },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[ceo/revokeSubOM]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Support Agents ────────────────────────────────────────────────────────
// The support queue only. No Operations section, no leave, no reports. The
// point is cover: when the OM and Sub-OM are both away, tickets still get
// answered without handing anyone the rest of Operations.
//
// Like Sub-OM there is no single-holder rule, and unlike Sub-OM it stacks
// with nothing, so any active user can hold it.

// GET /api/ceo/support-agent/list
export async function listSupportAgents(_req: AuthRequest, res: Response): Promise<void> {
  try {
    const agents = await prisma.user.findMany({
      where: { isSupportAgent: true, isActive: true },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true },
      orderBy: { name: 'asc' },
    });
    res.json(agents);
  } catch (err) {
    console.error('[ceo/listSupportAgents]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/support-agent/assign — body: { userId }
export async function assignSupportAgent(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true, isActive: true, isOM: true, isSubOM: true },
    });
    if (!target || !target.isActive) { res.status(404).json({ message: 'User not found or inactive' }); return; }

    // OM and Sub-OM already reach the support queue through their own
    // entitlement. Adding this on top would be a flag that changes nothing,
    // and a confusing one to reason about when it is later revoked.
    if (target.isOM || target.isSubOM) {
      res.status(409).json({
        message: `${target.name} already handles support as ${target.isOM ? 'the Operations Manager' : 'a Sub Operations Manager'}.`,
      });
      return;
    }

    await prisma.user.update({ where: { id: userId }, data: { isSupportAgent: true } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.SUPPORT_AGENT_ASSIGNED,
      targetType: 'USER',
      targetId: userId,
      summary: `Appointed ${target.name} as a Support Agent`,
      metadata: { targetName: target.name },
    });

    res.json({ ...target, isSupportAgent: true });
  } catch (err) {
    console.error('[ceo/assignSupportAgent]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/support-agent/revoke — body: { userId }
export async function revokeSupportAgent(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    if (!target) { res.status(404).json({ message: 'User not found' }); return; }

    await prisma.user.update({ where: { id: userId }, data: { isSupportAgent: false } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.SUPPORT_AGENT_REVOKED,
      targetType: 'USER',
      targetId: userId,
      summary: `Revoked the Support Agent role from ${target.name}`,
      metadata: { targetName: target.name },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[ceo/revokeSupportAgent]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Co-Leaders ────────────────────────────────────────────────────────────
// Task-only leader powers within one department: assign tasks, approve/
// reject, and change status. Everything else in the Leader panel (team
// management, reviews, projects, leave) stays closed to them. Like Sub-OM
// there is no single-holder rule — several Co-Leaders can exist at once,
// each scoped to whichever department they already belong to. A department's
// own Leader can also appoint/revoke Co-Leaders from their team (see
// leader.controller.ts); this is the CEO's org-wide equivalent.

// GET /api/ceo/co-leader/list
export async function listCoLeaders(_req: AuthRequest, res: Response): Promise<void> {
  try {
    const coLeaders = await prisma.user.findMany({
      where: { isCoLeader: true, isActive: true },
      select: {
        id: true, name: true, email: true, role: true, avatarUrl: true,
        department: { select: { id: true, name: true, color: true } },
      },
      orderBy: { name: 'asc' },
    });
    res.json(coLeaders);
  } catch (err) {
    console.error('[ceo/listCoLeaders]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/co-leader/assign — body: { userId }
export async function assignCoLeader(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, name: true, email: true, role: true, avatarUrl: true, isActive: true,
        isOM: true, isSubOM: true, isCoLeader: true, departmentId: true,
        department: { select: { id: true, name: true, color: true } },
      },
    });
    if (!target || !target.isActive) { res.status(404).json({ message: 'User not found or inactive' }); return; }

    if (target.role !== 'TEAM') {
      res.status(400).json({ message: 'Only Team members can be appointed Co-Leader.' });
      return;
    }
    if (!target.departmentId) {
      res.status(400).json({ message: `${target.name} is not assigned to a department yet.` });
      return;
    }
    if (target.isCoLeader) {
      res.status(409).json({ message: `${target.name} is already a Co-Leader.` });
      return;
    }
    // OM and Sub-OM already carry org-wide operational access; stacking a
    // dept-scoped task role on top would be a flag that changes nothing.
    if (target.isOM || target.isSubOM) {
      res.status(409).json({
        message: `${target.name} already has Operations access as ${target.isOM ? 'the Operations Manager' : 'a Sub Operations Manager'}.`,
      });
      return;
    }

    await prisma.user.update({ where: { id: userId }, data: { isCoLeader: true } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.CO_LEADER_ASSIGNED,
      targetType: 'USER',
      targetId: userId,
      summary: `Appointed ${target.name} as Co-Leader of ${target.department?.name ?? 'their department'}`,
      metadata: { targetName: target.name, departmentId: target.departmentId },
    });

    res.json({ ...target, isCoLeader: true });
  } catch (err) {
    console.error('[ceo/assignCoLeader]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/co-leader/revoke — body: { userId }
export async function revokeCoLeader(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.body as { userId: string };
    if (!userId) { res.status(400).json({ message: 'userId is required' }); return; }

    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    if (!target) { res.status(404).json({ message: 'User not found' }); return; }

    await prisma.user.update({ where: { id: userId }, data: { isCoLeader: false } });

    await logActivity({
      actorId: req.userId!,
      action: ACTIVITY_ACTIONS.CO_LEADER_REVOKED,
      targetType: 'USER',
      targetId: userId,
      summary: `Revoked the Co-Leader role from ${target.name}`,
      metadata: { targetName: target.name },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[ceo/revokeCoLeader]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/ceo/tasks
export async function createCeoTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const creatorId = req.userId!;
    const { title, description, dueDate, points, priority, assigneeId, assigneeIds, departmentId, isExpoTask } = req.body as {
      title:         string;
      description?:  string;
      dueDate:       string;
      points:        number;
      priority?:     string;
      assigneeId?:   string;
      assigneeIds?:  string[];
      departmentId?: string;
      isExpoTask?:   boolean;
    };

    if (!title?.trim()) {
      res.status(400).json({ message: 'Title is required.' });
      return;
    }

    if (typeof points !== 'number' || points < 0) {
      res.status(400).json({ message: 'Points must be 0 or greater.' });
      return;
    }

    if (!dueDate) {
      res.status(400).json({ message: 'Due date is required.' });
      return;
    }

    const requestedAssignees = Array.isArray(assigneeIds)
      ? assigneeIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    const targetAssigneeIds = Array.from(new Set(requestedAssignees.length > 0 ? requestedAssignees : (assigneeId ? [assigneeId] : [])));

    for (const targetId of targetAssigneeIds) {
      const suspendedErr = await rejectIfSuspended(targetId);
      if (suspendedErr) {
        res.status(400).json({ message: suspendedErr });
        return;
      }
    }

    const explicitDeptId = departmentId || null;
    const mappedPriority = priority === 'URGENT' ? 4 : priority === 'HIGH' ? 3 : priority === 'MEDIUM' ? 2 : 1;
    const normalizedTitle = title.trim();
    const normalizedDescription = description?.trim() || null;
    const normalizedDueDate = new Date(dueDate);
    const expoFlag = isExpoTask === true;

    const notifyAssignment = (task: { id: string; title: string; description: string | null; dueDate: Date | null }, targetId: string) => {
      (async () => {
        try {
          const assignee = await prisma.user.findUnique({
            where: { id: targetId },
            select: { role: true, email: true, name: true },
          });
          if (!assignee) return;
          await createNotification({
            userId: targetId,
            type: 'TASK_ASSIGNED',
            title: expoFlag ? 'New Malakand Expo task' : 'New task assigned to you',
            body: `${expoFlag ? 'Malakand Expo · ' : ''}${normalizedTitle}`,
            linkPath: `${roleBasePath(assignee.role)}/tasks/${task.id}`,
            entityId: task.id,
          });
          if (!expoFlag) {
            await sendTaskAssignmentEmail({
              toEmail: assignee.email,
              toName: assignee.name,
              taskTitle: task.title,
              taskDescription: task.description,
              taskDeadline: task.dueDate,
              taskPriority: priority || 'MEDIUM',
              taskId: task.id,
              taskRole: assignee.role,
            });
          }
        } catch (err) {
          console.error('[ceo/createCeoTask] background notify failed:', err);
        }
      })();
    };

    if (targetAssigneeIds.length > 1) {
      const assigneeUsers = await prisma.user.findMany({
        where: { id: { in: targetAssigneeIds } },
        select: { id: true, isActive: true, departmentId: true },
      });
      const byId = new Map(assigneeUsers.map((u) => [u.id, u]));
      for (const targetId of targetAssigneeIds) {
        const user = byId.get(targetId);
        if (!user || !user.isActive) {
          res.status(400).json({ message: 'One or more assignees were not found or are inactive.' });
          return;
        }
      }

      const tasks = await prisma.$transaction(
        targetAssigneeIds.map((targetId) => {
          const user = byId.get(targetId)!;
          return prisma.task.create({
            data: {
              title: normalizedTitle,
              description: normalizedDescription,
              status: TaskStatus.TODO,
              priority: mappedPriority,
              points,
              dueDate: normalizedDueDate,
              departmentId: explicitDeptId || user.departmentId || null,
              createdById: creatorId,
              assigneeId: targetId,
              assignedAt: new Date(),
              isExpoTask: expoFlag,
            },
          });
        })
      );

      res.status(201).json({ tasks, count: tasks.length, bulk: true });
      for (const task of tasks) {
        if (task.assigneeId) notifyAssignment(task, task.assigneeId);
      }
      return;
    }

    const singleAssigneeId = targetAssigneeIds[0];
    let finalDeptId = explicitDeptId;
    if (singleAssigneeId) {
      const assigneeUser = await prisma.user.findUnique({
        where: { id: singleAssigneeId }
      });
      if (!assigneeUser || !assigneeUser.isActive) {
        res.status(400).json({ message: 'Assignee not found or inactive.' });
        return;
      }
      if (!finalDeptId && assigneeUser.departmentId) {
        finalDeptId = assigneeUser.departmentId;
      }
    }

    const task = await prisma.task.create({
      data: {
        title: normalizedTitle,
        description: normalizedDescription,
        status: TaskStatus.TODO,
        priority: mappedPriority,
        points,
        dueDate: normalizedDueDate,
        departmentId: finalDeptId,
        createdById: creatorId,
        assigneeId: singleAssigneeId || null,
        assignedAt: singleAssigneeId ? new Date() : null,
        isExpoTask: expoFlag,
      },
    });

    // Respond first — the client only needs the task. Notification + email are
    // background so a slow email API can never delay the create.
    res.status(201).json(task);

    if (singleAssigneeId) {
      notifyAssignment(task, singleAssigneeId);
    }
  } catch (err) {
    console.error('[ceo/createCeoTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/tasks/:id
export async function updateCeoTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const task = await prisma.task.findUnique({ where: { id } });
    if (!task) {
      res.status(404).json({ message: 'Task not found.' });
      return;
    }

    const {
      title, description, dueDate, points, priority, status, assigneeId, departmentId,
    } = req.body as {
      title?:       string;
      description?: string;
      dueDate?:     string | null;
      points?:      number;
      priority?:    string;
      status?:      TaskStatus;
      assigneeId?:  string | null;
      departmentId?: string | null;
    };

    let finalDeptId = departmentId !== undefined ? departmentId : task.departmentId;
    if (assigneeId && assigneeId !== task.assigneeId) {
      const assigneeUser = await prisma.user.findUnique({
        where: { id: assigneeId }
      });
      if (!assigneeUser || !assigneeUser.isActive) {
        res.status(400).json({ message: 'Assignee not found or inactive.' });
        return;
      }
      if (departmentId === undefined && assigneeUser.departmentId) {
        finalDeptId = assigneeUser.departmentId;
      }
    }

    const prevStatus   = task.status;
    const nextStatus   = status ?? prevStatus;
    const nextAssignee = assigneeId ?? task.assigneeId;
    const pointsValue  = points !== undefined ? points : task.points;
    const mappedPriority = priority === 'URGENT' ? 4 : priority === 'HIGH' ? 3 : priority === 'MEDIUM' ? 2 : priority === 'LOW' ? 1 : undefined;

    if (prevStatus === TaskStatus.DONE && status !== undefined && status !== TaskStatus.DONE) {
      res.status(400).json({ message: 'Completed tasks cannot be moved out of DONE status.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.task.update({
        where: { id },
        data: {
          ...(title       !== undefined ? { title }                       : {}),
          ...(description !== undefined ? { description }                 : {}),
          ...(dueDate     !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
          ...(points      !== undefined ? { points }                      : {}),
          ...(mappedPriority !== undefined ? { priority: mappedPriority } : {}),
          ...(status      !== undefined ? { status }                      : {}),
          ...(assigneeId  !== undefined ? { assigneeId }                  : {}),
          ...(assigneeId !== undefined && assigneeId !== task.assigneeId ? { assignedAt: assigneeId ? new Date() : null } : {}),
          departmentId: finalDeptId,
        },
        include: {
          assignee: { select: { id: true, name: true, avatarUrl: true } },
          department: { select: { name: true, color: true } },
        },
      });

      // Award points when status moves TO Done (and wasn't already Done).
      // Judged against the due date that was actually persisted, so a CEO who
      // extends the deadline and completes in the same call is on time.
      if (nextStatus === TaskStatus.DONE && prevStatus !== TaskStatus.DONE && nextAssignee) {
        await awardTaskPoints(tx, {
          userId:  nextAssignee,
          taskId:  id,
          points:  pointsValue,
          dueDate: saved.dueDate,
          tzOffsetMinutes: readTzOffset(req.headers),
        });
      }

      // Revert points when status moves FROM Done to something else
      if (prevStatus === TaskStatus.DONE && nextStatus !== TaskStatus.DONE) {
        const lastAward = await tx.pointsLog.findFirst({
          where: {
            sourceId: id,
            sourceType: 'TASK',
          },
          orderBy: { createdAt: 'desc' },
        });

        if (lastAward && lastAward.amount > 0) {
          await tx.pointsLog.create({
            data: {
              userId: lastAward.userId,
              sourceType: 'TASK_REVERTED',
              sourceId: id,
              amount: -lastAward.amount,
            },
          });
        }
      }

      return saved;
    });

    // Respond first, then notify in the background.
    res.json(updated);

    if (assigneeId && assigneeId !== task.assigneeId) {
      (async () => {
        try {
          const assignee = await prisma.user.findUnique({
            where: { id: assigneeId },
            select: { role: true, email: true, name: true },
          });
          if (!assignee) return;
          await createNotification({
            userId: assigneeId,
            type: 'TASK_ASSIGNED',
            title: 'Task assigned to you',
            body: updated.title,
            linkPath: `${roleBasePath(assignee.role)}/tasks/${id}`,
            entityId: id,
          });
          await sendTaskAssignmentEmail({
            toEmail: assignee.email,
            toName: assignee.name,
            taskTitle: updated.title,
            taskDescription: updated.description,
            taskDeadline: updated.dueDate,
            taskPriority: priority || (updated.priority === 4 ? 'URGENT' : updated.priority === 3 ? 'HIGH' : updated.priority === 2 ? 'MEDIUM' : 'LOW'),
            taskId: id,
            taskRole: assignee.role,
          });
        } catch (err) {
          console.error('[ceo/updateCeoTask] background notify failed:', err);
        }
      })();
    }
  } catch (err) {
    console.error('[ceo/updateCeoTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/ceo/tasks/:id
export async function deleteCeoTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const task = await prisma.task.findUnique({ where: { id } });
    if (!task) {
      res.status(404).json({ message: 'Task not found.' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      if (task.status === TaskStatus.DONE) {
        const lastAward = await tx.pointsLog.findFirst({
          where: {
            sourceId: id,
            sourceType: 'TASK',
          },
          orderBy: { createdAt: 'desc' },
        });

        if (lastAward && lastAward.amount > 0) {
          await tx.pointsLog.create({
            data: {
              userId: lastAward.userId,
              sourceType: 'TASK_REVERTED',
              sourceId: id,
              amount: -lastAward.amount,
            },
          });
        }
      }

      await tx.taskComment.deleteMany({ where: { taskId: id } });
      await tx.taskAttachment.deleteMany({ where: { taskId: id } });
      await tx.task.delete({ where: { id } });
    });

    res.json({ message: 'Task deleted.' });
  } catch (err) {
    console.error('[ceo/deleteCeoTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/tasks/:id/approve
export async function approveCeoTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const task = await prisma.task.findUnique({
      where: { id },
      include: { assignee: { select: { id: true, role: true } } },
    });
    if (!task) {
      res.status(404).json({ message: 'Task not found.' });
      return;
    }

    if (task.assignee?.role !== 'LEADER') {
      res.status(400).json({ message: 'CEO can only approve or reject tasks assigned to leaders.' });
      return;
    }

    if (task.status !== 'PENDING_APPROVAL') {
      res.status(400).json({ message: 'Task is not pending approval.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.task.update({
        where: { id },
        data: { status: 'DONE' },
        include: {
          assignee: { select: { id: true, name: true, avatarUrl: true } },
        },
      });

      if (task.points > 0 && task.assigneeId) {
        await awardTaskPoints(tx, {
          userId: task.assigneeId,
          taskId: id,
          points: task.points,
          dueDate: task.dueDate,
          tzOffsetMinutes: readTzOffset(req.headers),
        });
      }

      return saved;
    });

    // Respond first; notification + audit log run in the background.
    res.json(updated);

    (async () => {
      try {
        if (task.assigneeId) {
          const assignee = await prisma.user.findUnique({
            where: { id: task.assigneeId },
            select: { role: true },
          });
          if (assignee) {
            await createNotification({
              userId: task.assigneeId,
              type: 'TASK_ASSIGNED',
              title: 'Task approved',
              body: `Your task "${task.title}" has been approved by the CEO.`,
              linkPath: `${roleBasePath(assignee.role)}/tasks/${id}`,
              entityId: id,
            });
          }
        }
        await logActivity({
          actorId: req.userId!,
          action: ACTIVITY_ACTIONS.TASK_APPROVED,
          targetType: 'TASK',
          targetId: id,
          summary: `Approved task "${task.title}"`,
          metadata: { taskTitle: task.title, assigneeId: task.assigneeId },
        });
      } catch (err) {
        console.error('[ceo/approveCeoTask] background failed:', err);
      }
    })();
  } catch (err) {
    console.error('[ceo/approveCeoTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/ceo/tasks/:id/reject
export async function rejectCeoTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const { reason } = req.body as { reason?: string };

    const task = await prisma.task.findUnique({
      where: { id },
      include: { assignee: { select: { id: true, role: true } } },
    });
    if (!task) {
      res.status(404).json({ message: 'Task not found.' });
      return;
    }

    if (task.assignee?.role !== 'LEADER') {
      res.status(400).json({ message: 'CEO can only approve or reject tasks assigned to leaders.' });
      return;
    }

    if (task.status !== 'PENDING_APPROVAL') {
      res.status(400).json({ message: 'Task is not pending approval.' });
      return;
    }

    const updated = await prisma.task.update({
      where: { id },
      data: { status: 'IN_PROGRESS' },
      select: { id: true, status: true, updatedAt: true, title: true, assigneeId: true },
    });

    // Respond first; notification + audit log run in the background.
    res.json(updated);

    (async () => {
      try {
        if (task.assigneeId) {
          const assignee = await prisma.user.findUnique({
            where: { id: task.assigneeId },
            select: { role: true },
          });
          if (assignee) {
            const body = reason
              ? `"${task.title}" was sent back by the CEO: ${reason}`
              : `"${task.title}" was sent back by the CEO for changes.`;
            await createNotification({
              userId: task.assigneeId,
              type: 'TASK_ASSIGNED',
              title: 'Task needs changes',
              body,
              linkPath: `${roleBasePath(assignee.role)}/tasks/${id}`,
              entityId: id,
            });
          }
        }
        await logActivity({
          actorId: req.userId!,
          action: ACTIVITY_ACTIONS.TASK_REJECTED,
          targetType: 'TASK',
          targetId: id,
          summary: `Sent back task "${task.title}" for changes`,
          metadata: { taskTitle: task.title, assigneeId: task.assigneeId, reason: reason ?? null },
        });
      } catch (err) {
        console.error('[ceo/rejectCeoTask] background failed:', err);
      }
    })();
  } catch (err) {
    console.error('[ceo/rejectCeoTask]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/ceo/settings/maintenance
export async function getMaintenanceStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: 'maintenanceMode' },
    });
    res.json({ enabled: setting?.value === 'true' });
  } catch (err) {
    console.error('[ceo/getMaintenanceStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/ceo/settings/maintenance
export async function setMaintenanceStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { enabled } = req.body as { enabled: boolean };
    await prisma.systemSetting.upsert({
      where: { key: 'maintenanceMode' },
      update: { value: String(enabled) },
      create: { key: 'maintenanceMode', value: String(enabled) },
    });
    res.json({ success: true, enabled });
  } catch (err) {
    console.error('[ceo/setMaintenanceStatus]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}


