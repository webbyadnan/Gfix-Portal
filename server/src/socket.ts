import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { prisma } from './lib/prisma';
import { JWT_SECRET } from './lib/jwtSecret';
import { verifyChannelAccess } from './lib/chatAccess';
import { trackConnection, trackDisconnection, getOnlineUserIds } from './lib/presence';

let io: SocketIOServer;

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
    transports: ['websocket', 'polling'], // polling as fallback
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

    socket.on('disconnect', () => {
      trackDisconnection(user.id, socket.id, io);
    });
  });

  return io;
}

export function getIO() {
  if (!io) throw new Error('Socket.io not initialized!');
  return io;
}
