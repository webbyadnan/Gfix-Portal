import { Check, CheckCheck, CornerUpLeft, Send, SmilePlus, X } from 'lucide-react';
import { AnimatePresence, motion as m } from 'framer-motion';
import { useRef, useState, type KeyboardEvent } from 'react';
import {
  SUPPORT_REACTIONS,
  isOnline,
  type CannedReply,
  type SupportMessage,
  type SupportTicketStatus,
  type SupportUser,
} from '../../api/support';
import { DUR, EASE_OUT } from '../../lib/motion';
import './SupportChatUI.css';

// Formatting helpers and the scroll hook live in ./supportFormat so this file
// exports components only — mixing the two breaks Fast Refresh.

/** Status pill, shared by the widget and the OM dashboard. */
export function StatusBadge({ status }: { status: SupportTicketStatus }) {
  const label =
    status === 'WAITING' ? 'Waiting'
    : status === 'IN_PROGRESS' ? 'In Progress'
    : status === 'CLOSED' ? 'Closed'
    : 'Cancelled';

  return (
    <m.span
      className={`sw-badge sw-badge--${status.toLowerCase()}`}
      // Keyed on status so the pill re-animates when a ticket is claimed or
      // closed, which is the moment the agent most needs to notice it.
      key={status}
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: DUR.med, ease: EASE_OUT }}
    >
      {label}
    </m.span>
  );
}

/** Online / last-seen indicator for the other party in a chat. */
export function PresenceBadge({ user }: { user?: SupportUser | null }) {
  const online = isOnline(user);
  return (
    <span className="sw-presence" data-online={online}>
      <m.span
        className="sw-presence-dot"
        animate={online ? { scale: [1, 1.25, 1] } : { scale: 1 }}
        transition={online ? { duration: 2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0 }}
      />
      {online ? 'Online' : 'Offline'}
    </span>
  );
}

export function TypingDots() {
  return (
    <m.div
      className="sw-bubble-row"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: DUR.fast, ease: EASE_OUT }}
    >
      <div className="sw-bubble sw-bubble--them">
        <span className="sw-typing" aria-label="Typing">
          <span /><span /><span />
        </span>
      </div>
    </m.div>
  );
}

/** Delivered / read ticks on the sender's own messages. */
function Ticks({ read }: { read: boolean }) {
  return (
    <span className="sw-ticks" data-read={read} title={read ? 'Read' : 'Delivered'}>
      {read ? <CheckCheck size={13} /> : <Check size={13} />}
    </span>
  );
}

/** Simple bubble with no interaction — AI chat and read-only transcripts. */
export function ChatBubble({
  mine,
  text,
  meta,
}: {
  mine: boolean;
  text: string;
  meta?: string;
}) {
  return (
    <m.div
      className={`sw-bubble-row${mine ? ' sw-bubble-row--mine' : ''}`}
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: DUR.med, ease: EASE_OUT }}
    >
      <div className="sw-msg">
        <div className={`sw-bubble ${mine ? 'sw-bubble--mine' : 'sw-bubble--them'}`}>{text}</div>
        {meta && <div className="sw-bubble-meta">{meta}</div>}
      </div>
    </m.div>
  );
}

/**
 * Live-chat bubble: quoted reply, reactions, receipts, and the hover actions.
 *
 * Reactions and replies are only offered when `canInteract` is true, which the
 * caller sets from participation — an observing agent sees the thread but
 * cannot mark it up.
 */
