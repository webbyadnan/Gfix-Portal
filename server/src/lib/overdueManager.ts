import { prisma } from './prisma';
import { logger } from './logger';
import { createNotification, roleBasePath } from './notifications';

export interface PenaltySettings {
  // Tier 1: Prevention & Nudges
  tier1Enabled: boolean;
  tier1ReminderHours: number; // e.g. 24

  // Tier 2: Points Deduction & Decay
  tier2Enabled: boolean;
  tier2PointsPerDay: number; // e.g. 5
  tier2MaxPointsPerTask: number; // e.g. 25
  tier2LateCompletionDecay: boolean;

  // Tier 3: Overdue Strike & Assignment Warning / Lock
  tier3Enabled: boolean;
  tier3OverdueTaskThreshold: number; // e.g. 3
  tier3StrictLock: boolean;

  // Tier 4: Financial Fine / Monetary Penalty
  tier4Enabled: boolean; // default: false (turned off by default per requirement)
  tier4FineAmount: number; // e.g. 200
  tier4Currency: string; // e.g. 'PKR'
  tier4GraceDays: number; // e.g. 2
}

export const DEFAULT_PENALTY_SETTINGS: PenaltySettings = {
  tier1Enabled: true,
  tier1ReminderHours: 24,
  tier2Enabled: true,
  tier2PointsPerDay: 5,
  tier2MaxPointsPerTask: 25,
  tier2LateCompletionDecay: true,
  tier3Enabled: true,
  tier3OverdueTaskThreshold: 3,
  tier3StrictLock: false,
  tier4Enabled: false, // OFF by default
  tier4FineAmount: 200,
  tier4Currency: 'PKR',
  tier4GraceDays: 2,
};

const SETTINGS_KEY = 'penaltySettings';

/**
 * Loads current penalty settings from system_settings, or returns defaults.
 */
export async function getPenaltySettings(): Promise<PenaltySettings> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SETTINGS_KEY },
    });
    if (!row?.value) return { ...DEFAULT_PENALTY_SETTINGS };
    const parsed = JSON.parse(row.value);
    return { ...DEFAULT_PENALTY_SETTINGS, ...parsed };
  } catch (err) {
    logger.error({ err }, '[overdueManager] Failed to load penalty settings, using defaults');
    return { ...DEFAULT_PENALTY_SETTINGS };
  }
}

/**
 * Updates penalty settings in system_settings.
 */
export async function updatePenaltySettings(settings: Partial<PenaltySettings>): Promise<PenaltySettings> {
  const current = await getPenaltySettings();
  const merged: PenaltySettings = { ...current, ...settings };
  await prisma.systemSetting.upsert({
    where: { key: SETTINGS_KEY },
    update: { value: JSON.stringify(merged) },
    create: { key: SETTINGS_KEY, value: JSON.stringify(merged) },
  });
  return merged;
}

/**
 * Checks an individual user's overdue workload status.
 * Used when creating/assigning tasks to show warning if user has too many overdue tasks.
 */
export async function getUserOverdueStatus(userId: string): Promise<{
  overdueCount: number;
  isLocked: boolean;
  threshold: number;
  strictLock: boolean;
  tasks: Array<{ id: string; title: string; dueDate: Date; isProject: boolean }>;
}> {
  const settings = await getPenaltySettings();
  const now = new Date();

  // Find general tasks
  const generalTasks = await prisma.task.findMany({
    where: {
      assigneeId: userId,
      status: { notIn: ['DONE', 'CANCELLED', 'PENDING_APPROVAL'] },
      dueDate: { lt: now },
    },
    select: { id: true, title: true, dueDate: true },
  });

  // Find project tasks
  const projectTasks = await prisma.projectTask.findMany({
    where: {
      assigneeId: userId,
      status: { notIn: ['DONE', 'CANCELLED', 'PENDING_APPROVAL'] },
      dueDate: { lt: now },
    },
    select: { id: true, title: true, dueDate: true },
  });

  const allOverdue = [
    ...generalTasks.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate!, isProject: false })),
    ...projectTasks.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate!, isProject: true })),
  ];

  const count = allOverdue.length;
  const isLocked = settings.tier3Enabled && count >= settings.tier3OverdueTaskThreshold;

  return {
    overdueCount: count,
    isLocked,
    threshold: settings.tier3OverdueTaskThreshold,
    strictLock: settings.tier3StrictLock,
    tasks: allOverdue,
  };
}

/**
 * The core Overdue Monitor job.
 * Executes Tiers 1, 2, 3, and (if enabled by CEO) Tier 4.
 */
