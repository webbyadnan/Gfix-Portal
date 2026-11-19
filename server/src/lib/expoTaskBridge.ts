import { Prisma, TaskStatus } from '@prisma/client';
import { prisma } from './prisma';

const statusFor = (status: string): TaskStatus => ({
  TODO: TaskStatus.TODO,
  IN_PROGRESS: TaskStatus.IN_PROGRESS,
  REVIEW: TaskStatus.PENDING_APPROVAL,
  DONE: TaskStatus.DONE,
  CANCELLED: TaskStatus.CANCELLED,
}[status] ?? TaskStatus.TODO);

const priorityFor = (priority: string): number => ({
  LOW: 1,
  NORMAL: 2,
  MEDIUM: 2,
  HIGH: 3,
  URGENT: 4,
}[priority] ?? 2);

let currentBackfill: Promise<void> | null = null;
let lastBackfillAt = 0;

/**
 * Keeps the former Expo-specific task register visible in every regular task
 * list. The bridge is idempotent (`expoLegacyTaskId` is unique) and is checked
 * at most once every five minutes per server process.
 */
export async function ensureExpoTasksInPortal(): Promise<void> {
  if (Date.now() - lastBackfillAt < 5 * 60_000) return;
  if (currentBackfill) return currentBackfill;

  currentBackfill = (async () => {
    const linked = await prisma.task.findMany({
      where: { expoLegacyTaskId: { not: null } },
      select: { expoLegacyTaskId: true },
    });
    const linkedIds = linked.map(task => task.expoLegacyTaskId).filter((id): id is string => Boolean(id));
    const missing = await prisma.expoTask.findMany({
      where: linkedIds.length ? { id: { notIn: linkedIds } } : undefined,
      orderBy: { createdAt: 'asc' },
      include: { events: { orderBy: { createdAt: 'asc' } } },
    });
    if (!missing.length) return;

    const userIds = [...new Set(missing.flatMap(task => [task.assigneeId, task.createdById]))];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, departmentId: true },
    });
    const departments = new Map(users.map(user => [user.id, user.departmentId]));

    for (const legacy of missing) {
      const status = statusFor(legacy.status);
      const submittedAt = legacy.events.find(event => event.action === 'SUBMITTED')?.createdAt
        ?? (status === TaskStatus.PENDING_APPROVAL || status === TaskStatus.DONE ? legacy.reviewedAt : null);
      const links = [
        legacy.linkUrl ? { fileName: legacy.linkLabel || 'Expo reference', driveLink: legacy.linkUrl } : null,
        legacy.submissionUrl && legacy.submissionUrl !== legacy.linkUrl ? { fileName: 'Expo submission', driveLink: legacy.submissionUrl } : null,
      ].filter((link): link is { fileName: string; driveLink: string } => Boolean(link));

      try {
        await prisma.task.create({
          data: {
            title: legacy.title,
            description: legacy.description,
            status,
            priority: priorityFor(legacy.priority),
            points: 0,
            dueDate: legacy.dueDate,
            submittedAt,
            cancelReason: status === TaskStatus.CANCELLED
              ? legacy.events.find(event => event.action === 'AUTO_CANCELLED' || event.action === 'CANCELLED')?.detail ?? 'Cancelled in the Malakand Expo workspace.'
              : null,
            cancelledAt: status === TaskStatus.CANCELLED ? legacy.reviewedAt ?? legacy.createdAt : null,
            isExpoTask: true,
            expoLegacyTaskId: legacy.id,
            departmentId: departments.get(legacy.assigneeId) ?? departments.get(legacy.createdById) ?? null,
            createdById: legacy.createdById,
            assigneeId: legacy.assigneeId,
            createdAt: legacy.createdAt,
            attachments: links.length ? { create: links.map(link => ({ ...link, uploadedById: legacy.createdById })) } : undefined,
            comments: legacy.events.length ? {
              create: legacy.events.map(event => ({
                authorId: event.actorId,
                body: `[Malakand Expo history · ${event.action.replace(/_/g, ' ')}]${event.detail ? ` ${event.detail}` : ''}`,
                createdAt: event.createdAt,
              })),
            } : undefined,
          },
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      }
    }
  })().then(() => {
    lastBackfillAt = Date.now();
  }).finally(() => {
    currentBackfill = null;
  });

  return currentBackfill;
}
