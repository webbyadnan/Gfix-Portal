import React from 'react';
import { motion } from 'framer-motion';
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

export function GCard({ variant = 'default', hover = false, padding = 'md', children, className, onClick, style }: CardProps) {
  const base: React.CSSProperties = {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    padding: paddingMap[padding],
    position: 'relative' as const,
    ...style,
    ...(variant === 'accent' && { borderLeft: '3px solid var(--accent)' }),
    ...(variant === 'ghost' && { background: 'transparent', borderStyle: 'dashed' }),
  };

  if (hover) {
    return (
      <motion.div
        style={{ ...base, cursor: onClick ? 'pointer' : undefined }}
        className={clsx(className)}
        whileHover={{ y: -2, boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}
        transition={{ duration: 0.15 }}
        onClick={onClick}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div style={{ ...base, cursor: onClick ? 'pointer' : undefined }} className={clsx(className)} onClick={onClick}>
      {children}
    </div>
  );
}
