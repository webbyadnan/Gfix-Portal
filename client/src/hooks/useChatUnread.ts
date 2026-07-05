import { useQuery } from '@tanstack/react-query';
import { chatApi } from '../api/chat';
import { useAuth } from './useAuth';

export function useChatUnreadTotal() {
  const { token } = useAuth();

  return useQuery({
    queryKey: ['chat', 'unread-total'],
    queryFn: chatApi.getUnreadTotal,
    enabled: !!token,
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
}
