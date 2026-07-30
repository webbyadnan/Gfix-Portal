import React from 'react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  color?: string;
}

const pxMap = { sm: 16, md: 24, lg: 40 };

export function GSpinner({ size = 'md', color }: SpinnerProps) {
  const px = pxMap[size];
  // The keyframe comes from styles/motion.css (loaded globally via index.css).
  // This used to inject its own <style> tag re-declaring gfix-spin, which meant
  // a duplicate global keyframe plus one extra DOM node per spinner instance.
  return (
    <span
      style={{
        display: 'inline-block',
        width: px,
        height: px,
        borderRadius: '50%',
        border: `${Math.max(2, px * 0.1)}px solid transparent`,
        borderTopColor: color ?? 'var(--accent)',
        animation: 'gfx-spin 0.7s linear infinite',
        flexShrink: 0,
      }}
    />
  );
}

export function GSpinnerPage() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 200 }}>
      <GSpinner size="lg" />
    </div>
  );
}
