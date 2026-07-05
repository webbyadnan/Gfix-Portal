import { useChatChannelRealtime } from '../../hooks/useChatChannelRealtime';
import { chatApi } from '../../api/chat';
import ChatPageBase from '../../components/chat/redesign/ChatPage';

export default function LeaderChatPage() {
  useChatChannelRealtime(['chat', 'channels', 'me']);

  return (
    <ChatPageBase
      channelListQueryKey={['chat', 'channels', 'me']}
      channelListFn={chatApi.getMyChannels}
      basePath="/leader/chat"
    />
  );
}
