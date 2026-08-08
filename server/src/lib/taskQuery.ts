import { prisma } from './prisma';
import { TaskStatus, Prisma } from '@prisma/client';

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

export async function fetchTaskList({
  departmentId,
  status,
  assigneeId,
  page = 1,
  pageSize = 20,
  tzOffsetMinutes = 0,
}: {
  departmentId?: string;
  status?: string;
  assigneeId?: string;
  page?: number;
  pageSize?: number;
  tzOffsetMinutes?: number;
}) {
  const VALID_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE', 'CANCELLED'];

  const todayStart = localDayStart(tzOffsetMinutes);

  // Counts are computed against the filters WITHOUT the status dimension, so the
  // tab badges stay stable no matter which tab is active.
  const baseWhere: Prisma.TaskWhereInput = {
    ...(departmentId && departmentId !== 'all' ? { departmentId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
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
    points:      true,
    priority:    true,
    assignee:    { select: { id: true, name: true, avatarUrl: true } },
    department:  { select: { name: true, color: true } },
  };

  const overdueWhere = buildOverdueWhere(baseWhere, tzOffsetMinutes);

  const [tasks, total, allCount, todoCount, inProgressCount, pendingApprovalCount, doneCount, overdueCount, cancelledCount] =
    await prisma.$transaction([
      prisma.task.findMany({
        where,
        select,
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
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
    ]);

  return {
    tasks,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    counts: {
      all: allCount,
      todo: todoCount,
      inProgress: inProgressCount,
      pendingApproval: pendingApprovalCount,
      done: doneCount,
      overdue: overdueCount,
      cancelled: cancelledCount,
    },
  };
}
