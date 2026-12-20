import { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Send, MessageSquare, ArrowLeft, X, Users, Trash2, Paperclip, Pencil, Download, Mic, Loader2, FileText, SmilePlus, Reply, Ban, Pin, Plus, Check, LogOut } from 'lucide-react';
import { uploadApi } from '../../api/upload';
import { conversationsApi, type Conversation, type MessageData } from '../../api/conversations';
import { chatApi, type MessageableUser } from '../../api/chat';
import { useChat } from '../../context/SocketContext';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../ui/GAvatar';
import { GModal } from '../ui/GModal';
import { formatTimeOfDay } from '../../lib/timeFormat';
import { useToast } from '../ui/Toast';
import { presenceApi } from '../../api/presence';
import { linkify } from '../../lib/linkify';
import { ImageLightbox } from '../ui/ImageLightbox';
import { isOnlineFrom, lastSeenLabel } from '../../lib/presence';
import { setViewingConversation } from '../../lib/chatViewing';
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import { createVoiceRecorder, getMicrophoneErrorMessage, getVoiceFileExtension, getVoiceRecordingType, stopRecorderStream } from '../../lib/microphone';
import './ConversationChat.css';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function relativeTime(iso: string) {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString([], { day: '2-digit', month: 'short' });
}

function fmtTime(iso: string) {
  return formatTimeOfDay(iso);
}

// Mobile soft keyboards should use Enter for a newline. Desktop keyboards keep
// Enter-to-send and Shift+Enter-for-newline. `userAgentData.mobile` is preferred
// where available; the UA fallback also covers iPadOS desktop-mode sessions.
function isMobileChatDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData?.mobile) return true;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent)
    || (/Macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1);
}

function dayLabel(iso: string) {
  const d = new Date(iso), now = new Date();
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
}

// Render message text with @mentions highlighted. Mentions are found by
// matching against the passed-in `names` set (case-insensitive, first-name or
// full-name). Kept in one place so bubbles + drafts render mentions identically.
function renderContentWithMentions(text: string, names: Set<string>): React.ReactNode {
  if (!text) return null;
  const parts = text.split(/(@[A-Za-z][A-Za-z'.-]*(?:\s+[A-Za-z][A-Za-z'.-]*)?)/g);
  return parts.map((p, i) => {
    // Non-mention segments still get URLs linked — a pasted link in a message
    // was previously plain text you had to select and copy by hand.
    if (!p.startsWith('@')) return <span key={i}>{linkify(p)}</span>;
    const raw = p.slice(1).toLowerCase();
    // Accept a match on first-name OR full-name
    const isMention = names.has(raw) || Array.from(names).some((n) => n.split(/\s+/)[0] === raw);
    if (!isMention) return p;
    return <span key={i} className="wc-mention">{p}</span>;
  });
}

function sortAndGroupByDay(msgs: MessageData[]) {
  // Sort chronologically first — critical to avoid duplicate date separators
  const sorted = [...msgs]
    .filter((m) => !m.deleted)
    .sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  const result: { label: string; items: MessageData[] }[] = [];
  let last = '';
  for (const m of sorted) {
    const lbl = dayLabel(m.createdAt);
    if (lbl !== last) { result.push({ label: lbl, items: [] }); last = lbl; }
    result[result.length - 1].items.push(m);
  }
  return result;
}

