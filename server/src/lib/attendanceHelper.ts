import { prisma } from './prisma';

export async function autoMarkExpiredAsLate(userId?: string, offsetMinutes = 0) {
  const now = new Date();
  const todayLocal = new Date(now.getTime() - offsetMinutes * 60000);
  const todayStr = todayLocal.toISOString().split('T')[0];
  const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

  const whereClause: any = {
    checkIn: { not: null },
    checkOut: null,
    date: { lt: todayDate },
    status: { in: ['PRESENT', 'HALF_DAY'] },
  };

  if (userId) {
    whereClause.userId = userId;
  }

  await prisma.attendance.updateMany({
    where: whereClause,
    data: {
      status: 'LATE',
    },
  });
}
