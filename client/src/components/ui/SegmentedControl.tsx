import { useRef, useState, useEffect, useCallback, type ReactNode } from 'react';

// ── Types ────────────────────────────────────────────────────────────────────
export interface Segment {
  /** Unique value for this segment. */
  value: string;
  /** Display label. */
  label: string;
  /** Optional trailing badge node (counts, icons, etc.). */
  badge?: ReactNode;
}

interface SegmentedControlProps {
  segments: Segment[];
  /** Currently active segment value. */
  value: string;
  /** Called when the user clicks a different segment. */
  onChange: (value: string) => void;
  /** Extra class names on the outer shell. */
  className?: string;
}

// ── Component ────────────────────────────────────────────────────────────────
/**
 * Premium segmented-control with a smooth sliding active-pill indicator.
 *
 * Uses `offsetLeft` / `offsetWidth` instead of `getBoundingClientRect` so the
 * pill position is always relative to the scrollable track — not the viewport.
 * This prevents the glitching that happens on mobile when the track is
 * scrolled horizontally and the active button is partially off-screen.
 */
export function SegmentedControl({ segments, value, onChange, className = '' }: SegmentedControlProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs  = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Pill geometry — left offset and width relative to the scroll content.
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  // Disable transition on the very first measure so the pill doesn't fly in
  // from (0,0) on mount.
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const btn = btnRefs.current.get(value);
    if (!btn) return;

    // offsetLeft / offsetWidth are relative to the offsetParent (the track),
    // so they stay correct regardless of scroll position.
    setPill({
      left:  btn.offsetLeft,
      width: btn.offsetWidth,
    });
  }, [value]);

  // Re-measure whenever the active value changes + scroll active button
  // into view on mobile.
  useEffect(() => {
    measure();

    // Scroll the active button into view within the track (for mobile).
    const btn = btnRefs.current.get(value);
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }

    // Enable transitions after the first measure tick.
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, [measure, value]);

  // Re-measure on window resize (tracks can flex).
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  // Re-measure when the track resizes (e.g. badges load in and buttons grow).
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(track);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      ref={trackRef}
      className={`segmented-control segmented-control--animated ${className}`}
    >
      {/* Sliding pill — absolutely positioned inside the track's scroll content */}
      {pill && (
        <span
          className="segmented-control__pill"
          style={{
            width:     pill.width,
            transform: `translateX(${pill.left}px)`,
            transition: ready
              ? 'transform 0.35s cubic-bezier(0.4, 0, 0.2, 1), width 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
              : 'none',
          }}
        />
      )}

      {segments.map((seg) => {
        const isActive = value === seg.value;
        return (
          <button
            key={seg.value}
            ref={(el) => {
              if (el) btnRefs.current.set(seg.value, el);
              else btnRefs.current.delete(seg.value);
            }}
            className={`segmented-control__segment${isActive ? ' segmented-control__segment--active' : ''}`}
            onClick={() => onChange(seg.value)}
          >
            {seg.label}
            {seg.badge}
          </button>
        );
      })}
    </div>
  );
}

