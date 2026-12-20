import {
  AlertTriangle,
  Check,
  CheckCheck,
  CornerUpLeft,
  Lock,
  Paperclip,
  Send,
  SmilePlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion as m } from 'framer-motion';
import { useRef, useState, type KeyboardEvent } from 'react';
import {
  SUPPORT_PRIORITIES,
  SUPPORT_REACTIONS,
  isImageAttachment,
  isOnline,
  type CannedReply,
  type SupportAttachment,
  type SupportMessage,
  type SupportNote,
  type SupportPriority,
  type SupportTicketStatus,
  type SupportUser,
} from '../../api/support';
import { useAttachmentUpload } from '../../hooks/useAttachmentUpload';
import { ImageLightbox } from '../ui/ImageLightbox';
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
  // Touch has no hover, so tapping the bubble reveals the actions. Harmless on
  // desktop, where hover has already shown them.
  const [revealed, setRevealed] = useState(false);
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
          <div className="sw-msg-actions" data-open={pickerOpen || revealed}>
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

        <div
          className={`sw-bubble ${mine ? 'sw-bubble--mine' : 'sw-bubble--them'}`}
          // Tap to reveal the reply/react actions on touch. Only bound when the
          // reader can actually act, so a read-only transcript stays inert.
          onClick={canInteract ? () => setRevealed((v) => !v) : undefined}
        >
          {message.replyTo && (
            <span className="sw-quote">
              <span className="sw-quote-name">{message.replyTo.sender?.name ?? 'Message'}</span>
              {message.replyTo.message}
            </span>
          )}
          {message.message}
          {message.attachments && message.attachments.length > 0 && (
            <AttachmentList items={message.attachments} />
          )}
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
  allowInternal,
  onSendNote,
  onError,
}: {
  onSend: (text: string, opts: { attachments: SupportAttachment[] }) => void;
  /** Agent side only. Routed to a different endpoint, never sent as a message. */
  onSendNote?: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
  replyingTo?: SupportMessage | null;
  onCancelReply?: () => void;
  /** Agent quick replies. Chips load the text into the box for editing. */
  cannedReplies?: CannedReply[];
  /** Agent side only: offers the internal-note toggle. */
  allowInternal?: boolean;
  onError?: (message: string) => void;
}) {
  const [value, setValue] = useState('');
  const [internal, setInternal] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const files = useAttachmentUpload(onError);

  // An attachment with no caption is a perfectly good message, so either one
  // is enough to send.
  const canSend = !disabled && !files.uploading && (!!value.trim() || files.attachments.length > 0);

  const submit = () => {
    if (!canSend) return;
    const text = value.trim();

    if (internal && onSendNote) {
      // A different endpoint and a different table, not a flagged message.
      // Attachments are not offered on notes, so anything queued would be
      // silently dropped; refusing is clearer than losing it.
      if (files.attachments.length > 0) {
        onError?.('Remove the attachments to save this as an internal note.');
        return;
      }
      onSendNote(text);
    } else {
      onSend(text, { attachments: files.attachments });
    }

    setValue('');
    files.clear();
    // The toggle deliberately does NOT reset: an agent writing one note usually
    // writes several, and silently flipping back to public would send the next
    // one to the user.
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

      {/* Queued attachments, removable before sending. */}
      {files.attachments.length > 0 && (
        <div className="sw-pending">
          {files.attachments.map((a) => (
            <span className="sw-pending-chip" key={a.url}>
              {isImageAttachment(a) ? (
                <img src={a.url} alt="" className="sw-pending-thumb" />
              ) : (
                <Paperclip size={12} />
              )}
              <span className="sw-pending-name">{a.name}</span>
              <button
                type="button"
                onClick={() => files.remove(a.url)}
                aria-label={`Remove ${a.name}`}
                className="sw-pending-x"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      {allowInternal && (
        <div className="sw-internal-bar" data-on={internal}>
          <label className="sw-internal-toggle">
            <input
              type="checkbox"
              checked={internal}
              onChange={(e) => setInternal(e.target.checked)}
            />
            <Lock size={12} />
            Internal note
          </label>
          <span className="sw-internal-hint">
            {internal ? 'Only agents will see this' : 'Visible to the user'}
          </span>
        </div>
      )}

      <div className="sw-composer" data-internal={allowInternal && internal}>
        <input
          type="file"
          multiple
          hidden
          ref={files.inputRef}
          onChange={files.onInputChange}
        />
        <button
          className="sw-attach"
          type="button"
          onClick={files.openPicker}
          disabled={disabled || files.full}
          aria-label="Attach a file"
          title={files.full ? 'Attachment limit reached' : 'Attach a file'}
        >
          <Paperclip size={16} />
        </button>

        <div className="fw fw--fill fw--surface2">
          <textarea
            ref={ref}
            value={value}
            rows={1}
            placeholder={files.uploading ? 'Uploading…' : placeholder}
            disabled={disabled}
            onChange={(e) => {
              setValue(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 96)}px`;
            }}
            onKeyDown={onKeyDown}
            // Pasting a screenshot is how most people will attach one.
            onPaste={files.handlePaste}
          />
        </div>
        <m.button
          className="sw-send"
          onClick={submit}
          disabled={!canSend}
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

/**
 * Priority pill.
 *
 * Returns null for NORMAL. Almost every ticket is normal, so badging them all
 * would add a row of noise to the queue and make the ones that matter harder
 * to spot, which is the opposite of the point.
 */
export function PriorityBadge({ priority }: { priority: SupportPriority }) {
  if (priority === 'NORMAL') return null;
  const label = SUPPORT_PRIORITIES.find((p) => p.value === priority)?.label ?? priority;
  return (
    <span className={`sw-prio sw-prio--${priority}`}>
      {priority === 'URGENT' && <AlertTriangle size={10} />}
      {label}
    </span>
  );
}

/**
 * An agent-only note in the transcript.
 *
 * Styled deliberately unlike a chat bubble, and labelled explicitly. The
 * expensive mistake here is an agent glancing at the thread and believing a
 * private note was sent to the user, so the distinction is made loudly rather
 * than tastefully.
 */
export function NoteBubble({ note, meta }: { note: SupportNote; meta?: string }) {
  return (
    <m.div
      className="sw-note-row"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR.med, ease: EASE_OUT }}
      layout="position"
    >
      <div className="sw-note-card">
        <span className="sw-internal-tag">
          <Lock size={10} /> Internal note, the user cannot see this
        </span>
        <div className="sw-note-body">{note.body}</div>
        <div className="sw-bubble-meta">
          {note.author?.name}
          {meta ? ` · ${meta}` : ''}
        </div>
      </div>
    </m.div>
  );
}

/**
 * Attachments as rendered inside a sent message.
 *
 * Images open in the portal's own lightbox rather than a new browser tab.
 * Being thrown out to a raw ImageKit URL loses the conversation, the zoom
 * controls and the back path, and on the dashboard it means abandoning a live
 * chat to look at a screenshot. Non-images still leave, because the browser is
 * the right viewer for a PDF.
 */
export function AttachmentList({ items }: { items: SupportAttachment[] }) {
  const images = items.filter(isImageAttachment);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (items.length === 0) return null;

  return (
    <>
      <div className="sw-atts">
        {items.map((a) =>
          isImageAttachment(a) ? (
            <button
              key={a.url}
              type="button"
              className="sw-att-img"
              // Indexed against the image-only list, since that is what the
              // lightbox pages through.
              onClick={() => setLightboxIndex(images.findIndex((i) => i.url === a.url))}
              aria-label={`Open ${a.name}`}
            >
              <img src={a.url} alt={a.name} loading="lazy" />
            </button>
          ) : (
            <a
              key={a.url}
              href={a.url}
              target="_blank"
              // rel is not optional: without it the opened page gets a handle
              // on this one through window.opener.
              rel="noopener noreferrer"
              className="sw-att-file"
              download={a.name}
            >
              <Paperclip size={12} />
              <span className="sw-att-name">{a.name}</span>
            </a>
          ),
        )}
      </div>

      <ImageLightbox
        images={images.map((i) => ({ url: i.url, name: i.name }))}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
      />
    </>
  );
}
