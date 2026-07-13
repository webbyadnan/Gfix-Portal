import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';

// GET /api/conversations
export async function getMyConversations(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    // Auto-ensure department conversation exists
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true },
    });
    if (user?.departmentId) {
      const dept = await prisma.department.findUnique({
        where: { id: user.departmentId },
        include: { members: { select: { id: true } } },
      });
      if (dept) {
        const existing = await prisma.conversation.findFirst({
          where: { type: 'department', departmentId: user.departmentId! },
        });
        if (!existing) {
          const memberIds = dept.members.map(m => m.id);
          await prisma.conversation.create({
            data: {
              type: 'department',
              name: dept.name,
              departmentId: user.departmentId,
              participants: memberIds,
              unreadCount: Object.fromEntries(memberIds.map((id: string) => [id, 0])),
            },
          });
        } else if (!existing.participants.includes(userId)) {
          await prisma.conversation.update({
            where: { id: existing.id },
            data: { participants: { push: userId } },
          });
        }
      }
    }

    const conversations = await prisma.conversation.findMany({
      where: {
        participants: { has: userId },
        deletedBy: { has: userId },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const enriched = await Promise.all(conversations.map(async (conv) => {
      return enrichConversation(conv, userId);
    }));

    res.json(enriched);
  } catch (err) {
    console.error('[conversations/getMyConversations]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/conversations/unread/total
export async function getUnreadTotal(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversations = await prisma.conversation.findMany({
      where: { participants: { has: userId } },
      select: { unreadCount: true },
    });
    const total = conversations.reduce((sum: number, conv: any) => {
      const counts = conv.unreadCount as Record<string, number> | null;
      return sum + (counts?.[userId] ?? 0);
    }, 0);
    res.json({ total });
  } catch (err) {
    console.error('[conversations/getUnreadTotal]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/conversations  — body: { participantId }
export async function createOrGetConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { participantId } = req.body as { participantId: string };
    if (!participantId) { res.status(400).json({ message: 'participantId is required' }); return; }

    const existing = await prisma.conversation.findFirst({
      where: {
        type: 'dm',
        participants: { hasEvery: [userId, participantId] },
      },
    });
    if (existing) {
      const enriched = await enrichConversation(existing, userId);
      res.json(enriched);
      return;
    }

    const conversation = await prisma.conversation.create({
      data: {
        type: 'dm',
        participants: [userId, participantId],
        unreadCount: { [userId]: 0, [participantId]: 0 },
      },
    });
    const enriched = await enrichConversation(conversation, userId);
    res.json(enriched);
  } catch (err) {
    console.error('[conversations/createOrGet]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/conversations/department  — body: { departmentId }
export async function createOrGetDepartmentConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { departmentId } = req.body as { departmentId: string };
    if (!departmentId) { res.status(400).json({ message: 'departmentId is required' }); return; }

    const department = await prisma.department.findUnique({
      where: { id: departmentId },
      include: { members: { select: { id: true } } },
    });
    if (!department) { res.status(404).json({ message: 'Department not found' }); return; }

    const existing = await prisma.conversation.findFirst({
      where: {
        type: 'department',
        departmentId,
      },
    });

    if (existing) {
      const memberIds = department.members.map(m => m.id);
      const missing = memberIds.filter((id: string) => !existing.participants.includes(id));
      const extra = existing.participants.filter((id: string) => !memberIds.includes(id) && id !== userId);
      if (missing.length > 0 || extra.length > 0) {
        const updated = await prisma.conversation.update({
          where: { id: existing.id },
          data: {
            participants: memberIds,
          },
        });
        const enriched = await enrichConversation(updated, userId);
        res.json(enriched);
        return;
      }
      const enriched = await enrichConversation(existing, userId);
      res.json(enriched);
      return;
    }

    const memberIds = department.members.map(m => m.id);
    const conversation = await prisma.conversation.create({
      data: {
        type: 'department',
        name: department.name,
        departmentId,
        participants: memberIds,
        unreadCount: Object.fromEntries(memberIds.map((id: string) => [id, 0])),
      },
    });
    const enriched = await enrichConversation(conversation, userId);
    res.json(enriched);
  } catch (err) {
    console.error('[conversations/createOrGetDepartment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

async function enrichConversation(conv: any, userId: string) {
  const otherIds = conv.participants.filter((id: string) => id !== userId);
  const users = await prisma.user.findMany({
    where: { id: { in: otherIds } },
    select: { id: true, name: true, avatarUrl: true, role: true },
  });
  let department = null;
  if (conv.departmentId) {
    department = await prisma.department.findUnique({
      where: { id: conv.departmentId },
      select: { id: true, name: true, color: true },
    });
  }
  return { ...conv, otherUsers: users, department };
}
export async function getMessages(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const cursor = req.query.cursor as string | undefined;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);

    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const messages = await prisma.message.findMany({
      where: {
        conversationId: id,
        deleted: false,
        deletedFor: { has: userId },
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    const hasMore = messages.length > limit;
    const result = hasMore ? messages.slice(0, limit) : messages;

    const enriched = await Promise.all(result.map(async (msg) => {
      const sender = await prisma.user.findUnique({
        where: { id: msg.senderId },
        select: { id: true, name: true, avatarUrl: true },
      });
      return { ...msg, sender };
    }));

    res.json({
      messages: enriched.reverse(),
      nextCursor: hasMore ? result[result.length - 1].id : null,
    });
  } catch (err) {
    console.error('[conversations/getMessages]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/conversations/:id
export async function getConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }
    const otherIds = conv.participants.filter((pid: string) => pid !== userId);
    const users = await prisma.user.findMany({
      where: { id: { in: otherIds } },
      select: { id: true, name: true, avatarUrl: true, role: true },
    });
    res.json({ ...conv, otherUsers: users });
  } catch (err) {
    console.error('[conversations/getConversation]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/conversations/:id/messages
export async function sendMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;
    const { content, replyTo, attachments } = req.body as {
      content?: string;
      replyTo?: { id: string; senderId: string; content: string } | null;
      attachments?: { url: string; type: string; name: string }[];
    };

    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const message = await prisma.message.create({
      data: {
        conversationId,
        senderId: userId,
        content: content || null,
        replyTo: replyTo ?? undefined,
        attachments: attachments ?? undefined,
      },
    });

    const unreadCount = (conv.unreadCount as Record<string, number>) ?? {};
    for (const participantId of conv.participants) {
      if (participantId !== userId) {
        unreadCount[participantId] = (unreadCount[participantId] ?? 0) + 1;
      }
    }

    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessage: { content, senderId: userId, createdAt: message.createdAt },
        unreadCount,
        updatedAt: new Date(),
      },
    });

    const sender = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, avatarUrl: true },
    });

    res.status(201).json({ ...message, sender });
  } catch (err) {
    console.error('[conversations/sendMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/conversations/:id/read
export async function markRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;

    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const unreadCount = (conv.unreadCount as Record<string, number>) ?? {};
    unreadCount[userId] = 0;

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { unreadCount },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[conversations/markRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

