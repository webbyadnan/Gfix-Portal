import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { autoMarkExpiredAsLate } from '../lib/attendanceHelper';

// Helper — strip time from a date to get a plain YYYY-MM-DD date
function toDateOnly(d: Date): string {
  return d.toISOString().split('T')[0];
}

// Find any active attendance record (checked in within last 18 hours, no check-out)
async function getActiveRecord(userId: string) {
  const lastRecord = await prisma.attendance.findFirst({
    where: { userId },
    orderBy: { checkIn: 'desc' },
  });

  if (!lastRecord || !lastRecord.checkIn || lastRecord.checkOut) {
    return null;
  }

  const now = new Date();
  const diffHours = (now.getTime() - lastRecord.checkIn.getTime()) / (1000 * 60 * 60);
  if (diffHours < 18) {
    return lastRecord;
  }

  return null;
}

// GET /api/attendance/me/streak
export async function getMyStreak(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    await autoMarkExpiredAsLate(userId, offsetMinutes);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    });

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const now = new Date();
    const todayLocal = new Date(now.getTime() - offsetMinutes * 60000);
    const todayStr = toDateOnly(todayLocal);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    const userCreatedLocal = new Date(user.createdAt.getTime() - offsetMinutes * 60000);
    const userCreatedStr = toDateOnly(userCreatedLocal);

    // Fetch last 30 days of attendance (enough to calculate streak)
    const thirtyDaysAgo = new Date(todayDate.getTime() - 29 * 24 * 60 * 60 * 1000);

    const records = await prisma.attendance.findMany({
      where: {
        userId,
        date: { gte: thirtyDaysAgo },
      },
      orderBy: { date: 'desc' },
    });

    // Build a map: dateString → attendance record
    const recordMap = new Map(records.map((r) => [toDateOnly(r.date), r]));

    // Build last 7 days (for dot display), newest first then reverse
    const lastSevenDays = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayLocal);
      d.setDate(todayLocal.getDate() - i);
      const ds = toDateOnly(d);
      const rec = recordMap.get(ds);

      let status: string | null = null;
      if (ds >= userCreatedStr) {
        status = rec?.status ?? 'ABSENT';
      }

      lastSevenDays.push({
        date: ds,
        present: !!rec && rec.status !== 'ABSENT',
        status: status,
      });
    }

    // Calculate current streak — count consecutive present days backwards from today
    let streak = 0;
    const cur = new Date(todayLocal);
    while (true) {
      const ds = toDateOnly(cur);
      
      if (ds < userCreatedStr) {
        break;
      }

      const rec = recordMap.get(ds);
      if (rec && rec.status !== 'ABSENT') {
        streak++;
        cur.setDate(cur.getDate() - 1);
      } else {
        if (ds === todayStr) {
          cur.setDate(cur.getDate() - 1);
          const yesterdayDs = toDateOnly(cur);
          if (yesterdayDs < userCreatedStr) {
            break;
          }
          const yesterdayRec = recordMap.get(yesterdayDs);
          if (yesterdayRec && yesterdayRec.status !== 'ABSENT') {
            continue;
          }
        }
        break;
      }
    }

    // Today's record (for check-in / check-out state)
    const activeRecord = await getActiveRecord(userId);
    const todayRecord = activeRecord ?? (recordMap.get(todayStr) ?? null);

    res.json({
      streak,
      lastSevenDays,
      today: todayRecord
        ? {
            id: todayRecord.id,
            checkIn: todayRecord.checkIn,
            checkOut: todayRecord.checkOut,
            status: todayRecord.status,
            note: todayRecord.note,
          }
        : null,
    });
  } catch (err) {
    console.error('[attendance/getMyStreak]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/attendance/checkin
export async function checkIn(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    // Check if there is already an active session
    const active = await getActiveRecord(userId);
    if (active) {
      res.json({
        id: active.id,
        checkIn: active.checkIn,
        checkOut: active.checkOut,
        status: active.status,
      });
      return;
    }

    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    const today = new Date();
    const todayLocal = new Date(today.getTime() - offsetMinutes * 60000);
    const todayStr = toDateOnly(todayLocal);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    // Upsert — create if not exists, update if exists
    const record = await prisma.attendance.upsert({
      where: { userId_date: { userId, date: todayDate } },
      create: {
        userId,
        date: todayDate,
        checkIn: today,
        status: 'PRESENT',
      },
      update: {
        checkIn: today,
        checkOut: null, // Clear checkout to start a new session
        status: 'PRESENT',
        note: null,
      },
    });

    res.json({
      id: record.id,
      checkIn: record.checkIn,
      checkOut: record.checkOut,
      status: record.status,
    });
  } catch (err) {
    console.error('[attendance/checkIn]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/attendance/checkout  body: { summaryNote: string }
export async function checkOut(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { summaryNote } = req.body as { summaryNote?: string };
    const today = new Date();

    // Check if there is an active session to check out from
    const active = await getActiveRecord(userId);
    if (active) {
      const record = await prisma.attendance.update({
        where: { id: active.id },
        data: {
          checkOut: today,
          note: summaryNote ?? '',
        },
      });

      res.json({
        id: record.id,
        checkIn: record.checkIn,
        checkOut: record.checkOut,
        status: record.status,
        note: record.note,
      });
      return;
    }

    // Fallback: check out of today's calendar date record if no active session found
    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    const todayLocal = new Date(today.getTime() - offsetMinutes * 60000);
    const todayStr = toDateOnly(todayLocal);
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    const existing = await prisma.attendance.findUnique({
      where: { userId_date: { userId, date: todayDate } },
    });

    if (!existing || !existing.checkIn) {
      res.status(400).json({ message: 'You must check in before checking out' });
      return;
    }

    const record = await prisma.attendance.update({
      where: { userId_date: { userId, date: todayDate } },
      data: {
        checkOut: today,
        note: summaryNote ?? '',
      },
    });

    res.json({
      id: record.id,
      checkIn: record.checkIn,
      checkOut: record.checkOut,
      status: record.status,
      note: record.note,
    });
  } catch (err) {
    console.error('[attendance/checkOut]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/attendance/me/history?month=<YYYY-MM>
// Separate from getMyStreak — returns full rows for a calendar month, no streak logic.
export async function getMyHistory(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const offsetMinutes = parseInt(req.headers['x-timezone-offset'] as string || '0', 10);
    await autoMarkExpiredAsLate(userId, offsetMinutes);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    });

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const { month } = req.query as { month?: string };

    // Parse YYYY-MM or default to current month
    let year: number;
    let monthNum: number; // 1-indexed

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      [year, monthNum] = month.split('-').map(Number);
    } else {
      const now = new Date();
      const localNow = new Date(now.getTime() - offsetMinutes * 60000);
      year     = localNow.getUTCFullYear();
      monthNum = localNow.getUTCMonth() + 1;
    }

    // Clamp: don't allow future months
    const now = new Date();
    const localNow = new Date(now.getTime() - offsetMinutes * 60000);
    const requestedFirst = new Date(year, monthNum - 1, 1);
    const currentFirst   = new Date(localNow.getFullYear(), localNow.getMonth(), 1);
    if (requestedFirst > currentFirst) {
      res.status(400).json({ message: 'Cannot query future months' });
      return;
    }

    const startStr = `${year}-${String(monthNum).padStart(2, '0')}-01T00:00:00.000Z`;
    const lastDay = new Date(year, monthNum, 0).getDate();
    const endStr = `${year}-${String(monthNum).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}T23:59:59.999Z`;

    const startDate = new Date(startStr);
    const endDate = new Date(endStr);

    const records = await prisma.attendance.findMany({
      where: {
        userId,
        date: { gte: startDate, lte: endDate },
      },
      orderBy: { date: 'desc' },
      select: {
        id:       true,
        date:     true,
        checkIn:  true,
        checkOut: true,
        status:   true,
        note:     true,
      },
    });

    const todayStr = toDateOnly(localNow);
    const userCreatedLocal = new Date(user.createdAt.getTime() - offsetMinutes * 60000);
    const userCreatedStr = toDateOnly(userCreatedLocal);

    // Build a map: dateString → attendance record
    const recordsMap = new Map(records.map((r) => [toDateOnly(r.date), r]));
    const mergedRecords = [];

    // Loop over every day of the month
    for (let day = 1; day <= lastDay; day++) {
      const dayStr = `${year}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      
      // Only include if date is >= userCreatedStr AND <= todayStr
      if (dayStr >= userCreatedStr && dayStr <= todayStr) {
        const existing = recordsMap.get(dayStr);
        if (existing) {
          mergedRecords.push(existing);
        } else {
          mergedRecords.push({
            id: `virtual-${userId}-${dayStr}`,
            date: new Date(`${dayStr}T00:00:00.000Z`),
            checkIn: null,
            checkOut: null,
            status: 'ABSENT',
            note: null,
          });
        }
      }
    }

    // Sort descending by date
    mergedRecords.sort((a, b) => b.date.getTime() - a.date.getTime());

    res.json(mergedRecords);
  } catch (err) {
    console.error('[attendance/getMyHistory]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
