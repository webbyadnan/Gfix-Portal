import { useChatChannelRealtime } from '../../hooks/useChatChannelRealtime';
import { ceoChatApi } from '../../api/ceoChat';
import ChatPageBase from '../../components/chat/redesign/ChatPage';

export default function CeoChatPage() {
  useChatChannelRealtime(['ceo', 'chat', 'channels']);

  return (
    <ChatPageBase
      channelListQueryKey={['ceo', 'chat', 'channels']}
      channelListFn={ceoChatApi.getChannels}
      basePath="/ceo/chat"
    />
  );
}
