import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

/** Descriptions longer than this get collapsed behind a "Show more" toggle. */
const DESCRIPTION_CLAMP = 180;

/**
 * Meeting notes, truncated with a real "Show more" control rather than a CSS
 * ellipsis — long agendas were being cut off with no way to read the rest.
 */
export function MeetingDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > DESCRIPTION_CLAMP;

  if (!isLong) {
    return <p className="meeting-card__desc">{text}</p>;
  }

  return (
    <div>
      <p className="meeting-card__desc">
        {expanded ? text : `${text.slice(0, DESCRIPTION_CLAMP).trimEnd()}…`}
      </p>
      <button
        type="button"
        className="meeting-card__more"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
      >
        {expanded ? <>Show less <ChevronUp size={13} /></> : <>Show more <ChevronDown size={13} /></>}
      </button>
    </div>
  );
}
