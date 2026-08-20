import { useRef, useEffect, type ReactNode } from 'react';
import { motion } from 'framer-motion';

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
 * Uses Framer Motion layoutId for bulletproof transitions, preventing mobile
 * scroll-measurement glitches.
 */
export function SegmentedControl({ segments, value, onChange, className = '' }: SegmentedControlProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs  = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Scroll the active button into view within the track (for mobile).
  useEffect(() => {
    const btn = btnRefs.current.get(value);
    if (btn) {
      // Use smooth block nearest to ensure we don't jump the page, just the inline track
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [value]);

  return (
    <div
      ref={trackRef}
      className={`segmented-control ${className}`}
    >
      {segments.map((seg) => {
        const isActive = value === seg.value;
        return (
          <button
            key={seg.value}
            ref={(el) => {
              if (el) btnRefs.current.set(seg.value, el);
              else btnRefs.current.delete(seg.value);
            }}
            className={`segmented-control__segment relative${isActive ? ' segmented-control__segment--active' : ''}`}
            onClick={() => onChange(seg.value)}
            style={{ 
              color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
              border: '1px solid transparent',
              background: 'transparent'
            }}
          >
            {isActive && (
              <motion.div
                layoutId="segmented-pill"
                className="absolute inset-0 rounded-full"
                style={{ background: 'color-mix(in srgb, var(--accent) 15%, transparent)' }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              {seg.label}
              {seg.badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}

