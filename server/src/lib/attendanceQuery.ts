import { prisma } from './prisma';
import { autoMarkExpiredAsAbsent } from './attendanceHelper';

export async function fetchAttendanceList({
  monthParam,
  departmentId,
}: {
  monthParam?: string;
  departmentId?: string;
}) {
  await autoMarkExpiredAsAbsent();
  const targetMonth = monthParam ? new Date(`${monthParam}-01T00:00:00.000Z`) : new Date();
  const year = targetMonth.getUTCFullYear();
  const month = targetMonth.getUTCMonth();

  const startOfMonth = new Date(Date.UTC(year, month, 1));
  const endOfMonth = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));

  const whereClause: any = {
    date: {
      gte: startOfMonth,
      lte: endOfMonth,
    },
  };

  if (departmentId && departmentId !== 'all') {
    whereClause.user = { departmentId };
  }

  const records = await prisma.attendance.findMany({
    where: whereClause,
    include: {
      user: {
        select: { 
          id: true, 
          name: true, 
          avatarUrl: true,
          department: { select: { name: true, color: true } }
        },
      },
    },
    orderBy: [
      { date: 'desc' },
      { user: { name: 'asc' } },
    ],
  });

  return records;
}
