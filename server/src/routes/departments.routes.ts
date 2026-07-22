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

export default router;
