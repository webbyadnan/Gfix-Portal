import { prisma } from './prisma';
import { TaskStatus } from '@prisma/client';

export async function fetchTaskList({
  departmentId,
  status,
  assigneeId,
  page = 1,
  pageSize = 20,
}: {
  departmentId?: string;
  status?: string;
  assigneeId?: string;
  page?: number;
  pageSize?: number;
}) {
  const VALID_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE', 'OVERDUE'];
  const statusFilter: TaskStatus | undefined =
    status && VALID_STATUSES.includes(status as TaskStatus)
      ? (status as TaskStatus)
      : undefined;

  const where = {
    ...(departmentId && departmentId !== 'all' ? { departmentId } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(assigneeId ? { assigneeId } : {}),
  };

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