export function MessageBubble({
  message,
  mine,
  meta,
  canInteract,
  currentUserId,
  onReply,
  onReact,
}: {
  message: SupportMessage;
  mine: boolean;
  meta?: string;
  canInteract: boolean;
  currentUserId: string;
  onReply?: (m: SupportMessage) => void;
  onReact?: (messageId: string, emoji: string) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const reactions = message.reactions ?? {};
  const entries = Object.entries(reactions).filter(([, users]) => users.length > 0);

  return (
    <m.div
      className={`sw-bubble-row${mine ? ' sw-bubble-row--mine' : ''}`}
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: DUR.med, ease: EASE_OUT }}
      layout="position"
    >
      <div className="sw-msg">
        {canInteract && (
          <div className="sw-msg-actions" data-open={pickerOpen}>
            <button
              className="sw-msg-action"
              onClick={() => onReply?.(message)}
              aria-label="Reply to this message"
              type="button"
            >
              <CornerUpLeft size={13} />
            </button>
            <button
              className="sw-msg-action"
              onClick={() => setPickerOpen((o) => !o)}
              aria-label="Add a reaction"
              type="button"
            >
              <SmilePlus size={13} />
            </button>
          </div>
        )}

        <AnimatePresence>
          {pickerOpen && (
            <m.div
              className="sw-emoji-pop"
              initial={{ opacity: 0, y: 6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.94 }}
              transition={{ duration: DUR.fast, ease: EASE_OUT }}
            >
              {SUPPORT_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => {
                    onReact?.(message.id, emoji);
                    setPickerOpen(false);
                  }}
                  type="button"
                  aria-label={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </m.div>
          )}
        </AnimatePresence>

        <div className={`sw-bubble ${mine ? 'sw-bubble--mine' : 'sw-bubble--them'}`}>
          {message.replyTo && (
            <span className="sw-quote">
              <span className="sw-quote-name">{message.replyTo.sender?.name ?? 'Message'}</span>
              {message.replyTo.message}
            </span>
          )}
          {message.message}
        </div>

        {entries.length > 0 && (
          <div className="sw-reactions">
            {entries.map(([emoji, users]) => (
              <m.button
                key={emoji}
                className="sw-reaction"
                data-mine={users.includes(currentUserId)}
                onClick={() => canInteract && onReact?.(message.id, emoji)}
                type="button"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: DUR.fast, ease: EASE_OUT }}
              >
                {emoji} {users.length}
              </m.button>
            ))}
          </div>
        )}

        <div className="sw-bubble-meta">
          {meta}
          {/* Receipts belong only on your own messages — a tick on someone
              else's tells you nothing you don't already know. */}
          {mine && <Ticks read={!!message.readAt} />}
        </div>
      </div>
    </m.div>
  );
}

/** "N unread" divider placed before the first message the reader hasn't seen. */
export function UnreadDivider({ count }: { count: number }) {
  return (
    <m.div
      className="sw-unread-line"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: DUR.med, ease: EASE_OUT }}
    >
      <span>{count} unread</span>
    </m.div>
  );
}

/**
 * Message composer. Enter sends, Shift+Enter breaks the line — the convention
 * the portal's other chat already uses.
 */
export function Composer({
  onSend,
  disabled,
  placeholder = 'Type a message…',
  replyingTo,
  onCancelReply,
  cannedReplies,
}: {
  onSend: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
  replyingTo?: SupportMessage | null;
  onCancelReply?: () => void;
  /** Agent quick replies. Chips load the text into the box for editing. */
  cannedReplies?: CannedReply[];
}) {
  const [value, setValue] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  const submit = () => {
    const text = value.trim();
    if (!text || disabled) return;
    onSend(text);
    setValue('');
    // Reset the auto-grown height along with the text.
    if (ref.current) ref.current.style.height = 'auto';
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
    if (e.key === 'Escape' && replyingTo) onCancelReply?.();
  };

  return (
    <>
      {/* Canned replies load into the box rather than sending immediately, so
          the agent can adapt the wording before it goes out. */}
      {cannedReplies && cannedReplies.length > 0 && (
        <div className="sw-canned">
          {cannedReplies.map((c) => (
            <button
              key={c.id}
              className="sw-canned-chip"
              type="button"
              title={c.text}
              onClick={() => {
                setValue(c.text);
                ref.current?.focus();
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence>
        {replyingTo && (
          <m.div
            className="sw-reply-bar"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: DUR.fast, ease: EASE_OUT }}
          >
            <div className="sw-reply-bar-body">
              <span className="sw-reply-bar-name">
                Replying to {replyingTo.sender?.name ?? 'message'}
              </span>
              <span className="sw-reply-bar-text">{replyingTo.message}</span>
            </div>
            <button className="sw-iconbtn" onClick={onCancelReply} aria-label="Cancel reply" type="button">
              <X size={14} />
            </button>
          </m.div>
        )}
      </AnimatePresence>

      <div className="sw-composer">
        <textarea
          ref={ref}
          value={value}
          rows={1}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => {
            setValue(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 96)}px`;
          }}
          onKeyDown={onKeyDown}
        />
        <m.button
          className="sw-send"
          onClick={submit}
          disabled={disabled || !value.trim()}
          aria-label="Send message"
          type="button"
          whileTap={{ scale: 0.9 }}
          transition={{ duration: DUR.fast, ease: EASE_OUT }}
        >
          <Send size={16} />
        </m.button>
      </div>
    </>
  );
}
