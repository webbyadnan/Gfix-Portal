import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { callGroq } from '../lib/groq';
import { createNotification } from '../lib/notifications';
import { buildUserContext } from '../lib/supportAiContext';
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
  isSupportAgent: true,
  // Powers the online/offline dot without a second presence round trip. The
  // heartbeat that maintains it already runs for every signed-in user.
  lastSeenAt: true,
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
function agentTitle(u: { isOM: boolean; isSubOM: boolean; isSupportAgent?: boolean }): string {
  if (u.isOM) return 'Operations Manager';
  if (u.isSubOM) return 'Sub Operations Manager';
  if (u.isSupportAgent) return 'Support Agent';
  return 'Support';
}

function serializeTicket(t: TicketWithRelations) {
  return {
    id: t.id,
    ticketNumber: ticketNumber(t.number),
    subject: t.subject,
    category: t.category,
    description: t.description,
    status: t.status,
    priority: t.priority,
    attachments: (t.attachments ?? []) as { url: string; type: string; name: string }[],
    escalatedAt: t.escalatedAt,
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

/**
 * Attachment list, as stored on a ticket or message.
 *
 * The URL is checked against our own ImageKit endpoint rather than accepted as
 * any string. These values are rendered back as <img src> and download links to
 * whoever opens the ticket, so an unchecked URL lets a user point a colleague's
 * browser at any host they like, which is both a tracking pixel and a phishing
 * link. The client always uploads through /api/upload first, so a URL from
 * anywhere else did not come from our flow.
 */
const attachmentSchema = z
  .array(
    z.object({
      url: z.string().url().max(600),
      type: z.string().max(120),
      name: z.string().max(255),
    }),
  )
  .max(4)
  .optional();

function assertOwnAttachments(list: { url: string }[] | undefined): boolean {
  if (!list || list.length === 0) return true;
  const endpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;
  // Without a configured endpoint we cannot prove provenance, so refuse rather
  // than wave everything through.
  if (!endpoint) return false;
  return list.every((a) => a.url.startsWith(endpoint));
}

/**
 * Anyone entitled to work the queue, which now includes a CEO-appointed
 * Support Agent. Gates queue visibility, observing a colleague's ticket, and
 * reading internal notes.
 *
 * Named "ops" for history. It is support entitlement, not Operations-section
 * access: a Support Agent passes this and still cannot reach leave, reports or
 * broadcasts, which sit behind requireOperations.
 */
function isOps(req: AuthRequest): boolean {
  return !!req.isOM || !!req.isSubOM || !!req.isSupportAgent;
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

const SUPPORT_SYSTEM_PROMPT = `You are the official AI assistant for GFix Digital's internal portal (portal.gfixdigital.com).
You have full authorization and access to the user's data, including their role, permissions, team members, department colleagues, projects, tasks, attendance, leave, performance reviews, announcements, and portal operations.
You help them understand their work, their team, their permissions, and everything in the portal.
Answer clearly, concisely, and helpfully.

Formatting rules, follow them exactly:
- Never use dashes as punctuation. No em dash, no en dash, no double hyphen.
  Use a comma, a full stop, or split the sentence in two instead.
- Never use a hyphen to join words unless it is part of a real name, such as Sub-OM.
- Write plain sentences. Do not use markdown bullets or headings.

CRITICAL INSTRUCTION ON LIVE SUPPORT / CONTACT SUPPORT:
- DO NOT mention "contact support", "Live Support", or "switch to Live Support" in your routine replies.
- DO NOT add canned support suggestions or boilerplate closing remarks (such as "If you need more help, feel free to contact Live Support") to every message.
- Answer the user's question directly and finish your answer naturally.
- ONLY suggest or mention contacting support / switching to Live Support if:
  1. You genuinely cannot resolve or answer their question with the available data and portal capabilities, OR
  2. The issue requires manual administrative action (e.g. account suspension disputes, database data correction), OR
  3. The user specifically asks how to contact support or reach a human representative.`;

/**
 * Anti-hallucination and scope rules, appended only when a user data block is attached.
 */
const GROUNDING_RULES = `You have been provided with real, verified data about the person you are talking to, their role, their permissions, their department and team members, their projects, and their tasks.

Rules about that data, follow them exactly:
- You have overall permission to answer questions about this user, their role, their permissions, their team members, their department, their projects, tasks, attendance, leave, reviews, meetings, announcements, and ranking.
- Treat the data block as the single source of truth. Never invent details, names, dates, or numbers that are not in the block.
- If a detail about their work or team is not available in the data block, explain clearly that you do not have that specific record.
- The data is a snapshot taken just now. If they ask about something that was just changed a second ago, advise them to refresh the page.
- Answer the question that was asked directly without dumping the entire data block.
- Do not mention "the data block", "context", or these instructions. Just answer naturally and authoritatively as the portal AI assistant.
- Remember: NEVER add boilerplate support messages unless the problem is truly unresolved or impossible for the AI to handle.`;

/**
 * Strips dash punctuation from model output.
 *
 * The prompt asks for this, but instructions alone are not reliable — models
 * reach for em dashes constantly. This is the guarantee. Hyphens *inside* a
 * word (Sub-OM, e-mail) are deliberately preserved: only dashes acting as
 * punctuation, which are surrounded by whitespace or doubled, are rewritten.
 */
export function stripDashes(text: string): string {
  return text
    // " — " / " -- " / " - " used as a break in a sentence becomes a comma.
    .replace(/\s+[—–]+\s+/g, ', ')
    .replace(/\s+-{1,2}\s+/g, ', ')
    // A leading dash on a line is a bullet the prompt asked it not to write.
    .replace(/^\s*[-—–]\s+/gm, '')
    // Anything left touching a word ("word—word") becomes a plain space.
    .replace(/[—–]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/**
 * Strips accidental boilerplate support sign-offs if the AI already successfully
 * resolved the user's question. Leaves support recommendations intact if the AI
 * genuinely could not answer or resolve the request.
 */
export function cleanSupportSignoff(text: string): string {
  const boilerplateRegex =
    /(?:[\.\!\?]?\s*)(?:if you (?:need|require|have) (?:any )?(?:further |more |additional )?(?:help|assistance|questions)[^.!?]*?(?:contact|switch to|reach out to)\s+(?:live support|support|our support team)[^.!?]*[\.\!\?]?|(?:you can (?:also )?(?:switch to|contact|reach out to)\s+(?:live support|support)[^.!?]*[\.\!\?]?)|(?:feel free to (?:switch to|contact|reach out to)\s+(?:live support|support)[^.!?]*[\.\!\?]?)|(?:please (?:switch to|contact|reach out to)\s+(?:live support|support)[^.!?]*[\.\!\?]?))$/i;

  const match = text.match(boilerplateRegex);
  if (match && match.index !== undefined && match.index > 30) {
    const mainBody = text.slice(0, match.index).trim();
    const isUnresolved =
      /(?:cannot|can't|unable to|do not have|don't have|could not|not found|apologies)\b/i.test(mainBody);
    if (!isUnresolved && mainBody.length > 20) {
      return mainBody.endsWith('.') || mainBody.endsWith('!') || mainBody.endsWith('?')
        ? mainBody
        : mainBody + '.';
    }
  }
  return text;
}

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

  // User and team portal data
  let userContext = '';
  try {
    userContext = await buildUserContext(req.userId!);
  } catch (err) {
    console.error('[support] AI context build failed, answering without it:', err);
  }

  const systemPrompt = userContext
    ? `${SUPPORT_SYSTEM_PROMPT}\n\n${GROUNDING_RULES}\n\n--- BEGIN USER DATA ---\n${userContext}\n--- END USER DATA ---`
    : SUPPORT_SYSTEM_PROMPT;

  try {
    const answer = await callGroq(
      [{ role: 'system', content: systemPrompt }, ...parsed.data.messages],
      { temperature: 0.4, maxTokens: 1000 },
    );
    res.json({ answer: cleanSupportSignoff(stripDashes(answer)) });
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
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  attachments: attachmentSchema,
});

// POST /api/support/tickets
export async function createTicket(req: AuthRequest, res: Response): Promise<void> {
  const parsed = createTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Please fill in a subject, category and description.' });
    return;
  }

  if (!assertOwnAttachments(parsed.data.attachments)) {
    res.status(400).json({ message: 'Attachments must be uploaded through the portal.' });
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
      priority: parsed.data.priority ?? 'NORMAL',
      attachments: parsed.data.attachments ?? undefined,
      aiChatContext: parsed.data.aiChatContext || null,
    },
    include: TICKET_INCLUDE,
  });

  res.status(201).json({ ...serializeTicket(ticket), queuePosition: await queuePosition(ticket) });

  // Alert the whole ops bench after responding — the user should not wait on
  // a fan-out of push sends to see their queue position.
  notifyOpsOfNewTicket(ticket).catch((err) =>
    console.error('[support] failed to notify ops of new ticket:', err),
  );
}

/** Pings every OM and Sub-OM that a ticket has entered the shared queue. */
async function notifyOpsOfNewTicket(ticket: TicketWithRelations): Promise<void> {
  const agents = await prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      OR: [{ isOM: true }, { isSubOM: true }, { isSupportAgent: true }],
      // Don't notify the raiser about their own ticket if they are also ops.
      NOT: { id: ticket.userId },
    },
    select: { id: true },
  });

  await Promise.allSettled(
    agents.map((a) =>
      createNotification({
        userId: a.id,
        type: 'SUPPORT_TICKET',
        title: 'New support request',
        body: `${ticketNumber(ticket.number)} from ${ticket.user.name}: ${ticket.subject}`,
        linkPath: '/support-dashboard',
        entityId: ticket.id,
      }),
    ),
  );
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

  // THE internal-note filter. This is the only endpoint that returns a
  // transcript, so this one `where` is what keeps agent-only notes away from
  // the person who raised the ticket. Ops staff, including observers, see
  // everything: the notes exist for them to coordinate.
  //
  // Expressed as "hide internal unless the caller is ops" rather than "show
  const messages = await prisma.supportMessage.findMany({
    where: { ticketId: ticket.id },
    include: MESSAGE_INCLUDE,
    orderBy: { createdAt: 'asc' },
  });

  // Agent-only notes live in their own table and are fetched only for ops.
  // Nothing filters them out of `messages` because they were never in there:
  // the separation is the guarantee. See the SupportNote model comment.
  const notes = isOps(req)
    ? await prisma.supportNote.findMany({
        where: { ticketId: ticket.id },
        include: { author: { select: USER_FIELDS } },
        orderBy: { createdAt: 'asc' },
      })
    : [];

  res.json({
    ...serializeTicket(ticket),
    queuePosition: await queuePosition(ticket),
    messages,
    notes,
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
    // Urgent first, then oldest first within a level. Age is still the
    // tiebreaker, so a steady trickle of high-priority tickets cannot starve a
    // normal one forever, and the SLA sweep catches anything that slips.
    //
    // The enum is declared LOW → URGENT, so Prisma sorts it in that order and
    // `desc` puts URGENT on top.
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
  });

  res.json({
    tickets: tickets.map(serializeTicket),
    waitingCount: tickets.filter((t) => t.status === 'WAITING').length,
  });
}

