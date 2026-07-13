import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Send, MessageSquare, ArrowLeft, X, Users, MessageCircle } from 'lucide-react';
import { conversationsApi, type Conversation, type MessageData } from '../../api/conversations';
import { chatApi, type MessageableUser } from '../../api/chat';
import { useChat } from '../../context/SocketContext';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../ui/GAvatar';
import { useToast } from '../ui/Toast';
import './ConversationChat.css';

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export default function ConversationChat({ basePath }: { basePath: string }) {
  const { channelId: conversationId } = useParams<{ channelId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { chatSend, chatTyping, chatMarkRead, typingUsers } = useChat();
  const toast = useToast();

  const [text, setText] = useState('');
  const [messages, setMessages] = useState<MessageData[]>([]);
  const [replyTo, setReplyTo] = useState<{ id: string; senderId: string; content: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: members } = useQuery({
    queryKey: ['chat-members'],
    queryFn: chatApi.getMessageableUsers,
    staleTime: 30000,
  });

  const filteredMembers = (members ?? []).filter((m: MessageableUser) => {
    if (!searchQuery) return true;
    return m.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const { data: convList } = useQuery({
    queryKey: ['conversations'],
    queryFn: conversationsApi.getList,
    refetchInterval: 15000,
  });

  const selectedConvFromList = conversationId
    ? convList?.data?.find((c: Conversation) => c.id === conversationId)
    : undefined;

  const shouldFetchActiveConv = !!conversationId && (!selectedConvFromList || (!selectedConvFromList.otherUsers?.length && selectedConvFromList.type !== 'department'));
  const { data: activeConvData } = useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => conversationsApi.getById(conversationId!),
    enabled: shouldFetchActiveConv,
    staleTime: 30000,
  });

  const activeConv = selectedConvFromList ?? activeConvData?.data;

  const { data: messagesData } = useQuery({
    queryKey: ['conversation-messages', conversationId],
    queryFn: () => conversationsApi.getMessages(conversationId!),
    enabled: !!conversationId,
  });

  useEffect(() => {
    if (messagesData?.data?.messages) {
      setMessages(messagesData.data.messages);
    }
  }, [messagesData]);

  useEffect(() => {
    if (conversationId && activeConv) {
      chatMarkRead(conversationId);
    }
  }, [conversationId, activeConv, chatMarkRead]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail.conversationId === conversationId) {
        setMessages(prev => {
          const exists = prev.some(m => m.id === detail.message.id);
          if (exists) return prev.map(m => m.id === detail.message.id ? detail.message : m);
          return [...prev, detail.message];
        });
        qc.invalidateQueries({ queryKey: ['conversations'] });
        setTimeout(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }), 50);
      }
    };
    window.addEventListener('chat:message', handler);
    return () => window.removeEventListener('chat:message', handler);
  }, [conversationId, qc]);

  const handleSend = useCallback(() => {
    if (!conversationId || (!text.trim() && !replyTo)) return;
    chatSend(conversationId, text.trim() || undefined, replyTo);
    setText('');
    setReplyTo(null);
  }, [conversationId, text, replyTo, chatSend]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTyping = (value: string) => {
    setText(value);
    if (!conversationId) return;
    chatTyping(conversationId, true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      chatTyping(conversationId, false);
    }, 1000);
  };

  const isDeptConv = activeConv?.type === 'department';
  const otherUser = !isDeptConv ? activeConv?.otherUsers?.[0] : undefined;
  const otherId = otherUser?.id;
  const isTyping = conversationId && otherId ? typingUsers[`${conversationId}:${otherId}`] : false;

  const startDm = async (participantId: string) => {
    try {
      const conv = await conversationsApi.createOrGet(participantId);
      qc.setQueryData(['conversations'], (old: any) => {
        if (!old?.data) return old;
        const exists = old.data.find((c: Conversation) => c.id === conv.data.id);
        if (exists) return old;
        return { ...old, data: [conv.data, ...old.data] };
      });
      navigate(`${basePath}/${conv.data.id}`);
    } catch {
      toast.error('Could not start conversation. Make sure the server is running.');
    }
  };

  const filteredConvs = (convList?.data ?? []).filter((conv: Conversation) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    const userName = conv.otherUsers?.[0]?.name ?? '';
    const deptName = conv.department?.name ?? '';
    return userName.toLowerCase().includes(query) || deptName.toLowerCase().includes(query);
  });

  const deptConv = (convList?.data ?? []).find(c => c.type === 'department');
  const userDeptId = user?.departmentId;
  const showDeptContact = !!userDeptId;

  const openDepartmentChat = async () => {
    if (deptConv) {
      navigate(`${basePath}/${deptConv.id}`);
      return;
    }
    if (!userDeptId) return;
    try {
      const conv = await conversationsApi.createOrGetDepartment(userDeptId);
      qc.setQueryData(['conversations'], (old: any) => {
        if (!old?.data) return old;
        const exists = old.data.find((c: Conversation) => c.id === conv.data.id);
        if (exists) return old;
        return { ...old, data: [conv.data, ...old.data] };
      });
      navigate(`${basePath}/${conv.data.id}`);
    } catch {
      toast.error('Could not open department chat.');
    }
  };

  return (
    <div className="conv-chat">
      <div className="conv-chat__sidebar">
        <div className="conv-chat__sidebar-head">
          <div className="conv-chat__sidebar-head-top">
            <span>Chats</span>
          </div>
          <div className="conv-chat__sidebar-search">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search contacts or chats..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="conv-chat__sidebar-scroll">

        <div className="conv-chat__members">
          <div className="conv-chat__members-head">
            <Users size={13} />
            <span>Contacts</span>
          </div>
          {showDeptContact && (
            <button
              className={`conv-chat__member ${deptConv?.id === conversationId ? 'conv-chat__conv--active' : ''}`}
              onClick={openDepartmentChat}
            >
              <div className="conv-chat__conv-avatar conv-chat__conv-avatar--dept" style={{ backgroundColor: deptConv?.department?.color || 'var(--accent)' }}>
                <Users size={14} color="#fff" />
              </div>
              <div className="conv-chat__conv-info">
                <div className="conv-chat__conv-name">{deptConv?.department?.name ?? deptConv?.name ?? 'Department'}</div>
                <div className="conv-chat__conv-last">Group · {deptConv?.otherUsers?.length ?? 0} members</div>
              </div>
              <Users size={13} className="conv-chat__member-dm" />
            </button>
          )}
          {filteredMembers.length === 0 ? (
            !showDeptContact && <div className="conv-chat__empty">No contacts found</div>
          ) : (
            filteredMembers.map((m: MessageableUser) => (
              <button
                key={m.id}
                className="conv-chat__member"
                onClick={() => startDm(m.id)}
              >
                <GAvatar size="sm" name={m.name} src={m.avatarUrl} />
                <div className="conv-chat__conv-info">
                  <div className="conv-chat__conv-name">{m.name}</div>
                  <div className="conv-chat__conv-last">{m.department?.name ?? m.role}</div>
                </div>
                <MessageCircle size={13} className="conv-chat__member-dm" />
              </button>
            ))
          )}
        </div>

        <div className="conv-chat__sidebar-divider" />

        <div className="conv-chat__sidebar-head-top" style={{ padding: '10px 16px 4px' }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Recent</span>
        </div>
        {filteredConvs.length === 0 ? (
          <div className="conv-chat__empty">
            {searchQuery ? 'No conversations match your search' : 'No conversations yet'}
          </div>
        ) : (
          filteredConvs.map((conv: Conversation) => {
            const isDept = conv.type === 'department';
            const ou = conv.otherUsers?.[0];
            const lastMsg = conv.lastMessage as { content: string; senderId: string; createdAt: string } | null;
            const unread = (conv.unreadCount as Record<string, number>)?.[user?.id ?? ''] ?? 0;
            return (
              <button
                key={conv.id}
                className={`conv-chat__conv ${conv.id === conversationId ? 'conv-chat__conv--active' : ''}`}
                onClick={() => navigate(`${basePath}/${conv.id}`)}
              >
                {isDept ? (
                  <div className="conv-chat__conv-avatar conv-chat__conv-avatar--dept" style={{ backgroundColor: conv.department?.color || 'var(--accent)' }}>
                    <Users size={14} color="#fff" />
                  </div>
                ) : (
                  <GAvatar size="sm" name={ou?.name ?? ''} src={ou?.avatarUrl} />
                )}
                <div className="conv-chat__conv-info">
                  <div className="conv-chat__conv-name">{isDept ? (conv.department?.name ?? conv.name ?? 'Department') : (ou?.name ?? 'Unknown')}</div>
                  <div className="conv-chat__conv-last">{lastMsg?.content ?? 'No messages yet'}</div>
                </div>
                <div className="conv-chat__conv-meta">
                  {lastMsg && <span className="conv-chat__conv-time">{relativeTime(lastMsg.createdAt)}</span>}
                  {unread > 0 && <span className="conv-chat__conv-badge">{unread}</span>}
                </div>
              </button>
            );
          }          )
        )}
      </div> {/* conv-chat__sidebar-scroll */}
      </div>

      {!conversationId ? (
        <div className="conv-chat__select">
          <div className="conv-chat__select-inner">
            <MessageSquare size={32} opacity={0.3} />
            <p>Select a conversation from the sidebar</p>
          </div>
        </div>
      ) : (
        <div className="conv-chat__messages-wrap">
          <div className="conv-chat__header">
            <button className="conv-chat__back" onClick={() => navigate(basePath)}>
              <ArrowLeft size={16} />
            </button>
            <div className="conv-chat__header-info">
              {isDeptConv ? (
                <>
                  <div className="conv-chat__conv-avatar conv-chat__conv-avatar--dept" style={{ backgroundColor: activeConv?.department?.color || 'var(--accent)' }}>
                    <Users size={14} color="#fff" />
                  </div>
                  <span className="conv-chat__header-name">{activeConv?.department?.name ?? activeConv?.name ?? 'Department'}</span>
                  <span className="conv-chat__header-meta">{activeConv?.otherUsers?.length ?? 0} members</span>
                </>
              ) : (
                <>
                  <GAvatar size="sm" name={otherUser?.name ?? ''} src={otherUser?.avatarUrl} />
                  <span className="conv-chat__header-name">{otherUser?.name ?? 'Unknown'}</span>
                  {isTyping && <span className="conv-chat__typing-indicator">typing...</span>}
                </>
              )}
            </div>
          </div>

          <div className="conv-chat__messages" ref={listRef}>
            {messages.map(msg => (
              <div key={msg.id} className={`conv-chat__msg ${msg.senderId === user?.id ? 'conv-chat__msg--self' : ''}`}>
                {msg.replyTo && (
                  <div className="conv-chat__reply-preview">
                    <span className="conv-chat__reply-preview-name">{msg.replyTo.senderId === user?.id ? 'You' : 'User'}</span>
                    <span className="conv-chat__reply-preview-body">{msg.replyTo.content}</span>
                  </div>
                )}
                <div className="conv-chat__msg-bubble">
                  {msg.content && <span>{msg.content}</span>}
                  {msg.attachments?.map((att, i) => (
                    <div key={i} className="conv-chat__msg-att">
                      <a href={att.url} target="_blank" rel="noopener noreferrer">{att.name}</a>
                    </div>
                  ))}
                  <div className="conv-chat__msg-time">{relativeTime(msg.createdAt)}</div>
                </div>
                <button
                  className="conv-chat__reply-btn"
                  onClick={() => setReplyTo({ id: msg.id, senderId: msg.senderId, content: msg.content ?? '' })}
                  title="Reply"
                >
                  ↩
                </button>
              </div>
            ))}
          </div>

          {replyTo && (
            <div className="conv-chat__reply-bar">
              <span>Replying to {replyTo.senderId === user?.id ? 'yourself' : 'user'}</span>
              <button onClick={() => setReplyTo(null)}><X size={14} /></button>
            </div>
          )}

          <div className="conv-chat__input-wrap">
            <input
              className="conv-chat__input"
              placeholder="Type a message..."
              value={text}
              onChange={e => handleTyping(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button className="conv-chat__send" onClick={handleSend} disabled={!text.trim() && !replyTo}>
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