export async function runOverdueSweep(): Promise<{
  nudgesSent: number;
  pointsDeductionsApplied: number;
  totalPointsDeducted: number;
  strikesTriggered: number;
  finesApplied: number;
}> {
  const settings = await getPenaltySettings();
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let nudgesSent = 0;
  let pointsDeductionsApplied = 0;
  let totalPointsDeducted = 0;
  let strikesTriggered = 0;
  let finesApplied = 0;

  // ───────────────────────────────────────────────────────────────────────────
  // 1. Fetch all active tasks with due dates (General & Project)
  // ───────────────────────────────────────────────────────────────────────────
  const openGeneralTasks = await prisma.task.findMany({
    where: {
      status: { notIn: ['DONE', 'CANCELLED', 'PENDING_APPROVAL'] },
      dueDate: { not: null },
      assigneeId: { not: null },
    },
    include: {
      assignee: { select: { id: true, name: true, role: true, email: true } },
    },
  });

  const openProjectTasks = await prisma.projectTask.findMany({
    where: {
      status: { notIn: ['DONE', 'CANCELLED', 'PENDING_APPROVAL'] },
      dueDate: { not: null },
      assigneeId: { not: '' },
    },
    include: {
      assignee: { select: { id: true, name: true, role: true, email: true } },
      project: { select: { id: true, title: true, leaderId: true } },
    },
  });

  // Combine tasks into unified format
  const allTasks = [
    ...openGeneralTasks.map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate!,
      assignee: t.assignee!,
      lastOverduePenalizedAt: t.lastOverduePenalizedAt,
      isProject: false,
      projectId: null,
      leaderId: null,
    })),
    ...openProjectTasks.map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate!,
      assignee: t.assignee,
      lastOverduePenalizedAt: t.lastOverduePenalizedAt,
      isProject: true,
      projectId: t.project.id,
      leaderId: t.project.leaderId,
    })),
  ];

  // User overdue count accumulator for Tier 3
  const userOverdueCounts = new Map<string, { user: any; tasks: typeof allTasks }>();

  for (const task of allTasks) {
    if (!task.assignee) continue;
    const dueTime = task.dueDate.getTime();
    const nowTime = now.getTime();
    const isOverdue = dueTime < nowTime;
    const diffHours = (dueTime - nowTime) / (1000 * 60 * 60);
    const overdueDays = Math.max(1, Math.floor((nowTime - dueTime) / (1000 * 60 * 60 * 24)));
    const rolePath = roleBasePath(task.assignee.role);

    // ─────────────────────────────────────────────────────────────────────────
    // TIER 1: Prevention Nudges & Due Date Alerts
    // ─────────────────────────────────────────────────────────────────────────
    if (settings.tier1Enabled) {
      // (a) Pre-overdue nudge: task due in next X hours (e.g. within 24 hours)
      if (!isOverdue && diffHours > 0 && diffHours <= settings.tier1ReminderHours) {
        // Check if reminder was already sent today for this task
        const existingReminder = await prisma.notification.findFirst({
          where: {
            userId: task.assignee.id,
            entityId: task.id,
            type: 'TASK_ASSIGNED',
            title: { startsWith: 'Deadline Reminder' },
            createdAt: { gte: todayStart },
          },
        });

        if (!existingReminder) {
          await createNotification({
            userId: task.assignee.id,
            type: 'TASK_ASSIGNED',
            title: `Deadline Reminder: ${task.title}`,
            body: `Your task is due in ${Math.round(diffHours)} hours (${task.dueDate.toLocaleDateString()}). Please submit on time.`,
            linkPath: task.isProject ? `${rolePath}/projects/${task.projectId}` : `${rolePath}/tasks`,
            entityId: task.id,
          }).catch(() => {});
          nudgesSent++;
        }
      }

      // (b) Task is overdue: alert assignee and leader once per day
      if (isOverdue) {
        const existingOverdueAlert = await prisma.notification.findFirst({
          where: {
            userId: task.assignee.id,
            entityId: task.id,
            type: 'TASK_ASSIGNED',
            title: { startsWith: 'Task Overdue' },
            createdAt: { gte: todayStart },
          },
        });

        if (!existingOverdueAlert) {
          await createNotification({
            userId: task.assignee.id,
            type: 'TASK_ASSIGNED',
            title: `Task Overdue: ${task.title}`,
            body: `This task passed its deadline on ${task.dueDate.toLocaleDateString()}. Please complete or submit it right away.`,
            linkPath: task.isProject ? `${rolePath}/projects/${task.projectId}` : `${rolePath}/tasks`,
            entityId: task.id,
          }).catch(() => {});
          nudgesSent++;

          // Also alert leader if project task
          if (task.leaderId && task.leaderId !== task.assignee.id) {
            await createNotification({
              userId: task.leaderId,
              type: 'TASK_ASSIGNED',
              title: `Overdue Task Alert: ${task.title}`,
              body: `${task.assignee.name} has an overdue task in your project (due: ${task.dueDate.toLocaleDateString()}).`,
              linkPath: `/leader/projects/${task.projectId}`,
              entityId: task.id,
            }).catch(() => {});
          }
        }
      }
    }

    if (!isOverdue) continue;

    // Accumulate for Tier 3 Strike check
    const existingGroup = userOverdueCounts.get(task.assignee.id) || { user: task.assignee, tasks: [] };
    existingGroup.tasks.push(task);
    userOverdueCounts.set(task.assignee.id, existingGroup);

    // ─────────────────────────────────────────────────────────────────────────
    // TIER 2: Points Deduction for Overdue Tasks
    // ─────────────────────────────────────────────────────────────────────────
    if (settings.tier2Enabled && overdueDays >= 1) {
      // Check if already penalized today
      const alreadyPenalizedToday =
        task.lastOverduePenalizedAt && task.lastOverduePenalizedAt.getTime() >= todayStart.getTime();

      if (!alreadyPenalizedToday) {
        // Calculate cumulative points deducted for this task
        const pastPenalties = await prisma.taskPenalty.aggregate({
          where: {
            taskId: task.id,
            penaltyType: 'POINTS_DEDUCTION',
            status: 'APPLIED',
          },
          _sum: { points: true },
        });
        const currentDeducted = pastPenalties._sum.points || 0;

        if (currentDeducted < settings.tier2MaxPointsPerTask) {
          const pointsToDeduct = Math.min(
            settings.tier2PointsPerDay,
            settings.tier2MaxPointsPerTask - currentDeducted
          );

          if (pointsToDeduct > 0) {
            // Apply negative points in PointsLog so Leaderboard updates immediately
            await prisma.pointsLog.create({
              data: {
                userId: task.assignee.id,
                sourceType: 'OVERDUE_PENALTY',
                sourceId: task.id,
                amount: -pointsToDeduct,
              },
            });

            // Record penalty log
            await prisma.taskPenalty.create({
              data: {
                userId: task.assignee.id,
                taskId: task.id,
                taskTitle: task.title,
                taskType: task.isProject ? 'PROJECT' : 'GENERAL',
                penaltyType: 'POINTS_DEDUCTION',
                tier: 2,
                points: pointsToDeduct,
                status: 'APPLIED',
                reason: `Overdue penalty: ${pointsToDeduct} points deducted for task "${task.title}" (overdue by ${overdueDays}d).`,
              },
            });

            // Mark task as penalized today
            if (task.isProject) {
              await prisma.projectTask.update({
                where: { id: task.id },
                data: { lastOverduePenalizedAt: now },
              });
            } else {
              await prisma.task.update({
                where: { id: task.id },
                data: { lastOverduePenalizedAt: now },
              });
            }

            // In-app notification
            await createNotification({
              userId: task.assignee.id,
              type: 'TASK_ASSIGNED',
              title: `Points Deducted (-${pointsToDeduct} pts)`,
              body: `An overdue penalty of ${pointsToDeduct} points was deducted from your leaderboard score for "${task.title}".`,
              linkPath: task.isProject ? `${rolePath}/projects/${task.projectId}` : `${rolePath}/tasks`,
              entityId: task.id,
            }).catch(() => {});

            pointsDeductionsApplied++;
            totalPointsDeducted += pointsToDeduct;
          }
        }
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // TIER 4: Financial Fine / Monetary Sanctions (OFF BY DEFAULT)
    // ─────────────────────────────────────────────────────────────────────────
    if (settings.tier4Enabled && overdueDays >= settings.tier4GraceDays) {
      // Check if fine was already applied for this task
      const existingFine = await prisma.taskPenalty.findFirst({
        where: {
          taskId: task.id,
          penaltyType: 'FINE',
          status: 'APPLIED',
        },
      });

      if (!existingFine) {
        await prisma.taskPenalty.create({
          data: {
            userId: task.assignee.id,
            taskId: task.id,
            taskTitle: task.title,
            taskType: task.isProject ? 'PROJECT' : 'GENERAL',
            penaltyType: 'FINE',
            tier: 4,
            fineAmount: settings.tier4FineAmount,
            currency: settings.tier4Currency,
            status: 'APPLIED',
            reason: `Fine applied: ${settings.tier4Currency} ${settings.tier4FineAmount} for task "${task.title}" exceeding grace period of ${settings.tier4GraceDays} days.`,
          },
        });

        // Notify assignee
        await createNotification({
          userId: task.assignee.id,
          type: 'TASK_ASSIGNED',
          title: `Overdue Fine Applied (${settings.tier4Currency} ${settings.tier4FineAmount})`,
          body: `A fine of ${settings.tier4Currency} ${settings.tier4FineAmount} has been applied for overdue task "${task.title}". Please submit immediately.`,
          linkPath: task.isProject ? `${rolePath}/projects/${task.projectId}` : `${rolePath}/tasks`,
          entityId: task.id,
        }).catch(() => {});

        finesApplied++;
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TIER 3: Overdue Strike & Assignment Lock Check
  // ───────────────────────────────────────────────────────────────────────────
  if (settings.tier3Enabled) {
    for (const [userId, { user, tasks }] of userOverdueCounts.entries()) {
      if (tasks.length >= settings.tier3OverdueTaskThreshold) {
        // User is at or above strike threshold
        // Check if strike was notified today
        const notifiedToday = await prisma.notification.findFirst({
          where: {
            userId,
            title: { startsWith: '⚠️ Overdue Strike Warning' },
            createdAt: { gte: todayStart },
          },
        });

        if (!notifiedToday) {
          await prisma.taskPenalty.create({
            data: {
              userId,
              penaltyType: 'STRIKE',
              tier: 3,
              points: 0,
              status: 'APPLIED',
              reason: `Overdue strike threshold reached: user currently has ${tasks.length} overdue tasks.`,
            },
          });

          await createNotification({
            userId,
            type: 'TASK_ASSIGNED',
            title: `⚠️ Overdue Strike Warning (${tasks.length} Overdue Tasks)`,
            body: `You have ${tasks.length} overdue tasks! You have crossed the limit of ${settings.tier3OverdueTaskThreshold}. Please clear your overdue workload immediately.`,
            linkPath: `${roleBasePath(user.role)}/tasks`,
          }).catch(() => {});

          strikesTriggered++;
        }
      }
    }
  }

  logger.info(
    {
      nudgesSent,
      pointsDeductionsApplied,
      totalPointsDeducted,
      strikesTriggered,
      finesApplied,
      tier4Enabled: settings.tier4Enabled,
    },
    '[overdueManager] Overdue sweep finished successfully'
  );

  return {
    nudgesSent,
    pointsDeductionsApplied,
    totalPointsDeducted,
    strikesTriggered,
    finesApplied,
  };
}

/**
 * Waives a penalty (e.g. by CEO or OM).
 * If the penalty was a points deduction, restores the points to the user.
 */
export async function waivePenalty(
  penaltyId: string,
  waivedByUserId: string
): Promise<{ success: boolean; message: string }> {
  const penalty = await prisma.taskPenalty.findUnique({
    where: { id: penaltyId },
    include: { user: { select: { id: true, name: true, role: true } } },
  });

  if (!penalty) {
    throw new Error('Penalty record not found');
  }

  if (penalty.status === 'WAIVED') {
    throw new Error('This penalty is already waived');
  }

  await prisma.$transaction(async (tx) => {
    // 1. Mark penalty as waived
    await tx.taskPenalty.update({
      where: { id: penaltyId },
      data: {
        status: 'WAIVED',
        waivedBy: waivedByUserId,
        waivedAt: new Date(),
      },
    });

    // 2. If points were deducted, refund them via PointsLog
    if (penalty.penaltyType === 'POINTS_DEDUCTION' && penalty.points > 0) {
      await tx.pointsLog.create({
        data: {
          userId: penalty.userId,
          sourceType: 'MANUAL_ADJUSTMENT',
          sourceId: penalty.taskId || penalty.id,
          amount: penalty.points, // positive refund
        },
      });
    }
  });

  // Notify user
  await createNotification({
    userId: penalty.userId,
    type: 'TASK_ASSIGNED',
    title: 'Penalty Waived',
    body: `Your penalty (${penalty.penaltyType}${penalty.points ? ` - ${penalty.points} pts restored` : ''}) has been waived by management.`,
    linkPath: `${roleBasePath(penalty.user.role)}/tasks`,
  }).catch(() => {});

  return { success: true, message: 'Penalty waived successfully' };
}
