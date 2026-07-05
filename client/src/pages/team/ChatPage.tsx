import { chatApi } from '../../api/chat';
import { useChatChannelRealtime } from '../../hooks/useChatChannelRealtime';
import ChatPageBase from '../../components/chat/redesign/ChatPage';

export default function TeamChatPage() {
  useChatChannelRealtime(['chat', 'channels', 'me']);

  return (
    <ChatPageBase
      channelListQueryKey={['chat', 'channels', 'me']}
      channelListFn={chatApi.getMyChannels}
      basePath="/team/chat"
    />
  );
}
