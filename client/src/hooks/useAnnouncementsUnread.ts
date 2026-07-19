import { useQuery } from '@tanstack/react-query';
import { announcementsApi } from '../api/announcements';
import { useAuth } from './useAuth';

export function useAnnouncementsUnread(): number {
  const { token, user } = useAuth();

  const { data } = useQuery({
    queryKey: ['announcements', 'list', 1],
    queryFn: () => announcementsApi.getMyList(1, 50),
    enabled: !!token,
    staleTime: 2 * 60_000,
    refetchInterval: 2 * 60_000,
  });

  if (!data || !user) return 0;
  return data.data.filter(a => !a.readBy.includes(user.id)).length;
}
