import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

// GET /api/reviews/me?page=1&pageSize=20
export async function getMyReviews(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.max(1, parseInt(req.query.pageSize as string) || 20);

    // Only show completed reviews to the team member
    const where = {
      revieweeId: userId,
      status: 'COMPLETED' as const,
    };

    const [total, data] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        orderBy: { period: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          reviewer: { select: { name: true } },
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
    console.error('[reviews/getMyReviews]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
