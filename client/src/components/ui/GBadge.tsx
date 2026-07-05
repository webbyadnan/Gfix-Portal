import React from 'react';
import clsx from 'clsx';

export interface BadgeProps {
  variant?: 'success' | 'warning' | 'danger' | 'muted' | 'accent' | 'mono';
  size?: 'sm' | 'md';
  children?: React.ReactNode;
  className?: string;
}

const variantMap: Record<string, React.CSSProperties> = {
  success: { background: 'var(--success-muted)', color: 'var(--success)' },
  warning: { background: 'var(--warning-muted)', color: 'var(--warning)' },
  danger:  { background: 'var(--danger-muted)',  color: 'var(--danger)' },
  muted:   { background: 'rgba(136,146,170,0.12)', color: 'var(--text-secondary)' },
  accent:  { background: 'var(--accent-muted)',  color: 'var(--accent)' },
  mono:    { background: 'rgba(136,146,170,0.10)', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' },
};

const sizeMap: Record<string, React.CSSProperties> = {
  sm: { fontSize: '10px', padding: '2px 7px' },
  md: { fontSize: '12px', padding: '3px 9px' },
};

export function GBadge({ variant = 'muted', size = 'sm', children, className }: BadgeProps) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        borderRadius: 'var(--radius-full)',
        fontWeight: 600,
        letterSpacing: '0.03em',
        whiteSpace: 'nowrap',
        ...variantMap[variant],
        ...sizeMap[size],
      }}
      className={clsx(className)}
    >
      {children}
    </span>
  );
}
