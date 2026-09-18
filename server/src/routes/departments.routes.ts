import { Router } from 'express';
import { verifyToken, AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

const router = Router();

router.get('/my', verifyToken, async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { departmentId: true },
    });
    if (!user?.departmentId) {
      res.json({ departmentId: null, memberCount: 0 });
      return;
    }
    const memberCount = await prisma.user.count({
      where: { departmentId: user.departmentId, isActive: true },
    });
    const department = await prisma.department.findUnique({
      where: { id: user.departmentId },
      select: { id: true, name: true, color: true },
    });
    res.json({ departmentId: user.departmentId, departmentName: department?.name ?? null, departmentColor: department?.color ?? null, memberCount });
  } catch {
    res.status(500).json({ message: 'Failed to fetch department info' });
  }
});

router.get('/', verifyToken, async (_req: AuthRequest, res) => {
  try {
    const departments = await prisma.department.findMany({
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { members: true } },
      },
      orderBy: { name: 'asc' },
    });
    res.json(departments);
  } catch {
    res.status(500).json({ message: 'Failed to fetch departments' });
  }
});

router.get('/:id/members', verifyToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const members = await prisma.user.findMany({
      where: { departmentId: id, isActive: true },
      select: { id: true, name: true, avatarUrl: true, role: true },
      orderBy: { name: 'asc' },
    });
    res.json(members);
  } catch {
    res.status(500).json({ message: 'Failed to fetch department members' });
  }
});

export default router;
