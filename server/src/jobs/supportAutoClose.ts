import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { createNotification } from '../lib/notifications';

/**
 * Closes live support chats the user has gone quiet in.
 *
 * A chat is only a candidate once the agent has spoken and the user has not
 * replied since — `lastActivityAt` is bumped by every message, and the last
 * sender tells us who is being waited on. Closing a chat where the *user* spoke
 * last would punish them for an agent's slow reply, which is the opposite of
 * what this is for.
 */
const IDLE_MS = 5 * 60 * 1000;

export async function runSupportAutoClose(): Promise<void> {
  const cutoff = new Date(Date.now() - IDLE_MS);

  const stale = await prisma.supportTicket.findMany({
    where: { status: 'IN_PROGRESS', lastActivityAt: { lt: cutoff } },
    select: {
      id: true,
      userId: true,
      assignedToId: true,
      number: true,
      subject: true,
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { senderRole: true },
      },
    },
  });

  for (const ticket of stale) {
    const last = ticket.messages[0];
    // No messages at all, or the user spoke last — nothing to auto-close.
    if (!last || last.senderRole !== 'support') continue;

    // Guarded update: an agent or user closing at the same moment flips the
    // status first and this matches nothing, so the chat is never closed twice.
    const { count } = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, status: 'IN_PROGRESS' },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        closedById: null,
        closeReason: 'inactivity',
      },
    });
    if (count === 0) continue;

    const ticketNo = `TKT-${String(ticket.number).padStart(4, '0')}`;

    // Both sides are told, so neither is left staring at a chat that silently
    // ended. The user's widget also moves them to the rating screen.
    await Promise.allSettled([
      createNotification({
        userId: ticket.userId,
        type: 'SUPPORT_TICKET',
        title: 'Support chat closed',
        body: `${ticketNo} was closed after 5 minutes without a reply. You can rate it or raise a new request.`,
        entityId: ticket.id,
      }),
      ticket.assignedToId
        ? createNotification({
            userId: ticket.assignedToId,
            type: 'SUPPORT_TICKET',
            title: 'Support chat auto-closed',
            body: `${ticketNo} (${ticket.subject}) closed — the user stopped replying.`,
            linkPath: '/support-dashboard',
            entityId: ticket.id,
          })
        : Promise.resolve(),
    ]);

    logger.info({ ticketId: ticket.id }, '[support] auto-closed idle chat');
  }
}
