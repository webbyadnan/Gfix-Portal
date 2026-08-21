import type { Request, Response, NextFunction } from 'express';
import type { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { generateRegId } from '../utils/generateRegId';

// ─── PUBLIC: Verify certificate by reg_id ──────────────────────────────────────

// ─── PUBLIC: Master Certificate Lookup & List ──────────────────────────────────

export async function listPublicCertificates(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const users = await prisma.user.findMany({
      where: {
        regId: { not: null },
      },
      select: {
        id: true,
        name: true,
        email: true,
        regId: true,
        role: true,
        avatarUrl: true,
        batchStart: true,
        batchEnd: true,
        createdAt: true,
        department: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const certificates = users.map((u) => ({
      reg_id: u.regId,
      name: u.name,
      email: u.email,
      department: u.department?.name ?? null,
      role: u.role,
      avatar: u.avatarUrl,
      batch: {
        start: u.batchStart,
        end: u.batchEnd,
      },
      verify_url: `https://www.gfixdigital.com/verify?id=${u.regId}`,
    }));

    res.json({
      success: true,
      count: certificates.length,
      certificates,
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyCertificate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawIdentifier = (
      req.params.identifier ||
      req.params.regId ||
      req.query.id ||
      req.query.email ||
      req.query.reg_id ||
      req.query.regId
    ) as string | undefined;

    if (!rawIdentifier) {
      res.status(400).json({ error: 'Missing verification identifier. Provide regId, email, or id.' });
      return;
    }

    const identifier = rawIdentifier.trim();

    // 1. Look up user by regId, email, or id
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { regId: { equals: identifier, mode: 'insensitive' } },
          { email: { equals: identifier, mode: 'insensitive' } },
          { id: identifier },
        ],
      },
      select: {
        id: true,
        name: true,
        email: true,
        regId: true,
        role: true,
        avatarUrl: true,
        batchStart: true,
        batchEnd: true,
        leaderId: true,
        createdAt: true,
        department: { select: { id: true, name: true } },
      },
    }) as { id: string; name: string; email: string; regId: string | null; role: string; avatarUrl: string | null; batchStart: Date | null; batchEnd: Date | null; leaderId: string | null; createdAt: Date; department: { id: string; name: string } | null } | null;

    if (!user) {
      res.status(404).json({ error: 'Certificate not found. Invalid registration ID or email.' });
      return;
    }

    // 2. Task performance: total tasks and completed tasks
    const [totalTasks, completedTasks] = await Promise.all([
      prisma.task.count({ where: { assigneeId: user.id } }),
      prisma.task.count({ where: { assigneeId: user.id, status: 'DONE' } }),
    ]);

    const completionRate = totalTasks > 0
      ? Math.round((completedTasks / totalTasks) * 100)
      : 0;

    // 3. Task history — last 10 completed tasks
    const recentTasks = await prisma.task.findMany({
      where: { assigneeId: user.id, status: 'DONE' },
      orderBy: { updatedAt: 'desc' },
      take: 10,
      select: {
        title: true,
        priority: true,
        updatedAt: true,
      },
    });

    const taskHistory = recentTasks.map((t) => ({
      title: t.title,
      priority: t.priority,
      completed_at: t.updatedAt,
    }));

    // 4. Leader info
    let leader: { name: string; role: string; avatar: string | null } | null = null;
    if (user.leaderId) {
      const leaderUser = await prisma.user.findUnique({
        where: { id: user.leaderId },
        select: { name: true, role: true, avatarUrl: true },
      });
      if (leaderUser) {
        leader = {
          name: leaderUser.name,
          role: leaderUser.role,
          avatar: leaderUser.avatarUrl,
        };
      }
    }

    // 5. Certificate reviews — last 3
    const reviews = await prisma.certificateReview.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 3,
      include: {
        reviewer: { select: { name: true, role: true } },
      },
    });

    const formattedReviews = reviews.map((r) => ({
      review_text: r.reviewText,
      rating: r.rating,
      reviewer_name: r.reviewer.name,
      reviewer_role: r.reviewer.role,
      created_at: r.createdAt,
    }));

    // 6. Build response
    res.json({
      success: true,
      certificate: {
        reg_id: user.regId,
        name: user.name,
        email: user.email,
        department: user.department?.name ?? null,
        role: user.role,
        batch: {
          start: user.batchStart,
          end: user.batchEnd,
        },
        avatar: user.avatarUrl,
        joined_at: user.createdAt,
        performance: {
          total_tasks: totalTasks,
          completed_tasks: completedTasks,
          completion_rate: completionRate,
        },
        task_history: taskHistory,
        leader,
        reviews: formattedReviews,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN: Assign reg_id to a user ────────────────────────────────────────────

export async function assignRegId(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const { userId } = req.body;
    if (!userId) {
      res.status(400).json({ message: 'userId is required' });
      return;
    }

    // Check the user exists and doesn't already have a regId
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, regId: true },
    });

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    if (user.regId) {
      res.status(409).json({ message: 'User already has a registration ID', regId: user.regId });
      return;
    }

    // Count existing reg_ids to determine next sequence number
    const existingCount = await prisma.user.count({
      where: { regId: { not: null } },
    });

    const newRegId = generateRegId(existingCount + 1);

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { regId: newRegId },
      select: { id: true, name: true, regId: true },
    });

    res.json({ success: true, regId: updated.regId, user: updated });
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN: Update batch dates and leader ──────────────────────────────────────

