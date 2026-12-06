import { Response } from 'express';
import { Prisma } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { sendPushToUser } from '../lib/webpush';

// ─── Helpers ───────────────────────────────────────────────────────────────

async function enrichConversation(conv: any, userId: string) {
  const otherIds = conv.participants.filter((id: string) => id !== userId);
  const [users, department] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: otherIds } },
      select: { id: true, name: true, avatarUrl: true, role: true, lastSeenAt: true },
    }),
    conv.departmentId
      ? prisma.department.findUnique({
          where: { id: conv.departmentId },
          select: { id: true, name: true, color: true },
        })
      : Promise.resolve(null),
  ]);
  return { ...conv, otherUsers: users, department };
}

const GROUP_CREATOR_ROLES = new Set(['CEO', 'MD', 'LEADER']);
const GROUP_MEMBER_LIMIT = 100;

// Chat pages use base roles, while OM/Sub-OM are company-wide flags stacked on
// top of a base role. Support Agents are deliberately never group creators.
function canCreateGroup(req: AuthRequest): boolean {
  if (req.isSupportAgent || req.isCoLeader) return false;
  return (
    GROUP_CREATOR_ROLES.has(req.userRole ?? '') ||
    req.isOM === true ||
    req.isSubOM === true
  );
}

function isGroupAdmin(conv: any, userId: string): boolean {
  return conv?.type === 'group' && (
    conv.createdById === userId || (conv.admins ?? []).includes(userId)
  );
}

// Mirrors GET /api/chat/users so a group picker can never include someone the
// creator is not allowed to message.
async function getAllowedGroupMemberIds(req: AuthRequest): Promise<string[]> {
  const userId = req.userId!;
  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: { departmentId: true },
  });
  if (!me) return [];

  const where: Prisma.UserWhereInput = {
    isActive: true,
    id: { not: userId },
  };
  if (!req.isOM && !req.isSubOM && (req.userRole === 'TEAM' || req.userRole === 'LEADER')) {
    if (!me.departmentId) return [];
    where.departmentId = me.departmentId;
  }

  const users = await prisma.user.findMany({
    where,
    select: { id: true },
    orderBy: { name: 'asc' },
    take: GROUP_MEMBER_LIMIT,
  });
  return users.map((u) => u.id);
}

function normalizeUnreadCount(conv: any): Record<string, number> {
  return { ...((conv.unreadCount as Record<string, number> | null) ?? {}) };
}

// DM rows can outlive the access rule that created them (e.g. someone moves
// department). Department and group conversations are intentionally kept — only
// stale DMs are hidden, matching the directory shown by /api/chat/users.
function shouldShowConversation(conv: any, userId: string, allowedIds: Set<string>): boolean {
  if (conv.type !== 'dm') return true;
  return conv.participants.every((id: string) => id === userId || allowedIds.has(id));
}

