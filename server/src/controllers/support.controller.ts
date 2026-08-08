import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { callGroq } from '../lib/groq';
import type { AuthRequest } from '../middleware/auth';
import type { Prisma, SupportCategory, SupportTicketStatus } from '@prisma/client';

// ─── Shared shapes ───────────────────────────────────────────────────────────

const USER_FIELDS = {
  id: true,
  name: true,
  avatarUrl: true,
  role: true,
  isOM: true,
  isSubOM: true,
} satisfies Prisma.UserSelect;

const TICKET_INCLUDE = {
  user: { select: USER_FIELDS },
  assignedTo: { select: USER_FIELDS },
  rating: true,
} satisfies Prisma.SupportTicketInclude;

type TicketWithRelations = Prisma.SupportTicketGetPayload<{ include: typeof TICKET_INCLUDE }>;

/** TKT-0042. Padded to 4 so the queue stays visually aligned; longer past 9999. */
function ticketNumber(n: number): string {
  return `TKT-${String(n).padStart(4, '0')}`;
}

/** The agent's label under their name on the user's widget. */
function agentTitle(u: { isOM: boolean; isSubOM: boolean }): string {
  return u.isOM ? 'Operations Manager' : u.isSubOM ? 'Sub Operations Manager' : 'Support';
}

function serializeTicket(t: TicketWithRelations) {
  return {
    id: t.id,
    ticketNumber: ticketNumber(t.number),
    subject: t.subject,
    category: t.category,
    description: t.description,
    status: t.status,
    aiChatContext: t.aiChatContext,
    createdAt: t.createdAt,
    acceptedAt: t.acceptedAt,
    closedAt: t.closedAt,
    closedById: t.closedById,
    user: t.user,
    assignedTo: t.assignedTo
      ? { ...t.assignedTo, title: agentTitle(t.assignedTo) }
      : null,
    rating: t.rating
      ? { stars: t.rating.stars, note: t.rating.note, createdAt: t.rating.createdAt }
      : null,
  };
}

function isOps(req: AuthRequest): boolean {
  return !!req.isOM || !!req.isSubOM;
}

/**
 * The `:id` path param. Express 5's types widen params to `string | string[]`,
 * which Prisma's `where` rejects — narrowing here keeps every call site clean.
 */
function ticketId(req: AuthRequest): string {
  return String(req.params.id);
}

/**
 * Position in the shared queue: how many still-waiting tickets were raised
 * before this one, plus one.
 *
 * Derived on read rather than stored in a column. A stored `queue_position`
 * has to be rewritten across every other row each time a ticket is accepted or
 * cancelled, and any missed rewrite leaves the queue permanently wrong.
 */
async function queuePosition(ticket: { id: string; createdAt: Date; status: SupportTicketStatus }): Promise<number | null> {
  if (ticket.status !== 'WAITING') return null;
  const ahead = await prisma.supportTicket.count({
    where: { status: 'WAITING', createdAt: { lt: ticket.createdAt } },
  });
  return ahead + 1;
}

// ─── AI chat (Path A) ────────────────────────────────────────────────────────

const SUPPORT_SYSTEM_PROMPT = `You are the AI assistant for GFix Digital's internal portal (portal.gfixdigital.com).
You help team members understand portal features, their tasks, attendance, performance reviews,
announcements, projects, the leaderboard, and general team operations.
Answer clearly and concisely. If you cannot help, suggest the user switches to Live Support.`;

const askSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(4000),
      }),
    )
    .min(1)
    // Only the tail of the conversation is sent upstream — an unbounded history
    // would grow the prompt without limit on a long chat.
    .max(20),
});

