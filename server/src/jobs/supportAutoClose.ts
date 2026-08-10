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

/**
 * How long an agent's chat heartbeat may go stale before we take the ticket
 * off them. `agentViewingAt` is refreshed every 20s by the client while the
 * chat is open and the tab is visible, so three minutes is many missed beats,
 * not a slow network.
 *
 * Deliberately shorter than IDLE_MS: a user waiting on an absent agent should
 * be re-queued sooner than a chat is abandoned as finished.
 */
const AGENT_ABSENT_MS = 3 * 60 * 1000;

/**
 * How long a ticket may sit unclaimed before the whole ops bench is re-alerted.
 * Chosen to be well past a plausible "I am just finishing something" gap, so
 * escalation means genuine neglect rather than ordinary busyness.
 */
const SLA_WAIT_MS = 10 * 60 * 1000;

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
        // Notes are a separate table, so they cannot appear here and cannot be
        // mistaken for "the agent replied". That is a side benefit of the
        // split, not the reason for it.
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

  await releaseAbandonedTickets();
  await escalateLongWaits();
}

/**
 * Flags tickets nobody has picked up.
 *
 * The queue counter and the alert beep only fire when a ticket *arrives*. If
 * every agent was away at that moment, nothing ever raises its voice again and
 * the request just ages quietly at the top of the list. This is the second
 * chance.
 *
 * `escalatedAt` exists so this notifies once. Without it the sweep would
 * re-alert the whole bench every 60 seconds until someone clicked Accept,
 * which trains people to ignore support notifications entirely.
 */
async function escalateLongWaits(): Promise<void> {
  const cutoff = new Date(Date.now() - SLA_WAIT_MS);

  const breaching = await prisma.supportTicket.findMany({
    where: { status: 'WAITING', escalatedAt: null, createdAt: { lt: cutoff } },
    select: { id: true, number: true, subject: true, userId: true, priority: true, createdAt: true },
  });

  for (const ticket of breaching) {
    // Guarded on escalatedAt still being null, so two overlapping sweeps cannot
    // both notify.
    const { count } = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, status: 'WAITING', escalatedAt: null },
      data: { escalatedAt: new Date() },
    });
    if (count === 0) continue;

    const ticketNo = `TKT-${String(ticket.number).padStart(4, '0')}`;
    const waitedMins = Math.round((Date.now() - ticket.createdAt.getTime()) / 60000);

    const agents = await prisma.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: [{ isOM: true }, { isSubOM: true }, { isSupportAgent: true }],
        NOT: { id: ticket.userId },
      },
      select: { id: true },
    });

    await Promise.allSettled(
      agents.map((a) =>
        createNotification({
          userId: a.id,
          type: 'SUPPORT_TICKET',
          title: `Still waiting: ${ticketNo}`,
          body: `${ticket.subject} has been unanswered for ${waitedMins} minutes.`,
          linkPath: '/support-dashboard',
          entityId: ticket.id,
        }),
      ),
    );

    logger.warn({ ticketId: ticket.id, waitedMins }, '[support] ticket breached wait SLA');
  }
}

/**
 * Returns tickets to the queue when the user is waiting on an agent who has
 * gone away.
 *
 * This is the other half of the problem the close sweep deliberately ignores.
 * That sweep skips tickets where the user spoke last, which is right, but it
 * left those tickets stranded forever: only `assignedTo` may post, so if that
 * agent shuts their laptop nobody else can answer and the user sits in a live
 * chat no one is reading.
 *
 * Released, not closed. The user still wants help, so the correct outcome is
 * another agent picking the ticket up, not being dismissed.
 */
async function releaseAbandonedTickets(): Promise<void> {
  const absentSince = new Date(Date.now() - AGENT_ABSENT_MS);

  const candidates = await prisma.supportTicket.findMany({
    where: {
      status: 'IN_PROGRESS',
      assignedToId: { not: null },
      // A null heartbeat means the agent accepted but never opened the chat,
      // which strands the user just as effectively as walking away.
      OR: [{ agentViewingAt: null }, { agentViewingAt: { lt: absentSince } }],
    },
    select: {
      id: true,
      userId: true,
      assignedToId: true,
      number: true,
      subject: true,
      acceptedAt: true,
      messages: {
        // Notes are a separate table, so they cannot appear here and cannot be
        // mistaken for "the agent replied". That is a side benefit of the
        // split, not the reason for it.
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { senderRole: true },
      },
    },
  });

  for (const ticket of candidates) {
    const last = ticket.messages[0];
    // Only rescue users who are actually waiting. If the agent spoke last the
    // close sweep above owns this ticket, and releasing it would put a
    // finished conversation back in the queue.
    if (!last || last.senderRole !== 'user') continue;

    // Grace period for a freshly accepted ticket, so an agent who clicks
    // Accept and takes a moment to read does not lose it mid-thought.
    if (ticket.acceptedAt && Date.now() - ticket.acceptedAt.getTime() < AGENT_ABSENT_MS) continue;

    const previousAgentId = ticket.assignedToId;

    // Guarded on the same assignee: an agent replying at this instant bumps
    // their heartbeat and this matches nothing, so we never yank a live chat.
    const { count } = await prisma.supportTicket.updateMany({
      where: { id: ticket.id, status: 'IN_PROGRESS', assignedToId: previousAgentId },
      data: { status: 'WAITING', assignedToId: null, acceptedAt: null },
    });
    if (count === 0) continue;

    const ticketNo = `TKT-${String(ticket.number).padStart(4, '0')}`;

    const agents = await prisma.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: [{ isOM: true }, { isSubOM: true }, { isSupportAgent: true }],
        // The agent who dropped it does not need telling twice, and the user
        // must not be alerted as though they were ops.
        NOT: { OR: [{ id: previousAgentId! }, { id: ticket.userId }] },
      },
      select: { id: true },
    });

    await Promise.allSettled([
      createNotification({
        userId: ticket.userId,
        type: 'SUPPORT_TICKET',
        title: 'Reconnecting you with the team',
        body: `${ticketNo} is back in the queue. Another agent will pick it up shortly.`,
        entityId: ticket.id,
      }),
      ...agents.map((a) =>
        createNotification({
          userId: a.id,
          type: 'SUPPORT_TICKET',
          title: 'Support ticket needs an agent',
          body: `${ticketNo} (${ticket.subject}) was released, the user is still waiting.`,
          linkPath: '/support-dashboard',
          entityId: ticket.id,
        }),
      ),
    ]);

    logger.info(
      { ticketId: ticket.id, previousAgentId },
      '[support] released abandoned chat back to the queue',
    );
  }
}
