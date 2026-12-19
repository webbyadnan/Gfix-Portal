import { prisma } from './prisma';

/**
 * Central audit-trail helper. Records who did what and when into ActivityLog.
 *
 * Follows the same spirit as `awardTaskPoints` (lib/taskPoints.ts) — a small,
 * focused writer that mutation handlers call. Logging is best-effort: a failure
 * to record an audit entry must never break the underlying operation, so every
 * write is wrapped in try/catch and swallowed after logging to the console.
 */

// The set of tracked actions. Add new ones here — the DB column is a plain
// string, so extending this requires no migration.
export const ACTIVITY_ACTIONS = {
  TASK_STATUS_CHANGED:    'TASK_STATUS_CHANGED',
  TASK_CREATED:           'TASK_CREATED',
  TASK_APPROVED:          'TASK_APPROVED',
  TASK_REJECTED:          'TASK_REJECTED',
  PROJECT_CREATED:        'PROJECT_CREATED',
  PROJECT_UPDATED:        'PROJECT_UPDATED',
  PROJECT_ARCHIVED:       'PROJECT_ARCHIVED',
  PROJECT_RESTORED:       'PROJECT_RESTORED',
  PROJECT_COMPLETED:      'PROJECT_COMPLETED',
  PROJECT_DELETED:        'PROJECT_DELETED',
  PROJECT_MEMBER_ADDED:   'PROJECT_MEMBER_ADDED',
  PROJECT_MEMBER_REMOVED: 'PROJECT_MEMBER_REMOVED',
  PROJECT_LEADER_CHANGED: 'PROJECT_LEADER_CHANGED',
  PROJECT_FILE_UPLOADED:  'PROJECT_FILE_UPLOADED',
  PROJECT_FILE_DELETED:   'PROJECT_FILE_DELETED',
  PROJECT_FILE_LINK_ADDED:   'PROJECT_FILE_LINK_ADDED',
  PROJECT_FILE_LINK_DELETED: 'PROJECT_FILE_LINK_DELETED',
  USER_ACTIVATED:         'USER_ACTIVATED',
  USER_DEACTIVATED:       'USER_DEACTIVATED',
  USER_ROLE_CHANGED:      'USER_ROLE_CHANGED',
  OM_ASSIGNED:            'OM_ASSIGNED',
  OM_REVOKED:             'OM_REVOKED',
  SUB_OM_ASSIGNED:        'SUB_OM_ASSIGNED',
  SUB_OM_REVOKED:         'SUB_OM_REVOKED',
  SUPPORT_AGENT_ASSIGNED: 'SUPPORT_AGENT_ASSIGNED',
  SUPPORT_AGENT_REVOKED:  'SUPPORT_AGENT_REVOKED',
  CO_LEADER_ASSIGNED:     'CO_LEADER_ASSIGNED',
  CO_LEADER_REVOKED:      'CO_LEADER_REVOKED',
  TASK_CANCELLED:         'TASK_CANCELLED',
  USER_SUSPENDED:         'USER_SUSPENDED',
  USER_REACTIVATED:       'USER_REACTIVATED',
  USER_LOGIN:             'USER_LOGIN',
} as const;

export type ActivityActionType = typeof ACTIVITY_ACTIONS[keyof typeof ACTIVITY_ACTIONS];

// Human-readable labels for each action, reused by the client filter dropdown.
export const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  TASK_STATUS_CHANGED:    'Task status changed',
  TASK_CREATED:           'Task created',
  TASK_APPROVED:          'Task approved',
  TASK_REJECTED:          'Task rejected',
  PROJECT_CREATED:        'Project created',
  PROJECT_UPDATED:        'Project updated',
  PROJECT_ARCHIVED:       'Project archived',
  PROJECT_RESTORED:       'Project restored',
  PROJECT_COMPLETED:      'Project completed',
  PROJECT_DELETED:        'Project deleted',
  PROJECT_MEMBER_ADDED:   'Project member added',
  PROJECT_MEMBER_REMOVED: 'Project member removed',
  PROJECT_LEADER_CHANGED: 'Project leader changed',
  PROJECT_FILE_UPLOADED:  'Project file uploaded',
  PROJECT_FILE_DELETED:   'Project file deleted',
  PROJECT_FILE_LINK_ADDED:   'Project file link added',
  PROJECT_FILE_LINK_DELETED: 'Project file link deleted',
  USER_ACTIVATED:         'User activated',
  USER_DEACTIVATED:       'User deactivated',
  USER_ROLE_CHANGED:      'User role changed',
  OM_ASSIGNED:            'Operations Manager assigned',
  OM_REVOKED:             'Operations Manager revoked',
  SUB_OM_ASSIGNED:        'Sub Operations Manager appointed',
  SUB_OM_REVOKED:         'Sub Operations Manager revoked',
  SUPPORT_AGENT_ASSIGNED: 'Support Agent appointed',
  SUPPORT_AGENT_REVOKED:  'Support Agent revoked',
  CO_LEADER_ASSIGNED:     'Co-Leader appointed',
  CO_LEADER_REVOKED:      'Co-Leader revoked',
  TASK_CANCELLED:         'Task cancelled',
  USER_SUSPENDED:         'User suspended',
  USER_REACTIVATED:       'User reactivated',
  USER_LOGIN:             'Signed in',
};

interface ActivityEntry {
  actorId: string;
  action: ActivityActionType;
  summary: string;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export async function logActivity(entry: ActivityEntry): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        actorId:    entry.actorId,
        action:     entry.action,
        summary:    entry.summary,
        targetType: entry.targetType ?? null,
        targetId:   entry.targetId ?? null,
        metadata:   (entry.metadata ?? undefined) as any,
      },
    });
  } catch (err) {
    // Never let audit logging break the underlying operation.
    console.error('[activityLog] failed to record activity:', err);
  }
}
