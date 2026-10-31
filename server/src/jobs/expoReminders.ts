import { prisma } from '../lib/prisma';
import { createNotification } from '../lib/notifications';

/** Due-date reminders use the in-app and PWA push channel. */
export async function runExpoReminders(): Promise<void> {
  const now = new Date();
  const horizon = new Date(now.getTime() + 48 * 3600000);
  const tasks = await prisma.expoTask.findMany({ where: { dueDate: { gt: now, lte: horizon }, status: { in: ['TODO', 'IN_PROGRESS'] } } });
  for (const task of tasks) {
    const hours = (task.dueDate!.getTime() - Date.now()) / 3600000;
    const stage = hours <= 24 ? '24' : '48';
    if (stage === '24' && task.reminder24SentAt || stage === '48' && task.reminder48SentAt) continue;
    const member = await prisma.expoMember.findUnique({ where: { userId: task.assigneeId } });
    if (!member || member.removedAt) continue;
    const recipientIds = new Set([task.assigneeId]);
    if (stage === '24') {
      const reviewers = await prisma.expoMember.findMany({ where: { removedAt: null, OR: [{ role: { in: ['MANAGER','ASSISTANT_MANAGER'] } }, { role: 'LEADER', workstream: task.workstream }] }, select: { userId: true } });
      reviewers.forEach(person => recipientIds.add(person.userId));
    }
    const claimed = await prisma.expoTask.updateMany({ where: { id: task.id, ...(stage === '24' ? { reminder24SentAt: null } : { reminder48SentAt: null }) }, data: stage === '24' ? { reminder24SentAt: new Date() } : { reminder48SentAt: new Date() } });
    if (!claimed.count) continue;
    const due = task.dueDate!.toLocaleString('en-PK', { timeZone: 'Asia/Karachi' });
    const results = await Promise.allSettled([...recipientIds].map(userId => createNotification({
      userId,
      type: 'TASK_ASSIGNED',
      title: `Expo deadline within ${stage} hours`,
      body: `“${task.title}” is due ${due} (Pakistan time).`,
      linkPath: `/malakand-expo?tab=tasks&task=${encodeURIComponent(task.id)}`,
      entityId: task.id,
    })));
    results.forEach(result => { if (result.status === 'rejected') console.error('[expo/reminder notification]', result.reason); });
  }
}