const prioritySchema = z.object({
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
});

// PATCH /api/support/tickets/:id/priority — agent corrects the urgency
//
// Users are not good judges of their own urgency, and the honest fix is to let
// whoever is triaging reset it rather than to distrust the field entirely.
export async function setPriority(req: AuthRequest, res: Response): Promise<void> {
  const parsed = prioritySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Invalid priority.' });
    return;
  }

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId(req) },
    select: { id: true, status: true },
  });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }
  if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') {
    res.status(409).json({ message: 'This ticket is closed.' });
    return;
  }

  const updated = await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: { priority: parsed.data.priority },
    include: TICKET_INCLUDE,
  });
  res.json(serializeTicket(updated));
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

  createNotification({
    userId: ticket.userId,
    type: 'SUPPORT_TICKET',
    title: 'An agent joined your chat',
    body: `${ticket.assignedTo?.name ?? 'Support'} picked up ${ticketNumber(ticket.number)}.`,
    entityId: ticket.id,
  }).catch((err) => console.error('[support] accept notification failed:', err));
}

// ─── Messaging ───────────────────────────────────────────────────────────────

const messageSchema = z.object({
  // Empty text is allowed when the message carries an attachment: sending a
  // screenshot with no caption is normal. The handler enforces "one or the
  // other" rather than the schema, so the error can say which is missing.
  message: z.string().trim().max(4000).default(''),
  replyToId: z.string().optional(),
  attachments: attachmentSchema,
});

