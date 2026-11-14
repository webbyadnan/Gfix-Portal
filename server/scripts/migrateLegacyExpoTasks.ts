import { PrismaClient, TaskStatus } from '@prisma/client';

const prisma = new PrismaClient();

const statusFor = (status: string): TaskStatus => ({
  TODO: TaskStatus.TODO,
  IN_PROGRESS: TaskStatus.IN_PROGRESS,
  REVIEW: TaskStatus.PENDING_APPROVAL,
  DONE: TaskStatus.DONE,
  CANCELLED: TaskStatus.CANCELLED,
}[status] ?? TaskStatus.TODO);

const priorityFor = (priority: string): number => ({ LOW: 1, NORMAL: 2, MEDIUM: 2, HIGH: 3, URGENT: 4 }[priority] ?? 2);

async function main() {
  const legacyTasks = await prisma.expoTask.findMany({
    orderBy: { createdAt: 'asc' },
    include: { events: { orderBy: { createdAt: 'asc' } } },
  });
  const userIds = [...new Set(legacyTasks.flatMap(task => [task.assigneeId, task.createdById]))];
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, departmentId: true } });
  const departments = new Map(users.map(user => [user.id, user.departmentId]));
  let migrated = 0;
  let skipped = 0;

  for (const legacy of legacyTasks) {
    const existing = await prisma.task.findUnique({ where: { expoLegacyTaskId: legacy.id }, select: { id: true } });
    if (existing) { skipped += 1; continue; }

    const status = statusFor(legacy.status);
    const submittedAt = legacy.events.find(event => event.action === 'SUBMITTED')?.createdAt ?? (status === TaskStatus.PENDING_APPROVAL || status === TaskStatus.DONE ? legacy.reviewedAt : null);
    const links = [
      legacy.linkUrl ? { fileName: legacy.linkLabel || 'Expo reference', driveLink: legacy.linkUrl } : null,
      legacy.submissionUrl && legacy.submissionUrl !== legacy.linkUrl ? { fileName: 'Expo submission', driveLink: legacy.submissionUrl } : null,
    ].filter((link): link is { fileName: string; driveLink: string } => !!link);

    await prisma.task.create({
      data: {
        title: legacy.title,
        description: legacy.description,
        status,
        priority: priorityFor(legacy.priority),
        points: 0,
        dueDate: legacy.dueDate,
        submittedAt,
        cancelReason: status === TaskStatus.CANCELLED ? legacy.events.find(event => event.action === 'AUTO_CANCELLED' || event.action === 'CANCELLED')?.detail ?? 'Cancelled in the previous Malakand Expo workspace.' : null,
        cancelledAt: status === TaskStatus.CANCELLED ? legacy.reviewedAt ?? legacy.createdAt : null,
        isExpoTask: true,
        expoLegacyTaskId: legacy.id,
        departmentId: departments.get(legacy.assigneeId) ?? departments.get(legacy.createdById) ?? null,
        createdById: legacy.createdById,
        assigneeId: legacy.assigneeId,
        createdAt: legacy.createdAt,
        attachments: links.length ? { create: links.map(link => ({ ...link, uploadedById: legacy.createdById })) } : undefined,
        comments: legacy.events.length ? { create: legacy.events.map(event => ({ authorId: event.actorId, body: `[Malakand Expo history · ${event.action.replace(/_/g, ' ')}]${event.detail ? ` ${event.detail}` : ''}`, createdAt: event.createdAt })) } : undefined,
      },
    });
    migrated += 1;
  }

  console.log(JSON.stringify({ legacyTasks: legacyTasks.length, migrated, skipped }));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
