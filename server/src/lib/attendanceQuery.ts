import { prisma } from './prisma';
import { autoMarkExpiredAsLate } from './attendanceHelper';

function toDateOnly(d: Date): string {
  return d.toISOString().split('T')[0];
}

export async function fetchAttendanceList({
  monthParam,
  departmentId,
  offsetMinutes = 0,
}: {
  monthParam?: string;
  departmentId?: string;
  offsetMinutes?: number;
}) {
  await autoMarkExpiredAsLate(undefined, offsetMinutes);

  // Determine target month
  let year: number;
  let month: number; // 0-indexed

  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [y, m] = monthParam.split('-').map(Number);
    year = y;
    month = m - 1;
  } else {
    const now = new Date();
    const localNow = new Date(now.getTime() - offsetMinutes * 60000);
    year = localNow.getUTCFullYear();
    month = localNow.getUTCMonth();
  }

  const startOfMonth = new Date(Date.UTC(year, month, 1));
  const endOfMonth = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
  const lastDay = new Date(year, month + 1, 0).getDate();

  // Query actual records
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
          createdAt: true,
          department: { select: { name: true, color: true } }
        },
      },
    },
  });

  // Fetch users matching criteria
  const users = await prisma.user.findMany({
    where: {
      role: { in: ['TEAM', 'LEADER'] },
      ...(departmentId && departmentId !== 'all' ? { departmentId } : {}),
    },
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      createdAt: true,
      department: { select: { name: true, color: true } }
    }
  });

  const now = new Date();
  const todayLocal = new Date(now.getTime() - offsetMinutes * 60000);
  const todayStr = toDateOnly(todayLocal);

  // Map of userId -> dateStr -> record
  const recordsMap = new Map<string, Map<string, typeof records[0]>>();
  for (const r of records) {
    if (!recordsMap.has(r.userId)) {
      recordsMap.set(r.userId, new Map());
    }
    recordsMap.get(r.userId)!.set(toDateOnly(r.date), r);
  }

  const merged: any[] = [];

  for (const u of users) {
    const userCreatedLocal = new Date(u.createdAt.getTime() - offsetMinutes * 60000);
    const userCreatedStr = toDateOnly(userCreatedLocal);

    const userMap = recordsMap.get(u.id);

    for (let day = 1; day <= lastDay; day++) {
      const dayStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      
      // Only include if date is >= userCreatedStr AND <= todayStr
      if (dayStr >= userCreatedStr && dayStr <= todayStr) {
        const existing = userMap?.get(dayStr);
        if (existing) {
          merged.push(existing);
        } else {
          merged.push({
            id: `virtual-${u.id}-${dayStr}`,
            date: new Date(`${dayStr}T00:00:00.000Z`),
            checkIn: null,
            checkOut: null,
            status: 'ABSENT',
            note: null,
            user: {
              id: u.id,
              name: u.name,
              avatarUrl: u.avatarUrl,
              department: u.department,
            },
          });
        }
      }
    }
  }

  // Sort descending by date, then ascending by user name
  merged.sort((a, b) => {
    const timeDiff = b.date.getTime() - a.date.getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.user.name.localeCompare(b.user.name);
  });

  return merged;
}