// POST /api/support/ai/ask
export async function askAi(req: AuthRequest, res: Response): Promise<void> {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Invalid chat history' });
    return;
  }

  try {
    const answer = await callGroq(
      [{ role: 'system', content: SUPPORT_SYSTEM_PROMPT }, ...parsed.data.messages],
      { temperature: 0.4, maxTokens: 600 },
    );
    res.json({ answer: answer.trim() });
  } catch (err) {
    console.error('[support] Groq call failed:', err);
    // Soft-fail: the widget shows this as an assistant message pointing at
    // Live Support, which is exactly where an unanswerable question should go.
    res.status(502).json({
      message: 'The AI assistant is unavailable right now. Please try Live Support.',
    });
  }
}

// ─── Ticket lifecycle (user side) ────────────────────────────────────────────

const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(150),
  category: z.enum(['PORTAL_ISSUE', 'TASK', 'ATTENDANCE', 'PERFORMANCE', 'GENERAL', 'OTHER']),
  description: z.string().trim().min(5).max(4000),
  aiChatContext: z.string().max(20000).optional(),
});

// POST /api/support/tickets
export async function createTicket(req: AuthRequest, res: Response): Promise<void> {
  const parsed = createTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Please fill in a subject, category and description.' });
    return;
  }

  // One live ticket at a time. Without this, a user reopening the widget on a
  // second tab would queue duplicates and occupy two agents.
  const existing = await prisma.supportTicket.findFirst({
    where: { userId: req.userId!, status: { in: ['WAITING', 'IN_PROGRESS'] } },
    include: TICKET_INCLUDE,
  });
  if (existing) {
    res.status(409).json({
      message: 'You already have an open support request.',
      ticket: { ...serializeTicket(existing), queuePosition: await queuePosition(existing) },
    });
    return;
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      userId: req.userId!,
      subject: parsed.data.subject,
      category: parsed.data.category as SupportCategory,
      description: parsed.data.description,
      aiChatContext: parsed.data.aiChatContext || null,
    },
    include: TICKET_INCLUDE,
  });

  res.status(201).json({ ...serializeTicket(ticket), queuePosition: await queuePosition(ticket) });
}

// GET /api/support/tickets/mine
export async function myTickets(req: AuthRequest, res: Response): Promise<void> {
  const tickets = await prisma.supportTicket.findMany({
    where: { userId: req.userId! },
    include: TICKET_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(tickets.map(serializeTicket));
}

// GET /api/support/tickets/active — the ticket the widget should reopen on
export async function activeTicket(req: AuthRequest, res: Response): Promise<void> {
  const ticket = await prisma.supportTicket.findFirst({
    where: { userId: req.userId!, status: { in: ['WAITING', 'IN_PROGRESS'] } },
    include: TICKET_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
  if (!ticket) {
    res.json(null);
    return;
  }
  res.json({ ...serializeTicket(ticket), queuePosition: await queuePosition(ticket) });
}

/**
 * Loads a ticket and checks the caller may see it: its owner, or any OM/Sub-OM.
 * Returns null after responding, so callers `if (!t) return;`.
 */
async function loadVisibleTicket(req: AuthRequest, res: Response): Promise<TicketWithRelations | null> {
  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId(req) },
    include: TICKET_INCLUDE,
  });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return null;
  }
  if (ticket.userId !== req.userId && !isOps(req)) {
    res.status(403).json({ message: 'Not allowed to view this ticket' });
    return null;
  }
  return ticket;
}

// GET /api/support/tickets/:id — full transcript
export async function getTicket(req: AuthRequest, res: Response): Promise<void> {
  const ticket = await loadVisibleTicket(req, res);
  if (!ticket) return;

  const messages = await prisma.supportMessage.findMany({
    where: { ticketId: ticket.id },
    include: { sender: { select: USER_FIELDS } },
    orderBy: { createdAt: 'asc' },
  });

  res.json({
    ...serializeTicket(ticket),
    queuePosition: await queuePosition(ticket),
    messages,
  });
}

