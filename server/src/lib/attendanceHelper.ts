import { prisma } from './prisma';

export async function autoMarkExpiredAsAbsent(userId?: string) {
  const eighteenHoursAgo = new Date(Date.now() - 18 * 60 * 60 * 1000);
  
  const whereClause: any = {
    checkIn: { not: null, lt: eighteenHoursAgo },
    checkOut: null,
    status: { not: 'ABSENT' },
  };

  if (userId) {
    whereClause.userId = userId;
  }

  await prisma.attendance.updateMany({
    where: whereClause,
    data: {
      status: 'ABSENT',
    },
  });
}
