import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import {
  getPenaltySettings,
  updatePenaltySettings,
  runOverdueSweep,
  waivePenalty,
  getUserOverdueStatus,
  PenaltySettings,
} from '../lib/overdueManager';
import { logger } from '../lib/logger';

// ── GET /api/ceo/penalties/settings ──────────────────────────────────────────
export async function getPenaltySettingsController(req: AuthRequest, res: Response): Promise<void> {
  try {
    const settings = await getPenaltySettings();
    res.json(settings);
  } catch (err) {
    logger.error({ err }, '[penalties/getPenaltySettings]');
    res.status(500).json({ message: 'Failed to retrieve penalty settings' });
  }
}

// ── PATCH /api/ceo/penalties/settings ────────────────────────────────────────
export async function updatePenaltySettingsController(req: AuthRequest, res: Response): Promise<void> {
  try {
    const body = req.body as Partial<PenaltySettings>;
    const updated = await updatePenaltySettings(body);
    res.json(updated);
  } catch (err) {
    logger.error({ err }, '[penalties/updatePenaltySettings]');
    res.status(500).json({ message: 'Failed to update penalty settings' });
  }
}

// ── GET /api/ceo/penalties ───────────────────────────────────────────────────
export async function getPenaltiesListController(req: AuthRequest, res: Response): Promise<void> {
  try {
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const pageSize = Math.min(50, Math.max(1, parseInt((req.query.pageSize as string) || '20', 10)));
    const status = req.query.status as string | undefined;
    const penaltyType = req.query.penaltyType as string | undefined;
    const userId = req.query.userId as string | undefined;

    const where: any = {};
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (penaltyType && penaltyType !== 'ALL') {
      where.penaltyType = penaltyType;
    }
    if (userId) {
      where.userId = userId;
    }

    const [penalties, total, pointsAgg, finesAgg, activeStrikes, waivedCount] = await prisma.$transaction([
      prisma.taskPenalty.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              role: true,
              email: true,
              avatarUrl: true,
              department: { select: { id: true, name: true, color: true } },
            },
          },
        },
      }),
      prisma.taskPenalty.count({ where }),
      prisma.taskPenalty.aggregate({
        where: { status: 'APPLIED', penaltyType: 'POINTS_DEDUCTION' },
        _sum: { points: true },
      }),
      prisma.taskPenalty.aggregate({
        where: { status: 'APPLIED', penaltyType: 'FINE' },
        _sum: { fineAmount: true },
      }),
      prisma.taskPenalty.count({
        where: { status: 'APPLIED', penaltyType: 'STRIKE' },
      }),
      prisma.taskPenalty.count({
        where: { status: 'WAIVED' },
      }),
    ]);

    res.json({
      data: penalties,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      stats: {
        totalPointsDeducted: pointsAgg._sum.points || 0,
        totalFinesAmount: finesAgg._sum.fineAmount || 0,
        activeStrikes,
        waivedCount,
      },
    });
  } catch (err) {
    logger.error({ err }, '[penalties/getPenaltiesList]');
    res.status(500).json({ message: 'Failed to retrieve penalties log' });
  }
}

// ── PATCH /api/ceo/penalties/:id/waive ────────────────────────────────────────
export async function waivePenaltyController(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const userId = req.userId!;
    const result = await waivePenalty(id, userId);
    res.json(result);
  } catch (err: any) {
    logger.error({ err }, '[penalties/waivePenalty]');
    res.status(400).json({ message: err.message || 'Failed to waive penalty' });
  }
}

// ── POST /api/ceo/penalties/run-sweep ────────────────────────────────────────
export async function runOverdueSweepController(req: AuthRequest, res: Response): Promise<void> {
  try {
    const summary = await runOverdueSweep();
    res.json({ ok: true, summary });
  } catch (err) {
    logger.error({ err }, '[penalties/runOverdueSweep]');
    res.status(500).json({ message: 'Failed to execute overdue sweep' });
  }
}

// ── GET /api/users/:userId/overdue-status ─────────────────────────────────────
export async function getUserOverdueStatusController(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { userId } = req.params as { userId: string };
    const status = await getUserOverdueStatus(userId);
    res.json(status);
  } catch (err) {
    logger.error({ err }, '[penalties/getUserOverdueStatus]');
    res.status(500).json({ message: 'Failed to check user overdue status' });
  }
}
