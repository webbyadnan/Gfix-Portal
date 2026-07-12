import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

/**
 * Middleware: allows access only if the authenticated user has isOM=true.
 * Must be used AFTER verifyToken (which attaches req.isOM).
 */
export function requireOM(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.isOM) {
    res.status(403).json({ message: 'Operations Manager access required' });
    return;
  }
  next();
}
