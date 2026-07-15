import React from 'react';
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

// All motion is now CSS transitions via `.gbtn` (defined in index.css). Removing
// framer-motion here shaves per-hover re-renders and keeps the motion language
// consistent with the rest of the design system.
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

  return (
    <button
      type={type}
      onClick={isDisabled ? undefined : onClick}
      disabled={isDisabled}
      style={{ width: fullWidth ? '100%' : undefined }}
      className={clsx(
        'gbtn',
        `gbtn--${variant}`,
        `gbtn--${size}`,
        loading && 'gbtn--loading',
        className,
      )}
    >
      {loading ? <Spinner size={size} /> : children}
    </button>
  );
}

function Spinner({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const px = size === 'sm' ? 14 : size === 'md' ? 16 : 20;
  return (
    <span
      style={{
        width: px,
        height: px,
        borderRadius: '50%',
        border: '2px solid transparent',
        borderTopColor: 'currentColor',
        borderRightColor: 'currentColor',
        display: 'inline-block',
        animation: 'gfix-spin 0.7s linear infinite',
        flexShrink: 0,
      }}
    />
  );
}
