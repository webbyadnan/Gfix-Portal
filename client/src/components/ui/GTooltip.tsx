import React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';

export interface GTooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
}

export function GTooltip({ content, children, side = 'top' }: GTooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={200}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={6}
            style={{
              background: 'var(--bg-surface-3)',
              border: '1px solid var(--border-bright)',
              color: 'var(--text-primary)',
              fontSize: 12,
              fontFamily: 'var(--font-sans)',
              borderRadius: 'var(--radius-sm)',
              padding: '5px 10px',
              boxShadow: 'var(--shadow-md)',
              zIndex: 10000,
              maxWidth: 220,
            }}
          >
            {content}
            <TooltipPrimitive.Arrow style={{ fill: 'var(--border-bright)' }} />
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
