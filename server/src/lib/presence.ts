import type { Server as SocketIOServer } from 'socket.io';

const onlineUsers = new Map<string, Set<string>>();

export function trackConnection(userId: string, socketId: string, io: SocketIOServer) {
  const wasOnline = onlineUsers.has(userId) && onlineUsers.get(userId)!.size > 0;
  if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
  onlineUsers.get(userId)!.add(socketId);

  if (!wasOnline) {
    io.emit('presence_update', { userId, online: true });
  }
}

export function trackDisconnection(userId: string, socketId: string, io: SocketIOServer) {
  const sockets = onlineUsers.get(userId);
  if (!sockets) return;

  sockets.delete(socketId);
  if (sockets.size === 0) {
    onlineUsers.delete(userId);
    io.emit('presence_update', { userId, online: false });
  }
}

export function getOnlineUserIds(): string[] {
  return Array.from(onlineUsers.keys());
}

export function isUserOnline(userId: string): boolean {
  return onlineUsers.has(userId) && onlineUsers.get(userId)!.size > 0;
}
