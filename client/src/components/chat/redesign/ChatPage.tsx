import React, {
  useState, useEffect, useRef, useCallback, useMemo,
} from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import {
  Pencil, ChevronDown, Paperclip, Send, MessageSquare, X, Search, Info, Trash2,
} from 'lucide-react';
import { getSocket } from '../../../lib/socketClient';
import { chatApi, type ChatChannelPreview, type ChatMessage } from '../../../api/chat';
import { GAvatar } from '../../ui/GAvatar';
import { GSpinner } from '../../ui/GSpinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../ui/dialog';
import Sidebar from '../../layout/Sidebar';
import Topbar from '../../layout/Topbar';
import DepartmentIcon from '../../ui/GDepartmentIcon';
import './chat.css';

// ── Types ─────────────────────────────────────────────────────────────────────
interface ChatPageBaseProps {
  channelListQueryKey: string[];
  channelListFn: () => Promise<ChatChannelPreview[]>;
  basePath: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatMsgTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (d >= today) return 'Today';
  if (d >= yesterday) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

function isSameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function getSnippet(msg: ChatChannelPreview['lastMessage']): string {
  if (!msg) return '';
  const prefix = msg.authorName ? `${msg.authorName.split(' ')[0]}: ` : '';
  return `${prefix}${msg.content}`;
}

// ── Date Divider ──────────────────────────────────────────────────────────────
function DateDivider({ label }: { label: string }) {
  return (
    <div className="chat-date-divider">
      <div className="chat-date-divider__line" />
      <span className="chat-date-divider__label">{label}</span>
      <div className="chat-date-divider__line" />
    </div>
  );
}

// ── Thread Panel ──────────────────────────────────────────────────────────────
interface ThreadPanelProps {
  channel: ChatChannelPreview;
  myId: string;
  onBack?: () => void;
}

function ThreadPanel({ channel, myId, onBack }: ThreadPanelProps) {
  const qc = useQueryClient();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Fetch messages (cursor-based, oldest first logic via API)
  const {
    data: thread,
    isLoading,
    fetchNextPage,
    hasPreviousPage: _hasMore,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['chat', 'messages', channel.id],
    queryFn: ({ pageParam }: { pageParam?: string }) => chatApi.getMessages(channel.id, pageParam),
    getNextPageParam: (firstPage) => firstPage.hasMore ? firstPage.messages[0]?.id : undefined,
    initialPageParam: undefined as string | undefined,
    select: (data) => ({
      pages: [...data.pages].reverse(),
      pageParams: data.pageParams,
    }),
  });

  // Flat messages oldest → newest
  const allMessages: ChatMessage[] = useMemo(() => {
    if (!thread) return [];
    return thread.pages.flatMap((p) => [...p.messages].reverse());
  }, [thread]);

  const hasMore = thread ? thread.pages[0]?.messages.length > 0 && thread.pages[thread.pages.length - 1]?.hasMore : false;

  // Realtime
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.emit('join_channel', channel.id);

    const handleNewMsg = (msg: ChatMessage) => {
      if (msg.channelId !== channel.id) return;
      qc.setQueryData(['chat', 'messages', channel.id], (old: any) => {
        if (!old) return old;
        const pages = [...old.pages];
        const lastPage = { ...pages[pages.length - 1] };
        lastPage.messages = [msg, ...(lastPage.messages ?? [])];
        pages[pages.length - 1] = lastPage;
        return { ...old, pages };
      });
      scrollToBottom();
    };

