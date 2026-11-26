import { prisma } from './prisma';
import { TaskStatus, Prisma } from '@prisma/client';
import { resolveMonthFilter } from './rankHelper';
import { ensureExpoTasksInPortal } from './expoTaskBridge';

/**
 * Statuses that can never be overdue.
 *
 * DONE and PENDING_APPROVAL mean the assignee has finished their part.
 * CANCELLED means the work was called off — chasing someone about a deadline
 * on a task nobody wants delivered is worse than not chasing at all.
 */
export const NOT_OVERDUE_STATUSES: TaskStatus[] = [
  TaskStatus.DONE,
  TaskStatus.PENDING_APPROVAL,
  TaskStatus.CANCELLED,
];

/** Start of the viewer's local day, expressed as a UTC instant. */
export function localDayStart(tzOffsetMinutes = 0): Date {
  const todayLocal = new Date(Date.now() - tzOffsetMinutes * 60000);
  const todayStr = todayLocal.toISOString().split('T')[0];
  return new Date(`${todayStr}T00:00:00.000Z`);
}

/**
 * The single definition of "overdue": the due day has already passed at the
 * viewer's local midnight, and the task is neither finished nor awaiting
 * approval.
 *
 * Every count and every list must build its filter from here. The leader
 * dashboard used to carry its own variant — it counted PENDING_APPROVAL tasks
 * and cut off at `now` rather than local midnight — so it reported a higher
 * number than the task page it linked to.
 */
export function buildOverdueWhere(
  base: Prisma.TaskWhereInput,
  tzOffsetMinutes = 0,
): Prisma.TaskWhereInput {
  return {
    ...base,
    dueDate: { lt: localDayStart(tzOffsetMinutes) },
    status:  { notIn: NOT_OVERDUE_STATUSES },
  };
}

/**
 * Month-cycle scope for task lists.
 * Includes tasks created in the cycle OR completed (points awarded) in the cycle,
 * so DONE work lines up with the leaderboard month reset on the 14th.
 */
export async function buildMonthCycleWhere(
  from?: Date,
  to?: Date,
): Promise<Prisma.TaskWhereInput | undefined> {
  if (!from && !to) return undefined;

  const createdAt: Prisma.DateTimeFilter = {};
  if (from) createdAt.gte = from;
  if (to) createdAt.lte = to;

  const awarded = await prisma.pointsLog.findMany({
    where: {
      sourceType: 'TASK',
      createdAt: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      },
    },
    select: { sourceId: true },
    distinct: ['sourceId'],
  });
  const awardedIds = awarded.map((r) => r.sourceId);

  return {
    OR: [
      { createdAt },
      ...(awardedIds.length > 0 ? [{ id: { in: awardedIds } }] : []),
    ],
  };
}