const MESSAGE_INCLUDE = {
  sender: { select: USER_FIELDS },
  replyTo: {
    select: {
      id: true,
      message: true,
      senderId: true,
      sender: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.SupportMessageInclude;

// POST /api/support/tickets/:id/messages
export async function sendMessage(req: AuthRequest, res: Response): Promise<void> {
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Message cannot be empty.' });
    return;
  }

  const attachments = parsed.data.attachments ?? [];
  if (!parsed.data.message && attachments.length === 0) {
    res.status(400).json({ message: 'Write a message or attach a file.' });
    return;
  }
  if (!assertOwnAttachments(attachments)) {
    res.status(400).json({ message: 'Attachments must be uploaded through the portal.' });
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

  // A replyTo from another ticket would leak that ticket's text into this
  // transcript, so the quoted message must belong to this ticket.
  let replyToId: string | null = null;
  if (parsed.data.replyToId) {
    const quoted = await prisma.supportMessage.findFirst({
      where: { id: parsed.data.replyToId, ticketId: ticket.id },
      select: { id: true },
    });
    if (!quoted) {
      res.status(400).json({ message: 'The message you replied to is no longer available.' });
      return;
    }
    replyToId = quoted.id;
  }

  const [message] = await prisma.$transaction([
    prisma.supportMessage.create({
      data: {
        ticketId: ticket.id,
        senderId: req.userId!,
        senderRole: isOwner ? 'user' : 'support',
        message: isOwner ? parsed.data.message : stripDashes(parsed.data.message),
        attachments: attachments.length > 0 ? attachments : undefined,
        replyToId,
      },
      include: MESSAGE_INCLUDE,
    }),
    // Same transaction as the insert: if the timestamp lagged, the inactivity
    // sweep could close a chat that was in fact still being typed in.
    prisma.supportTicket.update({
      where: { id: ticket.id },
      data: { lastActivityAt: new Date() },
    }),
  ]);

  res.status(201).json(message);

  const recipientId = isOwner ? ticket.assignedToId : ticket.userId;

  // Skip the notification entirely when the recipient already has this chat
  // open. They are watching the message land in real time, so a toast, a
  // desktop popup and a push for the same message is pure noise. No
  // notification row is written either — there is nothing for them to catch up
  // on. `ticket` was read before the insert, so these timestamps are the
  // recipient's state as of the moment the message was sent.
  const recipientViewingAt = isOwner ? ticket.agentViewingAt : ticket.userViewingAt;
  const recipientIsWatching =
    !!recipientViewingAt && Date.now() - recipientViewingAt.getTime() < VIEWING_WINDOW_MS;

  if (recipientId && !recipientIsWatching) {
    createNotification({
      userId: recipientId,
      type: 'SUPPORT_MESSAGE',
      title: `New support message on ${ticketNumber(ticket.number)}`,
      // The stored text, not the raw input — otherwise the push preview keeps
      // the dashes that were stripped from the message itself.
      body: message.message.slice(0, 140),
      linkPath: isOwner ? '/support-dashboard' : undefined,
      entityId: ticket.id,
    }).catch((err) => console.error('[support] message notification failed:', err));
  }
}

const noteSchema = z.object({ body: z.string().trim().min(1).max(4000) });

// POST /api/support/tickets/:id/notes — agent-only note on a ticket
//
// Any ops user can leave one, not just the assignee: the point is to hand
// context to whoever picks the ticket up next, which is often somebody else.
//
// No notification is sent and no realtime event fires, both deliberately. A
// note is asynchronous coordination between agents, not a message anyone is
// waiting on, and staying silent keeps its existence off the user's radar.
export async function addNote(req: AuthRequest, res: Response): Promise<void> {
  const parsed = noteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'A note cannot be empty.' });
    return;
  }

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId(req) },
    select: { id: true },
  });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }

  const note = await prisma.supportNote.create({
    data: {
      ticketId: ticket.id,
      authorId: req.userId!,
      body: stripDashes(parsed.data.body),
    },
    include: { author: { select: USER_FIELDS } },
  });

  res.status(201).json(note);
}