// POST /api/support/tickets/:id/cancel — user leaves the queue
export async function cancelTicket(req: AuthRequest, res: Response): Promise<void> {
  // Scoped to the owner and to WAITING in one statement: an agent accepting at
  // the same instant flips the status and this matches nothing.
  const { count } = await prisma.supportTicket.updateMany({
    where: { id: ticketId(req), userId: req.userId!, status: 'WAITING' },
    data: { status: 'CANCELLED', closedAt: new Date(), closedById: req.userId! },
  });

  if (count === 0) {
    res.status(409).json({ message: 'This request can no longer be cancelled.' });
    return;
  }
  res.json({ ok: true });
}

// ─── Queue + claiming (OM / Sub-OM) ──────────────────────────────────────────

// GET /api/support/queue
export async function getQueue(_req: AuthRequest, res: Response): Promise<void> {
  const tickets = await prisma.supportTicket.findMany({
    where: { status: { in: ['WAITING', 'IN_PROGRESS'] } },
    include: TICKET_INCLUDE,
    orderBy: { createdAt: 'asc' },
  });

  res.json({
    tickets: tickets.map(serializeTicket),
    waitingCount: tickets.filter((t) => t.status === 'WAITING').length,
  });
}

// GET /api/support/queue/history — recently closed, for context
export async function getQueueHistory(_req: AuthRequest, res: Response): Promise<void> {
  const tickets = await prisma.supportTicket.findMany({
    where: { status: { in: ['CLOSED', 'CANCELLED'] } },
    include: TICKET_INCLUDE,
    orderBy: { closedAt: 'desc' },
    take: 50,
  });
  res.json(tickets.map(serializeTicket));
}

// POST /api/support/tickets/:id/accept — first agent to click wins
export async function acceptTicket(req: AuthRequest, res: Response): Promise<void> {
  // The whole claim is this one conditional write. Two agents clicking together
  // both run it, but only the first finds status=WAITING; the second gets
  // count 0 and is told who took it. A read-then-write would let both through.
  const { count } = await prisma.supportTicket.updateMany({
    where: { id: ticketId(req), status: 'WAITING' },
    data: { status: 'IN_PROGRESS', assignedToId: req.userId!, acceptedAt: new Date() },
  });

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId(req) },
    include: TICKET_INCLUDE,
  });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }

  if (count === 0) {
    res.status(409).json({
      message:
        ticket.assignedTo && ticket.assignedToId !== req.userId
          ? `Already claimed by ${ticket.assignedTo.name}.`
          : 'This ticket is no longer waiting.',
      ticket: serializeTicket(ticket),
    });
    return;
  }

  res.json(serializeTicket(ticket));
}

// ─── Messaging ───────────────────────────────────────────────────────────────

const messageSchema = z.object({ message: z.string().trim().min(1).max(4000) });

// POST /api/support/tickets/:id/messages
export async function sendMessage(req: AuthRequest, res: Response): Promise<void> {
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Message cannot be empty.' });
    return;
  }

  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId(req) } });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }

  const isOwner = ticket.userId === req.userId;
  const isAssignedAgent = ticket.assignedToId === req.userId;

  // Deliberately narrower than read access: any OM/Sub-OM can *watch* a ticket,
  // but only the agent who claimed it can speak in it. Two agents answering the
  // same user at once is the failure this prevents.
  if (!isOwner && !isAssignedAgent) {
    res.status(403).json({
      message: isOps(req)
        ? 'Another agent is handling this ticket.'
        : 'Not allowed to post in this ticket.',
    });
    return;
  }

  if (ticket.status !== 'IN_PROGRESS') {
    res.status(409).json({ message: 'This chat is not active.' });
    return;
  }

  const message = await prisma.supportMessage.create({
    data: {
      ticketId: ticket.id,
      senderId: req.userId!,
      senderRole: isOwner ? 'user' : 'support',
      message: parsed.data.message,
    },
    include: { sender: { select: USER_FIELDS } },
  });

  res.status(201).json(message);
}

