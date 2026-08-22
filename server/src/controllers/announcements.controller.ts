import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { createNotification, createNotifications, roleBasePath } from '../lib/notifications';

// ─── Shared Visibility Helper ──────────────────────────────────────────────────

/**
 * Returns the Prisma `where` clause that restricts announcements
 * to only those the given user is allowed to see (ORG-wide or their department).
 */
async function getVisibilityWhere(userId: string, role?: string, isOM?: boolean) {
  // isOM here means "operations" — callers pass isOM || isSubOM.
  if (role === 'CEO' || role === 'MD' || isOM) {
    return {}; // CEO, MD, and OM see all announcements
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { departmentId: true },
  });

  if (!user) throw new Error('User not found');

  return {
    OR: [
      { departmentId: null }, // ORG-wide
      ...(user.departmentId ? [{ departmentId: user.departmentId }] : []), // Department-specific
    ],
  };
}

// ─── Controllers ───────────────────────────────────────────────────────────────

// GET /api/announcements/me?page=1&pageSize=20
// Returns announcements visible to this user (ORG-wide or matching department).
export async function getMyAnnouncements(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.max(1, parseInt(req.query.pageSize as string) || 20);

    const visibilityWhere = await getVisibilityWhere(userId, req.userRole, req.isOM || req.isSubOM);

    const [total, data] = await Promise.all([
      prisma.announcement.count({ where: { ...visibilityWhere, NOT: { clearedBy: { has: userId } } } }),
      prisma.announcement.findMany({
        where: { ...visibilityWhere, NOT: { clearedBy: { has: userId } } },
        orderBy: [
          { isPinned: 'desc' },
          { createdAt: 'desc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          author: {
            select: { name: true, avatarUrl: true },
          },
        },
      }),
    ]);

    res.json({
      data,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err) {
    console.error('[announcements/getMyAnnouncements]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/announcements/:id
export async function getAnnouncementById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { id } = req.params as { id: string };

    const visibilityWhere = await getVisibilityWhere(userId, req.userRole, req.isOM || req.isSubOM);

    // Apply the exact same visibility rule as the list endpoint
    const announcement = await prisma.announcement.findFirst({
      where: {
        AND: [
          { id },
          visibilityWhere,
        ],
      },
      include: {
        author: { select: { name: true, avatarUrl: true } },
      },
    });

    if (!announcement) {
      // Distinguish between 404 (doesn't exist) and 403 (exists but access denied)
      const exists = await prisma.announcement.count({ where: { id } });
      if (exists > 0) {
        res.status(403).json({ message: "You don't have access to this announcement" });
      } else {
        res.status(404).json({ message: 'Announcement not found' });
      }
      return;
    }

    if (!announcement.readBy.includes(userId)) {
      await prisma.announcement.update({
        where: { id },
        data: { readBy: { push: userId } },
      });
      announcement.readBy.push(userId);
    }

    res.json(announcement);
  } catch (err) {
    console.error('[announcements/getAnnouncementById]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/announcements/:id/read ─────────────────────────────────────
export async function markAnnouncementAsRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { id } = req.params as { id: string };

    const visibilityWhere = await getVisibilityWhere(userId, req.userRole, req.isOM || req.isSubOM);

    const announcement = await prisma.announcement.findFirst({
      where: {
        AND: [
          { id },
          visibilityWhere,
        ],
      },
    });

    if (!announcement) {
      const exists = await prisma.announcement.count({ where: { id } });
      if (exists > 0) {
        res.status(403).json({ message: "You don't have access to this announcement" });
      } else {
        res.status(404).json({ message: 'Announcement not found' });
      }
      return;
    }

    if (!announcement.readBy.includes(userId)) {
      await prisma.announcement.update({
        where: { id },
        data: { readBy: { push: userId } },
      });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[announcements/markAnnouncementAsRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/announcements
// Note: Currently Leaders can only post department-scoped announcements.
// We explicitly ignore `audience` and `departmentId` from the payload to prevent injection.
export async function createAnnouncement(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { title, body, pinned, audience, departmentId } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ message: 'Title is required' });
      return;
    }
    if (!body || typeof body !== 'string' || !body.trim()) {
      res.status(400).json({ message: 'Body is required' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true, role: true, isOM: true },
    });

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    if (user.role !== 'LEADER' && user.role !== 'CEO' && user.role !== 'MD' && !req.isOM && !req.isSubOM) {
      res.status(403).json({ message: 'Only Leaders, MDs, CEO, and the Operations Manager can create announcements.' });
      return;
    }

    let finalDepartmentId: string | null = null;
    const isOM = req.isOM || user.isOM || req.isSubOM;

    if (user.role === 'LEADER' && !isOM) {
      // Leaders must have a department to post a department announcement
      if (!user.departmentId) {
        res.status(400).json({ message: 'You are not assigned to a department.' });
        return;
      }
      finalDepartmentId = user.departmentId;
    } else if (user.role === 'CEO' || user.role === 'MD' || isOM) {
      if (audience === 'DEPARTMENT') {
        if (!departmentId) {
          res.status(400).json({ message: 'Department ID is required for department-scoped announcements.' });
          return;
        }
        
        // Optionally validate the department exists
        const deptExists = await prisma.department.count({ where: { id: departmentId } });
        if (deptExists === 0) {
          res.status(404).json({ message: 'Specified department not found.' });
          return;
        }

        finalDepartmentId = departmentId;
      } else if (audience === 'ORG') {
        finalDepartmentId = null;
      } else {
        res.status(400).json({ message: 'Invalid audience specified.' });
        return;
      }
    }

    const isPinned = typeof pinned === 'boolean' ? pinned : false;

    const announcement = await prisma.announcement.create({
      data: {
        title: title.trim(),
        body: body.trim(),
        isPinned,
        authorId: userId,
        departmentId: finalDepartmentId, 
      },
      include: {
        author: { select: { name: true, avatarUrl: true } },
      }
    });

    const recipientWhere = finalDepartmentId
      ? { isActive: true, departmentId: finalDepartmentId, id: { not: userId } }
      : { isActive: true, id: { not: userId } };

    const recipients = await prisma.user.findMany({
      where: recipientWhere,
      select: { id: true, role: true },
    });

    await createNotifications(
      recipients.map((r) => ({
        userId: r.id,
        type: 'ANNOUNCEMENT' as const,
        title: 'New announcement',
        body: title.trim(),
        linkPath: `${roleBasePath(r.role)}/announcements/${announcement.id}`,
        entityId: announcement.id,
      }))
    );

    res.status(201).json(announcement);
  } catch (err) {
    console.error('[announcements/createAnnouncement]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/announcements/:id
export async function deleteAnnouncement(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };

    if (req.userRole !== 'CEO' && req.userRole !== 'MD') {
      res.status(403).json({ message: 'Only the CEO and MD can delete announcements.' });
      return;
    }

    const existing = await prisma.announcement.findUnique({
      where: { id },
    });

    if (!existing) {
      res.status(404).json({ message: 'Announcement not found.' });
      return;
    }

    await prisma.announcement.delete({
      where: { id },
    });

    res.json({ message: 'Announcement deleted successfully.' });
  } catch (err) {
    console.error('[announcements/deleteAnnouncement]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/announcements/read-all ──────────────────────────────────────
export async function markAllAsRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const visibilityWhere = await getVisibilityWhere(userId, req.userRole, req.isOM || req.isSubOM);

    await prisma.announcement.updateMany({
      where: {
        ...visibilityWhere,
        NOT: { readBy: { has: userId } },
      },
      data: { readBy: { push: userId } },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[announcements/markAllAsRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── DELETE /api/announcements (clear all for current user) ────────────────
export async function clearAll(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const visibilityWhere = await getVisibilityWhere(userId, req.userRole, req.isOM || req.isSubOM);

    await prisma.announcement.updateMany({
      where: {
        ...visibilityWhere,
        NOT: { clearedBy: { has: userId } },
      },
      data: { clearedBy: { push: userId } },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[announcements/clearAll]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── PATCH /api/announcements/:id/pin ─────────────────────────────────────
export async function togglePinAnnouncement(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const role = req.userRole;
    const isOM = req.isOM || req.isSubOM;

    if (role !== 'CEO' && role !== 'MD' && !isOM) {
      res.status(403).json({ message: 'Only the CEO, MD, and Operations Manager can pin/unpin announcements.' });
      return;
    }

    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ message: 'Announcement not found.' });
      return;
    }

    const updated = await prisma.announcement.update({
      where: { id },
      data: { isPinned: !existing.isPinned },
      include: { author: { select: { name: true, avatarUrl: true } } },
    });

    res.json(updated);
  } catch (err) {
    console.error('[announcements/togglePin]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