// ─── Bubble ──────────────────────────────────────────────────────────────────

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface BubbleProps {
  msg: MessageData;
  isSelf: boolean;
  showName: boolean;
  onReply: (m: MessageData) => void;
  onEdit: (m: MessageData) => void;
  pending?: boolean;
  userId: string;
  userNames: Map<string, string>;
  mentionNames: Set<string>;
  seen?: boolean;
  seenByNames?: string;
  seenByCount?: number;
  onReact: (messageId: string, emoji: string) => void;
  onDelete: (messageId: string, scope: 'me' | 'everyone') => void;
  onImageClick: (url: string) => void;
  onPin: (messageId: string) => void;
}
const Bubble = memo(({ msg, isSelf, showName, onReply, onEdit, pending, userId, userNames, mentionNames, seen, seenByNames, seenByCount, onReact, onDelete, onImageClick, onPin }: BubbleProps) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleteMenuOpen, setDeleteMenuOpen] = useState(false);
  // Tap/click reveals the action bar on touch devices (hover reveals it on desktop).
  const [showActions, setShowActions] = useState(false);
  // On touch devices, tapping a reaction chip opens this instead of toggling it.
  const [reactionMenu, setReactionMenu] = useState<string | null>(null);
  // Reactions are persisted on the message itself (server-backed).
  const reactions = (msg.reactions ?? {}) as Record<string, string[]>;
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen && !showActions && !deleteMenuOpen && !reactionMenu) return;
    const handler = (e: MouseEvent) => {
      // Click outside the whole bubble → close everything.
      if (bubbleRef.current && !bubbleRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
        setShowActions(false);
        setDeleteMenuOpen(false);
        setReactionMenu(null);
        return;
      }
      // Inside the bubble but outside the emoji picker → just close the picker.
      if (
        pickerRef.current && !pickerRef.current.contains(e.target as Node) &&
        triggerRef.current && !triggerRef.current.contains(e.target as Node)
      ) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [pickerOpen, showActions, deleteMenuOpen, reactionMenu]);

  const handleReact = (emoji: string) => {
    setPickerOpen(false);
    setShowActions(false);
    setReactionMenu(null);
    onReact(msg.id, emoji);
  };

  // Hover reveals who reacted on desktop; touch devices have no hover, so a tap
  // opens a small list instead of instantly toggling the reaction.
  const handleReactionChipClick = (emoji: string) => {
    const touchOnly = typeof window !== 'undefined'
      && window.matchMedia('(hover: none)').matches;
    if (!touchOnly) {
      handleReact(emoji);
      return;
    }
    setPickerOpen(false);
    setDeleteMenuOpen(false);
    setReactionMenu((current) => (current === emoji ? null : emoji));
  };

  // Tap the bubble (not a button/link/audio) to toggle the action bar on mobile.
  const handleBubbleClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, a, audio, .wc-att-audio, .wc-hover-bar, .wc-picker, .wc-reaction-who')) return;
    setShowActions((s) => !s);
  };

  const reactionEntries = Object.entries(reactions)
    .filter(([, users]) => users.length > 0)
    .map(([emoji, users]) => {
      const names = users.map((id) => (id === userId ? 'You' : userNames.get(id) ?? 'Former member'));
      const who = names.length <= 3
        ? names.join(', ')
        : `${names.slice(0, 3).join(', ')} +${names.length - 3} more`;
      return { emoji, users, names, who };
    });
  const openReaction = reactionMenu
    ? reactionEntries.find((entry) => entry.emoji === reactionMenu) ?? null
    : null;

  // Deleted messages are completely omitted from view.
  if (msg.deleted) {
    return null;
  }

  const anyMenuOpen = pickerOpen || deleteMenuOpen || showActions || reactionMenu !== null;

  return (
    <div className={`wc-row ${isSelf ? 'wc-row--self' : ''}${anyMenuOpen ? ' wc-row--active' : ''}`}>
      <div ref={bubbleRef} onClick={handleBubbleClick} className={`wc-bubble ${isSelf ? 'wc-bubble--self' : ''} ${pending ? 'wc-bubble--pending' : ''}`}>
        {showName && !isSelf && msg.sender?.name && (
          <span className="wc-sender">{msg.sender.name}</span>
        )}
        {msg.replyTo && (
          <div className="wc-quote">
            <span className="wc-quote__sender">
              {msg.replyTo.senderId === userId ? 'You' : 'Reply'}
            </span>
            <span className="wc-quote__text">{msg.replyTo.content}</span>
          </div>
        )}
        {msg.pinned && (
          <div style={{ fontSize: 10, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4, fontWeight: 500 }}>
            <Pin size={10} /> Pinned
          </div>
        )}
        {msg.content && <p className="wc-text">{renderContentWithMentions(msg.content, mentionNames)}</p>}
        {msg.attachments?.map((a, i) => {
          if (a.type?.startsWith('image/')) {
            return (
              <button key={i} type="button" className="wc-att-img" onClick={() => onImageClick(a.url)}>
                <img src={a.url} alt={a.name} loading="lazy" />
              </button>
            );
          }
          if (a.type?.startsWith('audio/')) {
            return <audio key={i} className="wc-att-audio" controls preload="none" src={a.url} />;
          }
          return (
            <div key={i} className="wc-att-file">
              <span className="wc-att-file__icon"><FileText size={16} /></span>
              <span className="wc-att-file__name">{a.name}</span>
              <a href={a.url} download target="_blank" rel="noopener noreferrer" className="wc-att-file__dl" title="Download">
                <Download size={14} />
              </a>
            </div>
          );
        })}
        <div className="wc-meta">
          {msg.editedAt && <span className="wc-edited">edited</span>}
          <span className="wc-time">{fmtTime(msg.createdAt)}</span>
          {isSelf && (() => {
            const readCount = seenByCount ?? 0;
            // A group message is "seen" once at least one other member reads it.
            const read = seen || readCount > 0;
            const title = pending
              ? 'Sending'
              : seenByNames
                ? `Seen by ${seenByNames}`
                : read ? 'Seen' : 'Sent';
            return (
              <span className={`wc-tick${read ? ' wc-tick--seen' : ''}`} title={title}>
                {pending ? '🕐' : read ? '✓✓' : '✓'}
                {!pending && readCount > 0 && (
                  <span className="wc-tick__count">{readCount}</span>
                )}
              </span>
            );
          })()}
        </div>

        {/* Reaction chips */}
        {reactionEntries.length > 0 && (
          <div className="wc-reactions">
            {reactionEntries.map(({ emoji, users, who }) => {
              const mine = users.includes(userId);
              const menuOpen = reactionMenu === emoji;
              return (
                <button
                  key={emoji}
                  className={`wc-reaction-chip ${mine ? 'wc-reaction-chip--mine' : ''}${menuOpen ? ' wc-reaction-chip--open' : ''}`}
                  onClick={() => handleReactionChipClick(emoji)}
                  aria-label={`${emoji} reaction from ${who}`}
                  aria-haspopup="dialog"
                  aria-expanded={menuOpen}
                  data-reaction-who={who}
                >
                  {emoji}
                  {users.length > 1 && <span className="wc-reaction-chip__count">{users.length}</span>}
                </button>
              );
            })}
            {openReaction && (
              <div
                className={`wc-reaction-who${isSelf ? ' wc-reaction-who--self' : ''}`}
                role="dialog"
                aria-label={`Reactions from ${openReaction.who}`}
              >
                <p className="wc-reaction-who__names">
                  {openReaction.names.join(', ')}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Reaction picker */}
        {pickerOpen && (
          <div className="wc-picker" ref={pickerRef}>
            {QUICK_EMOJIS.map(e => (
              <button key={e} onClick={() => handleReact(e)}>{e}</button>
            ))}
          </div>
        )}

        {/* Action toolbar (top of bubble) */}
        {!pending && (
          <div className={`wc-hover-bar${showActions ? ' wc-hover-bar--open' : ''}`}>
          <button
            ref={triggerRef}
            className="wc-hover-bar__btn"
            onClick={() => setPickerOpen(o => !o)}
            title="React"
          ><SmilePlus size={15} /></button>
            <button className="wc-hover-bar__btn" onClick={() => onReply(msg)} title="Reply"><Reply size={15} /></button>
            <button className="wc-hover-bar__btn" onClick={() => onPin(msg.id)} title={msg.pinned ? "Unpin" : "Pin"}>
              <Pin size={14} fill={msg.pinned ? "currentColor" : "none"} />
            </button>
            {isSelf && msg.content && (
              <button className="wc-hover-bar__btn" onClick={() => onEdit(msg)} title="Edit">
                <Pencil size={14} />
              </button>
            )}
            <div style={{ position: 'relative', display: 'flex' }}>
              <button
                className="wc-hover-bar__btn wc-hover-bar__btn--danger"
                onClick={() => setDeleteMenuOpen((o) => !o)}
                title="Delete"
              >
                <Trash2 size={13} />
              </button>
              {deleteMenuOpen && (
                <div className={`wc-delete-menu${isSelf ? ' wc-delete-menu--self' : ''}`}>
                  <button onClick={() => { setDeleteMenuOpen(false); setShowActions(false); onDelete(msg.id, 'me'); }}>
                    Delete for me
                  </button>
                  {isSelf && (
                    <button
                      className="wc-delete-menu__danger"
                      onClick={() => { setDeleteMenuOpen(false); setShowActions(false); onDelete(msg.id, 'everyone'); }}
                    >
                      Delete for everyone
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});


// ─── Confirm Dialog ──────────────────────────────────────────────────────────

function Confirm({ onOk, onCancel }: { onOk: () => void; onCancel: () => void }) {
  return (
    <div className="wc-overlay" onClick={onCancel}>
      <div className="wc-dialog" onClick={e => e.stopPropagation()}>
        <h4>Clear chat?</h4>
        <p>This will hide all messages in this conversation from you only. Other participants will still see them. New messages will appear normally.</p>
        <div className="wc-dialog__btns">
          <button className="wc-btn wc-btn--ghost" onClick={onCancel}>Cancel</button>
          <button className="wc-btn wc-btn--danger" onClick={onOk}>Clear Chat</button>
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

interface OptMsg extends MessageData { _tmp: true }

export default function ConversationChat({ basePath }: { basePath: string }) {
  const { channelId: convId } = useParams<{ channelId: string }>();
  useClearEntityNotifications(convId);
  const nav = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { chatSend, chatTyping, chatMarkRead, typingUsers } = useChat();
  const toast = useToast();

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageData | null>(null);
  const [editing, setEditing] = useState<MessageData | null>(null);
  const [q, setQ] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  
  // Search & Pins State
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPinned, setShowPinned] = useState(false);
  
  const [optMsgs, setOptMsgs] = useState<OptMsg[]>([]);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; convId: string } | null>(null);

  // Group chat state
  const [showGroupCreate, setShowGroupCreate] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupMemberQuery, setGroupMemberQuery] = useState('');
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([]);
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);
  const [groupNameEdit, setGroupNameEdit] = useState('');
  const [addMemberQuery, setAddMemberQuery] = useState('');
  const [groupBusy, setGroupBusy] = useState(false);

  // Attachments + voice recording
  const [pendingAtts, setPendingAtts] = useState<{ url: string; type: string; name: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragDepth = useRef(0);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardRef = useRef(false);

  // Mention autocomplete state
  const [mentionState, setMentionState] = useState<{ query: string; caret: number } | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);

  const msgListRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const atBottom = useRef(true);
  const typingT = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Queries ───────────────────────────────────────────────────
  const { data: convListRes } = useQuery({
    queryKey: ['conversations'],
    queryFn: conversationsApi.getList,
    // Realtime patches this cache directly on each message; the poll is only a
    // safety net for missed events, so it doesn't need to be aggressive.
    // 30s was the sole update path for the sidebar before that patch existed.
    refetchInterval: 15000,
    staleTime: 8000,
  });


  const { data: membersRaw } = useQuery({
    queryKey: ['chat-members'],
    queryFn: chatApi.getMessageableUsers,
    staleTime: 60000,
  });

  const { data: msgsRes, isLoading: msgsLoading, isFetching: msgsFetching } = useQuery({
    queryKey: ['conversation-messages', convId],
    queryFn: () => conversationsApi.getMessages(convId!),
    enabled: !!convId,
    // Poll the open conversation as a reliable fallback for new messages AND
    // edits: Supabase realtime only fires if the `messages` table has
    // replication enabled, which can't be guaranteed. This keeps the chat box
    // live within a few seconds even when realtime events never arrive. The
    // realtime handler below still patches instantly when it does work.
    // Pauses automatically when the tab is in the background.
    staleTime: 3000,
    refetchInterval: 4000,
    gcTime: 5 * 60000,
  });

  const { data: searchRes, isFetching: searchFetching } = useQuery({
    queryKey: ['conversation-search', convId, searchQuery],
    queryFn: () => conversationsApi.searchMessages(convId!, searchQuery),
    enabled: !!convId && searchQuery.length >= 2,
    staleTime: 60000,
  });

  const { data: pinnedRes, isLoading: pinnedLoading } = useQuery({
    queryKey: ['conversation-pinned', convId],
    queryFn: () => conversationsApi.getPinnedMessages(convId!),
    enabled: !!convId && showPinned,
    staleTime: 10000,
  });


  // ── Derived data ──────────────────────────────────────────────
  // convListRes is an AxiosResponse — .data is the array. Guard with an
  // Array check rather than `?? []`: an optimistic cache write can leave a
  // bare array here instead of the response envelope, and `.data` on an array
  // is undefined, which silently emptied the list.
  const convArr: Conversation[] = Array.isArray(convListRes)
    ? (convListRes as Conversation[])
    : convListRes?.data ?? [];
  // membersRaw: chatApi.getMessageableUsers already unwraps .data inside the fn
  const memberArr: MessageableUser[] = Array.isArray(membersRaw) ? membersRaw : [];

  const convInList = useMemo(() => convArr.find(c => c.id === convId), [convArr, convId]);

  // Fallback fetch for a conversation that isn't in the list: just created, or
  // deep-linked, or hidden from the list by `deletedBy`. GET /:id is not
  // filtered the way the list is, so this always resolves an identity and the
  // header never has to render a placeholder name.
  const { data: convDirect } = useQuery({
    queryKey: ['conversation', convId],
    queryFn: () => conversationsApi.getById(convId!).then(r => r.data),
    enabled: !!convId && !convInList,
    staleTime: 30_000,
  });

  const activeConv = convInList ?? (convDirect?.id === convId ? convDirect : undefined);

  // msgsRes is an AxiosResponse — .data.messages is the array
  const serverMsgs: MessageData[] = msgsRes?.data?.messages ?? [];

  const allMsgs = useMemo(() => {
    // Remove optimistic msgs that have been confirmed by the server:
    // Match by senderId + content + same conversation (real ID is a CUID, not tmp-*)
    const fresh = optMsgs.filter(opt =>
      !serverMsgs.some(
        m =>
          m.senderId === opt.senderId &&
          m.content === opt.content &&
          m.conversationId === opt.conversationId
      )
    );
    return [...serverMsgs, ...fresh];
  }, [serverMsgs, optMsgs]);

  const groups = useMemo(() => sortAndGroupByDay(allMsgs), [allMsgs]);

  // Every image in the thread, oldest first, so the viewer's arrows and
  // thumbnail strip can move through them rather than showing one in isolation.
  const threadImages = useMemo(
    () =>
      allMsgs
        .flatMap((m) => m.attachments ?? [])
        .filter((a) => a.type?.startsWith('image/'))
        .map((a) => ({ url: a.url, name: a.name })),
    [allMsgs],
  );
  const lightboxIndex = useMemo(
    () => (lightbox ? threadImages.findIndex((i) => i.url === lightbox) : -1),
    [lightbox, threadImages],
  );

  const isDept = activeConv?.type === 'department';
  const isGroupChat = activeConv?.type === 'group';
  const isDirectChat = !isDept && !isGroupChat;
  const otherUser = isDirectChat ? activeConv?.otherUsers?.[0] : undefined;

  const canCreateGroups = !!user && !user.isSupportAgent && !user.isCoLeader && (
    user.role === 'CEO' || user.role === 'MD' || user.role === 'LEADER' ||
    user.isOM === true || user.isSubOM === true
  );
  const isGroupCreator = !!isGroupChat && !!user && activeConv?.createdById === user.id;
  const isGroupAdmin = !!isGroupChat && !!user && (
    isGroupCreator || (activeConv?.admins ?? []).includes(user.id)
  );

  // Live presence for the open 1:1 chat — polled so the header's online /
  // last-seen stays current without a socket connection.
  const { data: livePresence } = useQuery({
    queryKey: ['presence', otherUser?.id],
    queryFn: () => presenceApi.get([otherUser!.id]).then((r) => r.data),
    enabled: !!otherUser?.id && isDirectChat,
    refetchInterval: 30_000,
  });
  const partnerLastSeen =
    (otherUser?.id ? livePresence?.[otherUser.id] : null) ?? otherUser?.lastSeenAt ?? null;

  // The DM partner's last-read time — a message I sent is "seen" once this is
  // at or after that message's timestamp.
  const partnerReadAt =
    isDirectChat && otherUser?.id ? activeConv?.readReceipts?.[otherUser.id] ?? null : null;

  // Group read receipts: each other member's last-read time, resolved once per
  // conversation render so per-message checks are just timestamp comparisons.
  const groupReaders = useMemo<{ name: string; at: number }[]>(() => {
    if (!isGroupChat) return [];
    const receipts = (activeConv?.readReceipts ?? {}) as Record<string, string>;
    return (activeConv?.otherUsers ?? []).flatMap((member) => {
      const at = receipts[member.id] ? new Date(receipts[member.id]).getTime() : NaN;
      return Number.isNaN(at) ? [] : [{ name: member.name, at }];
    });
  }, [isGroupChat, activeConv]);

  // Toggle a reaction on a message — optimistic cache update + persisted API call.
  const handleMsgReact = useCallback(async (messageId: string, emoji: string) => {
    if (!convId) return;
    const myId = user?.id ?? '';
    qc.setQueryData(['conversation-messages', convId], (old: any) => {
      if (!old?.data?.messages) return old;
      return {
        ...old,
        data: {
          ...old.data,
          messages: old.data.messages.map((m: MessageData) => {
            if (m.id !== messageId) return m;
            const reactions: Record<string, string[]> = { ...(m.reactions ?? {}) };
            const users = new Set(reactions[emoji] ?? []);
            if (users.has(myId)) users.delete(myId);
            else users.add(myId);
            if (users.size === 0) delete reactions[emoji];
            else reactions[emoji] = [...users];
            return { ...m, reactions };
          }),
        },
      };
    });
    try {
      await conversationsApi.reactToMessage(convId, messageId, emoji);
    } catch {
      qc.invalidateQueries({ queryKey: ['conversation-messages', convId] });
    }
  }, [convId, user?.id, qc]);

  // Toggle pin on a message
  const handleMsgPin = useCallback(async (messageId: string) => {
    if (!convId) return;
    // Optimistic cache update
    qc.setQueryData(['conversation-messages', convId], (old: any) => {
      if (!old?.data?.messages) return old;
      return {
        ...old,
        data: {
          ...old.data,
          messages: old.data.messages.map((m: MessageData) => {
            if (m.id !== messageId) return m;
            return { ...m, pinned: !m.pinned };
          }),
        },
      };
    });
    try {
      await conversationsApi.togglePinMessage(convId, messageId);
      qc.invalidateQueries({ queryKey: ['conversation-pinned', convId] });
    } catch {
      qc.invalidateQueries({ queryKey: ['conversation-messages', convId] });
    }
  }, [convId, qc]);

  // Delete a message ('me' hides it for you; 'everyone' removes it permanently for all).
  const handleMsgDelete = useCallback(async (messageId: string, scope: 'me' | 'everyone') => {
    if (!convId) return;
    qc.setQueryData(['conversation-messages', convId], (old: any) => {
      if (!old?.data?.messages) return old;
      const messages = old.data.messages.filter((m: MessageData) => m.id !== messageId);
      return { ...old, data: { ...old.data, messages } };
    });
    try {
      if (scope === 'everyone') {
        await conversationsApi.deleteMessage(convId, messageId);
        qc.invalidateQueries({ queryKey: ['conversations'] });
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'all'] });
      } else {
        await conversationsApi.deleteMessageForMe(convId, messageId);
        qc.invalidateQueries({ queryKey: ['conversations'] });
      }
    } catch {
      qc.invalidateQueries({ queryKey: ['conversation-messages', convId] });
      toast.error('Failed to delete the message.');
    }
  }, [convId, qc, toast]);

  // Participants of the active conversation (for @mention suggestions + rendering).
  // Excludes me — I can't mention myself.
  const participants = useMemo(
    () => (activeConv?.otherUsers ?? []).filter((u) => u.id !== user?.id),
    [activeConv, user?.id],
  );
  const chatUserNames = useMemo(() => {
    const names = new Map<string, string>();
    if (user) names.set(user.id, user.name);
    for (const p of activeConv?.otherUsers ?? []) names.set(p.id, p.name);
    return names;
  }, [activeConv, user]);
  const mentionNames = useMemo(() => new Set(participants.map((p) => p.name.toLowerCase())), [participants]);
  const mentionMatches = useMemo(() => {
    if (!mentionState) return [];
    const q = mentionState.query.toLowerCase();
    const list = q
      ? participants.filter((p) => p.name.toLowerCase().includes(q))
      : participants;
    return list.slice(0, 6);
  }, [mentionState, participants]);
  // Checks every participant, not just the first. The old version keyed on
  // otherUser only, so typing never registered in a department conversation
  // unless the one person it happened to pick was the one typing.
  const typingParticipant = useMemo(
    () => (convId ? participants.find((p) => typingUsers[`${convId}:${p.id}`]) : undefined),
    [convId, participants, typingUsers],
  );
  const isTyping = !!typingParticipant;
  const typingName = typingParticipant?.name;

  // Group settings need the current user too: enrichConversation intentionally
  // excludes me from otherUsers, so build a complete participant list here.
  const groupMembers = useMemo(() => {
    if (!isGroupChat) return [];
    return (activeConv?.participants ?? []).map((id) => {
      if (id === user?.id) {
        return {
          id,
          name: user.name,
          avatarUrl: user.avatarUrl ?? null,
          role: user.role,
        };
      }
      return activeConv?.otherUsers?.find((u) => u.id === id);
    }).filter((m): m is NonNullable<typeof m> => !!m);
  }, [isGroupChat, activeConv, user]);

  const groupPickerCandidates = useMemo(() =>
    memberArr.filter((m) =>
      !selectedGroupMembers.includes(m.id) &&
      (!groupMemberQuery || m.name.toLowerCase().includes(groupMemberQuery.toLowerCase())),
    ),
  [memberArr, selectedGroupMembers, groupMemberQuery]);

  const addableGroupMembers = useMemo(() =>
    memberArr.filter((m) =>
      !(activeConv?.participants ?? []).includes(m.id) &&
      (!addMemberQuery || m.name.toLowerCase().includes(addMemberQuery.toLowerCase())),
    ),
  [memberArr, activeConv, addMemberQuery]);

  const filteredConvs = useMemo(() => {
    const filtered = convArr.filter(c => {
      if (!q) return true;
      const name = c.name ?? c.department?.name ?? c.otherUsers?.[0]?.name ?? '';
      return name.toLowerCase().includes(q.toLowerCase());
    });
    // Sort: conversations with messages first, then by updatedAt desc
    return filtered.sort((a, b) => {
      const ta = new Date(a.updatedAt).getTime();
      const tb = new Date(b.updatedAt).getTime();
      return tb - ta;
    });
  }, [convArr, q]);

  const filteredMembers = useMemo(() =>
    memberArr.filter(m => !q || m.name.toLowerCase().includes(q.toLowerCase())),
    [memberArr, q]);

  /**
   * Everyone you can message who has no conversation row yet.
   *
   * The inbox lists people, not just conversations. That removes the "New Chat"
   * step, and it means a contact can never go missing from the sidebar because
   * of conversation-level state — which is what made freshly-messaged people
   * vanish while still being reachable by URL.
   *
   * Who appears is decided server-side by /api/chat/users: own department for
   * TEAM and LEADER, everyone for CEO, MD, OM and Sub-OM.
   */
  const contactsWithoutConv = useMemo(() => {
    const linked = new Set<string>();
    for (const c of convArr) {
      // DMs only. A department conversation carries every member of the
      // department as a participant, so counting group threads here hid each
      // of those people's individual contact row — an OM saw the whole company
      // except their own department.
      if (c.type !== 'dm') continue;
      for (const ou of c.otherUsers ?? []) linked.add(ou.id);
    }
    return filteredMembers.filter(m => m.id !== user?.id && !linked.has(m.id));
  }, [filteredMembers, convArr, user?.id]);

  // ── Scroll ────────────────────────────────────────────────────
  const scrollBot = useCallback((smooth = false) => {
    const el = msgListRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // When switching conversations, reset state and mark that we should land at
  // the bottom. The actual scroll happens once messages are rendered (below).
  const initialScrollDone = useRef<string | null>(null);
  useEffect(() => {
    atBottom.current = true;
    initialScrollDone.current = null;
    setOptMsgs([]);
    setReplyTo(null);
    setEditing(null);
    setText('');
    setShowGroupSettings(false);
    setGroupNameEdit('');
    setAddMemberQuery('');
  }, [convId]);

  // Snap to the latest message once per conversation when messages are ready.
  // Double-rAF lets layout settle (text wrapping, lazy images, fonts) so we
  // land at the true bottom instead of slightly above it. Runs only for the
  // initial open (not on every new incoming message).
  useEffect(() => {
    if (!convId || msgsLoading) return;
    if (initialScrollDone.current === convId) return;
    initialScrollDone.current = convId;
    atBottom.current = true;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      scrollBot(false);
      raf2 = requestAnimationFrame(() => scrollBot(false));
    });
    // One more pass after a short delay for late-loading images/media.
    const t = setTimeout(() => scrollBot(false), 120);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(t);
    };
  }, [convId, msgsLoading, serverMsgs.length, scrollBot]);

  // Keep pinned to bottom when new messages arrive (only if already there).
  useEffect(() => { if (atBottom.current) scrollBot(true); }, [allMsgs.length, scrollBot]);

  // When media (images) inside the thread finishes loading, re-snap if the
  // user is already at the bottom so late layout growth doesn't leave them
  // stranded above the newest messages.
  const onMsgsMediaLoad = useCallback((e: React.SyntheticEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (atBottom.current && (tag === 'IMG' || tag === 'VIDEO')) {
      scrollBot(false);
    }
  }, [scrollBot]);

  const onScroll = useCallback(() => {
    if (!msgListRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = msgListRef.current;
    atBottom.current = scrollHeight - scrollTop - clientHeight < 60;
  }, []);

  // ── Mark read & Active conversation viewing heartbeat ─────────
  // Keyed on newest message. Marking read sets last-read time on the server to hold
  // presence, auto-clears chat notifications, and suppresses toasts/push while watching.
  const newestMsgId = serverMsgs.length ? serverMsgs[serverMsgs.length - 1]?.id : undefined;
  useEffect(() => {
    if (!convId || !activeConv) return;

    setViewingConversation(convId);

    const ping = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      chatMarkRead(convId);
    };

    ping();
    // Heartbeat every 20s to hold presence on server and suppress notifications
    const timer = setInterval(ping, 20_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        ping();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      setViewingConversation(null);
    };
  }, [convId, activeConv, newestMsgId, chatMarkRead]);

  // ── Real-time handler ─────────────────────────────────────────
  useEffect(() => {
    const handler = (e: Event) => {
      const { conversationId: cid, message } = (e as CustomEvent).detail;

      if (message?.deleted) {
        qc.setQueryData(['conversation-messages', cid], (old: any) => {
          if (!old?.data) return old;
          const prev: MessageData[] = old.data.messages ?? [];
          return { ...old, data: { ...old.data, messages: prev.filter((m) => m.id !== message.id) } };
        });
        qc.invalidateQueries({ queryKey: ['conversations'] });
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
        qc.invalidateQueries({ queryKey: ['notifications', 'all'] });
        return;
      }

      qc.setQueryData(['conversation-messages', cid], (old: any) => {
        // Only patch a conversation that's already been loaded. Seeding a cache
        // for an unopened conversation is harmful: the messages query uses
        // staleTime Infinity, so opening it later would show just this one
        // message and never refetch the real history.
        if (!old?.data) return old;
        const prev: MessageData[] = old.data.messages ?? [];
        const exists = prev.some(m => m.id === message.id);
        const updated = exists
          ? prev.map(m => m.id === message.id ? message : m)
          : [...prev, message];
        return { ...old, data: { ...old.data, messages: updated } };
      });

      // Patch the sidebar in the same tick. Previously only the message cache
      // was updated, so the row's preview text and ordering waited on the
      // conversations poll — up to 30s of staleness on an open chat.
      qc.setQueryData(['conversations'], (old: any) => {
        const list: Conversation[] = Array.isArray(old) ? old : old?.data ?? [];
        const idx = list.findIndex(c => c.id === cid);
        if (idx === -1) return old;
        const updated = [...list];
        const [conv] = updated.splice(idx, 1);
        updated.unshift({
          ...conv,
          lastMessage: {
            content: message.content ?? '',
            senderId: message.senderId,
            createdAt: message.createdAt,
          },
          updatedAt: message.createdAt,
        } as Conversation);
        return old && !Array.isArray(old) ? { ...old, data: updated } : { data: updated };
      });

      // Clear matching optimistic messages (matched by content+sender, not tempId)
      setOptMsgs(prev =>
        prev.filter(
          o =>
            !(o.senderId === message.senderId &&
              o.content === message.content &&
              o.conversationId === message.conversationId)
        )
      );
    };

    const deleteHandler = (e: Event) => {
      const { conversationId: cid, messageId } = (e as CustomEvent).detail;
      if (cid) {
        qc.setQueryData(['conversation-messages', cid], (old: any) => {
          if (!old?.data) return old;
          const prev: MessageData[] = old.data.messages ?? [];
          return { ...old, data: { ...old.data, messages: prev.filter((m) => m.id !== messageId) } };
        });
      }
      qc.invalidateQueries({ queryKey: ['conversations'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
      qc.invalidateQueries({ queryKey: ['notifications', 'all'] });
    };

    window.addEventListener('chat:message', handler);
    window.addEventListener('chat:message-deleted', deleteHandler);
    return () => {
      window.removeEventListener('chat:message', handler);
      window.removeEventListener('chat:message-deleted', deleteHandler);
    };
  }, [qc]);

  // ── Input ─────────────────────────────────────────────────────

  // Detects the @-mention token the caret is currently sitting inside.
  // Returns { query, caret: position-of-@ } or null when the caret isn't
  // inside a mention token. Considered "inside" if we find an unbroken
  // sequence of allowed chars right before the caret preceded by "@" at
  // either start-of-string or a whitespace char.
  const detectMention = (value: string, caret: number): { query: string; caret: number } | null => {
    const upToCaret = value.slice(0, caret);
    const m = upToCaret.match(/(?:^|\s)@([A-Za-z][A-Za-z'.-]*)?$/);
    if (!m) return null;
    return { query: m[1] ?? '', caret: caret - (m[1]?.length ?? 0) - 1 };
  };

  const onTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setText(value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 130)}px`;

    // Mention detection
    const detected = detectMention(value, el.selectionStart ?? value.length);
    setMentionState(detected);
    setMentionIdx(0);

    if (!convId) return;
    chatTyping(convId, true);
    if (typingT.current) clearTimeout(typingT.current);
    typingT.current = setTimeout(() => chatTyping(convId, false), 1500);
  };

  const insertMention = useCallback((name: string) => {
    if (!mentionState) return;
    const before = text.slice(0, mentionState.caret);
    // Skip past the @word that's currently being typed
    const after = text.slice(mentionState.caret).replace(/^@[A-Za-z][A-Za-z'.-]*/, '');
    // Only the first name — natural in chat and keeps parser simple.
    const firstName = name.split(/\s+/)[0];
    const token = `@${firstName} `;
    const next = before + token + after;
    setText(next);
    setMentionState(null);
    // Restore caret + textarea height on next tick.
    requestAnimationFrame(() => {
      const el = taRef.current;
      if (el) {
        const pos = (before + token).length;
        el.focus();
        el.setSelectionRange(pos, pos);
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 130)}px`;
      }
    });
  }, [mentionState, text]);

  // ── Edit an already-sent message ──────────────────────────────
  const startEdit = useCallback((m: MessageData) => {
    setReplyTo(null);
    setEditing(m);
    setText(m.content ?? '');
    setTimeout(() => {
      const ta = taRef.current;
      if (ta) {
        ta.focus();
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(ta.scrollHeight, 130)}px`;
      }
    }, 0);
  }, []);

  const cancelEdit = useCallback(() => {
    setEditing(null);
    setText('');
    if (taRef.current) taRef.current.style.height = 'auto';
  }, []);

  const startReply = useCallback((m: MessageData) => {
    setEditing(null);
    setReplyTo(m);
  }, []);

  const saveEdit = useCallback(async (msgId: string, newContent: string) => {
    if (!convId) return;
    try {
      const res = await conversationsApi.editMessage(convId, msgId, newContent);
      const updated = res.data;
      qc.setQueryData(['conversation-messages', convId], (old: any) => {
        const prev: MessageData[] = old?.data?.messages ?? [];
        const messages = prev.map(m => (m.id === msgId ? { ...m, ...updated } : m));
        return old?.data
          ? { ...old, data: { ...old.data, messages } }
          : { data: { messages, nextCursor: null } };
      });
    } catch { toast.error('Failed to edit message'); }
  }, [convId, qc, toast]);

  const onSend = useCallback(() => {
    if (!convId || !user) return;
    const trimmed = text.trim();

    // Editing mode: save the edit instead of sending a new message
    if (editing) {
      if (!trimmed) return;
      const id = editing.id;
      setEditing(null);
      setText('');
      if (taRef.current) taRef.current.style.height = 'auto';
      saveEdit(id, trimmed);
      return;
    }

    const atts = pendingAtts;
    if (!trimmed && !replyTo && atts.length === 0) return;

    // Optimistic bubble
    const tmp: OptMsg = {
      _tmp: true, id: `tmp-${Date.now()}`, conversationId: convId,
      senderId: user.id, content: trimmed || null, attachments: atts.length ? atts : null,
      replyTo: replyTo ? { id: replyTo.id, senderId: replyTo.senderId, content: replyTo.content ?? '' } : null,
      deleted: false, deletedFor: [], createdAt: new Date().toISOString(),
      sender: { id: user.id, name: user.name, avatarUrl: user.avatarUrl ?? null },
    };
    setOptMsgs(prev => [...prev, tmp]);
    setText(''); setReplyTo(null); setPendingAtts([]);
    if (taRef.current) taRef.current.style.height = 'auto';
    atBottom.current = true;
    setTimeout(() => scrollBot(true), 30);

    // Send via SocketContext (which POSTs then dispatches chat:message)
    chatSend(
      convId, trimmed || undefined,
      replyTo ? { id: replyTo.id, senderId: replyTo.senderId, content: replyTo.content ?? '' } : null,
      atts.length ? atts : undefined
    );
  }, [convId, text, replyTo, user, chatSend, scrollBot, editing, saveEdit, pendingAtts]);

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Never act on the final Enter that commits IME composition.
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;

    // Mention picker keyboard handling takes precedence.
    if (mentionState && mentionMatches.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIdx((i) => (i + 1) % mentionMatches.length); return; }
      if (e.key === 'ArrowUp')   { e.preventDefault(); setMentionIdx((i) => (i - 1 + mentionMatches.length) % mentionMatches.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionMatches[mentionIdx].name);
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); setMentionState(null); return; }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      // On mobile, leave Enter alone so the textarea inserts a newline and the
      // user sends only with the explicit Send button.
      if (isMobileChatDevice()) return;
      e.preventDefault();
      onSend();
      return;
    }
    if (e.key === 'Escape' && editing) { e.preventDefault(); cancelEdit(); }
  };

  // ── Attachments + voice ────────────────────────────────────────
  const uploadAndQueue = useCallback(async (file: File | Blob, name: string, type: string) => {
    setUploading(true);
    try {
      const res = await uploadApi.uploadFile(file, name);
      setPendingAtts((prev) => [...prev, { url: res.url, type, name: res.name || name }]);
    } catch (err: any) {
      const reason = err?.response?.data?.message;
      toast.error(reason ? `Upload failed: ${reason}` : 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  }, [toast]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // allow re-picking the same file
    for (const f of files) {
      await uploadAndQueue(f, f.name, f.type || 'application/octet-stream');
    }
  };

  /**
   * Paste images, video or files straight into the composer.
   *
   * Screenshots arrive as a clipboard item with no filename, so one is
   * synthesised from the mime subtype — otherwise the upload lands as
   * "blob" with no extension and won't preview.
   */
  const handlePaste = useCallback(async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const fileItems = items.filter((it) => it.kind === 'file');
    if (fileItems.length === 0) return; // plain text paste — leave it alone

    // Only take over the paste once we know there's a file, so pasting text
    // into the middle of a draft still behaves normally.
    e.preventDefault();

    for (const item of fileItems) {
      const file = item.getAsFile();
      if (!file) continue;
      const type = file.type || 'application/octet-stream';
      const ext = type.split('/')[1]?.split('+')[0] ?? 'bin';
      const name = file.name && file.name !== 'image.png'
        ? file.name
        : `pasted-${Date.now()}.${ext}`;
      await uploadAndQueue(file, name, type);
    }
  }, [uploadAndQueue]);

  // ── Drag & drop attachments onto the chat window ───────────────
  const dragHasFiles = useCallback((e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types ?? []).includes('Files'), []);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    dragDepth.current += 1;
    setIsDraggingFile(true);
  }, [dragHasFiles]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, [dragHasFiles]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDraggingFile(false);
  }, [dragHasFiles]);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    dragDepth.current = 0;
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    for (const f of files) {
      await uploadAndQueue(f, f.name, f.type || 'application/octet-stream');
    }
  }, [dragHasFiles, uploadAndQueue]);

  const removePending = (idx: number) => setPendingAtts((prev) => prev.filter((_, i) => i !== idx));

  const startRecording = async () => {
    let rec: MediaRecorder | null = null;
    try {
      const recorder = await createVoiceRecorder();
      rec = recorder;
      const mimeType = getVoiceRecordingType(recorder);
      audioChunksRef.current = [];
      discardRef.current = false;
      recorder.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunksRef.current.push(ev.data); };
      recorder.onstop = async () => {
        stopRecorderStream(recorder);
        setRecording(false);
        if (discardRef.current) { audioChunksRef.current = []; return; }
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          const ext = getVoiceFileExtension(mimeType);
          const name = `voice-${Date.now()}.${ext}`;
          setUploading(true);
          try {
            const res = await uploadApi.uploadFile(blob, name);
            const att = { url: res.url, type: mimeType, name: res.name || name };
            if (!text.trim() && convId) {
              chatSend(convId, undefined, replyTo ? { id: replyTo.id, senderId: replyTo.senderId, content: replyTo.content ?? '' } : null, [att]);
              setReplyTo(null);
            } else {
              setPendingAtts((prev) => [...prev, att]);
            }
          } catch {
            toast.error('Voice note upload failed.');
          } finally {
            setUploading(false);
          }
        }
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
    } catch (error) {
      stopRecorderStream(rec);
      console.error('[ConversationChat] Microphone access failed.', error);
      toast.error(getMicrophoneErrorMessage(error));
    }
  };
  const stopRecording = () => { discardRef.current = false; recorderRef.current?.stop(); };
  const cancelRecording = () => { discardRef.current = true; recorderRef.current?.stop(); };

  // Tick the recording timer while recording.
  useEffect(() => {
    if (!recording) { setRecSeconds(0); return; }
    const t = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);
  const fmtRec = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  // ── Conversation cache helper ─────────────────────────────────
  const upsertConversation = useCallback((conv: Conversation) => {
    // Seed the single-conversation cache too, so the header resolves an
    // identity immediately even if the list write is superseded by an
    // in-flight refetch.
    qc.setQueryData(['conversation', conv.id], conv);
    qc.setQueryData(['conversations'], (old: any) => {
      const list: Conversation[] = Array.isArray(old) ? old : old?.data ?? [];
      const exists = list.some((c) => c.id === conv.id);
      const updated = exists
        ? list.map((c) => (c.id === conv.id ? conv : c))
        : [conv, ...list];
      // Always preserve the response envelope. Returning a bare array when the
      // cache was empty meant the reader's `.data` was undefined, which emptied
      // the list and left the header with no conversation at all.
      return old && !Array.isArray(old) ? { ...old, data: updated } : { data: updated };
    });
  }, [qc]);

  // ── Create DM ─────────────────────────────────────────────────
  const startDm = useCallback(async (pid: string) => {
    try {
      const res = await conversationsApi.createOrGet(pid);
      upsertConversation(res.data);
      nav(`${basePath}/${res.data.id}`);
    } catch { toast.error('Could not start conversation.'); }
  }, [upsertConversation, nav, basePath, toast]);

  // ── Group chats ───────────────────────────────────────────────
  const closeGroupCreate = useCallback(() => {
    setShowGroupCreate(false);
    setGroupNameDraft('');
    setGroupMemberQuery('');
    setSelectedGroupMembers([]);
  }, []);

  const toggleGroupMember = useCallback((id: string) => {
    setSelectedGroupMembers((old) =>
      old.includes(id) ? old.filter((memberId) => memberId !== id) : [...old, id],
    );
  }, []);

  const doCreateGroup = useCallback(async () => {
    const name = groupNameDraft.trim();
    if (!name) { toast.error('Enter a group name.'); return; }
    if (selectedGroupMembers.length === 0) { toast.error('Choose at least one member.'); return; }

    setGroupBusy(true);
    try {
      const res = await conversationsApi.createGroup(name, selectedGroupMembers);
      upsertConversation(res.data);
      closeGroupCreate();
      nav(`${basePath}/${res.data.id}`);
      toast.success('Group created');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not create group.');
    } finally {
      setGroupBusy(false);
    }
  }, [groupNameDraft, selectedGroupMembers, upsertConversation, closeGroupCreate, nav, basePath, toast]);

  const openGroupSettings = useCallback(() => {
    setGroupNameEdit(activeConv?.name ?? '');
    setAddMemberQuery('');
    setConfirmDeleteGroup(false);
    setShowGroupSettings(true);
  }, [activeConv?.name]);

  const doRenameGroup = useCallback(async () => {
    if (!convId) return;
    const name = groupNameEdit.trim();
    if (!name) { toast.error('Enter a group name.'); return; }
    if (name === activeConv?.name) return;

    setGroupBusy(true);
    try {
      const res = await conversationsApi.renameGroup(convId, name);
      upsertConversation(res.data);
      toast.success('Group name updated');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not rename group.');
    } finally {
      setGroupBusy(false);
    }
  }, [convId, groupNameEdit, activeConv?.name, upsertConversation, toast]);

  const doAddGroupMember = useCallback(async (userId: string) => {
    if (!convId) return;
    setGroupBusy(true);
    try {
      const res = await conversationsApi.addGroupMembers(convId, [userId]);
      upsertConversation(res.data);
      toast.success('Member added');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not add member.');
    } finally {
      setGroupBusy(false);
    }
  }, [convId, upsertConversation, toast]);

  const doRemoveGroupMember = useCallback(async (userId: string) => {
    if (!convId) return;
    setGroupBusy(true);
    try {
      const res = await conversationsApi.removeGroupMember(convId, userId);
      upsertConversation(res.data);
      toast.success('Member removed');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not remove member.');
    } finally {
      setGroupBusy(false);
    }
  }, [convId, upsertConversation, toast]);

  const doLeaveGroup = useCallback(async () => {
    if (!convId) return;
    setGroupBusy(true);
    try {
      await conversationsApi.leaveGroup(convId);
      qc.setQueryData(['conversations'], (old: any) => {
        const list: Conversation[] = Array.isArray(old) ? old : old?.data ?? [];
        const updated = list.filter((c) => c.id !== convId);
        return old && !Array.isArray(old) ? { ...old, data: updated } : { data: updated };
      });
      qc.removeQueries({ queryKey: ['conversation', convId] });
      setShowGroupSettings(false);
      nav(basePath);
      toast.success('You left the group');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not leave group.');
    } finally {
      setGroupBusy(false);
    }
  }, [convId, qc, nav, basePath, toast]);

  const doDeleteGroup = useCallback(async () => {
    if (!convId) return;
    setGroupBusy(true);
    try {
      await conversationsApi.deleteGroup(convId);
      qc.setQueryData(['conversations'], (old: any) => {
        const list: Conversation[] = Array.isArray(old) ? old : old?.data ?? [];
        const updated = list.filter((c) => c.id !== convId);
        return old && !Array.isArray(old) ? { ...old, data: updated } : { data: updated };
      });
      qc.removeQueries({ queryKey: ['conversation-messages', convId] });
      qc.removeQueries({ queryKey: ['conversation', convId] });
      setConfirmDeleteGroup(false);
      setShowGroupSettings(false);
      nav(basePath);
      toast.success('Group deleted');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not delete group.');
    } finally {
      setGroupBusy(false);
    }
  }, [convId, qc, nav, basePath, toast]);

  const doPromoteGroupAdmin = useCallback(async (userId: string) => {
    if (!convId) return;
    setGroupBusy(true);
    try {
      const res = await conversationsApi.promoteGroupAdmin(convId, userId);
      upsertConversation(res.data);
      toast.success('Admin added');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not promote member.');
    } finally {
      setGroupBusy(false);
    }
  }, [convId, upsertConversation, toast]);

  const doDemoteGroupAdmin = useCallback(async (userId: string) => {
    if (!convId) return;
    setGroupBusy(true);
    try {
      const res = await conversationsApi.demoteGroupAdmin(convId, userId);
      upsertConversation(res.data);
      toast.success('Admin removed');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not remove admin.');
    } finally {
      setGroupBusy(false);
    }
  }, [convId, upsertConversation, toast]);

  // ── Clear chat ────────────────────────────────────────────────
  const doClear = useCallback(async () => {
    if (!convId) return;
    setConfirmClear(false);
    try {
      await conversationsApi.clearForMe(convId);
      // A message poll may already be in flight from before the clear; cancel it
      // so its stale response can't repopulate the cache with the old history.
      await qc.cancelQueries({ queryKey: ['conversation-messages', convId] });
      qc.setQueryData(['conversation-messages', convId], (old: any) =>
        old?.data ? { ...old, data: { messages: [], nextCursor: null } } : { data: { messages: [], nextCursor: null } }
      );
      setOptMsgs([]);
      qc.invalidateQueries({ queryKey: ['conversations'] });
      toast.success('Chat cleared for you');
    } catch { toast.error('Failed to clear'); }
  }, [convId, qc, toast]);

  // ── Context menu (right-click) ──────────────────────────────
  const handleCtxMenu = useCallback((e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setCtxMenu({ x: e.clientX, y: e.clientY, convId: id });
  }, []);

  const handleDeleteChat = useCallback(async () => {
    if (!ctxMenu) return;
    const id = ctxMenu.convId;
    setCtxMenu(null);
    try {
      await conversationsApi.deleteForMe(id);
      qc.setQueryData(['conversations'], (old: any) => {
        const list: Conversation[] = old?.data ?? (Array.isArray(old) ? old : []);
        return old?.data
          ? { ...old, data: list.filter(c => c.id !== id) }
          : list.filter(c => c.id !== id);
      });
      if (convId === id) {
        qc.setQueryData(['conversation-messages', id], { data: { messages: [], nextCursor: null } });
        nav(basePath);
      }
      toast.success('Chat deleted');
    } catch { toast.error('Failed to delete chat'); }
  }, [ctxMenu, qc, convId, nav, basePath, toast]);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const timer = setTimeout(() => window.addEventListener('click', close), 0);
    return () => { clearTimeout(timer); window.removeEventListener('click', close); };
  }, [ctxMenu]);

  // ─── Render ──────────────────────────────────────────────────
  return (
    <>
      {confirmClear && <Confirm onOk={doClear} onCancel={() => setConfirmClear(false)} />}
      {ctxMenu && (
        <div className="wc__ctx-menu" style={{ top: ctxMenu.y, left: ctxMenu.x }} onClick={e => e.stopPropagation()}>
          <button className="wc__ctx-item wc__ctx-item--danger" onClick={handleDeleteChat}>
            <Trash2 size={13} /> Delete chat
          </button>
          <button className="wc__ctx-item" onClick={() => setCtxMenu(null)}>Cancel</button>
        </div>
      )}

      <GModal
        open={showGroupCreate}
        onClose={closeGroupCreate}
        title="New group"
        maxWidth={540}
        footer={
          <>
            <button className="wc__btn" onClick={closeGroupCreate}>Cancel</button>
            <button
              className="wc__btn wc__btn--primary"
              onClick={doCreateGroup}
              disabled={groupBusy || !groupNameDraft.trim() || selectedGroupMembers.length === 0}
            >
              Create group
            </button>
          </>
        }
      >
        <label className="wc__modal-label" htmlFor="new-group-name">Group name</label>
        <div className="fw"><input
          id="new-group-name"
          className="wc__modal-input"
          value={groupNameDraft}
          onChange={(e) => setGroupNameDraft(e.target.value)}
          placeholder="e.g. Launch team"
          maxLength={80}
          autoFocus
        /></div>

        <div className="wc__modal-section">
          <label className="wc__modal-label" htmlFor="new-group-members">Members</label>
          <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
            id="new-group-members"
            className="wc__modal-input"
            value={groupMemberQuery}
            onChange={(e) => setGroupMemberQuery(e.target.value)}
            placeholder="Search people…"
          /></div>
          <p className="wc__modal-hint">You will be added automatically as the group creator.</p>

          <div className="wc__modal-list">
            {groupPickerCandidates.length === 0 && (
              <p className="wc__modal-empty">No people available.</p>
            )}
            {groupPickerCandidates.map((m) => {
              const selected = selectedGroupMembers.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  className="wc__modal-row"
                  onClick={() => toggleGroupMember(m.id)}
                  aria-pressed={selected}
                >
                  <GAvatar size="sm" name={m.name} src={m.avatarUrl} />
                  <span className="wc__modal-row-info">
                    <span className="wc__modal-row-name">{m.name}</span>
                    <span className="wc__modal-row-sub">{m.department?.name ?? m.role}</span>
                  </span>
                  {selected ? <Check size={15} /> : <Plus size={15} />}
                </button>
              );
            })}
          </div>

          {selectedGroupMembers.length > 0 && (
            <div className="wc__modal-chip-row">
              {selectedGroupMembers.map((id) => {
                const m = memberArr.find((person) => person.id === id);
                return m ? (
                  <button key={id} className="wc__modal-chip" onClick={() => toggleGroupMember(id)}>
                    {m.name} <X size={12} />
                  </button>
                ) : null;
              })}
            </div>
          )}
        </div>
      </GModal>

      <GModal
        open={showGroupSettings && isGroupChat}
        onClose={() => setShowGroupSettings(false)}
        title="Group settings"
        maxWidth={580}
        footer={
          <button className="wc__btn" onClick={() => setShowGroupSettings(false)}>Done</button>
        }
      >
        <label className="wc__modal-label" htmlFor="edit-group-name">Group name</label>
        {isGroupAdmin ? (
          <>
            <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input
              id="edit-group-name"
              className="wc__modal-input"
              value={groupNameEdit}
              onChange={(e) => setGroupNameEdit(e.target.value)}
              maxLength={80}
            /></div>
            <div className="wc__modal-actions">
              <button
                className="wc__btn wc__btn--primary"
                onClick={doRenameGroup}
                disabled={groupBusy || !groupNameEdit.trim() || groupNameEdit.trim() === activeConv?.name}
              >
                Save name
              </button>
            </div>
          </>
        ) : (
          <p className="wc__modal-static">{activeConv?.name ?? 'Group'}</p>
        )}

        <div className="wc__modal-section">
          <div className="wc__modal-section-head">
            <span className="wc__modal-label">Members ({groupMembers.length})</span>
            {isGroupCreator && <span className="wc__modal-hint">Creator controls</span>}
          </div>
          <div className="wc__modal-list">
            {groupMembers.map((m) => {
              const memberIsCreator = m.id === activeConv?.createdById;
              const memberIsAdmin = memberIsCreator || (activeConv?.admins ?? []).includes(m.id);
              return (
                <div key={m.id} className="wc__modal-row wc__modal-row--static">
                  <GAvatar size="sm" name={m.name} src={m.avatarUrl} />
                  <span className="wc__modal-row-info">
                    <span className="wc__modal-row-name">{m.name}{m.id === user?.id ? ' (You)' : ''}</span>
                    <span className="wc__modal-row-sub">
                      {memberIsCreator ? 'Creator' : memberIsAdmin ? 'Admin' : m.role}
                    </span>
                  </span>
                  {isGroupCreator && !memberIsCreator && (
                    <button
                      className="wc__modal-mini-btn"
                      onClick={() => memberIsAdmin ? doDemoteGroupAdmin(m.id) : doPromoteGroupAdmin(m.id)}
                      disabled={groupBusy}
                    >
                      {memberIsAdmin ? 'Remove admin' : 'Make admin'}
                    </button>
                  )}
                  {isGroupAdmin && !memberIsCreator && m.id !== user?.id && (
                    <button
                      className="wc__modal-mini-btn wc__modal-mini-btn--danger"
                      onClick={() => doRemoveGroupMember(m.id)}
                      disabled={groupBusy}
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {isGroupAdmin && (
          <div className="wc__modal-section">
            <label className="wc__modal-label" htmlFor="add-group-member">Add members</label>
            <div className="fw" style={{ '--dl': '-6s' } as React.CSSProperties}><input
              id="add-group-member"
              className="wc__modal-input"
              value={addMemberQuery}
              onChange={(e) => setAddMemberQuery(e.target.value)}
              placeholder="Search people…"
            /></div>
            <div className="wc__modal-list">
              {addableGroupMembers.length === 0 && (
                <p className="wc__modal-empty">No more people available.</p>
              )}
              {addableGroupMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="wc__modal-row"
                  onClick={() => doAddGroupMember(m.id)}
                  disabled={groupBusy}
                >
                  <GAvatar size="sm" name={m.name} src={m.avatarUrl} />
                  <span className="wc__modal-row-info">
                    <span className="wc__modal-row-name">{m.name}</span>
                    <span className="wc__modal-row-sub">{m.department?.name ?? m.role}</span>
                  </span>
                  <Plus size={15} />
                </button>
              ))}
            </div>
          </div>
        )}

        {isGroupChat && !isGroupCreator && (
          <div className="wc__modal-section">
            <button className="wc__btn wc__btn--danger" onClick={doLeaveGroup} disabled={groupBusy}>
              <LogOut size={14} /> Leave group
            </button>
          </div>
        )}

        {isGroupCreator && (
          <div className="wc__modal-section wc__modal-section--danger">
            <button
              className="wc__btn wc__btn--danger wc__btn--block"
              onClick={() => setConfirmDeleteGroup(true)}
              disabled={groupBusy}
            >
              <Trash2 size={14} /> Delete group
            </button>
          </div>
        )}
      </GModal>

      {confirmDeleteGroup && createPortal(
        <div
          className="wc-overlay wc-overlay--confirm"
          style={{ pointerEvents: 'auto' }}
          onClick={() => setConfirmDeleteGroup(false)}
        >
          <div className="wc-dialog" onClick={e => e.stopPropagation()}>
            <h4>Delete “{activeConv?.name ?? 'this group'}”?</h4>
            <p>This permanently deletes the group and all its messages for every member. This cannot be undone.</p>
            <div className="wc-dialog__btns">
              <button className="wc-btn wc-btn--ghost" onClick={() => setConfirmDeleteGroup(false)}>Cancel</button>
              <button className="wc-btn wc-btn--danger" onClick={doDeleteGroup} disabled={groupBusy}>
                {groupBusy ? 'Deleting…' : 'Delete group'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      <div className={`wc${convId ? ' wc--open' : ''}`}>
        {/* ── Sidebar ── */}
        <aside className="wc__sidebar">
          <div className="wc__sidebar-head">
            <div className="wc__sidebar-head-row">
              <h2 className="wc__sidebar-title">Messages</h2>
              {canCreateGroups && (
                <button className="wc__new-group-btn" onClick={() => setShowGroupCreate(true)} title="Create group">
                  <Plus size={14} /> New group
                </button>
              )}
            </div>
            <div className="wc__search">
              <Search size={13} className="wc__search-icon" />
              <div className="fw"><input className="wc__search-input" placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} /></div>
            </div>
          </div>

          <div className="wc__sidebar-scroll">
            {/* Conversation list — active threads first, then everyone else
                you can message. There is no separate "New Chat" step: the
                sidebar IS the directory. */}
            {filteredConvs.length === 0 && contactsWithoutConv.length === 0 && (
              <p className="wc__empty">{q ? 'No matches' : 'No one to message yet'}</p>
            )}
            {filteredConvs.map(conv => {
              const dept = conv.type === 'department';
              const group = conv.type === 'group';
              const ou = conv.otherUsers?.[0];
              const unread = conv.unreadCount?.[user?.id ?? ''] ?? 0;
              const last = conv.lastMessage;
              const active = conv.id === convId;
              return (
                <button
                  key={conv.id}
                  className={`wc__conv-row ${active ? 'wc__conv-row--active' : ''}`}
                  onClick={() => nav(`${basePath}/${conv.id}`)}
                  onMouseEnter={() => {
                    // Prefetch messages so opening the conversation feels instant
                    qc.prefetchQuery({
                      queryKey: ['conversation-messages', conv.id],
                      queryFn: () => conversationsApi.getMessages(conv.id),
                      staleTime: 3000,
                    });
                  }}
                  onContextMenu={(e) => handleCtxMenu(e, conv.id)}
                >
                  {dept
                    ? <div className="wc__dept-av" style={{ background: conv.department?.color ?? '#2563EB' }}><Users size={16} color="#fff" /></div>
                    : group
                      ? <div className="wc__dept-av" style={{ background: 'var(--accent)' }}><Users size={16} color="#fff" /></div>
                      : <div className="wc__av-wrap">
                          <GAvatar size="sm" name={ou?.name ?? '?'} src={ou?.avatarUrl} />
                          {isOnlineFrom(ou?.lastSeenAt) && <span className="wc__online-dot" />}
                        </div>
                  }
                  <div className="wc__conv-info">
                    <span className="wc__conv-name">
                      {dept
                        ? (conv.department?.name ?? conv.name ?? 'Group')
                        : group
                          ? (conv.name ?? 'Group')
                          : (ou?.name ?? 'Unknown')}
                    </span>
                    <span className={`wc__conv-last ${unread > 0 ? 'wc__conv-last--unread' : ''}`}>
                      {last && last.content
                        ? (last.senderId === user?.id
                          ? `You: ${(last.content ?? '').slice(0, 35)}`
                          : (last.content ?? '').slice(0, 35))
                        : <span style={{fontStyle:'italic', opacity: 0.5}}>No messages yet</span>}
                    </span>
                  </div>
                  <div className="wc__conv-meta">
                    {last && <span className="wc__conv-time">{relativeTime(last.createdAt)}</span>}
                    {unread > 0 && <span className="wc__badge">{unread > 99 ? '99+' : unread}</span>}
                  </div>
                </button>
              );
            })}

            {/* Everyone else you can message. Clicking opens (or creates) the
                conversation — same destination as a listed thread, so the two
                groups behave identically. */}
            {contactsWithoutConv.map(m => (
              <button
                key={`contact-${m.id}`}
                className="wc__conv-row"
                onClick={() => startDm(m.id)}
              >
                <GAvatar size="md" name={m.name} src={m.avatarUrl} />
                <div className="wc__conv-info">
                  <span className="wc__conv-name">{m.name}</span>
                  <span className="wc__conv-last">
                    <span style={{ fontStyle: 'italic', opacity: 0.5 }}>
                      {m.department?.name ?? m.role}
                    </span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* ── Right panel ── */}
        {!convId ? (
          <div className="wc__blank">
            <MessageSquare size={56} strokeWidth={1} />
            <h3>Select a conversation</h3>
            <p>Pick someone from the list to start messaging.</p>
          </div>
        ) : (
          <main
            className="wc__window"
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {isDraggingFile && (
              <div className="wc__drop-overlay">
                <div className="wc__drop-card">
                  <Paperclip size={22} />
                  <strong>Drop files to attach</strong>
                  <span>They’ll be added to this message</span>
                </div>
              </div>
            )}

            {/* Header */}
            <div className="wc__header">
              <button className="wc__back" onClick={() => nav(basePath)}><ArrowLeft size={18} /></button>
              {isDept
                ? <div className="wc__dept-av wc__dept-av--sm" style={{ background: activeConv?.department?.color ?? '#2563EB' }}><Users size={14} color="#fff" /></div>
                : isGroupChat
                  ? <div className="wc__dept-av wc__dept-av--sm" style={{ background: 'var(--accent)' }}><Users size={14} color="#fff" /></div>
                  : <div className="wc__av-wrap">
                      <GAvatar size="sm" name={otherUser?.name ?? '?'} src={otherUser?.avatarUrl} />
                      {isOnlineFrom(partnerLastSeen) && <span className="wc__online-dot" />}
                    </div>
              }
              <div className="wc__header-info">
                <span className="wc__header-name">
                  {isDept
                    ? (activeConv?.department?.name ?? activeConv?.name ?? 'Group')
                    : isGroupChat
                      ? (activeConv?.name ?? 'Group')
                      /* Distinguish "not loaded yet" from "genuinely unknown". Showing
                         "Unknown" and "offline" for a conversation that simply hasn't
                         arrived in the list yet reads as a broken chat rather than a
                         pending one. */
                      : (otherUser?.name ?? (activeConv ? 'Unknown' : 'Loading…'))}
                </span>
                <span className={`wc__header-sub${isDirectChat && isOnlineFrom(partnerLastSeen) ? ' wc__header-sub--online' : ''}`}>
                  {isDept || isGroupChat
                    ? `${activeConv?.participants?.length ?? 0} members`
                    : isTyping ? 'typing…'
                    : activeConv ? lastSeenLabel(partnerLastSeen) : ''}
                </span>
              </div>
              <div className="flex gap-1 items-center">
                {isGroupChat && (
                  <button
                    className={`wc__icon-btn ${showGroupSettings ? 'text-accent' : ''}`}
                    onClick={openGroupSettings}
                    title="Group settings"
                  >
                    <Users size={16} />
                  </button>
                )}
                <button
                  className={`wc__icon-btn ${showSearch ? 'text-accent' : ''}`}
                  onClick={() => { setShowSearch(!showSearch); setShowPinned(false); }}
                  title="Search messages"
                >
                  <Search size={16} />
                </button>
                <button
                  className={`wc__icon-btn ${showPinned ? 'text-accent' : ''}`}
                  onClick={() => { setShowPinned(!showPinned); setShowSearch(false); }}
                  title="Pinned messages"
                >
                  <Pin size={16} />
                </button>
                <button className="wc__icon-btn wc__icon-btn--danger" onClick={() => setConfirmClear(true)} title="Clear chat for me">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {/* Sub-header panels */}
            {showSearch && (
              <div className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 relative">
                  <Search size={14} className="absolute left-3 text-slate-400" />
                  <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search in conversation..."
                    className="w-full bg-white dark:bg-slate-950 rounded-md py-1.5 pl-8 pr-3 text-sm focus:outline-none transition-all"
                  /></div>
                  <button onClick={() => setShowSearch(false)} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded"><X size={14} /></button>
                </div>
                {searchQuery.length >= 2 && (
                  <div className="max-h-48 overflow-y-auto space-y-2 mt-2">
                    {searchFetching && <p className="text-xs text-slate-500">Searching...</p>}
                    {!searchFetching && searchRes?.data.messages.length === 0 && (
                      <p className="text-xs text-slate-500">No results found.</p>
                    )}
                    {searchRes?.data.messages.map(m => (
                      <div key={m.id} className="p-2 bg-white dark:bg-slate-950 rounded border border-slate-100 dark:border-slate-800 text-sm">
                        <div className="flex justify-between items-center mb-1">
                          <span className="font-semibold text-xs">{m.sender?.name || 'Unknown'}</span>
                          <span className="text-[10px] text-slate-500">{relativeTime(m.createdAt)}</span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 text-xs truncate">{m.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            
            {showPinned && (
              <div className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2 max-h-64 overflow-hidden flex-shrink-0">
                <div className="flex justify-between items-center">
                  <h4 className="text-sm font-semibold flex items-center gap-1"><Pin size={14} /> Pinned Messages</h4>
                  <button onClick={() => setShowPinned(false)} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded"><X size={14} /></button>
                </div>
                <div className="overflow-y-auto space-y-2 flex-1">
                  {pinnedLoading && <p className="text-xs text-slate-500">Loading...</p>}
                  {!pinnedLoading && pinnedRes?.data.messages.length === 0 && (
                    <p className="text-xs text-slate-500">No pinned messages.</p>
                  )}
                  {pinnedRes?.data.messages.map(m => (
                    <div key={m.id} className="p-2 bg-white dark:bg-slate-950 rounded border border-slate-100 dark:border-slate-800 text-sm relative group">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-semibold text-xs">{m.sender?.name || 'Unknown'}</span>
                        <span className="text-[10px] text-slate-500">{relativeTime(m.createdAt)}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 text-xs whitespace-pre-wrap">{m.content}</p>
                      <button 
                        onClick={() => handleMsgPin(m.id)}
                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500 bg-white dark:bg-slate-950 rounded shadow-sm transition-opacity"
                        title="Unpin"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Messages area */}
            <div className="wc__msgs-wrap">
              {msgsLoading ? (
                /* ── Loading skeleton ─ */
                <div className="wc__skeleton-wrap">
                  {[1, 2, 3, 4, 5, 6].map(i => (
                    <div key={i} className={`wc__skel-row ${i % 2 === 0 ? 'wc__skel-row--self' : ''}`}>
                      {i % 2 !== 0 && <div className="wc__skel-av" />}
                      <div className="wc__skel-bubble" style={{ width: `${110 + (i * 37) % 120}px` }} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="wc__msgs" ref={msgListRef} onScroll={onScroll} onLoadCapture={onMsgsMediaLoad}>
                  {allMsgs.length === 0 && !msgsFetching && (
                    <div className="wc__empty wc__empty--center">No messages yet. Say hello!</div>
                  )}
                  {groups.map(g => (
                    <div key={g.label} className="wc__day-group">
                      <div className="wc__day-sep"><span>{g.label}</span></div>
                      {g.items.map(msg => {
                        const msgTime = new Date(msg.createdAt).getTime();
                        const readers = isGroupChat
                          ? groupReaders.filter(reader => reader.at >= msgTime)
                          : [];
                        return (
                          <Bubble
                            key={msg.id}
                            msg={msg}
                            isSelf={msg.senderId === user?.id}
                            showName={isDept || isGroupChat}
                            onReply={startReply}
                            onEdit={startEdit}
                            pending={!!(msg as OptMsg)._tmp}
                            userId={user?.id ?? ''}
                            userNames={chatUserNames}
                            mentionNames={mentionNames}
                            onReact={handleMsgReact}
                            onDelete={handleMsgDelete}
                            onImageClick={setLightbox}
                            onPin={handleMsgPin}
                            seen={
                              isDirectChat && !!partnerReadAt &&
                              new Date(partnerReadAt).getTime() >= msgTime
                            }
                            seenByNames={readers.length ? readers.map(reader => reader.name).join(', ') : undefined}
                            seenByCount={readers.length}
                          />
                        );
                      })}
                    </div>
                  ))}

                  {/* Typing bubble — sits at the end of the thread like
                      WhatsApp, so it appears where the incoming message will. */}
                  {isTyping && (
                    <div className="wc-row wc-row--typing">
                      <div className="wc-bubble wc-typing" aria-live="polite">
                        <span className="wc-typing__label">
                          {isDept || isGroupChat ? `${typingName ?? 'Someone'} is typing` : 'typing'}
                        </span>
                        <span className="wc-typing__dots" aria-hidden="true">
                          <i /><i /><i />
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Reply bar */}
            {replyTo && !editing && (
              <div className="wc__reply-bar">
                <div className="wc__reply-bar__body">
                  <span className="wc__reply-bar__label">
                    Replying to {replyTo.senderId === user?.id ? 'yourself' : (replyTo.sender?.name ?? 'User')}
                  </span>
                  <span className="wc__reply-bar__text">{replyTo.content}</span>
                </div>
                <button className="wc__icon-btn" onClick={() => setReplyTo(null)}><X size={14} /></button>
              </div>
            )}

            {/* Edit bar */}
            {editing && (
              <div className="wc__reply-bar wc__reply-bar--edit">
                <div className="wc__reply-bar__body">
                  <span className="wc__reply-bar__label"><Pencil size={11} /> Editing message</span>
                  <span className="wc__reply-bar__text">{editing.content}</span>
                </div>
                <button className="wc__icon-btn" onClick={cancelEdit}><X size={14} /></button>
              </div>
            )}

            {/* Mention picker — floats above the input while an @token is being typed */}
            {mentionState && mentionMatches.length > 0 && (
              <div className="wc__mention-picker">
                <div className="wc__mention-picker__header">Suggest teammate</div>
                {mentionMatches.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`wc__mention-picker__item${i === mentionIdx ? ' wc__mention-picker__item--active' : ''}`}
                    onMouseEnter={() => setMentionIdx(i)}
                    onMouseDown={(e) => { e.preventDefault(); insertMention(p.name); }}
                  >
                    <GAvatar size="xs" name={p.name} src={p.avatarUrl} />
                    <span className="wc__mention-picker__name">{p.name}</span>
                    <span className="wc__mention-picker__hint">{p.role}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Pending attachment previews */}
            {(pendingAtts.length > 0 || uploading) && (
              <div className="wc__att-tray">
                {pendingAtts.map((a, i) => (
                  <div key={i} className="wc__att-chip">
                    {a.type.startsWith('image/')
                      ? <img src={a.url} alt={a.name} className="wc__att-chip__thumb" />
                      : <span className="wc__att-chip__icon">{a.type.startsWith('audio/') ? <Mic size={14} /> : <FileText size={14} />}</span>}
                    <span className="wc__att-chip__name">{a.name}</span>
                    <button className="wc__att-chip__x" onClick={() => removePending(i)} aria-label="Remove"><X size={12} /></button>
                  </div>
                ))}
                {uploading && <span className="wc__att-uploading"><Loader2 size={14} className="ai-spin" /> Uploading…</span>}
              </div>
            )}

            {/* Input */}
            <div className="wc__composer">
              <input ref={fileInputRef} type="file" multiple hidden onChange={handleFilePick} />

              {recording ? (
                <div className="wc__rec">
                  <button className="wc__rec-cancel" onClick={cancelRecording} title="Cancel recording"><Trash2 size={19} /></button>
                  <span className="wc__rec-dot" />
                  <span className="wc__rec-time">{fmtRec(recSeconds)}</span>
                  <span className="wc__rec-hint">Recording voice message…</span>
                  <button className="wc__send" onClick={stopRecording} title="Send"><Send size={19} /></button>
                </div>
              ) : (
                <>
                  <div className="wc__pill">
                    <button className="wc__tool-btn" onClick={() => fileInputRef.current?.click()} title="Attach file" disabled={uploading}>
                      <Paperclip size={20} />
                    </button>
                    <div className="fw fw--fill fw--surface2">
                      <textarea
                        ref={taRef}
                        className="wc__input"
                        placeholder={editing ? 'Edit your message…' : 'Message… (use @ to mention)'}
                        rows={1}
                        value={text}
                        onChange={onTextChange}
                        onKeyDown={onKey}
                        onPaste={handlePaste}
                      />
                    </div>
                  </div>
                  {(text.trim() || replyTo || pendingAtts.length > 0) ? (
                    <button className="wc__send" onClick={onSend} title="Send">
                      <Send size={19} />
                    </button>
                  ) : (
                    <button className="wc__mic" onClick={startRecording} title="Record voice message">
                      <Mic size={20} />
                    </button>
                  )}
                </>
              )}
            </div>
          </main>
        )}
      </div>

      {/* In-chat image viewer */}
      {/* All images in the thread are passed so the arrows and thumbnail
          strip can move between them, opened at whichever one was clicked. */}
      <ImageLightbox
        images={threadImages}
        index={lightboxIndex >= 0 ? lightboxIndex : null}
        onClose={() => setLightbox(null)}
        onIndexChange={(i) => setLightbox(threadImages[i]?.url ?? null)}
      />
    </>
  );
}
