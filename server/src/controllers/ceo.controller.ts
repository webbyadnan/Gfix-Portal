import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { computeUnreadCount } from '../lib/chatHelpers';
import { aggregateRanks } from '../lib/rankHelper';
import { createAndSendInvite } from '../lib/inviteHelper';
import { fetchTaskList } from '../lib/taskQuery';
import { fetchAttendanceList } from '../lib/attendanceQuery';
import { Role } from '@prisma/client';

// GET /api/ceo/dashboard
export async function getCeoDashboard(req: AuthRequest, res: Response): Promise<void> {
  try {
    // 1. Org-wide attendance % today
    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    const now = new Date();
    const todayLocal = new Date(now.getTime() - offsetMinutes * 60000);
    const todayStr = todayLocal.toISOString().split('T')[0];

    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
    const todayEnd   = new Date(`${todayStr}T23:59:59.999Z`);

    const totalActiveMembers = await prisma.user.count({
      where: {
        isActive: true,
        role: { in: ['TEAM', 'LEADER'] }, // Only count regular employees
      },
    });

    const checkedInMembers = await prisma.attendance.findMany({
      where: {
        OR: [
          { date: { gte: todayStart, lte: todayEnd } },
          {
            checkIn: { gte: new Date(now.getTime() - 18 * 60 * 60 * 1000) },
            checkOut: null,
          },
        ],
        checkIn: { not: null },
        user: {
          isActive: true,
          role: { in: ['TEAM', 'LEADER'] },
        },
      },
      select: { userId: true },
    });

    const checkedInCount = new Set(checkedInMembers.map((m) => m.userId)).size;

    const orgAttendanceToday = totalActiveMembers > 0
      ? Math.round((checkedInCount / totalActiveMembers) * 100)
      : 0;

    // 2. Org-wide active task count
    const activeTasks = await prisma.task.count({
      where: { status: { not: 'DONE' } },
    });

    // 3. Departments breakdown
    const depts = await prisma.department.findMany({
      include: {
        members: {
          where: { isActive: true, role: { in: ['TEAM', 'LEADER'] } },
          select: { id: true, role: true, name: true }
        },
        tasks: {
          where: { status: { not: 'DONE' } },
          select: { id: true }
        }
      }
    });

    const deptAttendance = await prisma.attendance.findMany({
      where: {
        OR: [
          { date: { gte: todayStart, lte: todayEnd } },
          {
            checkIn: { gte: new Date(now.getTime() - 18 * 60 * 60 * 1000) },
            checkOut: null,
          },
        ],
        checkIn: { not: null },
      },
      select: { userId: true },
    });
    const checkedInUserIds = new Set(deptAttendance.map(a => a.userId));

    const departments = depts.map(dept => {
      const memberCount = dept.members.length;
      const activeTaskCount = dept.tasks.length;
      const lead = dept.members.find(u => u.role === 'LEADER');
      const leadName = lead ? lead.name : 'No Leader';
      
      const deptCheckedInCount = dept.members.filter(u => checkedInUserIds.has(u.id)).length;
      const attendanceToday = memberCount > 0 
        ? Math.round((deptCheckedInCount / memberCount) * 100) 
        : 0;

      return {
        departmentId: dept.id,
        name: dept.name,
        color: dept.color,
        leadName,
        memberCount,
        activeTaskCount,
        attendanceToday,
      };
    });

    // 4. Top 5 performers org-wide
    const ranked = await aggregateRanks(); // no departmentId = org-wide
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

    res.json({
      orgAttendanceToday,
      activeTasks,
      departments,
      topPerformers,
    });
  } catch (err) {
    console.error('[ceo/getCeoDashboard]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Departments ─────────────────────────────────────────────────────────────

const PALETTE = [
  '#FF8A3D', // Accent / Orange
  '#4FD1C5', // Success / Teal
  '#F6C90E', // Warning / Amber
  '#FF5C5C', // Danger / Red
  '#4F46E5', // Indigo
  '#A855F7', // Purple
];

// GET /api/ceo/departments
export async function getDepartments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const depts = await prisma.department.findMany({
      include: {
        members: {
          select: { role: true, name: true, isActive: true }
        }
      },
      orderBy: { name: 'asc' }
    });

    const formatted = depts.map(dept => {
      // Active members only
      const activeMembers = dept.members.filter(m => m.isActive && (m.role === 'TEAM' || m.role === 'LEADER'));
      const lead = activeMembers.find(m => m.role === 'LEADER');

      return {
        id: dept.id,
        name: dept.name,
        color: dept.color,
        leadName: lead ? lead.name : 'Unassigned',
        memberCount: activeMembers.length,
      };
    });

    res.json(formatted);
  } catch (err) {
    console.error('[ceo/getDepartments]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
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

    const deptColor = color && typeof color === 'string'
      ? color
      : PALETTE[await prisma.department.count() % PALETTE.length];

    const dept = await prisma.department.create({
      data: { name: name.trim(), color: deptColor }
    });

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
      dataToUpdate.color = color;
    }

    const dept = await prisma.department.update({
      where: { id },
      data: dataToUpdate
    });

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
      departmentName: u.department?.name || null,
      departmentColor: u.department?.color || null,
      status: u.isActive ? 'ACTIVE' : 'SUSPENDED',
    }));

    const inviteRows = pendingInvites.map(inv => ({
      id: inv.id,
      name: inv.email, // Show email as name for invites
      email: inv.email,
      avatarUrl: null,
      role: inv.role,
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
      res.status(502).json({ message: 'Could not send email. Check RESEND_API_KEY configuration.' });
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
      res.status(404).json({ message: 'User not found.' });
      return;
    }

    await prisma.user.update({
      where: { id: targetUserId },
      data: { isActive: status === 'ACTIVE' },
    });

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

    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser) {
      res.status(404).json({ message: 'User not found.' });
      return;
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

    if (role !== undefined) {
      if (role !== 'CEO' && role !== 'MD' && role !== 'LEADER' && role !== 'TEAM') {
        res.status(400).json({ message: 'Invalid role.' });
        return;
      }
      dataToUpdate.role = role;
    }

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
    }

    const updatedUser = await prisma.user.update({
      where: { id: targetUserId },
      data: dataToUpdate,
      include: {
        department: { select: { name: true, color: true } }
      }
    });

    res.json({
      message: 'User updated successfully.',
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        avatarUrl: updatedUser.avatarUrl,
        role: updatedUser.role,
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

    const result = await fetchTaskList({
      departmentId,
      status,
      page,
      pageSize,
    });

    res.json({ data: result.tasks, total: result.total, page: result.page, pageSize: result.pageSize });
  } catch (err) {
    console.error('[ceo/getTasks]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/ceo/tasks/:id
export async function getTaskById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        assignee: { select: { id: true, name: true, avatarUrl: true } },
        department: { select: { name: true, color: true } },
      },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    res.json(task);
  } catch (err) {
    console.error('[ceo/getTaskById]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Attendance ─────────────────────────────────────────────────────────────

// GET /api/ceo/attendance?month=&departmentId=
export async function getAttendance(req: AuthRequest, res: Response): Promise<void> {
  try {
    const monthParam = req.query.month as string | undefined;
    const departmentId = req.query.departmentId as string | undefined;
    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);

    const records = await fetchAttendanceList({
      monthParam,
      departmentId,
      offsetMinutes,
    });

    res.json(records);
  } catch (err) {
    console.error('[ceo/getAttendance]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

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

    // Combine them
    let allChannels = [...deptChannels, ...dmChannels];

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
