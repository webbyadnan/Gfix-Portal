import { useEffect, useLayoutEffect, useRef } from 'react';
import { formatTimeOfDay } from '../../lib/timeFormat';

/** How close to the bottom still counts as "following the conversation". */
const STICK_THRESHOLD_PX = 80;

/**
 * Keeps a message list pinned to the newest entry.
 *
 * The naive version (set scrollTop in a passive effect) opened threads part way
 * up. Two reasons, both fixed here:
 *
 * 1. A passive effect runs after paint, and image attachments have no height
 *    until they decode. Pinning to scrollHeight before the images resolved
 *    measured a container far shorter than the final one, so the thread grew
 *    underneath the scroll position and left the view stranded mid-history.
 *    The `load` listener re-pins as each image lands. It is registered in the
 *    capture phase because `load` does not bubble.
 *
 * 2. It also yanked the view down on every new message, even when the reader
 *    had deliberately scrolled up. `stick` tracks that: once someone scrolls
 *    away from the bottom, incoming messages leave them where they are.
 */
export function useScrollToBottom(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const pin = () => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const onScroll = () => {
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('load', pin, true);

    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('load', pin, true);
    };
  }, []);

  // Layout effect, not passive: pinning after paint shows one frame of the
  // thread at the wrong offset on open.
  useLayoutEffect(pin, [dep]);

  return ref;
}

/** "3m ago" — short relative time for queue cards and transcripts. */
export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function clockTime(iso: string): string {
  return formatTimeOfDay(iso, { hour: '2-digit', minute: '2-digit' });
}
