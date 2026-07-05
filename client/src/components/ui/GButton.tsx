import React from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';

export interface ButtonProps {
  variant?: 'primary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children?: React.ReactNode;
  fullWidth?: boolean;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
}

const sizeStyles: Record<string, string> = {
  sm: 'px-3 py-1.5 text-[12px] gap-1.5',
  md: 'px-4 py-2 text-[13px] gap-2',
  lg: 'px-6 py-2.5 text-[14px] gap-2',
};

const variantStyles: Record<string, string> = {
  primary: 'text-[var(--bg-base)]',
  ghost: 'border border-[var(--border)]',
  danger: '',
  success: '',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  onClick,
  children,
  fullWidth = false,
  type = 'button',
  className,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const baseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'var(--font-sans)',
    fontWeight: 500,
    borderRadius: 'var(--radius-sm)',
    border: 'none',
    cursor: isDisabled ? 'not-allowed' : 'pointer',
    opacity: isDisabled && !loading ? 0.5 : 1,
    width: fullWidth ? '100%' : undefined,
    whiteSpace: 'nowrap' as const,
    transition: 'background 150ms, box-shadow 150ms, opacity 150ms',
    outline: 'none',
    position: 'relative' as const,
    ...(variant === 'primary' && {
      background: 'var(--accent)',
      color: 'var(--bg-base)',
    }),
    ...(variant === 'ghost' && {
      background: 'transparent',
      color: 'var(--text-secondary)',
      border: '1px solid var(--border)',
    }),
    ...(variant === 'danger' && {
      background: 'var(--danger-muted)',
      color: 'var(--danger)',
      border: '1px solid transparent',
    }),
    ...(variant === 'success' && {
      background: 'var(--success-muted)',
      color: 'var(--success)',
      border: '1px solid transparent',
    }),
  };

  return (
    <motion.button
      type={type}
      style={baseStyle}
      className={clsx(sizeStyles[size], variantStyles[variant], className)}
      onClick={isDisabled ? undefined : onClick}
      disabled={isDisabled}
      whileTap={isDisabled ? {} : { scale: 0.97 }}
      whileHover={
        isDisabled
          ? {}
          : variant === 'primary'
          ? { background: 'var(--accent-hover)' }
          : variant === 'ghost'
          ? { background: 'var(--bg-surface-2)', color: 'var(--text-primary)' }
          : {}
      }
      onFocus={(e) => {
        (e.currentTarget as HTMLElement).style.outline = '2px solid var(--accent)';
        (e.currentTarget as HTMLElement).style.outlineOffset = '2px';
      }}
      onBlur={(e) => {
        (e.currentTarget as HTMLElement).style.outline = 'none';
      }}
    >
      {loading ? <Spinner size="sm" /> : children}
    </motion.button>
  );
}

// Inline Spinner used by Button loading state
function Spinner({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const px = size === 'sm' ? 14 : size === 'md' ? 22 : 38;
  return (
    <span
      style={{
        width: px,
        height: px,
        borderRadius: '50%',
        border: '2px solid transparent',
        borderTopColor: 'currentColor',
        display: 'inline-block',
        animation: 'gfix-spin 0.7s linear infinite',
        flexShrink: 0,
      }}
    />
  );
}
