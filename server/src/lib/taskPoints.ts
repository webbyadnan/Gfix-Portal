import { PrismaClient } from '@prisma/client';

/**
 * Awards points to a user for completing a task.
 * Call this INSIDE an existing transaction (`tx`) when a task's status changes
 * to DONE and it wasn't already DONE.
 *
 * Guards:
 *  - Only creates a PointsLog if the task has points > 0.
 *  - Does NOT check for duplicate logs — callers must ensure this is only
 *    called on a genuine DONE transition (i.e. previous status != DONE).
 */
export async function awardTaskPoints(
  tx: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>,
  {
    userId,
    taskId,
    points,
  }: { userId: string; taskId: string; points: number }
): Promise<void> {
  if (points <= 0) return;

  await tx.pointsLog.create({
    data: {
      userId,
      sourceType: 'TASK',
      sourceId:   taskId,
      amount:     points,
    },
  });
}
