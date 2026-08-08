import { Send } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { SupportTicketStatus } from '../../api/support';

/** Status pill, shared by the widget and the OM dashboard. */
export function StatusBadge({ status }: { status: SupportTicketStatus }) {
  const label =
    status === 'WAITING' ? 'Waiting'
    : status === 'IN_PROGRESS' ? 'In Progress'
    : status === 'CLOSED' ? 'Closed'
    : 'Cancelled';

  return <span className={`sw-badge sw-badge--${status.toLowerCase()}`}>{label}</span>;
}

export function TypingDots() {
  return (
    <div className="sw-bubble-row">
      <div className="sw-bubble sw-bubble--them">
        <span className="sw-typing" aria-label="Typing">
          <span /><span /><span />
        </span>
      </div>
    </div>
  );
}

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
    <div className={`sw-bubble-row${mine ? ' sw-bubble-row--mine' : ''}`}>
      <div>
        <div className={`sw-bubble ${mine ? 'sw-bubble--mine' : 'sw-bubble--them'}`}>{text}</div>
        {meta && <div className="sw-bubble-meta">{meta}</div>}
      </div>
    </div>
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
}: {
  onSend: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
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
  };

  return (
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
      <button
        className="sw-send"
        onClick={submit}
        disabled={disabled || !value.trim()}
        aria-label="Send message"
        type="button"
      >
        <Send size={16} />
      </button>
    </div>
  );
}

// Formatting helpers and the scroll hook live in ./supportFormat so this file
// exports components only — mixing the two breaks Fast Refresh.
