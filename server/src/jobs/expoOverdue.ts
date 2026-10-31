import { prisma } from '../lib/prisma';

/** Record each missed deadline once, then remove membership at three misses. */
export async function runExpoOverdueCheck(): Promise<void> {
  // Approval time belongs to the reviewer, so it must not count as an assignee miss.
  const overdue = await prisma.expoTask.findMany({ where: { dueDate: { lt: new Date() }, status: { in: ['TODO', 'IN_PROGRESS'] }, overdueRecordedAt: null }, select: { id: true, assigneeId: true } });
  for (const task of overdue) {
    await prisma.$transaction(async tx => {
      const claim = await tx.expoTask.updateMany({ where: { id: task.id, overdueRecordedAt: null, status: { in: ['TODO', 'IN_PROGRESS'] } }, data: { overdueRecordedAt: new Date() } });
      if (claim.count) await tx.expoMember.updateMany({ where: { userId: task.assigneeId, removedAt: null }, data: { overdueCount: { increment: 1 } } });
    });
  }
  await prisma.expoMember.updateMany({ where: { removedAt: null, overdueCount: { gte: 3 } }, data: { removedAt: new Date(), removedReason: 'Three assigned tasks missed their deadlines' } });
}
