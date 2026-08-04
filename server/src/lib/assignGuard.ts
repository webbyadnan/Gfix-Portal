import { prisma } from './prisma';

/**
 * Rejects assignment to a suspended account.
 *
 * A suspended user can't sign in, so anything assigned to them is invisible
 * work that silently rots. The pickers already filter them out, but the id
 * arrives from the client and a stale page (or a direct API call) can still
 * carry one.
 *
 * Returns an error message to send back, or null when the assignee is fine.
 */
export async function rejectIfSuspended(assigneeId?: string | null): Promise<string | null> {
  if (!assigneeId || assigneeId === 'none') return null;

  const user = await prisma.user.findUnique({
    where: { id: assigneeId },
    select: { name: true, isActive: true },
  });
  if (!user) return 'That user no longer exists.';
  if (!user.isActive) return `${user.name} is suspended and cannot be assigned work.`;
  return null;
}
