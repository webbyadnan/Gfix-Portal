import { Router } from 'express';
import { verifyToken, requireRole, type AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { z } from 'zod';
import { createNotification } from '../lib/notifications';

const router = Router();

// GET /api/leave/my
router.get('/my', verifyToken, async (req: AuthRequest, res, next) => {
  try {
    const leaves = await prisma.leaveRequest.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      include: {
        reviewer: {
          select: { name: true }
        }
      }
    });
    res.json(leaves);
  } catch (error) {
    next(error);
  }
});

// GET /api/leave/department (For LEADER/MD)
router.get('/department', verifyToken, requireRole(['LEADER', 'MD', 'CEO']), async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }});
    if (!user?.departmentId && user?.role !== 'CEO' && user?.role !== 'MD') {
      return res.status(403).json({ message: 'No department assigned.' });
    }

    const whereClause: any = {};
    if (user?.role === 'LEADER') {
      whereClause.user = { departmentId: user.departmentId };
    } // else CEO/MD can see all or we can make a specific /org route. Let's make /org route for them.

    const leaves = await prisma.leaveRequest.findMany({
      where: user?.role === 'LEADER' ? { user: { departmentId: user.departmentId } } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, avatarUrl: true } }
      }
    });
    res.json(leaves);
  } catch (error) {
    next(error);
  }
});

// GET /api/leave/org (For CEO/MD)
router.get('/org', verifyToken, requireRole(['CEO', 'MD']), async (req: AuthRequest, res, next) => {
  try {
    const leaves = await prisma.leaveRequest.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, avatarUrl: true } }
      }
    });
    res.json(leaves);
  } catch (error) {
    next(error);
  }
});

// POST /api/leave
const createLeaveSchema = z.object({
  startDate: z.string().datetime().or(z.string()),
  endDate: z.string().datetime().or(z.string()),
  type: z.enum(['SICK', 'VACATION', 'PERSONAL', 'OTHER']),
  reason: z.string().min(1, 'Reason is required'),
});

router.post('/', verifyToken, async (req: AuthRequest, res, next) => {
  try {
    const body = createLeaveSchema.parse(req.body);
    const leave = await prisma.leaveRequest.create({
      data: {
        userId: req.userId!,
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate),
        type: body.type,
        reason: body.reason,
      },
      include: { user: { select: { name: true } } },
    });

    // Notify the current OM (if one exists) about the new leave request
    const om = await prisma.user.findFirst({ where: { isOM: true, isActive: true }, select: { id: true } });
    if (om) {
      // Fire-and-forget — don't block the response
      createNotification({
        userId: om.id,
        type: 'ANNOUNCEMENT', // reusing closest existing type; OM-specific type can be added later
        title: 'New Leave Request',
        body: `${leave.user?.name ?? 'A team member'} submitted a ${body.type.toLowerCase()} leave request.`,
        linkPath: '/om/leave',
        entityId: leave.id,
      }).catch((err) => console.error('[leave/notify-om]', err));
    }

    res.status(201).json(leave);
  } catch (error) {
    next(error);
  }
});

// PATCH /api/leave/:id/status
const updateStatusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reviewNote: z.string().optional(),
});

router.patch('/:id/status', verifyToken, requireRole(['LEADER', 'MD', 'CEO']), async (req: AuthRequest, res, next) => {
  try {
    const id = req.params.id as string;
    const body = updateStatusSchema.parse(req.body);

    const leave = await prisma.leaveRequest.findUnique({
      where: { id },
      include: { user: true }
    });

    if (!leave) {
      return res.status(404).json({ message: 'Leave request not found.' });
    }

    const currentUser = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (currentUser?.role === 'LEADER' && currentUser.departmentId !== leave.user.departmentId) {
      return res.status(403).json({ message: 'You can only approve leaves for your department.' });
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: body.status,
        reviewNote: body.reviewNote,
        reviewerId: req.userId!
      }
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

export default router;