// ─── Read receipts + reactions ───────────────────────────────────────────────

/**
 * How recent a viewing heartbeat has to be for us to treat someone as actively
 * watching. The client pings every 20s, so 45 tolerates one missed beat
 * without going stale enough to swallow a notification they needed.
 */
const VIEWING_WINDOW_MS = 45 * 1000;

// POST /api/support/tickets/:id/read
// Marks the other party's messages seen AND records that the caller is
// currently looking at this chat. The client also calls it on a timer with no
// unread messages, purely to keep the heartbeat alive.
export async function markRead(req: AuthRequest, res: Response): Promise<void> {
  const ticket = await loadVisibleTicket(req, res);
  if (!ticket) return;

  const isOwner = ticket.userId === req.userId;
  // Only the two participants set read state. An observing agent opening the
  // ticket must not tell the user their message was read, nor suppress the
  // handling agent's notifications by appearing to be "viewing".
  if (!isOwner && ticket.assignedToId !== req.userId) {
    res.json({ ok: true, updated: 0 });
    return;
  }

  await prisma.supportTicket.update({
    where: { id: ticket.id },
    data: isOwner ? { userViewingAt: new Date() } : { agentViewingAt: new Date() },
  });

  const { count } = await prisma.supportMessage.updateMany({
    where: {
      ticketId: ticket.id,
      readAt: null,
      // Everything from the *other* side. Never your own messages.
      senderRole: isOwner ? 'support' : 'user',
    },
    data: { readAt: new Date() },
  });

  res.json({ ok: true, updated: count });
}

