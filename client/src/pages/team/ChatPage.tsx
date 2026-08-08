import PageShell, { CHAT_MAIN_STYLE } from '../../components/layout/PageShell';
import ConversationChat from '../../components/chat/ConversationChat';

export default function TeamChatPage() {
  return (
    <PageShell title="Chat" mainStyle={CHAT_MAIN_STYLE}>
      <ConversationChat basePath="/team/chat" />
    </PageShell>
  );
}
