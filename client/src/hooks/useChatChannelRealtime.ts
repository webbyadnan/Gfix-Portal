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
  };
  updatedAt: string;
}

function updateChannelList(
  channels: ChatChannelPreview[] | undefined,
  update: ChannelUpdatePayload
): ChatChannelPreview[] | undefined {
  if (!channels) return channels;

  const idx = channels.findIndex((c) => c.id === update.id);
  if (idx === -1) return channels;

  const updated = {
    ...channels[idx],
    lastMessage: update.lastMessage,
    updatedAt: update.updatedAt,
  };

  const rest = channels.filter((c) => c.id !== update.id);
  return [updated, ...rest];
}

export function useChatChannelRealtime(queryKey: string[]) {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const keyStr = queryKey.join(':');

  useEffect(() => {
    if (!token) return;

    const socket = getSocket();
    if (!socket) return;

    const handleChannelUpdate = (update: ChannelUpdatePayload) => {
      queryClient.setQueryData(queryKey, (old: ChatChannelPreview[] | undefined) =>
        updateChannelList(old, update)
      );
      if (queryKey[0] === 'chat') {
        queryClient.setQueryData(['ceo', 'chat', 'channels'], (old: ChatChannelPreview[] | undefined) =>
          updateChannelList(old, update)
        );
      } else if (queryKey[0] === 'ceo') {
        queryClient.setQueryData(['chat', 'channels', 'me'], (old: ChatChannelPreview[] | undefined) =>
          updateChannelList(old, update)
        );
      }
    };

    socket.on('channel_updated', handleChannelUpdate);
    return () => {
      socket.off('channel_updated', handleChannelUpdate);
    };
  }, [token, queryClient, keyStr, queryKey]);
}
