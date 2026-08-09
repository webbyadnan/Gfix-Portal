import React from 'react';
import * as AvatarPrimitive from '@radix-ui/react-avatar';
import { User } from 'lucide-react';

export interface AvatarProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl' | '3xl';
  name?: string;
  src?: string | null;
  onlineIndicator?: boolean;
  className?: string;
}

const sizeMap: Record<string, number> = {
  xs: 20, sm: 24, md: 32, lg: 40, xl: 56, xxl: 72, '3xl': 96,
};

// Deterministic color from name
const COLORS = ['var(--accent)', 'var(--success)', 'var(--danger)', 'var(--warning)', '#818cf8', '#c084fc'];
function nameToColor(name?: string): string {
  if (!name) return COLORS[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return COLORS[Math.abs(hash) % COLORS.length];
}

function getInitials(name?: string): string {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
}

export function GAvatar({ size = 'md', name, src, onlineIndicator, className }: AvatarProps) {
  const px = sizeMap[size];
  const bg = nameToColor(name);
  const dotSize = 8;

  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }} className={className}>
      <AvatarPrimitive.Root
        style={{
          width: px,
          height: px,
          borderRadius: '50%',
          overflow: 'hidden',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <AvatarPrimitive.Image
          src={src ?? undefined}
          alt={name}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <AvatarPrimitive.Fallback
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: bg,
            color: 'var(--bg-base)',
            fontSize: Math.max(px * 0.33, 9),
            fontWeight: 600,
            fontFamily: 'var(--font-sans)',
          }}
          delayMs={0}
        >
          {name ? getInitials(name) : <User size={px * 0.45} />}
        </AvatarPrimitive.Fallback>
      </AvatarPrimitive.Root>

      {onlineIndicator && (
        <span
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: dotSize,
            height: dotSize,
            borderRadius: '50%',
            background: 'var(--success)',
            border: '2px solid var(--bg-surface)',
          }}
        />
      )}
    </span>
  );
}