const reactionSchema = z.object({
  // A short allow-list keeps this from becoming a place to store arbitrary text.
  emoji: z.enum(['👍', '❤️', '😂', '🎉', '😮', '🙏']),
});

// POST /api/support/messages/:id/react — toggles the caller's reaction
export async function reactToMessage(req: AuthRequest, res: Response): Promise<void> {
  const parsed = reactionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Unsupported reaction.' });
    return;
  }

  const message = await prisma.supportMessage.findUnique({
    where: { id: String(req.params.id) },
    include: { ticket: { select: { userId: true, assignedToId: true } } },
  });
  if (!message) {
    res.status(404).json({ message: 'Message not found' });
    return;
  }

  const isParticipant =
    message.ticket.userId === req.userId || message.ticket.assignedToId === req.userId;
  if (!isParticipant) {
    res.status(403).json({ message: 'Not allowed to react in this ticket.' });
    return;
  }

  const reactions = (message.reactions as Record<string, string[]> | null) ?? {};
  const current = reactions[parsed.data.emoji] ?? [];
  const has = current.includes(req.userId!);

  const nextUsers = has
    ? current.filter((id) => id !== req.userId)
    : [...current, req.userId!];

  const next = { ...reactions };
  // Drop the key entirely when the last person un-reacts, so the payload does
  // not accumulate empty arrays forever.
  if (nextUsers.length === 0) delete next[parsed.data.emoji];
  else next[parsed.data.emoji] = nextUsers;

  const updated = await prisma.supportMessage.update({
    where: { id: message.id },
    data: { reactions: next },
    include: MESSAGE_INCLUDE,
  });

  res.json(updated);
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
    data: {
      status: 'CLOSED',
      closedAt: new Date(),
      closedById: req.userId!,
      closeReason: isOwner ? 'user' : 'agent',
    },
    include: TICKET_INCLUDE,
  });

  res.json(serializeTicket(updated));
}

// POST /api/support/tickets/:id/release — hand a claimed ticket back to the queue
//
// Distinct from closing. Closing says "this is resolved" and asks the user to
// rate it; releasing says "I cannot take this, someone else should". Without
// it an agent who has to step away can only abandon the user or close on them,
// because only `assignedTo` may post in a ticket.
export async function releaseTicket(req: AuthRequest, res: Response): Promise<void> {
  // Guarded on the caller still being the assignee, so a sweep or another
  // agent acting at the same moment cannot be undone by a stale click.
  const { count } = await prisma.supportTicket.updateMany({
    where: { id: ticketId(req), status: 'IN_PROGRESS', assignedToId: req.userId! },
    data: { status: 'WAITING', assignedToId: null, acceptedAt: null },
  });

  if (count === 0) {
    res.status(409).json({ message: 'You are no longer handling this ticket.' });
    return;
  }

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId(req) },
    include: TICKET_INCLUDE,
  });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }

  // Told after the fact so a notification failure cannot roll back the release.
  notifyOpsOfNewTicket(ticket).catch((err) =>
    console.error('[support] release notification failed:', err),
  );
  createNotification({
    userId: ticket.userId,
    type: 'SUPPORT_TICKET',
    title: 'Reconnecting you with the team',
    body: `${ticketNumber(ticket.number)} is back in the queue. Another agent will pick it up shortly.`,
    entityId: ticket.id,
  }).catch((err) => console.error('[support] release notification failed:', err));

  res.json(serializeTicket(ticket));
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

