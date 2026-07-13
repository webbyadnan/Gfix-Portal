import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import ConversationChat from '../../components/chat/ConversationChat';

export default function LeaderChatPage() {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Chat" />
        <main className="page-area" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <ConversationChat basePath="/leader/chat" />
        </main>
      </div>
    </div>
  );
}
