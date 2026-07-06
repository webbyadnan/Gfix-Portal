import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket } from '../lib/socketClient';
import { useAuth } from './useAuth';
import type { ChatChannelPreview } from '../api/chat';

interface ChannelUpdatePayload {
  id: string;
  lastMessage: {
    content: string;
    createdAt: string;
    authorName: string;
  } | null;
  authorId?: string;
  updatedAt: string;
}

function updateChannelList(
  channels: ChatChannelPreview[] | undefined,
  update: ChannelUpdatePayload,
  currentUserId: string,
): ChatChannelPreview[] | undefined {
  if (!channels) return channels;

  const idx = channels.findIndex((c) => c.id === update.id);
  if (idx === -1) return channels;

  const channel = channels[idx];

  // Only increment for genuinely new messages (not duplicate socket events)
  const isUnreadUpdate =
    !!update.lastMessage &&
    (!channel.lastMessage || channel.lastMessage.createdAt !== update.lastMessage.createdAt) &&
    !!update.authorId &&
    update.authorId !== currentUserId;

  const unreadCount = isUnreadUpdate
    ? (channel.unreadCount ?? 0) + 1
    : (channel.unreadCount ?? 0);

  const updated = {
    ...channel,
    lastMessage: update.lastMessage,
    updatedAt: update.updatedAt,
    unreadCount,
  };

  const rest = channels.filter((c) => c.id !== update.id);
  return [updated, ...rest];
}

export function useChatChannelRealtime(queryKey: string[]) {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();
  const keyStr = queryKey.join(':');
  const userId = user?.id ?? '';

  useEffect(() => {
    if (!token) return;

    const socket = getSocket();
    if (!socket) return;

    const handleChannelUpdate = (update: ChannelUpdatePayload) => {
      queryClient.setQueryData(queryKey, (old: ChatChannelPreview[] | undefined) =>
        updateChannelList(old, update, userId)
      );
      if (queryKey[0] === 'chat') {
        queryClient.setQueryData(['ceo', 'chat', 'channels'], (old: ChatChannelPreview[] | undefined) =>
          updateChannelList(old, update, userId)
        );
      } else if (queryKey[0] === 'ceo') {
        queryClient.setQueryData(['chat', 'channels', 'me'], (old: ChatChannelPreview[] | undefined) =>
          updateChannelList(old, update, userId)
        );
      }
    };

    socket.on('channel_updated', handleChannelUpdate);
    return () => {
      socket.off('channel_updated', handleChannelUpdate);
    };
  }, [token, queryClient, keyStr, queryKey, userId]);
}
