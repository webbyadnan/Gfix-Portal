import { useEffect, useState, useCallback } from 'react';
import { getSocket } from '../lib/socketClient';
import { useAuth } from './useAuth';

export function usePresence() {
  const { token } = useAuth();
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!token) return;

    const socket = getSocket();
    if (!socket) return;

    const handleSnapshot = ({ onlineUserIds }: { onlineUserIds: string[] }) => {
      setOnlineUsers(new Set(onlineUserIds));
    };

    const handleUpdate = ({ userId, online }: { userId: string; online: boolean }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        if (online) next.add(userId);
        else next.delete(userId);
        return next;
      });
    };

    socket.on('presence_snapshot', handleSnapshot);
    socket.on('presence_update', handleUpdate);

    return () => {
      socket.off('presence_snapshot', handleSnapshot);
      socket.off('presence_update', handleUpdate);
    };
  }, [token]);

  const isOnline = useCallback(
    (userId: string) => onlineUsers.has(userId),
    [onlineUsers]
  );

  return { isOnline, onlineCount: onlineUsers.size };
}
