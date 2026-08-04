import React from 'react';
import { GBadge } from './GBadge';

type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE' | 'OVERDUE' | 'CANCELLED';
type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT';

const STATUS_MAP: Record<
  TaskStatus | AttendanceStatus,
  { variant: 'success' | 'warning' | 'danger' | 'muted' | 'accent'; label: string }
> = {
  TODO:              { variant: 'muted',   label: 'To Do'          },
  IN_PROGRESS:       { variant: 'accent',  label: 'In Progress'    },
  PENDING_APPROVAL:  { variant: 'warning', label: 'Pending Approval' },
  DONE:              { variant: 'success', label: 'Done'           },
  OVERDUE:           { variant: 'danger',  label: 'Overdue'        },
  CANCELLED:         { variant: 'muted',   label: 'Cancelled'      },

  PRESENT:           { variant: 'success', label: 'Present'        },
  LATE:              { variant: 'warning', label: 'Late'           },
  ABSENT:            { variant: 'danger',  label: 'Absent'         },
};

export function GStatusBadge({ status }: { status: string }) {
  const cfg = STATUS_MAP[status as TaskStatus | AttendanceStatus];
  if (!cfg) return <GBadge variant="muted">{status}</GBadge>;
  return <GBadge variant={cfg.variant}>{cfg.label}</GBadge>;
}

// ── Priority ─────────────────────────────────────────────────
const PRIORITY_MAP: Record<string, { variant: 'success' | 'warning' | 'danger'; label: string }> = {
  URGENT: { variant: 'danger',  label: '🔴 URGENT' },
  HIGH:   { variant: 'danger',  label: 'HIGH' },
  MEDIUM: { variant: 'warning', label: 'MED'  },
  LOW:    { variant: 'success', label: 'LOW'  },
  // numeric aliases  (4=URGENT, 3=HIGH, 2=MED, 1=LOW)
  '4':    { variant: 'danger',  label: '🔴 URGENT' },
  '3':    { variant: 'danger',  label: 'HIGH' },
  '2':    { variant: 'warning', label: 'MED'  },
  '1':    { variant: 'success', label: 'LOW'  },
};

export function GPriorityBadge({ priority }: { priority?: string | number | null }) {
  if (!priority) return null;
  const key = String(priority);
  const cfg = PRIORITY_MAP[key];
  if (!cfg) return null;
  return (
    <GBadge variant={cfg.variant}>
      <span style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.04em' }}>{cfg.label}</span>
    </GBadge>
  );
}
