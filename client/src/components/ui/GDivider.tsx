import React from 'react';

export interface DividerProps {
  label?: string;
  style?: React.CSSProperties;
}

export function GDivider({ label, style }: DividerProps) {
  if (!label) {
    return (
      <div
        style={{
          height: 1,
          background: 'var(--border)',
          margin: '16px 0',
          ...style,
        }}
      />
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        margin: '16px 0',
        ...style,
      }}
    >
      <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
      <span
        style={{
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--text-tertiary)',
          fontFamily: 'var(--font-sans)',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
    </div>
  );
}
