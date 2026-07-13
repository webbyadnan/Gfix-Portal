import React, {
  useState, useEffect, useRef, useCallback, useMemo,
} from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import {
  Pencil, ChevronDown, Paperclip, Send, MessageSquare, X, Search, Info, Trash2, CornerUpLeft, Smile,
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
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const longPressTimer = useRef<number>(0);
  const [msgMenu, setMsgMenu] = useState<{ msg: ChatMessage; x: number; y: number } | null>(null);
  const [deletingMsg, setDeletingMsg] = useState(false);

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
    return thread.pages.flatMap((p) => p.messages);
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
        if (!old) {
          return {
            pages: [{ messages: [msg], hasMore: false }],
            pageParams: [undefined],
          };
        }
        const pages = (old.pages && old.pages.length > 0 ? old.pages : [{ messages: [], hasMore: false }]).map((p: any, idx: number) => {
          const msgs = [...(p.messages ?? [])];
          const tempIdx = msgs.findIndex((m: ChatMessage) => m.id.startsWith('temp-') && m.authorId === msg.authorId && m.body === msg.body && m.createdAt <= msg.createdAt);
          if (tempIdx !== -1) {
            msgs[tempIdx] = msg;
          } else {
            const exists = msgs.some((m: ChatMessage) => m.id === msg.id);
            if (!exists && idx === 0) msgs.push(msg);
          }
          return { ...p, messages: msgs };
        });
        return { ...old, pages };
      });
      scrollToBottom();
    };

    socket.on('new_message', handleNewMsg);

    const handleMsgDeleted = (payload: { messageId: string; channelId: string; deleteForEveryone: boolean }) => {
      if (payload.channelId !== channel.id) return;
      qc.setQueryData(['chat', 'messages', channel.id], (old: any) => {
        if (!old) return old;
        const pages = old.pages.map((p: any) => ({
          ...p,
          messages: (p.messages ?? []).filter((m: ChatMessage) => m.id !== payload.messageId),
        }));
        return { ...old, pages };
      });
    };
    socket.on('message_deleted', handleMsgDeleted);

    const handleReactionUpdated = (payload: { messageId: string; channelId: string; reactions: any[] }) => {
      if (payload.channelId !== channel.id) return;
      qc.setQueryData(['chat', 'messages', channel.id], (old: any) => {
        if (!old) return old;
        const pages = old.pages.map((p: any) => ({
          ...p,
          messages: (p.messages ?? []).map((m: ChatMessage) =>
            m.id === payload.messageId ? { ...m, reactions: payload.reactions } : m
          ),
        }));
        return { ...old, pages };
      });
    };
    socket.on('reaction_updated', handleReactionUpdated);

    return () => {
      socket.off('new_message', handleNewMsg);
      socket.off('message_deleted', handleMsgDeleted);
      socket.off('reaction_updated', handleReactionUpdated);
      socket.emit('leave_channel', channel.id);
    };
  }, [channel.id, myId, qc]);

  // Mark read
  useEffect(() => {
    // Read old unread count for optimistic update
    const oldUnread =
      qc
        .getQueryData<ChatChannelPreview[]>(['chat', 'channels', 'me'])
        ?.find((ch) => ch.id === channel.id)?.unreadCount ?? 0;

    // Optimistically clear unread count in channel list caches
    for (const key of [
      ['chat', 'channels', 'me'],
      ['ceo', 'chat', 'channels'],
    ] as const) {
      qc.setQueryData<ChatChannelPreview[]>(key, (old) => {
        if (!old) return old;
        return old.map((ch) =>
          ch.id === channel.id ? { ...ch, unreadCount: 0 } : ch,
        );
      });
    }

    // Optimistically subtract from the sidebar badge total
    if (oldUnread > 0) {
      qc.setQueryData<number>(['chat', 'unread-total'], (old = 0) =>
        Math.max(0, old - oldUnread),
      );
    }

    chatApi.markChannelRead(channel.id).then(() => {
      qc.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      qc.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
    }).catch(() => {});
  }, [channel.id, qc]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const upsertMessageInCache = useCallback((msg: ChatMessage, replaceTempId?: string) => {
    qc.setQueryData(['chat', 'messages', channel.id], (old: any) => {
      if (!old) {
        return {
          pages: [{ messages: [msg], hasMore: false }],
          pageParams: [undefined],
        };
      }

      const pages = (old.pages && old.pages.length > 0 ? old.pages : [{ messages: [], hasMore: false }]).map((p: any, idx: number) => {
        const msgs = [...(p.messages ?? [])];
        const targetIndex = replaceTempId
          ? msgs.findIndex((m: ChatMessage) => m.id === replaceTempId)
          : msgs.findIndex((m: ChatMessage) => m.id === msg.id);

        if (targetIndex !== -1) {
          msgs[targetIndex] = msg;
        } else {
          const exists = msgs.some((m: ChatMessage) => m.id === msg.id);
          if (!exists && idx === 0) msgs.push(msg);
        }

        return { ...p, messages: msgs };
      });

      return { ...old, pages };
    });
  }, [channel.id, qc]);

  const removeMessageFromCache = useCallback((messageId: string) => {
    qc.setQueryData(['chat', 'messages', channel.id], (old: any) => {
      if (!old) return old;
      const pages = (old.pages && old.pages.length > 0 ? old.pages : [{ messages: [], hasMore: false }]).map((p: any) => ({
        ...p,
        messages: (p.messages ?? []).filter((m: ChatMessage) => m.id !== messageId),
      }));
      return { ...old, pages };
    });
  }, [channel.id, qc]);

  const handleToggleReaction = useCallback(async (messageId: string, emoji: string) => {
    try {
      const msg = allMessages.find((m) => m.id === messageId);
      if (!msg) return;
      const myReaction = msg.reactions?.find((r) => r.emoji === emoji && r.userId === myId);

      const updateCache = (reactions: any[]) => {
        qc.setQueryData(['chat', 'messages', channel.id], (old: any) => {
          if (!old) return old;
          const pages = old.pages.map((p: any) => ({
            ...p,
            messages: (p.messages ?? []).map((m: ChatMessage) =>
              m.id === messageId ? { ...m, reactions } : m
            ),
          }));
          return { ...old, pages };
        });
      };

      if (myReaction) {
        const nextReactions = (msg.reactions ?? []).filter((r) => r.id !== myReaction.id);
        updateCache(nextReactions);
        await chatApi.removeReaction(messageId, emoji);
      } else {
        const tempReaction = {
          id: `temp-${Date.now()}`,
          emoji,
          userId: myId,
          user: { id: myId, name: 'You' }
        };
        const nextReactions = [...(msg.reactions ?? []), tempReaction];
        updateCache(nextReactions);
        await chatApi.addReaction(messageId, emoji);
      }
    } catch (e) {
      console.error(e);
      qc.invalidateQueries({ queryKey: ['chat', 'messages', channel.id] });
    }
  }, [channel.id, allMessages, myId, qc]);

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

    setSending(true);
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    const tempId = `temp-${Date.now()}`;
    const tempMsg: ChatMessage = {
      id: tempId,
      channelId: channel.id,
      authorId: myId,
      body,
      createdAt: new Date().toISOString(),
      author: { id: myId, name: 'You', avatarUrl: null },
      isSending: true,
    };

    upsertMessageInCache(tempMsg);
    scrollToBottom();
    setReplyTo(null);

    try {
      const sentMessage = await chatApi.postMessage(channel.id, body, undefined, replyTo?.id);
      upsertMessageInCache(sentMessage, tempId);
    } catch (e) {
      removeMessageFromCache(tempId);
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

  const handleDeleteForMe = async (msg: ChatMessage) => {
    setDeletingMsg(true);
    try {
      await chatApi.deleteMessageForMe(msg.id);
      removeMessageFromCache(msg.id);
    } catch (e) {
      console.error(e);
    } finally {
      setDeletingMsg(false);
      setMsgMenu(null);
    }
  };

  const handleDeleteForEveryone = async (msg: ChatMessage) => {
    setDeletingMsg(true);
    try {
      await chatApi.deleteMessage(msg.id);
      // The socket event will remove it from cache
    } catch (e) {
      console.error(e);
    } finally {
      setDeletingMsg(false);
      setMsgMenu(null);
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
              : channel.type === 'PROJECT' ? 'Project channel'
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

                  const handleTouchStart = (e: React.TouchEvent) => {
                      touchStartX.current = e.touches[0].clientX;
                      touchStartY.current = e.touches[0].clientY;
                      longPressTimer.current = setTimeout(() => {
                        setMsgMenu({ msg, x: e.touches[0].clientX, y: e.touches[0].clientY });
                      }, 500);
                    };
                    const handleTouchMove = (e: React.TouchEvent) => {
                      clearTimeout(longPressTimer.current);
                    };
                    const handleTouchEnd = (e: React.TouchEvent, m: ChatMessage) => {
                      clearTimeout(longPressTimer.current);
                      const dx = e.changedTouches[0].clientX - touchStartX.current;
                      if (dx > 60) setReplyTo(m);
                    };

                  return (
                    <div
                      key={msg.id}
                      className={[
                        'chat-msg-row',
                        isSelf ? 'chat-msg-row--self' : '',
                        isContinue ? 'chat-msg-row--continuation' : '',
                      ].join(' ').trim()}
                      onContextMenu={(e) => { e.preventDefault(); setMsgMenu({ msg, x: e.clientX, y: e.clientY }); }}
                      onTouchStart={handleTouchStart}
                      onTouchMove={handleTouchMove}
                      onTouchEnd={(e) => handleTouchEnd(e, msg)}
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

                        {/* Bubble Wrap */}
                        <div className={`chat-msg-body-wrap${isSelf ? ' chat-msg-body-wrap--self' : ''}`}>
                          {msg.fileUrl ? (
                            <div className={`chat-bubble chat-bubble--file${isSelf ? ' chat-bubble--self' : ''}`}>
                              {msg.replyTo && (
                                <div className="chat-bubble__reply-preview">
                                  <span className="chat-bubble__reply-name">{msg.replyTo.author.id === myId ? 'You' : msg.replyTo.author.name}</span>
                                  <span className="chat-bubble__reply-body">{msg.replyTo.body || 'Attachment'}</span>
                                </div>
                              )}
                              <Paperclip size={13} />
                              <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none' }}>Attachment</a>
                            </div>
                          ) : (
                            <div className={`chat-bubble${isSelf ? ' chat-bubble--self' : ''}${msg.isSending ? ' chat-bubble--sending' : ''}`}>
                              {msg.replyTo && (
                                <div className="chat-bubble__reply-preview">
                                  <span className="chat-bubble__reply-name">{msg.replyTo.author.id === myId ? 'You' : msg.replyTo.author.name}</span>
                                  <span className="chat-bubble__reply-body">{msg.replyTo.body || 'Attachment'}</span>
                                </div>
                              )}
                              <div className="chat-bubble__content">
                                <span className="chat-bubble__text">{msg.body}</span>
                                <span className={`chat-msg-ts chat-msg-ts--inline${isSelf ? ' chat-msg-ts--self' : ''}`}>
                                  {formatMsgTime(msg.createdAt)}
                                </span>
                              </div>
                            </div>
                          )}

                          <button
                            className="chat-reply-btn"
                            title="Reply"
                            onClick={() => setReplyTo(msg)}
                          >
                            <CornerUpLeft size={14} />
                          </button>
                          <button
                            className="chat-react-btn"
                            title="React"
                            onClick={(e) => setMsgMenu({ msg, x: e.clientX, y: e.clientY })}
                          >
                            <Smile size={14} />
                          </button>
                        </div>

                        {/* Reactions list */}
                        {msg.reactions && msg.reactions.length > 0 && (
                          <div className={`chat-msg-reactions${isSelf ? ' chat-msg-reactions--self' : ''}`}>
                            {Object.entries(
                              msg.reactions.reduce((acc, r) => {
                                acc[r.emoji] = acc[r.emoji] || [];
                                acc[r.emoji].push(r);
                                return acc;
                              }, {} as Record<string, typeof msg.reactions>)
                            ).map(([emoji, reacts]) => {
                              const hasReacted = reacts.some((r) => r.userId === myId);
                              return (
                                <button
                                  key={emoji}
                                  className={`chat-reaction-badge${hasReacted ? ' chat-reaction-badge--active' : ''}`}
                                  onClick={() => handleToggleReaction(msg.id, emoji)}
                                  title={reacts.map((r) => r.user.name).join(', ')}
                                >
                                  <span className="chat-reaction-emoji">{emoji}</span>
                                  <span className="chat-reaction-count">{reacts.length}</span>
                                </button>
                              );
                            })}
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

      {/* Reply preview */}
      {replyTo && (
        <div className="chat-reply-preview">
          <div className="chat-reply-preview__info">
            <span className="chat-reply-preview__label">Replying to</span>
            <span className="chat-reply-preview__name">{replyTo.authorId === myId ? 'You' : replyTo.author.name}</span>
            <span className="chat-reply-preview__body">{replyTo.body}</span>
          </div>
          <button className="chat-reply-preview__close" onClick={() => setReplyTo(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Input */}
      <div className="chat-input-area">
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
          <DialogFooter className="pt-4" style={{ gap: 8 }}>
            <button
              type="button"
              className="chat-confirm-btn chat-confirm-btn--cancel"
              onClick={() => setShowClearConfirm(false)}
              disabled={clearing}
            >
              Cancel
            </button>
            <button
              type="button"
              className="chat-confirm-btn chat-confirm-btn--danger"
              onClick={handleClearChat}
              disabled={clearing}
            >
              {clearing ? 'Clearing…' : 'Clear All'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Message context menu */}
      {msgMenu && (
        <MessageContextMenu
          msg={msgMenu.msg}
          menu={{ x: msgMenu.x, y: msgMenu.y }}
          myId={myId}
          onClose={() => setMsgMenu(null)}
          onDeleteForMe={handleDeleteForMe}
          onDeleteForEveryone={handleDeleteForEveryone}
          deleting={deletingMsg}
          onToggleReaction={handleToggleReaction}
        />
      )}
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

// ── Message Context Menu ─────────────────────────────────────────────────────
function MessageContextMenu({
  msg, menu, myId, onClose, onDeleteForMe, onDeleteForEveryone, deleting, onToggleReaction,
}: {
  msg: ChatMessage;
  menu: { x: number; y: number };
  myId: string;
  onClose: () => void;
  onDeleteForMe: (msg: ChatMessage) => void;
  onDeleteForEveryone: (msg: ChatMessage) => void;
  deleting: boolean;
  onToggleReaction: (messageId: string, emoji: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isOwn = msg.authorId === myId;

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  const maxX = window.innerWidth - 220;
  const maxY = window.innerHeight - 180;
  const left = Math.min(menu.x, maxX);
  const top = Math.min(menu.y, maxY);

  const quickEmojis = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

  return (
    <div className="chat-context-overlay" onClick={onClose}>
      <div ref={ref} className="chat-context-menu" style={{ left, top }} onClick={(e) => e.stopPropagation()}>
        <div className="chat-context-reactions">
          {quickEmojis.map((emoji) => {
            const hasReacted = msg.reactions?.some((r) => r.emoji === emoji && r.userId === myId);
            return (
              <button
                key={emoji}
                className="chat-context-reaction-btn"
                style={{ background: hasReacted ? 'rgba(255, 138, 61, 0.2)' : 'none' }}
                onClick={() => {
                  onToggleReaction(msg.id, emoji);
                  onClose();
                }}
              >
                {emoji}
              </button>
            );
          })}
        </div>
        <button
          className="chat-context-menu__item"
          onClick={() => onDeleteForMe(msg)}
          disabled={deleting}
        >
          <Trash2 size={15} />
          <span>{deleting ? 'Deleting…' : 'Delete for me'}</span>
        </button>
        {isOwn && (
          <button
            className="chat-context-menu__item chat-context-menu__item--danger"
            onClick={() => onDeleteForEveryone(msg)}
            disabled={deleting}
          >
            <Trash2 size={15} />
            <span>{deleting ? 'Deleting…' : 'Delete for everyone'}</span>
          </button>
        )}
        <button className="chat-context-menu__item" onClick={onClose}>
          <X size={15} />
          <span>Cancel</span>
        </button>
      </div>
    </div>
  );
}

// ── Context Menu ──────────────────────────────────────────────────────────────
interface ContextMenuState {
  channel: ChatChannelPreview;
  x: number;
  y: number;
}

function ChatContextMenu({
  menu,
  onClose,
  onDelete,
  deleting,
}: {
  menu: ContextMenuState;
  onClose: () => void;
  onDelete: (ch: ChatChannelPreview) => void;
  deleting: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  // Clamp to viewport
  const maxX = window.innerWidth - 200;
  const maxY = window.innerHeight - 120;
  const left = Math.min(menu.x, maxX);
  const top = Math.min(menu.y, maxY);

  return (
    <div className="chat-context-overlay" onClick={onClose}>
      <div
        ref={ref}
        className="chat-context-menu"
        style={{ left, top }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="chat-context-menu__item chat-context-menu__item--danger"
          onClick={() => onDelete(menu.channel)}
          disabled={deleting}
        >
          <Trash2 size={15} />
          <span>{deleting ? 'Deleting…' : 'Delete chat'}</span>
        </button>
        <button className="chat-context-menu__item" onClick={onClose}>
          <X size={15} />
          <span>Cancel</span>
        </button>
      </div>
    </div>
  );
}

// ── Channel Row ───────────────────────────────────────────────────────────────
function ChannelRow({
  ch, active, onClick, onContextMenu,
}: {
  ch: ChatChannelPreview;
  active: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent | React.TouchEvent | { clientX: number; clientY: number }, channel: ChatChannelPreview) => void;
}) {
  const longPressRef = useRef<number>(0);
  const touchPosRef = useRef({ x: 0, y: 0 });

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchPosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    longPressRef.current = setTimeout(() => {
      onContextMenu?.({ clientX: touchPosRef.current.x, clientY: touchPosRef.current.y } as React.MouseEvent, ch);
    }, 500);
  }, [ch, onContextMenu]);

  const handleTouchEnd = useCallback(() => {
    clearTimeout(longPressRef.current);
  }, []);

  const handleTouchMove = useCallback(() => {
    clearTimeout(longPressRef.current);
  }, []);

  return (
    <div
      className={`chat-channel-row${active ? ' chat-channel-row--active' : ''}`}
      onClick={onClick}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e, ch); }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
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
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [deleting, setDeleting] = useState(false);
  const qc = useQueryClient();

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
  const projectChannels = filteredChannels.filter((ch) => ch.type === 'PROJECT');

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

  useEffect(() => {
    if (urlChannelId) {
      if (activeId !== urlChannelId) setActiveId(urlChannelId);
      setMobileView('thread');
      return;
    }

    if (!activeId && channels?.length) {
      setActiveId(channels[0].id);
    }
  }, [activeId, channels, urlChannelId]);

  const handleSelectChannel = useCallback((id: string) => {
    setActiveId(id);
    setMobileView('thread');
  }, []);

  const handleContextMenu = useCallback((e: React.MouseEvent | React.TouchEvent | { clientX: number; clientY: number }, ch: ChatChannelPreview) => {
    if ('preventDefault' in e) e.preventDefault();
    const touch = 'touches' in e ? e.touches[0] : e;
    setContextMenu({ channel: ch, x: touch.clientX, y: touch.clientY });
  }, []);

  const handleDeleteChat = useCallback(async (ch: ChatChannelPreview) => {
    setDeleting(true);
    try {
      await chatApi.leaveChannel(ch.id);
      qc.invalidateQueries({ queryKey: ['chat', 'unread-total'] });
      qc.invalidateQueries({ queryKey: ['chat', 'channels', 'me'] });
      // Navigate away if the deleted channel is currently active
      if (activeId === ch.id) {
        setActiveId(null);
        setMobileView('list');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setDeleting(false);
      setContextMenu(null);
    }
  }, [qc, activeId]);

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
              <div className="chat-search-wrap">
                <input
                  placeholder="Search…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button className="chat-search-clear" onClick={() => setSearch('')}>
                    <X size={14} />
                  </button>
                )}
              </div>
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

              {/* Project channels */}
              {projectChannels.length > 0 && (
                <>
                  <div className="chat-section-label" style={{ marginTop: deptChannels.length ? 8 : 0 }}>Project Channels</div>
                  {projectChannels.map((ch) => (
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
                  <div className="chat-section-label" style={{ marginTop: (deptChannels.length || projectChannels.length) ? 8 : 0 }}>Direct Messages</div>
                  {dmChannels.map((ch) => (
                    <ChannelRow
                      key={ch.id}
                      ch={ch}
                      active={activeId === ch.id}
                      onClick={() => handleSelectChannel(ch.id)}
                      onContextMenu={handleContextMenu}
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

      {/* Context menu */}
      {contextMenu && (
        <ChatContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onDelete={handleDeleteChat}
          deleting={deleting}
        />
      )}
    </div>
  );
}
