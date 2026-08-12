import React from 'react';
import { Sun, HeartPulse, User, FileText, Clock, CheckCircle2, XCircle, type LucideIcon } from 'lucide-react';
import type { LeaveType, LeaveStatus } from '../../api/leave';

/**
 * Calculates number of calendar/working days between start and end dates inclusive.
 */
export function calculateWorkingDays(startDateStr: string, endDateStr: string): number {
  if (!startDateStr || !endDateStr) return 0;
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
  if (end < start) return 0;

  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    // Exclude weekends (Sunday = 0, Saturday = 6)
    if (day !== 0 && day !== 6) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  // If count is 0 because dates fall strictly on weekends, fallback to total calendar days
  if (count === 0) {
    const diffTime = Math.abs(end.getTime() - start.getTime());
    count = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }
  return count;
}

/**
 * Stat Metric Tile component for PTO Dashboard
 */
interface LeaveStatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  meta?: string;
  accentColor?: string;
}

export const LeaveStatCard: React.FC<LeaveStatCardProps> = ({
  label,
  value,
  icon: Icon,
  meta,
  accentColor,
}) => {
  return (
    <div className="leave-stat-card">
      <div className="leave-stat-card__header">
        <span className="leave-stat-card__label">{label}</span>
        <Icon className="leave-stat-card__icon" style={accentColor ? { color: accentColor } : undefined} />
      </div>
      <div className="leave-stat-card__value" style={accentColor ? { color: accentColor } : undefined}>
        {value}
      </div>
      {meta && <div className="leave-stat-card__meta">{meta}</div>}
    </div>
  );
};

/**
 * Semantic Leave Status Pill
 */
export const LeaveStatusBadge: React.FC<{ status: LeaveStatus }> = ({ status }) => {
  const icons = {
    PENDING: Clock,
    APPROVED: CheckCircle2,
    REJECTED: XCircle,
  };
  const StatusIcon = icons[status] || Clock;

  return (
    <span className={`leave-status-pill leave-status-pill--${status}`}>
      <StatusIcon size={12} />
      {status}
    </span>
  );
};

/**
 * Leave Type Badge with Icon & Color
 */
export const LEAVE_TYPE_CONFIG: Record<LeaveType, { label: string; icon: LucideIcon; color: string; bg: string }> = {
  VACATION: { label: 'Vacation', icon: Sun, color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.12)' },
  SICK: { label: 'Sick Leave', icon: HeartPulse, color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)' },
  PERSONAL: { label: 'Personal', icon: User, color: '#8B5CF6', bg: 'rgba(139, 92, 246, 0.12)' },
  OTHER: { label: 'Other', icon: FileText, color: '#64748B', bg: 'rgba(100, 116, 139, 0.12)' },
};

export const LeaveTypeBadge: React.FC<{ type: LeaveType }> = ({ type }) => {
  const config = LEAVE_TYPE_CONFIG[type] || LEAVE_TYPE_CONFIG.OTHER;
  const Icon = config.icon;

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold"
      style={{ color: config.color, backgroundColor: config.bg }}
    >
      <Icon size={13} />
      {config.label}
    </span>
  );
};

/**
 * Leave Duration Pill Badge
 */
export const LeaveDurationBadge: React.FC<{ startDate: string; endDate: string }> = ({ startDate, endDate }) => {
  const days = calculateWorkingDays(startDate, endDate);
  if (days <= 0) return null;
  return (
    <span className="leave-duration-badge">
      {days} {days === 1 ? 'Working Day' : 'Working Days'}
    </span>
  );
};

/**
 * Interactive Leave Type Grid Selector for Forms
 */
export const LeaveTypeSelector: React.FC<{
  value: LeaveType;
  onChange: (type: LeaveType) => void;
}> = ({ value, onChange }) => {
  const types: LeaveType[] = ['VACATION', 'SICK', 'PERSONAL', 'OTHER'];

  return (
    <div className="leave-type-grid">
      {types.map((t) => {
        const config = LEAVE_TYPE_CONFIG[t];
        const Icon = config.icon;
        const isSelected = value === t;
        return (
          <div
            key={t}
            onClick={() => onChange(t)}
            className={`leave-type-chip ${isSelected ? 'leave-type-chip--selected' : ''}`}
          >
            <Icon className="leave-type-chip__icon" style={{ color: config.color }} />
            <span className="leave-type-chip__label">{config.label}</span>
          </div>
        );
      })}
    </div>
  );
};
