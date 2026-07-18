import React from 'react';
import clsx from 'clsx';

export interface BadgeProps {
  variant?: 'success' | 'warning' | 'danger' | 'muted' | 'accent' | 'mono';
  size?: 'sm' | 'md';
  children?: React.ReactNode;
  className?: string;
}

const variantMap: Record<string, React.CSSProperties> = {
  success: { background: 'var(--success-muted)', color: 'var(--success)', boxShadow: 'inset 0 0 0 1px rgba(34,197,94,0.18)' },
  warning: { background: 'var(--warning-muted)', color: 'var(--warning)', boxShadow: 'inset 0 0 0 1px rgba(245,158,11,0.18)' },
  danger:  { background: 'var(--danger-muted)',  color: 'var(--danger)',  boxShadow: 'inset 0 0 0 1px rgba(239,68,68,0.18)' },
  muted:   { background: 'rgba(136,146,170,0.10)', color: 'var(--text-secondary)', boxShadow: 'inset 0 0 0 1px var(--border)' },
  accent:  { background: 'var(--accent-muted)',  color: 'var(--accent)', boxShadow: 'inset 0 0 0 1px rgba(59,130,246,0.20)' },
  mono:    { background: 'rgba(136,146,170,0.08)', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', boxShadow: 'inset 0 0 0 1px var(--border-subtle)' },
};

// Small badges (sm): no uppercase — it becomes unreadable at 10px. Regular size
// keeps the uppercase treatment for section-like emphasis.
const sizeMap: Record<string, React.CSSProperties> = {
  sm: { fontSize: '11px', padding: '2px 8px', letterSpacing: '0' },
  md: { fontSize: '11px', padding: '3px 10px', letterSpacing: '0.04em', textTransform: 'uppercase' as const },
};

export function GBadge({ variant = 'muted', size = 'sm', children, className }: BadgeProps) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        borderRadius: 'var(--radius-full)',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        lineHeight: 1.4,
        ...variantMap[variant],
        ...sizeMap[size],
      }}
      className={clsx(className)}
    >
      {children}
    </span>
  );
}
