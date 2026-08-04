import type { ReactNode } from 'react';

/**
 * Turns bare URLs in plain text into clickable links.
 *
 * Only for text that is rendered as text — chat bubbles, comment bodies.
 * Content already stored as HTML (the rich text editor) must not go through
 * here; it is sanitised and rendered separately.
 */

// Matches http(s):// URLs, and bare www. hosts. Deliberately conservative:
// matching every dotted token would turn "e.g" and file names into links.
const URL_RE = /(\bhttps?:\/\/[^\s<]+|\bwww\.[^\s<]+)/gi;

// Trailing punctuation is almost always sentence punctuation, not part of the
// URL — "see https://x.com/a." should not link the full stop. Closing brackets
// are only trimmed when unbalanced, so wikipedia-style URLs survive.
function trimTrailing(url: string): { url: string; trailing: string } {
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1];
    if ('.,;:!?'.includes(ch)) { end--; continue; }
    if (ch === ')' ) {
      const slice = url.slice(0, end);
      const opens = (slice.match(/\(/g) ?? []).length;
      const closes = (slice.match(/\)/g) ?? []).length;
      if (closes > opens) { end--; continue; }
    }
    break;
  }
  return { url: url.slice(0, end), trailing: url.slice(end) };
}

export function linkify(text: string): ReactNode {
  if (!text) return text;

  const out: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  URL_RE.lastIndex = 0;
  while ((match = URL_RE.exec(text)) !== null) {
    const raw = match[0];
    const { url, trailing } = trimTrailing(raw);
    if (!url) continue;

    if (match.index > lastIndex) out.push(text.slice(lastIndex, match.index));

    const href = url.startsWith('http') ? url : `https://${url}`;
    out.push(
      <a
        key={`lnk-${key++}`}
        href={href}
        target="_blank"
        // noreferrer as well as noopener: the target page should not receive
        // the portal URL, which can contain ids.
        rel="noopener noreferrer"
        className="app-link"
        onClick={(e) => e.stopPropagation()}
      >
        {url}
      </a>,
    );

    if (trailing) out.push(trailing);
    lastIndex = match.index + raw.length;
  }

  if (lastIndex === 0) return text;
  if (lastIndex < text.length) out.push(text.slice(lastIndex));
  return out;
}