    socket.on('new_message', handleNewMsg);
    return () => {
      socket.off('new_message', handleNewMsg);
      socket.emit('leave_channel', channel.id);
    };
  }, [channel.id, qc]);

  // Mark read
  useEffect(() => {
    chatApi.markChannelRead(channel.id).catch(() => {});
    qc.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
    qc.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
  }, [channel.id, qc]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    if (allMessages.length > 0 && !showScrollBtn) scrollToBottom();
  }, [allMessages.length, showScrollBtn, scrollToBottom]);

  // Scroll detection
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBtn(distFromBottom > 200);
  }, []);

  const handleSend = async () => {
    const body = input.trim();
    if (!body || sending) return;
    setInput('');
    setSending(true);
    // Auto-resize textarea
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    try {
      await chatApi.postMessage(channel.id, body);
      scrollToBottom();
    } catch (e) {
      console.error(e);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    // Auto-resize
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const handleClearChat = async () => {
    setClearing(true);
    try {
      await chatApi.clearMessages(channel.id);
      qc.setQueryData(['chat', 'messages', channel.id], () => ({
        pages: [{ messages: [], hasMore: false }],
        pageParams: [],
      }));
      qc.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
    } catch (e) {
      console.error(e);
    } finally {
      setClearing(false);
      setShowClearConfirm(false);
    }
  };

  // Group messages by day then by consecutive sender
  type Group = { date: string; msgs: ChatMessage[] };
  const groups = useMemo((): Group[] => {
    if (!allMessages.length) return [];
    const dayGroups: Group[] = [];
    for (const msg of allMessages) {
      const dayLabel = formatDateLabel(msg.createdAt);
      let last = dayGroups[dayGroups.length - 1];
      if (!last || last.date !== dayLabel) {
        last = { date: dayLabel, msgs: [] };
        dayGroups.push(last);
      }
      last.msgs.push(msg);
    }
    return dayGroups;
  }, [allMessages]);

  return (
    <>
      {/* Thread header */}
      <div className="chat-thread-head">
        {onBack && (
          <button className="chat-left__icon-btn" onClick={onBack} style={{ marginRight: 4 }}>
            <ChevronDown size={16} style={{ transform: 'rotate(90deg)' }} />
          </button>
        )}
        <GAvatar src={channel.displayAvatar} name={channel.displayName} size="sm" />
        <div className="chat-thread-head__info">
          <div className="chat-thread-head__name">{channel.displayName}</div>
          <div className="chat-thread-head__sub">
            {channel.type === 'DEPARTMENT' ? 'Department channel'
              : channel.type === 'ORG' ? 'Organisation'
              : 'Direct message'}
          </div>
        </div>
        <div className="chat-thread-head__actions">
          <button className="chat-left__icon-btn" onClick={() => setShowClearConfirm(true)} disabled={clearing} title="Clear chat"><Trash2 size={15} /></button>
        </div>
      </div>

      {/* Messages */}
      <div className="chat-messages" ref={scrollRef} onScroll={handleScroll}>
        {/* Load more */}
        {hasMore && (
          <div className="chat-load-more">
            <button className="chat-load-more-btn" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
              {isFetchingNextPage ? 'Loading…' : 'Load older messages'}
            </button>
          </div>
        )}

        {isLoading && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
            <GSpinner size="md" />
          </div>
        )}

        {groups.map((group) => {
          let lastSenderId: string | null = null;
          return (
            <React.Fragment key={group.date}>
              <DateDivider label={group.date} />
              <div className="chat-msg-group">
                {group.msgs.map((msg) => {
                  const isSelf     = msg.authorId === myId;
                  const isContinue = lastSenderId === msg.authorId;
                  lastSenderId = msg.authorId;

                  return (
                    <div
                      key={msg.id}
                      className={[
                        'chat-msg-row',
                        isSelf ? 'chat-msg-row--self' : '',
                        isContinue ? 'chat-msg-row--continuation' : '',
                      ].join(' ').trim()}
                    >
                      {/* Avatar or spacer */}
                      {!isSelf && (
                        isContinue
                          ? <div className="chat-msg-avatar-spacer" />
                          : <div className="chat-msg-avatar"><GAvatar src={msg.author.avatarUrl} name={msg.author.name} size="sm" /></div>
                      )}

                      <div className="chat-msg-content">
                        {/* Header: name + timestamp */}
                        {!isContinue && (
                          <div className="chat-msg-header">
                            <span className={`chat-msg-name${isSelf ? ' chat-msg-name--self' : ''}`}>
                              {isSelf ? 'You' : msg.author.name}
                            </span>
                            <span className="chat-msg-ts">{formatMsgTime(msg.createdAt)}</span>
                          </div>
                        )}

                        {/* Bubble */}
                        {msg.fileUrl ? (
                          <div className={`chat-bubble chat-bubble--file${isSelf ? ' chat-bubble--self' : ''}`}>
                            <Paperclip size={13} />
                            <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none' }}>Attachment</a>
                          </div>
                        ) : (
                          <div className={`chat-bubble${isSelf ? ' chat-bubble--self' : ''}`}>
                            {isContinue && (
                              <span className="chat-msg-ts chat-msg-ts--hover" style={{ float: isSelf ? 'left' : 'right', marginLeft: isSelf ? 0 : 8, marginRight: isSelf ? 8 : 0 }}>
                                {formatMsgTime(msg.createdAt)}
                              </span>
                            )}
                            {msg.body}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </React.Fragment>
          );
        })}

        <div ref={messagesEndRef} />

        {/* Scroll to bottom button */}
        <button
          className={`chat-scroll-btn${showScrollBtn ? '' : ' chat-scroll-btn--hidden'}`}
          onClick={scrollToBottom}
        >
          <ChevronDown size={18} />
        </button>
      </div>

      {/* Input */}
      <div className="chat-input-area">
        <div className="chat-input-area__icon"><Paperclip size={16} /></div>
        <textarea
          ref={textareaRef}
          className="chat-input-area__textarea"
          placeholder="Type a message…"
          value={input}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          rows={1}
        />
        {input.length >= 200 && (
          <span className="chat-input-area__char">{input.length}</span>
        )}
        <button
          className="chat-send-btn"
          onClick={handleSend}
          disabled={!input.trim() || sending}
        >
          <Send size={18} />
        </button>
      </div>

      {/* Clear chat confirmation */}
      <Dialog open={showClearConfirm} onOpenChange={(open) => { if (!open) setShowClearConfirm(false); }}>
        <DialogContent className="sm:max-w-[400px] bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="text-xl">Clear Chat</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Are you sure you want to clear all messages in this chat? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4">
            <button
              type="button"
              className="dash-btn dash-btn--ghost"
              style={{ width: 'auto' }}
              onClick={() => setShowClearConfirm(false)}
              disabled={clearing}
            >
              Cancel
            </button>
            <button
              type="button"
              className="dash-btn dash-btn--accent"
              style={{ width: 'auto', background: 'var(--danger)', borderColor: 'var(--danger)', color: '#fff' }}
              onClick={handleClearChat}
              disabled={clearing}
            >
              {clearing ? 'Clearing…' : 'Clear All'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── New DM Modal ──────────────────────────────────────────────────────────────
interface NewDmModalProps {
  onClose: () => void;
  onChannelOpen: (channelId: string) => void;
}

function NewDmModal({ onClose, onChannelOpen }: NewDmModalProps) {
  const [search, setSearch] = useState('');
  const { data: users } = useQuery({
    queryKey: ['chat', 'messageable-users'],
    queryFn: chatApi.getMessageableUsers,
  });
  const qc = useQueryClient();

  const filtered = (users ?? []).filter((u) =>
    u.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelect = async (userId: string) => {
    try {
      const { channelId } = await chatApi.createOrGetDm(userId);
      await qc.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
      onChannelOpen(channelId);
      onClose();
    } catch (e) { console.error(e); }
  };

  return (
    <div className="chat-dm-overlay" onClick={onClose}>
      <div className="chat-dm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="chat-dm-modal__head">
          <span className="chat-dm-modal__title">New Direct Message</span>
          <button className="chat-left__icon-btn" onClick={onClose}><X size={15} /></button>
        </div>
        <div className="chat-dm-modal__search">
          <input placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
        </div>
        <div className="chat-dm-modal__list">
          {filtered.map((u) => (
            <div key={u.id} className="chat-dm-user-row" onClick={() => handleSelect(u.id)}>
              <GAvatar src={u.avatarUrl} name={u.name} size="sm" />
              <div>
                <div className="chat-dm-user-row__name">{u.name}</div>
                <div className="chat-dm-user-row__role">{u.role}</div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div style={{ padding: '20px 16px', fontSize: 12, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textAlign: 'center' }}>No users found.</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Channel Row ───────────────────────────────────────────────────────────────
function ChannelRow({
  ch, active, onClick,
}: { ch: ChatChannelPreview; active: boolean; onClick: () => void }) {
  return (
    <div
      className={`chat-channel-row${active ? ' chat-channel-row--active' : ''}`}
      onClick={onClick}
      id={`chat-channel-${ch.id}`}
    >
      <GAvatar src={ch.displayAvatar} name={ch.displayName} size="md" onlineIndicator={ch.type === 'DM'} />
      <div className="chat-channel-row__mid">
        <div className="chat-channel-row__name">{ch.displayName}</div>
        {ch.lastMessage && (
          <div className="chat-channel-row__snippet">{getSnippet(ch.lastMessage)}</div>
        )}
      </div>
      <div className="chat-channel-row__meta">
        {ch.lastMessage && (
          <span className="chat-channel-row__time">{formatTime(ch.lastMessage.createdAt)}</span>
        )}
        {(ch.unreadCount ?? 0) > 0 && (
          <span className="chat-channel-row__unread">{ch.unreadCount}</span>
        )}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ChatPageBase({
  channelListQueryKey,
  channelListFn,
  basePath: _basePath,
}: ChatPageBaseProps) {
  const { channelId: urlChannelId } = useParams<{ channelId?: string }>();
  const [activeId, setActiveId]     = useState<string | null>(urlChannelId ?? null);
  const [search, setSearch]         = useState('');
  const [showNewDm, setShowNewDm]   = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'thread'>('list');

  // Auth: get current user id from localStorage
  const myId = useMemo<string>(() => {
    try {
      const u = JSON.parse(localStorage.getItem('gfix_user') ?? '{}');
      return u.id ?? '';
    } catch { return ''; }
  }, []);

  // Channel list
  const { data: channels, isLoading } = useQuery({
    queryKey: channelListQueryKey,
    queryFn: channelListFn,
    staleTime: 30_000,
  });

  const filteredChannels = useMemo(() => {
    if (!channels) return [];
    if (!search.trim()) return channels;
    return channels.filter((ch) =>
      ch.displayName.toLowerCase().includes(search.toLowerCase())
    );
  }, [channels, search]);

  const deptChannels = filteredChannels.filter((ch) => ch.type === 'DEPARTMENT' || ch.type === 'ORG');

  // Deduplicate DM channels: if multiple channels share the same other participant,
  // keep only the one with the most recent message (or highest createdAt)
  const dmChannels = useMemo(() => {
    const raw = filteredChannels.filter((ch) => ch.type === 'DM');
    const seen = new Map<string, ChatChannelPreview>();
    for (const ch of raw) {
      const otherId = ch.memberIds?.find((id) => id !== myId) ?? ch.displayName;
      const existing = seen.get(otherId);
      if (!existing || new Date(ch.updatedAt) > new Date(existing.updatedAt)) {
        seen.set(otherId, ch);
      }
    }
    return Array.from(seen.values());
  }, [filteredChannels, myId]);

  const activeChannel = channels?.find((ch) => ch.id === activeId) ?? null;

  const handleSelectChannel = useCallback((id: string) => {
    setActiveId(id);
    setMobileView('thread');
  }, []);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content" style={{ flexDirection: 'column', overflow: 'hidden' }}>
        <Topbar title="Messages" />
        <div className="chat-shell">
          {/* Left panel */}
          <div className={`chat-left${mobileView === 'thread' ? ' chat-left--hidden' : ''}`}>
            {/* Header */}
            <div className="chat-left__head">
              <span className="chat-left__title">Messages</span>
              <button className="chat-left__icon-btn" onClick={() => setShowNewDm(true)} title="New direct message">
                <Pencil size={15} />
              </button>
            </div>

            {/* Search */}
            <div className="chat-left__search">
              <input
                placeholder="Search…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* List */}
            <div className="chat-left__list">
              {isLoading && (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
                  <GSpinner size="sm" />
                </div>
              )}

              {/* Department / Org channels */}
              {deptChannels.length > 0 && (
                <>
                  <div className="chat-section-label">Departments</div>
                  {deptChannels.map((ch) => (
                    <ChannelRow
                      key={ch.id}
                      ch={ch}
                      active={activeId === ch.id}
                      onClick={() => handleSelectChannel(ch.id)}
                    />
                  ))}
                </>
              )}

              {/* DMs */}
              {dmChannels.length > 0 && (
                <>
                  <div className="chat-section-label" style={{ marginTop: deptChannels.length ? 8 : 0 }}>Direct Messages</div>
                  {dmChannels.map((ch) => (
                    <ChannelRow
                      key={ch.id}
                      ch={ch}
                      active={activeId === ch.id}
                      onClick={() => handleSelectChannel(ch.id)}
                    />
                  ))}
                </>
              )}

              {!isLoading && filteredChannels.length === 0 && (
                <div style={{ padding: '24px 16px', fontSize: 12, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textAlign: 'center' }}>
                  {search ? 'No channels match your search.' : 'No channels yet.'}
                </div>
              )}
            </div>
          </div>

          {/* Right panel */}
          <div className="chat-right">
            {activeChannel ? (
              <ThreadPanel
                key={activeChannel.id}
                channel={activeChannel}
                myId={myId}
                onBack={mobileView === 'thread' ? () => setMobileView('list') : undefined}
              />
            ) : (
              <div className="chat-empty-state">
                <div className="chat-empty-state__icon">
                  <MessageSquare size={48} />
                </div>
                <span className="chat-empty-state__text">Select a channel to start messaging</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New DM modal */}
      {showNewDm && (
        <NewDmModal
          onClose={() => setShowNewDm(false)}
          onChannelOpen={handleSelectChannel}
        />
      )}
    </div>
  );
}
