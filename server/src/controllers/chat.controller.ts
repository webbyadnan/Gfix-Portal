import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { verifyChannelAccess } from '../lib/chatAccess';
import { createNotifications, roleBasePath } from '../lib/notifications';
import { computeUnreadCount, ensureChannelMembership } from '../lib/chatHelpers';
import { getIO } from '../socket';
import { cached } from '../lib/cache';
import { setPrivateCache } from '../lib/httpCache';

// GET /api/chat/channels/me
export async function getMyChannels(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;

    // 1. Fetch user to get department info
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { department: true },
    });

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    // 2. Auto-setup: Ensure the user's department has a channel, and they are in it.
    if (user.departmentId && user.department) {
      // Find the department channel
      let deptChannel = await prisma.chatChannel.findFirst({
        where: {
          type: 'DEPARTMENT',
          departmentId: user.departmentId,
        },
      });

      // If it doesn't exist, create it
      if (!deptChannel) {
        deptChannel = await prisma.chatChannel.create({
          data: {
            name: `${user.department.name} Team`,
            type: 'DEPARTMENT',
            departmentId: user.departmentId,
          },
        });
      }

      // Check if user is a member, if not, add them
      const membership = await prisma.chatMember.findUnique({
        where: {
          channelId_userId: { channelId: deptChannel.id, userId },
        },
      });

      if (!membership) {
        await prisma.chatMember.create({
          data: {
            channelId: deptChannel.id,
            userId,
          },
        });
      }
    }

    // 3. Fetch all channels where the user is a member
    let channels = await prisma.chatChannel.findMany({
      where: {
        members: { some: { userId } },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, avatarUrl: true, isActive: true } },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { author: { select: { name: true } } },
        },
      },
    });

    // 4. Filter out DM channels where the other member is no longer active
    channels = channels.filter((ch) => {
      if (ch.type !== 'DM') return true;
      const otherMember = ch.members.find((m) => m.userId !== userId);
      if (!otherMember) return true;
      return otherMember.user.isActive;
    });

    const memberships = await prisma.chatMember.findMany({
      where: { userId, channelId: { in: channels.map((c) => c.id) } },
      select: { channelId: true, lastReadAt: true },
    });
    const readMap = new Map(memberships.map((m) => [m.channelId, m.lastReadAt]));

    // 5. Format for the client
    const formatted = await Promise.all(
      channels.map(async (ch) => {
        let displayName = ch.name ?? 'Unknown Channel';
        let displayAvatar = null;

        if (ch.type === 'DM') {
          const otherMember = ch.members.find((m) => m.userId !== userId);
          if (otherMember) {
            displayName = otherMember.user.name;
            displayAvatar = otherMember.user.avatarUrl;
          } else {
            displayName = 'Just You';
          }
        }

        const lastMessage = ch.messages[0]
          ? {
              content: ch.messages[0].body,
              createdAt: ch.messages[0].createdAt,
              authorName: ch.messages[0].author.name,
            }
          : null;

        const unreadCount = await computeUnreadCount(
          ch.id,
          userId,
          readMap.get(ch.id) ?? null
        );

        const memberIds = ch.members.map((m) => m.userId);

        return {
          id: ch.id,
          type: ch.type,
          displayName,
          displayAvatar,
          memberIds,
          lastMessage,
          updatedAt: lastMessage ? lastMessage.createdAt : ch.createdAt,
          unreadCount,
        };
      })
    );

    // Sort by latest message descending, or channel creation if no messages
    formatted.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    res.json(formatted);
  } catch (err) {
    console.error('[chat/getMyChannels]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Thread Endpoints ────────────────────────────────────────────────────────

// Helper to verify channel access and get display name
async function verifyChannelAccessAndGetName(channelId: string, userId: string, userRole: string) {
  const access = await verifyChannelAccess(channelId, userId, userRole);
  if (!access.ok) return { status: access.status, message: access.message };
  return { status: 200, displayName: access.displayName };
}

// GET /api/chat/channels/:channelId/messages?before=<timestamp>
export async function getMessages(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { channelId } = req.params as { channelId: string };
    const { before } = req.query as { before?: string };

    const access = await verifyChannelAccessAndGetName(channelId, userId, userRole);
    if (access.status !== 200) {
      res.status(access.status).json({ message: access.message });
      return;
    }

    const whereClause: any = { channelId };
    if (before) {
      whereClause.createdAt = { lt: new Date(before as string) };
    }
    // Exclude messages the user has deleted for themselves
    whereClause.NOT = { deletedForIds: { has: userId } };

    // Fetch the most recent 50 messages strictly before the cursor
    const messages = await prisma.chatMessage.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
        reactions: {
          include: { user: { select: { id: true, name: true } } },
        },
        replyTo: {
          select: { id: true, body: true, author: { select: { id: true, name: true } } },
        },
      },
    });

    // Reverse to chronological order (oldest first at top, newest at bottom)
    messages.reverse();

    const members = await prisma.chatMember.findMany({
      where: { channelId },
      select: {
        userId: true,
        lastReadAt: true,
      },
    });

    res.json({
      channelName: access.displayName,
      messages,
      hasMore: messages.length === 50, // simple heuristic
      members,
    });
  } catch (err) {
    console.error('[chat/getMessages]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/chat/channels/:channelId/messages
export async function postMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { channelId } = req.params as { channelId: string };
    const { content, fileUrl, replyToId } = req.body as { content?: string; fileUrl?: string; replyToId?: string };

    if ((!content || typeof content !== 'string' || content.trim().length === 0) && !fileUrl) {
      res.status(400).json({ message: 'Content or file is required' });
      return;
    }

    const access = await verifyChannelAccessAndGetName(channelId, userId, userRole);
    if (access.status !== 200) {
      res.status(access.status).json({ message: access.message });
      return;
    }

    if (replyToId) {
      const replyMsg = await prisma.chatMessage.findUnique({
        where: { id: replyToId },
        select: { id: true, channelId: true },
      });
      if (!replyMsg || replyMsg.channelId !== channelId) {
        res.status(400).json({ message: 'Invalid replyToId: message not found or not in this channel' });
        return;
      }
    }

    const messageData: Record<string, unknown> = {
      channelId,
      authorId: userId,
    };
    if (content) messageData.body = content.trim();
    if (fileUrl) messageData.fileUrl = fileUrl;
    if (replyToId) messageData.replyToId = replyToId;

    const newMessage = await prisma.chatMessage.create({
      data: messageData as any,
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
        reactions: {
          include: { user: { select: { id: true, name: true } } },
        },
        replyTo: {
          select: { id: true, body: true, author: { select: { id: true, name: true } } },
        },
      },
    });

    const channel = await prisma.chatChannel.findUnique({
      where: { id: channelId },
      include: {
        members: { include: { user: { select: { id: true, role: true } } } },
      },
    });

    const channelUpdate = {
      id: channelId,
      lastMessage: {
        content: newMessage.body,
        createdAt: newMessage.createdAt,
        authorName: newMessage.author.name,
      },
      authorId: newMessage.authorId,
      updatedAt: newMessage.createdAt,
    };

    try {
      const io = getIO();
      io.to(`chat:${channelId}`).emit('new_message', newMessage);
      io.to(`chat:${channelId}`).emit('channel_updated', channelUpdate);

      if (channel) {
        const authorName = newMessage.author.name;
        const snippet = (content?.trim() || '📎 File').slice(0, 80);

        const notificationInputs = channel.members
          .filter((m) => m.userId !== userId)
          .map((m) => ({
            userId: m.userId,
            type: 'CHAT_MESSAGE' as const,
            title: `New message in ${access.displayName}`,
            body: `${authorName}: ${snippet}`,
            linkPath: `${roleBasePath(m.user.role)}/chat/${channelId}`,
            entityId: channelId,
          }));

        await createNotifications(notificationInputs);

        for (const member of channel.members) {
          io.to(`user:${member.userId}`).emit('channel_updated', {
            ...channelUpdate,
            type: channel.type,
          });
        }
      }
    } catch (err) {
      console.error('[chat/socket] emit failed', err);
    }

    res.json(newMessage);
  } catch (err) {
    console.error('[chat/postMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// PATCH /api/chat/channels/:channelId/read
export async function markChannelRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { channelId } = req.params as { channelId: string };

    const access = await verifyChannelAccess(channelId, userId, userRole);
    if (!access.ok) {
      res.status(access.status).json({ message: access.message });
      return;
    }

    await ensureChannelMembership(channelId, userId);

    const now = new Date();
    await prisma.chatMember.update({
      where: { channelId_userId: { channelId, userId } },
      data: { lastReadAt: now },
    });

    try {
      const io = getIO();
      io.to(`chat:${channelId}`).emit('member_read', {
        channelId,
        userId,
        lastReadAt: now.toISOString(),
      });
    } catch (err) {
      console.error('[chat/socket] emit member_read failed', err);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[chat/markChannelRead]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/chat/unread-total
export async function getUnreadTotal(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const memberships = await prisma.chatMember.findMany({
      where: { userId },
      select: { channelId: true, lastReadAt: true },
    });

    let total = 0;
    for (const m of memberships) {
      total += await computeUnreadCount(m.channelId, userId, m.lastReadAt);
    }

    res.json({ count: total });
  } catch (err) {
    console.error('[chat/getUnreadTotal]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/chat/users — users available for DM.
// Cached per (userId, role) for 30s: this list changes only when a user is
// invited/deactivated/moved between departments, which is rare relative to
// how often it's fetched (loaded on every chat page open).
export async function getMessageableUsers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    // OM and Sub-OM run operations across the whole company, so they message
    // anyone. Both are flags stacked on a base role — an OM whose base role is
    // TEAM or LEADER was being narrowed to their own department below, which is
    // why the operations inbox could not reach most of the org.
    const isOperations = req.isOM === true || req.isSubOM === true;

    const users = await cached(
      `chat:users:${userId}:${userRole}:${isOperations ? 'ops' : 'std'}`,
      30_000,
      async () => {
        const me = await prisma.user.findUnique({
          where: { id: userId },
          select: { departmentId: true },
        });
        if (!me) return null;

        let where: Record<string, unknown> = {
          isActive: true,
          id: { not: userId },
        };
        if (!isOperations && (userRole === 'TEAM' || userRole === 'LEADER')) {
          if (!me.departmentId) return [];
          where = { ...where, departmentId: me.departmentId };
        }
        return prisma.user.findMany({
          where,
          select: {
            id: true, name: true, avatarUrl: true, role: true,
            department: { select: { id: true, name: true, color: true } },
          },
          orderBy: { name: 'asc' },
          take: 100,
        });
      },
    );

    if (users === null) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    // Aligned with the 30s in-memory TTL — browser reuses for that window.
    setPrivateCache(res, 30);
    res.json(users);
  } catch (err) {
    console.error('[chat/getMessageableUsers]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/chat/dm — find or create a DM channel
export async function createOrGetDm(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { targetUserId } = req.body as { targetUserId?: string };

    if (!targetUserId || targetUserId === userId) {
      res.status(400).json({ message: 'Valid target user is required' });
      return;
    }

    const target = await prisma.user.findFirst({
      where: { id: targetUserId, isActive: true },
    });

    if (!target) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    // Look for an existing DM where both users are still members
    const existing = await prisma.chatChannel.findFirst({
      where: {
        type: 'DM',
        AND: [
          { members: { some: { userId } } },
          { members: { some: { userId: targetUserId } } },
        ],
      },
    });

    if (existing) {
      res.json({ channelId: existing.id });
      return;
    }

    // If no active DM exists, create a new one

    const channel = await prisma.chatChannel.create({
      data: {
        type: 'DM',
        members: {
          create: [{ userId }, { userId: targetUserId }],
        },
      },
    });

    res.status(201).json({ channelId: channel.id });
  } catch (err) {
    console.error('[chat/createOrGetDm]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// ─── Reactions ─────────────────────────────────────────────────────

// POST /api/chat/messages/:messageId/reactions
export async function addReaction(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { messageId } = req.params as { messageId: string };
    const { emoji } = req.body as { emoji?: string };

    if (!emoji || typeof emoji !== 'string' || emoji.trim().length === 0) {
      res.status(400).json({ message: 'Emoji is required' });
      return;
    }

    const message = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true },
    });

    if (!message) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    const access = await verifyChannelAccess(message.channelId, userId, userRole);
    if (!access.ok) {
      res.status(access.status).json({ message: access.message });
      return;
    }

    try {
      await prisma.chatReaction.create({
        data: { messageId, userId, emoji: emoji.trim() },
      });
    } catch (err: any) {
      if (err.code !== 'P2002') throw err;
    }

    const updatedMessage = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
        reactions: {
          include: { user: { select: { id: true, name: true } } },
        },
        replyTo: {
          select: { id: true, body: true, author: { select: { id: true, name: true } } },
        },
      },
    });

    if (!updatedMessage) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    try {
      const io = getIO();
      io.to(`chat:${message.channelId}`).emit('reaction_updated', {
        messageId,
        channelId: message.channelId,
        reactions: updatedMessage.reactions,
      });
    } catch (err) {
      console.error('[chat/socket] emit failed', err);
    }

    res.json(updatedMessage);
  } catch (err) {
    console.error('[chat/addReaction]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/chat/messages/:messageId/reactions/:emoji
export async function removeReaction(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { messageId, emoji } = req.params as { messageId: string; emoji: string };

    if (!emoji) {
      res.status(400).json({ message: 'Emoji parameter is required' });
      return;
    }

    const message = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true },
    });

    if (!message) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    const access = await verifyChannelAccess(message.channelId, userId, userRole);
    if (!access.ok) {
      res.status(access.status).json({ message: access.message });
      return;
    }

    await prisma.chatReaction.deleteMany({
      where: { messageId, userId, emoji },
    });

    const updatedMessage = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
        reactions: {
          include: { user: { select: { id: true, name: true } } },
        },
        replyTo: {
          select: { id: true, body: true, author: { select: { id: true, name: true } } },
        },
      },
    });

    if (!updatedMessage) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    try {
      const io = getIO();
      io.to(`chat:${message.channelId}`).emit('reaction_updated', {
        messageId,
        channelId: message.channelId,
        reactions: updatedMessage.reactions,
      });
    } catch (err) {
      console.error('[chat/socket] emit failed', err);
    }

    res.json(updatedMessage);
  } catch (err) {
    console.error('[chat/removeReaction]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// GET /api/chat/messages/:messageId/reactions
export async function getReactions(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const { messageId } = req.params as { messageId: string };

    const message = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true },
    });

    if (!message) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    const access = await verifyChannelAccess(message.channelId, userId, userRole);
    if (!access.ok) {
      res.status(access.status).json({ message: access.message });
      return;
    }

    const reactions = await prisma.chatReaction.findMany({
      where: { messageId },
      include: { user: { select: { id: true, name: true } } },
    });

    const grouped: Record<string, { emoji: string; count: number; users: { id: string; name: string }[] }> = {};
    for (const r of reactions) {
      if (!grouped[r.emoji]) {
        grouped[r.emoji] = { emoji: r.emoji, count: 0, users: [] };
      }
      grouped[r.emoji].count++;
      grouped[r.emoji].users.push(r.user);
    }

    res.json({ messageId, reactions: Object.values(grouped) });
  } catch (err) {
    console.error('[chat/getReactions]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/chat/channels/:channelId/messages
export async function clearChannelMessages(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId    = req.userId!;
    const userRole  = req.userRole!;
    const channelId = req.params.channelId as string;

    const access = await verifyChannelAccess(channelId, userId, userRole);
    if (!access.ok) {
      res.status(access.status).json({ message: access.message });
      return;
    }

    // Delete all messages in the channel (reactions cascade via schema)
    await prisma.chatMessage.deleteMany({ where: { channelId } });

    // Notify other clients via socket
    try {
      const io = getIO();
      io.to(`chat:${channelId}`).emit('channel_updated', {
        id: channelId,
        lastMessage: null,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[chat/socket] emit clear failed', err);
    }

    res.json({ message: 'Chat cleared.' });
  } catch (err) {
    console.error('[chat/clearChannelMessages]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/chat/channels/:channelId/members
export async function leaveChannel(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { channelId } = req.params as { channelId: string };

    const channel = await prisma.chatChannel.findUnique({
      where: { id: channelId },
      include: { members: true },
    });

    if (!channel) {
      res.status(404).json({ message: 'Channel not found' });
      return;
    }

    if (channel.type !== 'DM') {
      res.status(400).json({ message: 'Can only leave DM channels' });
      return;
    }

    const isMember = channel.members.some((m) => m.userId === userId);
    if (!isMember) {
      res.status(403).json({ message: 'You are not a member of this channel' });
      return;
    }

    // For DM channels, deleting the chat deletes the entire channel and its history
    await prisma.chatChannel.delete({
      where: { id: channelId },
    });

    res.json({ success: true });
  } catch (err) {
    console.error('[chat/leaveChannel]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/chat/messages/:messageId — delete for everyone (author only)
export async function deleteMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { messageId } = req.params as { messageId: string };

    const message = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      select: { id: true, authorId: true, channelId: true },
    });

    if (!message) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    if (message.authorId !== userId) {
      res.status(403).json({ message: 'You can only delete your own messages' });
      return;
    }

    await prisma.chatMessage.delete({ where: { id: messageId } });

    // Notify all clients in the channel to remove this message
    try {
      const io = getIO();
      io.to(`chat:${message.channelId}`).emit('message_deleted', {
        messageId,
        channelId: message.channelId,
        deleteForEveryone: true,
      });
    } catch (err) {
      console.error('[chat/socket] emit message_deleted failed', err);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[chat/deleteMessage]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/chat/messages/:messageId/delete-for-me
export async function deleteMessageForMe(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const { messageId } = req.params as { messageId: string };

    const message = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      select: { id: true, deletedForIds: true, channelId: true },
    });

    if (!message) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    if (message.deletedForIds.includes(userId)) {
      res.json({ success: true });
      return;
    }

    await prisma.chatMessage.update({
      where: { id: messageId },
      data: { deletedForIds: { push: userId } },
    });

    // Notify the user's own clients to remove this message from view
    try {
      const io = getIO();
      io.to(`user:${userId}`).emit('message_deleted', {
        messageId,
        channelId: message.channelId,
        deleteForEveryone: false,
      });
    } catch (err) {
      console.error('[chat/socket] emit message_deleted failed', err);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[chat/deleteMessageForMe]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