export async function fetchTaskList({
  departmentId,
  status,
  assigneeId,
  page = 1,
  pageSize = 20,
  tzOffsetMinutes = 0,
  month,
  scope,
  search,
  priority,
  createdById,
}: {
  departmentId?: string;
  status?: string;
  assigneeId?: string;
  page?: number;
  pageSize?: number;
  tzOffsetMinutes?: number;
  /** YYYY-MM cycle key, or "all" / omitted for no month filter */
  month?: string;
  /** Optional task collection filter used by the regular task pages. */
  scope?: 'expo';
  search?: string;
  priority?: number;
  createdById?: string;
}) {
  // The Expo workspace historically stored assignments separately. Reconcile
  // them before every regular task query (throttled in the bridge) so managers
  // and assistant managers always see the same work in both places.
  await ensureExpoTasksInPortal();
  const VALID_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE', 'CANCELLED'];

  const todayStart = localDayStart(tzOffsetMinutes);

  const monthFilter = month && month !== 'all'
    ? resolveMonthFilter(month)
    : { month: 'all' as const, from: undefined, to: undefined, availableMonths: resolveMonthFilter(undefined).availableMonths };

  // When month is omitted on the task page we default to "all" (no date filter),
  // but still return availableMonths so the UI can build the dropdown.
  const applyMonth = Boolean(month && month !== 'all');
  const monthWhere = applyMonth
    ? await buildMonthCycleWhere(monthFilter.from, monthFilter.to)
    : undefined;

  // Counts are computed against the filters WITHOUT the status dimension, so the
  // tab badges stay stable no matter which tab is active.
  const baseWhere: Prisma.TaskWhereInput = {
    ...(departmentId && departmentId !== 'all' ? { departmentId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    ...(monthWhere ? monthWhere : {}),
    ...(scope === 'expo' ? { isExpoTask: true } : {}),
    ...(search?.trim() ? { title: { contains: search.trim(), mode: 'insensitive' as const } } : {}),
    ...(priority ? { priority } : {}),
    ...(createdById ? { createdById } : {}),
  };

  const where: Prisma.TaskWhereInput = { ...baseWhere };

  if (status === 'OVERDUE') {
    // Overdue = the due day has already passed (flips at the viewer's local
    // midnight), and the task isn't finished or awaiting approval. These tasks
    // still carry their real status (TODO / IN_PROGRESS), so we must filter by
    // dueDate — filtering by a literal OVERDUE status returned nothing.
    where.dueDate = { lt: todayStart };
    where.status = { notIn: NOT_OVERDUE_STATUSES };
  } else if (status && VALID_STATUSES.includes(status as TaskStatus)) {
    where.status = status as TaskStatus;
  }

  const select = {
    id:          true,
    title:       true,
    status:      true,
    dueDate:     true,
    submittedAt: true,
    assignedAt:  true,
    points:      true,
    priority:    true,
    createdAt:   true,
    updatedAt:   true,
    isExpoTask:  true,
    expoLegacyTaskId: true,
    assigneeId:  true,
    departmentId: true,
    assignee:    { select: { id: true, name: true, avatarUrl: true, role: true, isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true } },
    createdBy:   { select: { id: true, name: true, avatarUrl: true, role: true, isCoLeader: true, isOM: true, isSubOM: true, isSupportAgent: true } },
    department:  { select: { name: true, color: true } },
  };

  const overdueWhere = buildOverdueWhere(baseWhere, tzOffsetMinutes);

  const expoBaseWhere: Prisma.TaskWhereInput = {
    ...(departmentId && departmentId !== 'all' ? { departmentId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    ...(monthWhere ? monthWhere : {}),
    isExpoTask: true,
  };
  const [tasks, total, allCount, todoCount, inProgressCount, pendingApprovalCount, doneCount, overdueCount, cancelledCount, expoCount] =
    await prisma.$transaction([
      prisma.task.findMany({
        where,
        select,
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
        skip:  (page - 1) * pageSize,
        take:  pageSize,
      }),
      prisma.task.count({ where }),
      prisma.task.count({ where: baseWhere }),
      prisma.task.count({ where: { ...baseWhere, status: TaskStatus.TODO } }),
      prisma.task.count({ where: { ...baseWhere, status: TaskStatus.IN_PROGRESS } }),
      prisma.task.count({ where: { ...baseWhere, status: TaskStatus.PENDING_APPROVAL } }),
      prisma.task.count({ where: { ...baseWhere, status: TaskStatus.DONE } }),
      prisma.task.count({ where: overdueWhere }),
      prisma.task.count({ where: { ...baseWhere, status: TaskStatus.CANCELLED } }),
      prisma.task.count({ where: expoBaseWhere }),
    ]);

  return {
    tasks,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    month: applyMonth ? monthFilter.month : 'all',
    availableMonths: monthFilter.availableMonths,
    dateRange: applyMonth
      ? {
          from: monthFilter.from ? monthFilter.from.toISOString() : null,
          to:   monthFilter.to   ? monthFilter.to.toISOString()   : null,
        }
      : null,
    counts: {
      all: allCount,
      todo: todoCount,
      inProgress: inProgressCount,
      pendingApproval: pendingApprovalCount,
      done: doneCount,
      overdue: overdueCount,
      cancelled: cancelledCount,
    },
    expoCount,
  };
}