// ─── Canned replies ──────────────────────────────────────────────────────────

/**
 * Quick replies for agents. Static rather than a table: these are wording
 * conventions, not data, and shipping them in code means they are reviewed
 * like any other copy. Deliberately free of dash punctuation to match the
 * house style enforced on AI output.
 */
const CANNED_REPLIES = [
  { id: 'greet',    label: 'Greeting',      text: "Hi, thanks for reaching out. I'm looking at your request now." },
  { id: 'looking',  label: 'Investigating', text: "I'm checking this with the team. Give me a couple of minutes." },
  { id: 'needinfo', label: 'Need info',     text: 'Could you share a screenshot or the exact steps you took? That will help me pin it down.' },
  { id: 'fixed',    label: 'Resolved',      text: 'This should be sorted now. Could you refresh the page and confirm it looks right on your side?' },
  { id: 'known',    label: 'Known issue',   text: 'Thanks for flagging. This is a known issue and the team is already working on a fix.' },
  { id: 'escalate', label: 'Escalating',    text: "I'm passing this to the wider team. You'll get an update in the portal once it moves." },
  { id: 'anything', label: 'Anything else', text: 'Is there anything else I can help you with before I close this chat?' },
  { id: 'closing',  label: 'Closing',       text: "Glad that helped. I'll close this chat now, and you can raise a new request any time." },
] as const;

// GET /api/support/canned-replies
export async function getCannedReplies(_req: AuthRequest, res: Response): Promise<void> {
  res.json(CANNED_REPLIES);
}

// ─── Agent rating history ────────────────────────────────────────────────────

// GET /api/support/agents/online — is anyone there?
//
// Available to every role, unlike the rest of the agent endpoints. Someone
// about to raise a live request needs to know whether a human is actually
// around; queueing them silently into an empty room at 9pm and leaving them
// watching a spinner is the worst version of this feature.
//
// Returns a count and first names only. Enough to set expectations, without
// publishing an availability roster of who is at their desk.
export async function getOnlineAgents(_req: AuthRequest, res: Response): Promise<void> {
  // Matches the client's isOnline() window. The presence heartbeat runs every
  // 30s, so two minutes tolerates a couple of missed beats.
  const since = new Date(Date.now() - 2 * 60 * 1000);

  const agents = await prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      OR: [{ isOM: true }, { isSubOM: true }, { isSupportAgent: true }],
      lastSeenAt: { gte: since },
    },
    select: { name: true },
  });

  res.json({
    online: agents.length,
    names: agents.map((a) => a.name.split(' ')[0]),
  });
}

// ─── Analytics ───────────────────────────────────────────────────────────────

/** Mean of a list, or null when there is nothing to average. Returning 0 for
 *  "no data" would draw a chart line at zero and read as genuinely instant. */
