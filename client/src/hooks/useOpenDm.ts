import { useNavigate, useLocation } from 'react-router-dom';
import { chatApi } from '../api/chat';
import { useAppMutation } from './useAppMutation';

export function useOpenDm() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const chatBase = pathname.startsWith('/ceo')
    ? '/ceo/chat'
    : pathname.startsWith('/leader')
      ? '/leader/chat'
      : '/team/chat';

  return useAppMutation({
    mutationFn: (targetUserId: string) => chatApi.createOrGetDm(targetUserId),
    successMessage: 'Conversation opened!',
    errorMessage: 'Could not start conversation. Please try again.',
    onSuccess: ({ channelId }) => {
      navigate(`${chatBase}/${channelId}`);
    },
  });
}
