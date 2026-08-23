import React from 'react';

export interface UserRoleInfo {
  role?: string | null;
  isCoLeader?: boolean | null;
  isOM?: boolean | null;
  isSubOM?: boolean | null;
  isSupportAgent?: boolean | null;
}

export function getRoleBadgeInfo(user?: UserRoleInfo | null): { label: string; style: React.CSSProperties } | null {
  if (!user) return null;

  if (user.role === 'CEO') {
    return {
      label: 'CEO',
      style: {
        backgroundColor: 'rgba(168, 85, 247, 0.15)',
        color: '#c084fc',
        borderColor: 'rgba(168, 85, 247, 0.3)',
      },
    };
  }
  if (user.role === 'MD') {
    return {
      label: 'MD',
      style: {
        backgroundColor: 'rgba(245, 158, 11, 0.15)',
        color: '#fbbf24',
        borderColor: 'rgba(245, 158, 11, 0.3)',
      },
    };
  }
  if (user.isOM) {
    return {
      label: 'OM',
      style: {
        backgroundColor: 'rgba(99, 102, 241, 0.15)',
        color: '#818cf8',
        borderColor: 'rgba(99, 102, 241, 0.3)',
      },
    };
  }
  if (user.isSubOM) {
    return {
      label: 'Sub-OM',
      style: {
        backgroundColor: 'rgba(14, 165, 233, 0.15)',
        color: '#38bdf8',
        borderColor: 'rgba(14, 165, 233, 0.3)',
      },
    };
  }
  if (user.isCoLeader) {
    return {
      label: 'Co-Leader',
      style: {
        backgroundColor: 'rgba(6, 182, 212, 0.15)',
        color: '#22d3ee',
        borderColor: 'rgba(6, 182, 212, 0.3)',
      },
    };
  }
  if (user.role === 'LEADER') {
    return {
      label: 'Leader',
      style: {
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        color: '#34d399',
        borderColor: 'rgba(16, 185, 129, 0.3)',
      },
    };
  }
  if (user.isSupportAgent) {
    return {
      label: 'Support',
      style: {
        backgroundColor: 'rgba(244, 63, 94, 0.15)',
        color: '#fb7185',
        borderColor: 'rgba(244, 63, 94, 0.3)',
      },
    };
  }
  return {
    label: user.role === 'TEAM' ? 'Team' : (user.role || 'Member'),
    style: {
      backgroundColor: 'rgba(148, 163, 184, 0.15)',
      color: '#94a3b8',
      borderColor: 'rgba(148, 163, 184, 0.3)',
    },
  };
}

export function RoleBadge({ user, className = '' }: { user?: UserRoleInfo | null; className?: string }) {
  const info = getRoleBadgeInfo(user);
  if (!info) return null;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '1px 6px',
        borderRadius: '4px',
        fontSize: '10px',
        fontWeight: 700,
        borderStyle: 'solid',
        borderWidth: '1px',
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        lineHeight: 1.3,
        whiteSpace: 'nowrap',
        userSelect: 'none',
        verticalAlign: 'middle',
        ...info.style,
      }}
      className={className}
    >
      {info.label}
    </span>
  );
}