// ─── GET /api/conversations ────────────────────────────────────────────────
export async function getMyConversations(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    // Auto-ensure department conversation exists
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true },
    });

    if (user?.departmentId) {
      // Check for the department conversation first. Only fetch the department
      // (with all its members) when we actually need to create it — this runs
      // on every conversations poll, so avoiding the members fetch on the
      // common path (conversation already exists) removes a query per request.
      const existing = await prisma.conversation.findFirst({
        where: { type: 'department', departmentId: user.departmentId },
        select: { id: true, participants: true },
      });
      if (!existing) {
        const dept = await prisma.department.findUnique({
          where: { id: user.departmentId },
          include: { members: { select: { id: true } } },
        });
        if (dept) {
          const memberIds = dept.members.map((m) => m.id);
          await prisma.conversation.create({
            data: {
              type: 'department',
              name: dept.name,
              departmentId: user.departmentId,
              participants: memberIds,
              unreadCount: Object.fromEntries(memberIds.map((id: string) => [id, 0])),
              deletedBy: [],
              mutedBy: [],
              clearedBy: [],
            },
          });
        }
      } else if (!existing.participants.includes(userId)) {
        await prisma.conversation.update({
          where: { id: existing.id },
          data: { participants: { push: userId } },
        });
      }
    }

    // Trigger self-healing cleanup in background so deleted messages and stale lastMessages are purged
    cleanupDeletedMessagesAndSync().catch(() => {});

    // BUG FIX: was `deletedBy: { has: userId }` — should be NOT has
    const [conversations, allowedIds] = await Promise.all([
      prisma.conversation.findMany({
        where: {
          participants: { has: userId },
          NOT: { deletedBy: { has: userId } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      getAllowedGroupMemberIds(req).then((ids) => new Set(ids)),
    ]);
    const visibleConversations = conversations.filter((conv) =>
      shouldShowConversation(conv, userId, allowedIds),
    );

    // The stored lastMessage is conversation-wide, so it still advertises
    // messages this user cleared or deleted for themselves. Resolve the newest
    // message the user can actually see and use that as their preview.
    //
    // Raw SQL is deliberate: legacy rows can have a NULL deletedFor array, and
    // Prisma's `NOT has` filter excludes NULLs instead of treating them as empty.
    const visibleConvIds = visibleConversations.map((conv) => conv.id);
    const latestVisibleMessages = visibleConvIds.length
      ? await prisma.$queryRaw<
          Array<{
            conversationId: string;
            content: string | null;
            senderId: string;
            createdAt: Date;
            attachments: Prisma.JsonValue | null;
          }>
        >`
          SELECT DISTINCT ON ("conversationId")
            "conversationId", "content", "senderId", "createdAt", "attachments"
          FROM "messages"
          WHERE "conversationId" IN (${Prisma.join(visibleConvIds)})
            AND "deleted" = false
            AND NOT (${userId} = ANY(COALESCE("deletedFor", '{}'::text[])))
          ORDER BY "conversationId", "createdAt" DESC
        `
      : [];
    const latestMessageByConv = new Map(
      latestVisibleMessages.map((message) => [
        message.conversationId,
        {
          content: message.content ?? (message.attachments ? '📎 Attachment' : ''),
          senderId: message.senderId,
          createdAt: message.createdAt.toISOString(),
        },
      ]),
    );

    // Batch-enrich to avoid an N+1: gather every "other user" and every
    // department across all conversations, then run just two queries total
    // instead of one-or-two queries per conversation.
    const otherIdSet = new Set<string>();
    const deptIdSet = new Set<string>();
    for (const conv of visibleConversations) {
      for (const id of conv.participants) if (id !== userId) otherIdSet.add(id);
      if (conv.departmentId) deptIdSet.add(conv.departmentId);
    }

    const [allUsers, allDepts] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: [...otherIdSet] } },
        select: { id: true, name: true, avatarUrl: true, role: true, lastSeenAt: true },
      }),
      prisma.department.findMany({
        where: { id: { in: [...deptIdSet] } },
        select: { id: true, name: true, color: true },
      }),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const deptMap = new Map(allDepts.map((d) => [d.id, d]));

    const enriched = visibleConversations.map((conv) => ({
      ...conv,
      // Per-user preview override: null after this user clears the thread.
      lastMessage: latestMessageByConv.get(conv.id) ?? null,
      otherUsers: conv.participants
        .filter((id) => id !== userId)
        .map((id) => userMap.get(id))
        .filter(Boolean),
      department: conv.departmentId ? deptMap.get(conv.departmentId) ?? null : null,
    }));

    res.json(enriched);
  } catch (err) {
    console.error('[conversations/getMyConversations]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── GET /api/conversations/unread/total ───────────────────────────────────
export async function getUnreadTotal(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const [conversations, allowedIds] = await Promise.all([
      prisma.conversation.findMany({
        // Exclude conversations the user has deleted/hidden — otherwise a lingering
        // unread count on a hidden conversation shows a badge the user can never
        // clear (they can't open it to mark it read).
        where: { participants: { has: userId }, NOT: { deletedBy: { has: userId } } },
        select: { id: true, type: true, participants: true, unreadCount: true },
      }),
      getAllowedGroupMemberIds(req).then((ids) => new Set(ids)),
    ]);
    const visibleConversations = conversations.filter((conv) =>
      shouldShowConversation(conv, userId, allowedIds),
    );
    const total = visibleConversations.reduce((sum: number, conv: any) => {
      const counts = conv.unreadCount as Record<string, number> | null;
      return sum + (counts?.[userId] ?? 0);
    }, 0);
    res.json({ total });
  } catch (err) {
    console.error('[conversations/getUnreadTotal]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations  ─────────────────────────────────────────────
export async function createOrGetConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { participantId } = req.body as { participantId: string };
    if (!participantId) {
      res.status(400).json({ message: 'participantId is required' });
      return;
    }

    const existing = await prisma.conversation.findFirst({
      where: { type: 'dm', participants: { hasEvery: [userId, participantId] } },
    });
    if (existing) {
      // Deliberately re-opening a conversation un-hides it.
      //
      // `deleteForMe` only adds the user to `deletedBy`; the row survives so the
      // other participant keeps their history. But the conversation list filters
      // on `NOT deletedBy has userId`, so without this the client would receive
      // a valid conversation here, navigate to it, and then have it vanish from
      // the list on the next refetch — leaving activeConv undefined and the
      // header rendering "Unknown" and "offline" instead of the contact.
      if (existing.deletedBy?.includes(userId)) {
        const restored = await prisma.conversation.update({
          where: { id: existing.id },
          data: { deletedBy: { set: existing.deletedBy.filter((id) => id !== userId) } },
        });
        res.json(await enrichConversation(restored, userId));
        return;
      }
      res.json(await enrichConversation(existing, userId));
      return;
    }

    const conversation = await prisma.conversation.create({
      data: {
        type: 'dm',
        participants: [userId, participantId],
        unreadCount: { [userId]: 0, [participantId]: 0 },
        // Scalar-list columns must be concrete arrays, not NULL: Postgres
        // treats NOT (NULL @> id) as unknown, which silently hides the row.
        deletedBy: [],
        mutedBy: [],
        clearedBy: [],
      },
    });
    res.json(await enrichConversation(conversation, userId));
  } catch (err) {
    console.error('[conversations/createOrGet]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/department ───────────────────────────────────
export async function createOrGetDepartmentConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { departmentId } = req.body as { departmentId: string };
    if (!departmentId) {
      res.status(400).json({ message: 'departmentId is required' });
      return;
    }

    const department = await prisma.department.findUnique({
      where: { id: departmentId },
      include: { members: { select: { id: true } } },
    });
    if (!department) {
      res.status(404).json({ message: 'Department not found' });
      return;
    }

    const memberIds = department.members.map((m) => m.id);
    const existing = await prisma.conversation.findFirst({
      where: { type: 'department', departmentId },
    });

    if (existing) {
      const missing = memberIds.filter((id: string) => !existing.participants.includes(id));
      if (missing.length > 0) {
        const updated = await prisma.conversation.update({
          where: { id: existing.id },
          data: { participants: memberIds },
        });
        res.json(await enrichConversation(updated, userId));
        return;
      }
      res.json(await enrichConversation(existing, userId));
      return;
    }

    const conversation = await prisma.conversation.create({
      data: {
        type: 'department',
        name: department.name,
        departmentId,
        participants: memberIds,
        unreadCount: Object.fromEntries(memberIds.map((id: string) => [id, 0])),
        deletedBy: [],
        mutedBy: [],
        clearedBy: [],
      },
    });
    res.json(await enrichConversation(conversation, userId));
  } catch (err) {
    console.error('[conversations/createOrGetDepartment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/groups ───────────────────────────────────────
export async function createGroupConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!canCreateGroup(req)) {
      res.status(403).json({ message: 'Your role cannot create groups.' });
      return;
    }

    const userId = req.userId!;
    const { name, participantIds } = req.body as {
      name?: string;
      participantIds?: string[];
    };
    const groupName = String(name ?? '').trim().slice(0, 80);
    if (!groupName) {
      res.status(400).json({ message: 'Group name is required.' });
      return;
    }

    const addIds = Array.from(new Set(
      (Array.isArray(participantIds) ? participantIds : [])
        .filter((id): id is string => typeof id === 'string' && !!id.trim() && id !== userId),
    ));
    if (addIds.length === 0) {
      res.status(400).json({ message: 'Choose at least one member.' });
      return;
    }
    if ([userId, ...addIds].length > GROUP_MEMBER_LIMIT) {
      res.status(400).json({ message: `A group can have at most ${GROUP_MEMBER_LIMIT} members.` });
      return;
    }

    const allowedIds = await getAllowedGroupMemberIds(req);
    if (addIds.some((id) => !allowedIds.includes(id))) {
      res.status(400).json({ message: 'One or more selected users cannot be added to this group.' });
      return;
    }

    const participants = [userId, ...addIds];
    const conversation = await prisma.conversation.create({
      data: {
        type: 'group',
        name: groupName,
        participants,
        createdById: userId,
        admins: [userId],
        unreadCount: Object.fromEntries(participants.map((id) => [id, 0])) as any,
        deletedBy: [],
        mutedBy: [],
        clearedBy: [],
      },
    });

    res.status(201).json(await enrichConversation(conversation, userId));
  } catch (err) {
    console.error('[conversations/createGroup]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── PATCH /api/conversations/:id ─────────────────────────────────────────
export async function updateGroupConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || conv.type !== 'group' || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Group not found' });
      return;
    }
    if (!isGroupAdmin(conv, userId)) {
      res.status(403).json({ message: 'Only group admins can rename this group.' });
      return;
    }

    const groupName = String((req.body as { name?: string }).name ?? '').trim().slice(0, 80);
    if (!groupName) {
      res.status(400).json({ message: 'Group name is required.' });
      return;
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: { name: groupName },
    });
    res.json(await enrichConversation(updated, userId));
  } catch (err) {
    console.error('[conversations/updateGroup]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/members ──────────────────────────────────
export async function addGroupMembers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || conv.type !== 'group' || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Group not found' });
      return;
    }
    if (!isGroupAdmin(conv, userId)) {
      res.status(403).json({ message: 'Only group admins can add members.' });
      return;
    }

    const { userIds } = req.body as { userIds?: string[] };
    const addIds = Array.from(new Set(
      (Array.isArray(userIds) ? userIds : [])
        .filter((uid): uid is string => typeof uid === 'string' && !!uid.trim() && uid !== userId)
        .filter((uid) => !conv.participants.includes(uid)),
    ));
    if (addIds.length === 0) {
      res.status(400).json({ message: 'Choose at least one new member.' });
      return;
    }
    if (conv.participants.length + addIds.length > GROUP_MEMBER_LIMIT) {
      res.status(400).json({ message: `A group can have at most ${GROUP_MEMBER_LIMIT} members.` });
      return;
    }

    const allowedIds = await getAllowedGroupMemberIds(req);
    if (addIds.some((uid) => !allowedIds.includes(uid))) {
      res.status(400).json({ message: 'One or more selected users cannot be added to this group.' });
      return;
    }

    const unreadCount = normalizeUnreadCount(conv);
    addIds.forEach((uid) => { unreadCount[uid] = 0; });
    const updated = await prisma.conversation.update({
      where: { id },
      data: {
        participants: { set: [...conv.participants, ...addIds] },
        unreadCount: unreadCount as any,
      },
    });
    res.json(await enrichConversation(updated, userId));
  } catch (err) {
    console.error('[conversations/addGroupMembers]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── DELETE /api/conversations/:id/members/:userId ────────────────────────
export async function removeGroupMember(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const targetUserId = req.params.userId as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || conv.type !== 'group' || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Group not found' });
      return;
    }
    if (!isGroupAdmin(conv, userId)) {
      res.status(403).json({ message: 'Only group admins can remove members.' });
      return;
    }
    if (targetUserId === conv.createdById) {
      res.status(400).json({ message: 'The group creator cannot be removed.' });
      return;
    }
    if (targetUserId === userId) {
      res.status(400).json({ message: 'Use leave group to remove yourself.' });
      return;
    }
    if (!conv.participants.includes(targetUserId)) {
      res.status(404).json({ message: 'Member not found in this group.' });
      return;
    }

    const unreadCount = normalizeUnreadCount(conv);
    delete unreadCount[targetUserId];
    const updated = await prisma.conversation.update({
      where: { id },
      data: {
        participants: { set: conv.participants.filter((pid) => pid !== targetUserId) },
        admins: { set: (conv.admins ?? []).filter((pid) => pid !== targetUserId) },
        unreadCount: unreadCount as any,
      },
    });
    res.json(await enrichConversation(updated, userId));
  } catch (err) {
    console.error('[conversations/removeGroupMember]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/leave ────────────────────────────────────
export async function leaveGroupConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || conv.type !== 'group' || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Group not found' });
      return;
    }
    if (conv.createdById === userId) {
      res.status(400).json({ message: 'The group creator cannot leave the group.' });
      return;
    }

    const unreadCount = normalizeUnreadCount(conv);
    delete unreadCount[userId];
    await prisma.conversation.update({
      where: { id },
      data: {
        participants: { set: conv.participants.filter((pid) => pid !== userId) },
        admins: { set: (conv.admins ?? []).filter((pid) => pid !== userId) },
        unreadCount: unreadCount as any,
      },
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('[conversations/leaveGroup]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/admins ───────────────────────────────────
export async function promoteGroupAdmin(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const targetUserId = String((req.body as { userId?: string }).userId ?? '');
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || conv.type !== 'group' || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Group not found' });
      return;
    }
    if (conv.createdById !== userId) {
      res.status(403).json({ message: 'Only the group creator can manage admins.' });
      return;
    }
    if (!targetUserId || targetUserId === conv.createdById || !conv.participants.includes(targetUserId)) {
      res.status(400).json({ message: 'Choose a group member to promote.' });
      return;
    }

    const admins = conv.admins ?? [];
    const updated = admins.includes(targetUserId)
      ? conv
      : await prisma.conversation.update({
          where: { id },
          data: { admins: { set: [...admins, targetUserId] } },
        });
    res.json(await enrichConversation(updated, userId));
  } catch (err) {
    console.error('[conversations/promoteGroupAdmin]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── DELETE /api/conversations/:id/admins/:userId ─────────────────────────
export async function demoteGroupAdmin(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const targetUserId = req.params.userId as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || conv.type !== 'group' || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Group not found' });
      return;
    }
    if (conv.createdById !== userId) {
      res.status(403).json({ message: 'Only the group creator can manage admins.' });
      return;
    }
    if (targetUserId === conv.createdById) {
      res.status(400).json({ message: 'The group creator cannot be demoted.' });
      return;
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: { admins: { set: (conv.admins ?? []).filter((pid) => pid !== targetUserId) } },
    });
    res.json(await enrichConversation(updated, userId));
  } catch (err) {
    console.error('[conversations/demoteGroupAdmin]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── DELETE /api/conversations/:id ────────────────────────────────────────
export async function deleteGroupConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || conv.type !== 'group' || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Group not found' });
      return;
    }
    if (conv.createdById !== userId) {
      res.status(403).json({ message: 'Only the group creator can delete this group.' });
      return;
    }

    await prisma.$transaction([
      prisma.message.deleteMany({ where: { conversationId: id } }),
      prisma.notification.deleteMany({
        where: {
          entityId: id,
          type: { in: ['CHAT_MESSAGE', 'CHAT_MENTION'] },
        },
      }),
      prisma.conversation.delete({ where: { id } }),
    ]);

    res.json({ ok: true });
  } catch (err) {
    console.error('[conversations/deleteGroup]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── GET /api/conversations/:id ───────────────────────────────────────────
export async function getConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }
    res.json(await enrichConversation(conv, userId));
  } catch (err) {
    console.error('[conversations/getConversation]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── GET /api/conversations/:id/messages ──────────────────────────────────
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
      },
      orderBy: { createdAt: 'desc' },
      take: limit * 2, // fetch slightly more to account for any JS-filtered out messages
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    // In-memory filter for deletedFor to avoid Prisma PostgreSQL array queries returning empty list
    const filtered = messages.filter((m) => !m.deletedFor.includes(userId));
    const hasMore = filtered.length > limit;
    const result = hasMore ? filtered.slice(0, limit) : filtered;

    // Batch-fetch senders to avoid N+1
    const senderIds = [...new Set(result.map((m) => m.senderId))];
    const senders = await prisma.user.findMany({
      where: { id: { in: senderIds } },
      select: { id: true, name: true, avatarUrl: true },
    });
    const senderMap = Object.fromEntries(senders.map((s) => [s.id, s]));

    const enriched = result.map((msg) => ({ ...msg, sender: senderMap[msg.senderId] ?? null }));

    res.json({
      messages: enriched.reverse(), // oldest first
      nextCursor: hasMore ? result[result.length - 1].id : null,
    });
  } catch (err) {
    console.error('[conversations/getMessages]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/messages ─────────────────────────────────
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

    // ── Extract @mentions from the content ────────────────────────────────────
    // Match every "@" followed by a run of allowed name characters — but we
    // greedily capture up to 2 words, then try BOTH interpretations (whole
    // capture and just the first word) when resolving against participants.
    // This handles "hey @Samreen testing" — the greedy grab is "Samreen
    // testing", but "Samreen" alone matches the participant. Only mentions
    // that resolve to an actual conversation participant count.
    const mentionedUserIds: string[] = [];
    if (content) {
      const raw = Array.from(
        content.matchAll(/@([A-Za-z][A-Za-z'.-]*(?:\s+[A-Za-z][A-Za-z'.-]*)?)/g)
      ).map((m) => m[1].trim().toLowerCase());
      // Also queue up the first-word-only variant of every 2-word match.
      const candidates = new Set<string>();
      for (const r of raw) {
        candidates.add(r);
        const firstWord = r.split(/\s+/)[0];
        if (firstWord && firstWord !== r) candidates.add(firstWord);
      }
      if (candidates.size > 0) {
        const participants = await prisma.user.findMany({
          where: { id: { in: conv.participants.filter((p) => p !== userId) } },
          select: { id: true, name: true },
        });
        for (const p of participants) {
          const lname = p.name.toLowerCase();
          const first = lname.split(/\s+/)[0];
          if (candidates.has(lname) || candidates.has(first)) {
            mentionedUserIds.push(p.id);
          }
        }
      }
    }

    const message = await prisma.message.create({
      data: {
        conversationId,
        senderId: userId,
        content: content || null,
        replyTo: replyTo ?? undefined,
        attachments: attachments ?? undefined,
        mentions: mentionedUserIds,
      },
    });

    // Update unread counts for all OTHER participants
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
        // A new message un-hides the conversation for everyone.
        //
        // `deleteForMe` only adds the user to `deletedBy`, and the inbox filters
        // on `NOT deletedBy has userId`. createOrGetConversation clears the entry
        // for whoever re-opens the chat, but nothing cleared it for the OTHER
        // side — so messaging someone who had deleted the thread delivered into
        // a conversation their inbox refused to show. The message was stored and
        // counted as unread, but never surfaced.
        deletedBy: { set: [] },
      },
    });

    const sender = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, avatarUrl: true },
    });

    // Return to the client immediately. Notification writes for recipients run
    // in the background — the sender doesn't need them to complete to see their
    // own message land, and recipients get realtime + polling anyway.
    res.status(201).json({ ...message, sender });

    const recipients = conv.participants.filter((p) => p !== userId);
    if (recipients.length > 0) {
      // Fire-and-forget: don't hold the request open.
      (async () => {
        try {
          const recipientUsers = await prisma.user.findMany({
            where: { id: { in: recipients } },
            select: { id: true, role: true },
          });

          // Check read receipts / viewing heartbeats. If a recipient was actively
          // reading/viewing this conversation within the last 45 seconds, they are
          // watching the message arrive in real time. Suppress notification rows
          // and web push for them to eliminate noise and spurious badges.
          const readReceipts = (conv.readReceipts as Record<string, string>) ?? {};
          const now = Date.now();
          const VIEWING_WINDOW_MS = 45_000;

          const nonWatchingRecipients = recipientUsers.filter((u) => {
            const lastReadIso = readReceipts[u.id];
            if (!lastReadIso) return true;
            const lastReadTime = new Date(lastReadIso).getTime();
            const isWatching = !Number.isNaN(lastReadTime) && (now - lastReadTime < VIEWING_WINDOW_MS);
            return !isWatching;
          });

          if (nonWatchingRecipients.length > 0) {
            const chatBase = (role: string) =>
              role === 'CEO' || role === 'MD' ? '/ceo' : role === 'LEADER' ? '/leader' : '/team';
            const mentionSet = new Set(mentionedUserIds);
            const notifRows = nonWatchingRecipients.map((u) => {
              const isMention = mentionSet.has(u.id);
              return {
                userId: u.id,
                type: (isMention ? 'CHAT_MENTION' : 'CHAT_MESSAGE') as any,
                title: isMention
                  ? `${sender?.name ?? 'Someone'} mentioned you`
                  : (sender?.name ?? 'New Message'),
                body: content ? content.slice(0, 80) : '📎 Attachment',
                linkPath: `${chatBase(u.role)}/chat/${conversationId}`,
                entityId: conversationId,
              };
            });

            await prisma.notification.createMany({ data: notifRows, skipDuplicates: true });

            // Web push so inactive recipients get chat messages even with the app closed.
            for (const n of notifRows) {
              sendPushToUser(n.userId, {
                title: n.title,
                body: n.body,
                url: n.linkPath,
                tag: `chat-${conversationId}`,
              }).catch(() => {});
            }
          }
        } catch (err) {
          console.error('[conversations/sendMessage] background notify failed:', err);
        }
      })();
    }
  } catch (err) {
    console.error('[conversations/sendMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── PATCH /api/conversations/:id/messages/:messageId ─────────────────────
export async function editMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;
    const messageId = req.params.messageId as string;
    const { content } = req.body as { content?: string };

    const trimmed = (content ?? '').trim();
    if (!trimmed) {
      res.status(400).json({ message: 'Message content cannot be empty' });
      return;
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.conversationId !== conversationId || message.deleted) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }
    // Only the original author can edit their own message
    if (message.senderId !== userId) {
      res.status(403).json({ message: 'You can only edit your own messages' });
      return;
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { content: trimmed, editedAt: new Date() },
    });

    // If this was the conversation's last message, keep the preview in sync
    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    const last = conv?.lastMessage as { createdAt?: string } | null;
    if (conv && last && new Date(last.createdAt ?? 0).getTime() === updated.createdAt.getTime()) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessage: { content: trimmed, senderId: userId, createdAt: updated.createdAt } },
      });
    }

    const sender = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, avatarUrl: true },
    });

    res.json({ ...updated, sender });
  } catch (err) {
    console.error('[conversations/editMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/messages/:messageId/react ────────────────
// Toggle the caller's reaction (emoji) on a message. reactions is stored as
// { [emoji]: userId[] }. Returns the updated reactions map.
export async function reactToMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;
    const messageId = req.params.messageId as string;
    const { emoji } = req.body as { emoji?: string };

    if (!emoji) {
      res.status(400).json({ message: 'emoji is required' });
      return;
    }

    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { participants: true },
    });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.conversationId !== conversationId) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    const reactions = (message.reactions as Record<string, string[]>) ?? {};
    const users = new Set(reactions[emoji] ?? []);
    if (users.has(userId)) users.delete(userId);
    else users.add(userId);
    if (users.size === 0) delete reactions[emoji];
    else reactions[emoji] = [...users];

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { reactions },
    });

    res.json({ id: updated.id, reactions: updated.reactions });
  } catch (err) {
    console.error('[conversations/reactToMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── DELETE /api/conversations/:id/messages/:messageId (delete for everyone) ─
// Permanently deletes from database, cleans up notifications, and updates conversation lastMessage.
export async function deleteMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const role = req.userRole;
    const conversationId = req.params.id as string;
    const messageId = req.params.messageId as string;

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.conversationId !== conversationId) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }
    if (message.senderId !== userId && role !== 'CEO' && role !== 'MD') {
      res.status(403).json({ message: 'You can only delete your own messages.' });
      return;
    }

    // 1. Delete notifications related to this message/conversation
    try {
      if (message.content) {
        const snippet = message.content.slice(0, 40);
        await prisma.notification.deleteMany({
          where: {
            entityId: conversationId,
            type: { in: ['CHAT_MESSAGE', 'CHAT_MENTION'] },
            body: { contains: snippet },
          },
        });
      } else {
        await prisma.notification.deleteMany({
          where: {
            entityId: conversationId,
            type: { in: ['CHAT_MESSAGE', 'CHAT_MENTION'] },
            body: '📎 Attachment',
            createdAt: {
              gte: new Date(message.createdAt.getTime() - 20000),
              lte: new Date(message.createdAt.getTime() + 20000),
            },
          },
        });
      }
    } catch (notifErr) {
      console.error('[conversations/deleteMessage] notification cleanup failed:', notifErr);
    }

    // 2. Permanently delete the message from the database
    await prisma.message.delete({
      where: { id: messageId },
    });

    // 3. Recalculate and update conversation.lastMessage
    const latestRemaining = await prisma.message.findFirst({
      where: { conversationId, deleted: false },
      orderBy: { createdAt: 'desc' },
    });

    const newLastMessage = latestRemaining
      ? {
          content: latestRemaining.content ?? (latestRemaining.attachments ? '📎 Attachment' : ''),
          senderId: latestRemaining.senderId,
          createdAt: latestRemaining.createdAt.toISOString(),
        }
      : null;

    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessage: newLastMessage ?? Prisma.JsonNull,
        updatedAt: latestRemaining ? latestRemaining.createdAt : new Date(),
      },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[conversations/deleteMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/messages/:messageId/delete-for-me ──────────
// Hides a single message for the current user only.
export async function deleteMessageForMe(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;
    const messageId = req.params.messageId as string;

    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { participants: true },
    });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.conversationId !== conversationId) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }
    if (!message.deletedFor.includes(userId)) {
      await prisma.message.update({
        where: { id: messageId },
        data: { deletedFor: { push: userId } },
      });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('[conversations/deleteMessageForMe]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── PATCH /api/conversations/:id/read ────────────────────────────────────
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

    // Record this user's read time so the sender can see a "seen" receipt.
    const readReceipts = (conv.readReceipts as Record<string, string>) ?? {};
    readReceipts[userId] = new Date().toISOString();

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { unreadCount, readReceipts },
    });

    // Opening a conversation also clears its chat notifications. sendMessage
    // notifies every recipient unconditionally, so without this the bell kept a
    // badge for a conversation the user was actively reading — and it never
    // cleared, because nothing else ties a chat notification to being read.
    await prisma.notification.updateMany({
      where: {
        userId,
        entityId: conversationId,
        type: { in: ['CHAT_MESSAGE', 'CHAT_MENTION'] },
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[conversations/markRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/clear-for-me ────────────────────────────
export async function clearForMe(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;

    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    // Hide all messages in this conversation for the current user only. Raw SQL
    // handles legacy NULL deletedFor arrays (Prisma `NOT has` would skip them)
    // and skips rows already hidden from this user on repeated clears.
    await prisma.$executeRaw`
      UPDATE "messages"
      SET "deletedFor" = array_append(COALESCE("deletedFor", '{}'::text[]), ${userId})
      WHERE "conversationId" = ${conversationId}
        AND "deleted" = false
        AND NOT (${userId} = ANY(COALESCE("deletedFor", '{}'::text[])))
    `;

    // Reset this user's unread count
    const unreadCount = (conv.unreadCount as Record<string, number>) ?? {};
    unreadCount[userId] = 0;

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { unreadCount },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[conversations/clearForMe]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/delete-for-me ───────────────────────────
export async function deleteForMe(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;

    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    // Add user to deletedBy so conversation disappears from their sidebar
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { deletedBy: { push: userId } },
    });

    // Hide all messages for this user
    await prisma.message.updateMany({
      where: { conversationId, deleted: false },
      data: { deletedFor: { push: userId } },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[conversations/deleteForMe]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── DELETE /api/conversations/:id/clear (CEO only) ───────────────────────
export async function clearConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const role = req.userRole;
    const conversationId = req.params.id as string;

    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    if (role !== 'CEO' && role !== 'MD') {
      res.status(403).json({ message: 'Only CEO/MD can clear conversations' });
      return;
    }

    // Hard delete all messages in this conversation
    await prisma.message.deleteMany({ where: { conversationId } });

    // Reset lastMessage and unreadCounts
    const emptyUnread = Object.fromEntries(conv.participants.map((id) => [id, 0]));
    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessage: { set: null },
        unreadCount: emptyUnread,
        updatedAt: new Date(),
      },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[conversations/clearConversation]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── GET /api/conversations/:id/messages/search?q=... ─────────────────────
export async function searchMessages(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const q = (req.query.q as string || '').trim();

    if (!q || q.length < 2) {
      res.status(400).json({ message: 'Search query must be at least 2 characters' });
      return;
    }

    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const messages = await prisma.message.findMany({
      where: {
        conversationId: id,
        deleted: false,
        content: { contains: q, mode: 'insensitive' },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // Filter out messages hidden for this user
    const filtered = messages.filter((m) => !m.deletedFor.includes(userId));

    // Batch-fetch senders
    const senderIds = [...new Set(filtered.map((m) => m.senderId))];
    const senders = await prisma.user.findMany({
      where: { id: { in: senderIds } },
      select: { id: true, name: true, avatarUrl: true },
    });
    const senderMap = Object.fromEntries(senders.map((s) => [s.id, s]));

    const enriched = filtered.map((msg) => ({ ...msg, sender: senderMap[msg.senderId] ?? null }));

    res.json({ messages: enriched });
  } catch (err) {
    console.error('[conversations/searchMessages]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── POST /api/conversations/:id/messages/:messageId/pin ──────────────────
export async function togglePinMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const conversationId = req.params.id as string;
    const messageId = req.params.messageId as string;

    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { participants: true },
    });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.conversationId !== conversationId || message.deleted) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    const nowPinned = !message.pinned;
    const updated = await prisma.message.update({
      where: { id: messageId },
      data: {
        pinned: nowPinned,
        pinnedAt: nowPinned ? new Date() : null,
        pinnedBy: nowPinned ? userId : null,
      },
    });

    const sender = await prisma.user.findUnique({
      where: { id: message.senderId },
      select: { id: true, name: true, avatarUrl: true },
    });

    res.json({ ...updated, sender });
  } catch (err) {
    console.error('[conversations/togglePinMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── GET /api/conversations/:id/pinned ────────────────────────────────────
export async function getPinnedMessages(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;

    const conv = await prisma.conversation.findUnique({ where: { id } });
    if (!conv || !conv.participants.includes(userId)) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }

    const messages = await prisma.message.findMany({
      where: {
        conversationId: id,
        pinned: true,
        deleted: false,
      },
      orderBy: { pinnedAt: 'desc' },
    });

    // Batch-fetch senders
    const senderIds = [...new Set(messages.map((m) => m.senderId))];
    const senders = await prisma.user.findMany({
      where: { id: { in: senderIds } },
      select: { id: true, name: true, avatarUrl: true },
    });
    const senderMap = Object.fromEntries(senders.map((s) => [s.id, s]));

    const enriched = messages.map((msg) => ({ ...msg, sender: senderMap[msg.senderId] ?? null }));

    res.json({ messages: enriched });
  } catch (err) {
    console.error('[conversations/getPinnedMessages]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

/**
 * Self-healing cleanup: permanently purges any soft-deleted messages from the DB,
 * cleans up lingering chat notifications, and synchronizes conversation lastMessage
 * pointers so deleted messages never show in conversation previews or notification trays.
 */
export async function cleanupDeletedMessagesAndSync(): Promise<void> {
  try {
    // 1. Find all soft-deleted messages
    const deletedMessages = await prisma.message.findMany({
      where: { deleted: true },
      select: { id: true, conversationId: true, content: true },
    });

    if (deletedMessages.length > 0) {
      for (const dm of deletedMessages) {
        if (dm.content) {
          const snippet = dm.content.slice(0, 40);
          await prisma.notification.deleteMany({
            where: {
              entityId: dm.conversationId,
              type: { in: ['CHAT_MESSAGE', 'CHAT_MENTION'] },
              body: { contains: snippet },
            },
          });
        }
      }
      await prisma.message.deleteMany({
        where: { deleted: true },
      });
    }

    // 2. Synchronize any conversation whose lastMessage is invalid or out of sync
    const convs = await prisma.conversation.findMany({
      select: { id: true, lastMessage: true },
    });

    for (const conv of convs) {
      const latest = await prisma.message.findFirst({
        where: { conversationId: conv.id, deleted: false },
        orderBy: { createdAt: 'desc' },
      });

      const expected = latest
        ? {
            content: latest.content ?? (latest.attachments ? '📎 Attachment' : ''),
            senderId: latest.senderId,
            createdAt: latest.createdAt.toISOString(),
          }
        : null;

      const current = conv.lastMessage as any;
      const isDifferent =
        (!expected && current) ||
        (expected && (!current || current.content !== expected.content || current.createdAt !== expected.createdAt));

      if (isDifferent) {
        await prisma.conversation.update({
          where: { id: conv.id },
          data: {
            lastMessage: expected ?? Prisma.JsonNull,
            updatedAt: latest ? latest.createdAt : undefined,
          },
        });
      }
    }
  } catch (err) {
    console.error('[conversations/cleanupDeletedMessagesAndSync]', err);
  }
}

