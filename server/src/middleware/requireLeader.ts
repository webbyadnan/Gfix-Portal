import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

/**
 * Full LEADER role, or a CEO/Leader-appointed Co-Leader.
 *
 * A Co-Leader is a TEAM-role member granted task-only leader powers within
 * their own department — assign tasks, approve/reject, and change task
 * status. They must NOT reach team management, reviews, projects, or leave,
 * so this guard is applied per-route in leader.routes.ts (task routes only)
 * rather than to the whole leader router the way requireRole(['LEADER']) is.
 */
export function requireLeaderOrCoLeader(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.userRole !== 'LEADER' && !req.isCoLeader) {
    res.status(403).json({ message: 'Leader access required' });
    return;
  }
  next();
}