function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Local-time YYYY-MM-DD, so a day bucket matches the reader's calendar. */
function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// GET /api/support/analytics?days=30 — team-wide rollup
//
// Aggregated in JS rather than SQL. Prisma cannot date_trunc without raw SQL,
// and at this portal's volume (a ~20 person team) the row count over 90 days is
// trivial, so fetching and folding is both simpler and easier to keep correct
// than a hand-written query per metric. Revisit if support volume ever grows by
// an order of magnitude.
export async function getAnalytics(req: AuthRequest, res: Response): Promise<void> {
  const parsedDays = Number(req.query.days);
  // Clamped: an unbounded `days` is a free full-table scan for any caller.
  const days = Number.isFinite(parsedDays) ? Math.min(Math.max(Math.trunc(parsedDays), 7), 90) : 30;

  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  since.setHours(0, 0, 0, 0);

  const [tickets, ratings, openNow] = await Promise.all([
    prisma.supportTicket.findMany({
      where: { createdAt: { gte: since } },
      select: {
        id: true,
        category: true,
        status: true,
        createdAt: true,
        acceptedAt: true,
        closedAt: true,
        closeReason: true,
        aiChatContext: true,
        assignedToId: true,
        assignedTo: { select: { id: true, name: true, avatarUrl: true } },
        // Earliest agent reply, for time-to-first-response.
        messages: {
          where: { senderRole: 'support' },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    }),
    prisma.supportRating.findMany({
      where: { createdAt: { gte: since } },
      select: { stars: true, supportAgentId: true },
    }),
    // Deliberately NOT date-scoped: "currently open" is a snapshot of now, and
    // a ticket raised before the window is still open now.
    prisma.supportTicket.count({ where: { status: { in: ['WAITING', 'IN_PROGRESS'] } } }),
  ]);

  // ── Durations, in seconds ────────────────────────────────
  const waits: number[] = [];
  const firstResponses: number[] = [];
  const resolutions: number[] = [];

  // ── Buckets ──────────────────────────────────────────────
  const byDay = new Map<string, { raised: number; closed: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    // Pre-seeded so quiet days render as zero rather than vanishing, which
    // would compress the x-axis and imply activity that never happened.
    byDay.set(dayKey(d), { raised: 0, closed: 0 });
  }

  const byCategory = new Map<string, number>();
  const byCloseReason = new Map<string, number>();
  const agentStats = new Map<
    string,
    { id: string; name: string; avatarUrl: string | null; handled: number; resolutions: number[] }
  >();

  let aiEscalated = 0;
  let closedCount = 0;
  let cancelledCount = 0;

  for (const t of tickets) {
    byDay.get(dayKey(t.createdAt))!.raised += 1;
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + 1);
    if (t.aiChatContext) aiEscalated += 1;

    if (t.acceptedAt) waits.push((t.acceptedAt.getTime() - t.createdAt.getTime()) / 1000);

    const firstReply = t.messages[0];
    if (firstReply && t.acceptedAt) {
      firstResponses.push((firstReply.createdAt.getTime() - t.acceptedAt.getTime()) / 1000);
    }

    if (t.status === 'CANCELLED') cancelledCount += 1;

    if (t.status === 'CLOSED' && t.closedAt) {
      closedCount += 1;
      const bucket = byDay.get(dayKey(t.closedAt));
      // A ticket raised inside the window can close outside it; skip rather
      // than crash on a missing bucket.
      if (bucket) bucket.closed += 1;

      byCloseReason.set(t.closeReason ?? 'unknown', (byCloseReason.get(t.closeReason ?? 'unknown') ?? 0) + 1);

      if (t.acceptedAt) {
        const secs = (t.closedAt.getTime() - t.acceptedAt.getTime()) / 1000;
        resolutions.push(secs);
        if (t.assignedTo) {
          const a =
            agentStats.get(t.assignedTo.id) ??
            { ...t.assignedTo, handled: 0, resolutions: [] as number[] };
          a.handled += 1;
          a.resolutions.push(secs);
          agentStats.set(t.assignedTo.id, a);
        }
      }
    }
  }

  // ── Ratings, overall and per agent ───────────────────────
  const starsByAgent = new Map<string, number[]>();
  for (const r of ratings) {
    const list = starsByAgent.get(r.supportAgentId) ?? [];
    list.push(r.stars);
    starsByAgent.set(r.supportAgentId, list);
  }

  const avgStars = (list: number[] | undefined) =>
    list && list.length > 0 ? Number((list.reduce((a, b) => a + b, 0) / list.length).toFixed(2)) : null;

  res.json({
    days,
    since: since.toISOString(),
    totals: {
      raised: tickets.length,
      closed: closedCount,
      cancelled: cancelledCount,
      openNow,
      aiEscalated,
    },
    timings: {
      avgWaitSeconds: mean(waits),
      avgFirstResponseSeconds: mean(firstResponses),
      avgResolutionSeconds: mean(resolutions),
    },
    ratings: {
      count: ratings.length,
      average: avgStars(ratings.map((r) => r.stars)),
    },
    volume: [...byDay.entries()].map(([date, v]) => ({ date, ...v })),
    categories: [...byCategory.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    closeReasons: [...byCloseReason.entries()].map(([reason, count]) => ({ reason, count })),
    agents: [...agentStats.values()]
      .map((a) => ({
        id: a.id,
        name: a.name,
        avatarUrl: a.avatarUrl,
        handled: a.handled,
        avgResolutionSeconds: mean(a.resolutions),
        ratingCount: starsByAgent.get(a.id)?.length ?? 0,
        avgStars: avgStars(starsByAgent.get(a.id)),
      }))
      .sort((a, b) => b.handled - a.handled),
  });
}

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