export async function updateBatch(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const { userId, regId, batchStart, batchEnd, leaderId } = req.body;

    if (!userId) {
      res.status(400).json({ message: 'userId is required' });
      return;
    }

    const data: any = {};

    if (regId !== undefined) {
      const trimmedRegId = regId ? String(regId).trim() : null;
      if (trimmedRegId) {
        // Check uniqueness if changing regId to a non-null string
        const existing = await prisma.user.findFirst({
          where: {
            regId: trimmedRegId,
            id: { not: userId },
          },
          select: { id: true, name: true },
        });
        if (existing) {
          res.status(409).json({ message: `Registration ID "${trimmedRegId}" is already assigned to ${existing.name}` });
          return;
        }
      }
      data.regId = trimmedRegId;
    }

    if (batchStart !== undefined) data.batchStart = batchStart ? new Date(batchStart) : null;
    if (batchEnd !== undefined) data.batchEnd = batchEnd ? new Date(batchEnd) : null;
    if (leaderId !== undefined) data.leaderId = leaderId || null;

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        name: true,
        regId: true,
        batchStart: true,
        batchEnd: true,
        leaderId: true,
        leader: { select: { id: true, name: true } },
      },
    });

    res.json({ success: true, user: updated });
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN: List all users with cert data ──────────────────────────────────────

export async function listCertUsers(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        regId: true,
        batchStart: true,
        batchEnd: true,
        leaderId: true,
        leader: { select: { id: true, name: true, role: true, avatarUrl: true } },
        department: { select: { id: true, name: true } },
        createdAt: true,
      },
      orderBy: { name: 'asc' },
    });

    // Separate users with and without regId
    const withRegId = users.filter((u) => u.regId);
    const withoutRegId = users.filter((u) => !u.regId);

    res.json({ withRegId, withoutRegId });
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN: List potential leaders (Leader, OM roles) ──────────────────────────

export async function listLeaders(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const leaders = await prisma.user.findMany({
      where: {
        isActive: true,
        OR: [
          { role: 'LEADER' },
          { role: 'CEO' },
          { role: 'MD' },
          { isOM: true },
        ],
      },
      select: {
        id: true,
        name: true,
        role: true,
        avatarUrl: true,
        isOM: true,
      },
      orderBy: { name: 'asc' },
    });
    res.json(leaders);
  } catch (err) {
    next(err);
  }
}

// ─── Certificate Reviews ───────────────────────────────────────────────────────

export async function addCertificateReview(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const { userId, reviewText, rating } = req.body;

    if (!userId || !reviewText || !rating) {
      res.status(400).json({ message: 'userId, reviewText, and rating are required' });
      return;
    }

    if (rating < 1 || rating > 5) {
      res.status(400).json({ message: 'Rating must be between 1 and 5' });
      return;
    }

    const review = await prisma.certificateReview.create({
      data: {
        userId,
        reviewerId: req.userId!,
        reviewText,
        rating,
      },
      include: {
        reviewer: { select: { name: true, role: true, avatarUrl: true } },
      },
    });

    res.json({ success: true, review });
  } catch (err) {
    next(err);
  }
}

export async function getCertificateReviews(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.params.userId as string;

    const reviews = await prisma.certificateReview.findMany({
      where: { userId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        reviewer: { select: { name: true, role: true, avatarUrl: true } },
      },
    });

    res.json(reviews);
  } catch (err) {
    next(err);
  }
}

export async function deleteCertificateReview(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const reviewId = req.params.reviewId as string;

    const review = await prisma.certificateReview.findUnique({ where: { id: reviewId as string } });
    if (!review) {
      res.status(404).json({ message: 'Review not found' });
      return;
    }

    // Only the reviewer or CEO/OM can delete
    if (review.reviewerId !== req.userId && req.userRole !== 'CEO' && req.userRole !== 'MD' && !req.isOM) {
      res.status(403).json({ message: 'Not authorized to delete this review' });
      return;
    }

    await prisma.certificateReview.delete({ where: { id: reviewId as string } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
