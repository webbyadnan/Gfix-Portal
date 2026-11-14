import { prisma } from '../lib/prisma';
import { createNotifications } from '../lib/notifications';

const MISSED_DEADLINES_REASON = 'Cancelled automatically because the assignee was removed from Malakand Expo after three missed deadlines.';
const SUSPENDED_ACCOUNT_REASON = 'Cancelled automatically because the assignee\'s portal account is suspended.';
type RemovalResult = { cancelledTaskCount: number } | null;

async function cancelActiveTasksForRemovedMember(userId: string, reason: string): Promise<RemovalResult> {
  return prisma.$transaction(async (tx) => {
    const removed = await tx.expoMember.updateMany({ where: { userId, removedAt: null }, data: { removedAt: new Date(), removedReason: reason } });
    if (!removed.count) return null;
    const activeTasks = await tx.expoTask.findMany({ where: { assigneeId: userId, status: { in: ['TODO', 'IN_PROGRESS', 'REVIEW'] } }, select: { id: true, createdById: true } });
    await Promise.all(activeTasks.map((task) => tx.expoTask.update({
      where: { id: task.id },
      data: { status: 'CANCELLED', events: { create: { actorId: task.createdById, action: 'AUTO_CANCELLED', detail: reason } } },
    })));
    return { cancelledTaskCount: activeTasks.length };
  });
}

async function notifyRemoval(userId: string, name: string, reason: string, cancelledTaskCount: number, notifyLeadership: boolean) {
  const taskText = cancelledTaskCount === 1 ? '1 active task was cancelled.' : `${cancelledTaskCount} active tasks were cancelled.`;
  const notices = [{ userId, type: 'ANNOUNCEMENT' as const, title: 'Malakand Expo membership ended', body: `${reason} ${taskText}`, linkPath: '/malakand-expo', entityId: userId, skipSlack: true }];
  if (notifyLeadership) {
    const leaders = await prisma.user.findMany({ where: { isActive: true, role: { in: ['CEO', 'MD'] } }, select: { id: true } });
    notices.push(...leaders.map((leader) => ({ userId: leader.id, type: 'ANNOUNCEMENT' as const, title: 'Expo member suspended', body: `${name}'s Expo membership was ended because their portal account is suspended. ${taskText}`, linkPath: '/malakand-expo', entityId: userId, skipSlack: true })));
  }
  await createNotifications(notices);
}

/** Record missed deadlines, remove Expo members after three misses, and protect work assigned to suspended accounts. */
export async function runExpoOverdueCheck(): Promise<void> {
  // Approval time belongs to the reviewer, so it must not count as an assignee miss.
  const overdue = await prisma.expoTask.findMany({ where: { dueDate: { lt: new Date() }, status: { in: ['TODO', 'IN_PROGRESS'] }, overdueRecordedAt: null }, select: { id: true, assigneeId: true } });
  for (const task of overdue) {
    await prisma.$transaction(async (tx) => {
      const claim = await tx.expoTask.updateMany({ where: { id: task.id, overdueRecordedAt: null, status: { in: ['TODO', 'IN_PROGRESS'] } }, data: { overdueRecordedAt: new Date() } });
      if (claim.count) await tx.expoMember.updateMany({ where: { userId: task.assigneeId, removedAt: null }, data: { overdueCount: { increment: 1 } } });
    });
  }

  const membersPastLimit = await prisma.expoMember.findMany({ where: { removedAt: null, overdueCount: { gte: 3 } }, select: { userId: true } });
  const overdueUsers = membersPastLimit.length ? await prisma.user.findMany({ where: { id: { in: membersPastLimit.map((member) => member.userId) } }, select: { id: true, name: true } }) : [];
  const overdueNames = new Map(overdueUsers.map((user) => [user.id, user.name]));
  for (const member of membersPastLimit) {
    const result = await cancelActiveTasksForRemovedMember(member.userId, MISSED_DEADLINES_REASON);
    if (result) await notifyRemoval(member.userId, overdueNames.get(member.userId) || 'This member', MISSED_DEADLINES_REASON, result.cancelledTaskCount, false);
  }

  // Existing and future suspended accounts are removed on the next sweep.
  const suspendedUsers = await prisma.user.findMany({ where: { isActive: false }, select: { id: true, name: true } });
  if (!suspendedUsers.length) return;
  const suspendedMembers = await prisma.expoMember.findMany({ where: { removedAt: null, userId: { in: suspendedUsers.map((user) => user.id) } }, select: { userId: true } });
  const suspendedNames = new Map(suspendedUsers.map((user) => [user.id, user.name]));
  for (const member of suspendedMembers) {
    const result = await cancelActiveTasksForRemovedMember(member.userId, SUSPENDED_ACCOUNT_REASON);
    if (result) await notifyRemoval(member.userId, suspendedNames.get(member.userId) || 'This member', SUSPENDED_ACCOUNT_REASON, result.cancelledTaskCount, true);
  }
}
