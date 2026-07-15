import React from 'react';
import clsx from 'clsx';

export interface CardProps {
  variant?: 'default' | 'accent' | 'ghost';
  hover?: boolean;
  padding?: 'sm' | 'md' | 'lg';
  children?: React.ReactNode;
  className?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
}

const paddingMap = { sm: '12px', md: '20px', lg: '28px' };

// Uses CSS transitions instead of framer-motion for hover — it's cheaper, doesn't
// re-render on hover, and matches the rest of the design system's motion tokens.
export function GCard({
  variant = 'default',
  hover = false,
  padding = 'md',
  children,
  className,
  onClick,
  style,
}: CardProps) {
  const base: React.CSSProperties = {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    padding: paddingMap[padding],
    position: 'relative',
    boxShadow: 'var(--shadow-xs)',
    transition: 'transform var(--dur-med) var(--ease-out), box-shadow var(--dur-med) var(--ease-out), border-color var(--dur-med) var(--ease-out)',
    cursor: onClick ? 'pointer' : undefined,
    ...style,
    ...(variant === 'accent' && { borderLeft: '3px solid var(--accent)' }),
    ...(variant === 'ghost'  && { background: 'transparent', borderStyle: 'dashed', boxShadow: 'none' }),
  };

  return (
    <div
      style={base}
      className={clsx(hover && 'gcard--hover', className)}
      onClick={onClick}
    >
      {children}
    </div>
  );
}
