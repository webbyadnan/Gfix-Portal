import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';
import { prisma } from './lib/prisma';
import { JWT_SECRET } from './lib/jwtSecret';
import { verifyChannelAccess } from './lib/chatAccess';
import { trackConnection, trackDisconnection, getOnlineUserIds } from './lib/presence';

let io: SocketIOServer;

async function verifyConversationParticipant(conversationId: string, userId: string) {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });
  if (!conv) return null;
  if (!conv.participants.includes(userId)) return null;
  return conv;
}

export function initSocket(server: HttpServer) {
  const allowedOrigins = [
    process.env.CLIENT_URL || 'http://localhost:5173',
    ...(process.env.CORS_ORIGINS?.split(',').map(s => s.trim()) || []),
  ].filter(Boolean);

  io = new SocketIOServer(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;
      if (!token) return next(new Error('Authentication error'));

      const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
      const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
      if (!user) return next(new Error('User not found'));

      socket.data.user = user;
      next();
    } catch {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;

    socket.join(`user:${user.id}`);
    trackConnection(user.id, socket.id, io);
    socket.emit('presence_snapshot', { onlineUserIds: getOnlineUserIds() });

    socket.on('join_channel', async (channelId: string) => {
      const access = await verifyChannelAccess(channelId, user.id, user.role);
      if (!access.ok) return;
      socket.join(`chat:${channelId}`);
    });

    socket.on('leave_channel', (channelId: string) => {
      socket.leave(`chat:${channelId}`);
    });

    socket.on('typing_start', (channelId: string) => {
      socket.to(`chat:${channelId}`).emit('typing_update', {
        channelId,
        userId: user.id,
        userName: user.name,
        isTyping: true,
      });
    });

    socket.on('typing_stop', (channelId: string) => {
      socket.to(`chat:${channelId}`).emit('typing_update', {
        channelId,
        userId: user.id,
        userName: user.name,
        isTyping: false,
      });
    });

    // ── Conversation-based real-time chat ──

    socket.on('chat:send', async (payload: {
      conversationId: string;
      content?: string;
      replyTo?: { id: string; senderId: string; content: string } | null;
      attachments?: { url: string; type: string; name: string }[];
    }) => {
      try {
        const conv = await verifyConversationParticipant(payload.conversationId, user.id);
        if (!conv) return;

        const message = await prisma.message.create({
          data: {
            conversationId: payload.conversationId,
            senderId: user.id,
            content: payload.content,
            replyTo: payload.replyTo ?? undefined,
            attachments: payload.attachments ?? undefined,
          },
        });

        await prisma.conversation.update({
          where: { id: payload.conversationId },
          data: {
            lastMessage: { content: payload.content, senderId: user.id, createdAt: message.createdAt },
            updatedAt: new Date(),
            // Mirrors the REST sendMessage path: a new message un-hides the
            // conversation for anyone who had deleted it, or the inbox would
            // keep filtering it out and the message would never surface.
            deletedBy: { set: [] },
          },
        });

        const messageWithSender = {
          ...message,
          sender: { id: user.id, name: user.name, avatarUrl: user.avatarUrl },
        };

        for (const participantId of conv.participants) {
          io.to(`user:${participantId}`).emit('chat:message', {
            conversationId: payload.conversationId,
            message: messageWithSender,
          });
        }
      } catch (err) {
        console.error('[socket] chat:send error', err);
      }
    });

    socket.on('chat:typing', async (payload: { conversationId: string; isTyping: boolean }) => {
      try {
        const conv = await verifyConversationParticipant(payload.conversationId, user.id);
        if (!conv) return;

        for (const participantId of conv.participants) {
          if (participantId !== user.id) {
            io.to(`user:${participantId}`).emit('chat:typing', {
              conversationId: payload.conversationId,
              userId: user.id,
              isTyping: payload.isTyping,
            });
          }
        }
      } catch (err) {
        console.error('[socket] chat:typing error', err);
      }
    });

    socket.on('chat:markRead', async (payload: { conversationId: string }) => {
      try {
        const conv = await verifyConversationParticipant(payload.conversationId, user.id);
        if (!conv) return;

        const unreadCount = (conv.unreadCount as Record<string, number>) ?? {};
        unreadCount[user.id] = 0;

        const readReceipts = (conv.readReceipts as Record<string, string>) ?? {};
        readReceipts[user.id] = new Date().toISOString();

        await prisma.conversation.update({
          where: { id: payload.conversationId },
          data: { unreadCount, readReceipts },
        });

        // Also mark unread notifications for this conversation as read
        await prisma.notification.updateMany({
          where: {
            userId: user.id,
            entityId: payload.conversationId,
            type: { in: ['CHAT_MESSAGE', 'CHAT_MENTION'] },
            readAt: null,
          },
          data: { readAt: new Date() },
        });

        for (const participantId of conv.participants) {
          if (participantId !== user.id) {
            io.to(`user:${participantId}`).emit('chat:read', {
              conversationId: payload.conversationId,
              userId: user.id,
            });
          }
        }
      } catch (err) {
        console.error('[socket] chat:markRead error', err);
      }
    });

    socket.on('chat:delete', async (payload: { conversationId: string; messageId: string; scope: 'all' | 'self' }) => {
      try {
        const conv = await verifyConversationParticipant(payload.conversationId, user.id);
        if (!conv) return;

        if (payload.scope === 'all') {
          // Hard delete from database, delete notifications, update conversation lastMessage
          const msgToDelete = await prisma.message.findUnique({ where: { id: payload.messageId } });
          if (msgToDelete?.content) {
            const snippet = msgToDelete.content.slice(0, 40);
            await prisma.notification.deleteMany({
              where: {
                entityId: payload.conversationId,
                type: { in: ['CHAT_MESSAGE', 'CHAT_MENTION'] },
                body: { contains: snippet },
              },
            }).catch(() => {});
          }

          await prisma.message.delete({
            where: { id: payload.messageId },
          });

          // Recalculate conversation.lastMessage
          const latestRemaining = await prisma.message.findFirst({
            where: { conversationId: payload.conversationId, deleted: false },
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
            where: { id: payload.conversationId },
            data: {
              lastMessage: newLastMessage ?? Prisma.JsonNull,
              updatedAt: latestRemaining ? latestRemaining.createdAt : new Date(),
            },
          });
        } else {
          const msg = await prisma.message.findUnique({ where: { id: payload.messageId } });
          if (msg) {
            const deletedFor = [...(msg.deletedFor || []), user.id];
            await prisma.message.update({
              where: { id: payload.messageId },
              data: { deletedFor },
            });
          }
        }

        for (const participantId of conv.participants) {
          io.to(`user:${participantId}`).emit('chat:deleted', {
            conversationId: payload.conversationId,
            messageId: payload.messageId,
            scope: payload.scope,
          });
        }
      } catch (err) {
        console.error('[socket] chat:delete error', err);
      }
    });

    socket.on('chat:clear', async (payload: { conversationId: string }) => {
      try {
        const conv = await verifyConversationParticipant(payload.conversationId, user.id);
        if (!conv) return;

        const clearedBy = [...(conv.clearedBy || []), user.id];
        await prisma.conversation.update({
          where: { id: payload.conversationId },
          data: { clearedBy },
        });

        io.to(`user:${user.id}`).emit('chat:cleared', {
          conversationId: payload.conversationId,
          clearedBy: user.id,
        });
      } catch (err) {
        console.error('[socket] chat:clear error', err);
      }
    });

    socket.on('chat:mute', async (payload: { conversationId: string; muted: boolean }) => {
      try {
        const conv = await verifyConversationParticipant(payload.conversationId, user.id);
        if (!conv) return;

        const mutedBy = conv.mutedBy || [];
        if (payload.muted) {
          if (!mutedBy.includes(user.id)) mutedBy.push(user.id);
        } else {
          const idx = mutedBy.indexOf(user.id);
          if (idx !== -1) mutedBy.splice(idx, 1);
        }

        await prisma.conversation.update({
          where: { id: payload.conversationId },
          data: { mutedBy },
        });

        io.to(`user:${user.id}`).emit('chat:muted', {
          conversationId: payload.conversationId,
          userId: user.id,
          muted: payload.muted,
        });
      } catch (err) {
        console.error('[socket] chat:mute error', err);
      }
    });

    socket.on('disconnect', () => {
      trackDisconnection(user.id, socket.id, io);
    });
  });

  return io;
}

export function getIO() {
  if (!io) {
    return {
      to: () => ({
        emit: () => {}
      }),
      emit: () => {}
    } as any;
  }
  return io;
}