// ─── Closing + rating ────────────────────────────────────────────────────────

// POST /api/support/tickets/:id/close — either party may end the chat
export async function closeTicket(req: AuthRequest, res: Response): Promise<void> {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId(req) } });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }

  const isOwner = ticket.userId === req.userId;
  const isAssignedAgent = ticket.assignedToId === req.userId;
  if (!isOwner && !isAssignedAgent) {
    res.status(403).json({ message: 'Not allowed to close this ticket.' });
    return;
  }
  if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') {
    res.status(409).json({ message: 'This ticket is already closed.' });
    return;
  }

  const updated = await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: { status: 'CLOSED', closedAt: new Date(), closedById: req.userId! },
    include: TICKET_INCLUDE,
  });

  res.json(serializeTicket(updated));
}

const ratingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  note: z.string().trim().max(1000).optional(),
});

// POST /api/support/tickets/:id/rating
export async function rateTicket(req: AuthRequest, res: Response): Promise<void> {
  const parsed = ratingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Pick a rating between 1 and 5 stars.' });
    return;
  }

  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId(req) } });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }
  // Only the person who raised it rates it.
  if (ticket.userId !== req.userId) {
    res.status(403).json({ message: 'Only the ticket owner can leave a rating.' });
    return;
  }
  if (ticket.status !== 'CLOSED') {
    res.status(409).json({ message: 'You can only rate a chat once it has ended.' });
    return;
  }
  if (!ticket.assignedToId) {
    res.status(409).json({ message: 'This ticket was never handled by an agent.' });
    return;
  }

  try {
    const rating = await prisma.supportRating.create({
      data: {
        ticketId: ticket.id,
        userId: req.userId!,
        supportAgentId: ticket.assignedToId,
        stars: parsed.data.stars,
        note: parsed.data.note || null,
      },
    });
    res.status(201).json(rating);
  } catch (err: any) {
    // P2002 = unique violation on ticketId. The double-submit case; the first
    // rating stands rather than being silently overwritten.
    if (err?.code === 'P2002') {
      res.status(409).json({ message: 'You have already rated this ticket.' });
      return;
    }
    throw err;
  }
}

// ─── Agent rating history ────────────────────────────────────────────────────

// GET /api/support/agents/me/ratings — the signed-in agent's own record
export async function myAgentRatings(req: AuthRequest, res: Response): Promise<void> {
  const agentId = req.userId!;

  const [agg, ratings, handled] = await Promise.all([
    prisma.supportRating.aggregate({
      where: { supportAgentId: agentId },
      _avg: { stars: true },
      _count: { _all: true },
    }),
    prisma.supportRating.findMany({
      where: { supportAgentId: agentId },
      include: {
        user: { select: USER_FIELDS },
        ticket: { select: { id: true, number: true, subject: true, category: true, closedAt: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.supportTicket.count({ where: { assignedToId: agentId, status: 'CLOSED' } }),
  ]);

  // Star histogram, so a 4.5 average built from 2★+5★ doesn't read the same as
  // one built from straight 4s and 5s.
  const breakdown = await prisma.supportRating.groupBy({
    by: ['stars'],
    where: { supportAgentId: agentId },
    _count: { _all: true },
  });

  res.json({
    totalRatings: agg._count._all,
    averageStars: agg._avg.stars ? Number(agg._avg.stars.toFixed(2)) : null,
    ticketsHandled: handled,
    breakdown: [1, 2, 3, 4, 5].map((s) => ({
      stars: s,
      count: breakdown.find((b) => b.stars === s)?._count._all ?? 0,
    })),
    ratings: ratings.map((r) => ({
      id: r.id,
      stars: r.stars,
      note: r.note,
      createdAt: r.createdAt,
      user: r.user,
      ticket: { ...r.ticket, ticketNumber: ticketNumber(r.ticket.number) },
    })),
  });
}
