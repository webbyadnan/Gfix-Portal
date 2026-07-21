import { prisma } from './prisma';
import { TaskStatus, Prisma } from '@prisma/client';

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
  const VALID_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'];

  const where: Prisma.TaskWhereInput = {
    ...(departmentId && departmentId !== 'all' ? { departmentId } : {}),
    ...(assigneeId ? { assigneeId } : {}),
  };

  if (status === 'OVERDUE') {
    // Overdue = the due day has already passed (flips at the viewer's local
    // midnight), and the task isn't finished or awaiting approval. These tasks
    // still carry their real status (TODO / IN_PROGRESS), so we must filter by
    // dueDate — filtering by a literal OVERDUE status returned nothing.
    const now = new Date();
    const todayLocal = new Date(now.getTime() - tzOffsetMinutes * 60000);
    const todayStr = todayLocal.toISOString().split('T')[0];
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
    where.dueDate = { lt: todayStart };
    where.status = { notIn: [TaskStatus.DONE, TaskStatus.PENDING_APPROVAL] };
  } else if (status && VALID_STATUSES.includes(status as TaskStatus)) {
    where.status = status as TaskStatus;
  }

  const select = {
    id:          true,
    title:       true,
    status:      true,
    dueDate:     true,
    points:      true,
    priority:    true,
    assignee:    { select: { id: true, name: true, avatarUrl: true } },
    department:  { select: { name: true, color: true } },
  };

  const [tasks, total] = await prisma.$transaction([
    prisma.task.findMany({
      where,
      select,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      skip:  (page - 1) * pageSize,
      take:  pageSize,
    }),
    prisma.task.count({ where }),
  ]);

  return {
    tasks,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}
