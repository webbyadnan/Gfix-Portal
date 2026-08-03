import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

/**
 * Middleware: allows access only if the authenticated user has isOM=true.
 * Must be used AFTER verifyToken (which attaches req.isOM).
 *
 * Use this for the parts of Operations a Sub-OM must NOT reach — currently
 * Leave Requests. For everything else prefer requireOperations.
 */
export function requireOM(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.isOM) {
    res.status(403).json({ message: 'Operations Manager access required' });
    return;
  }
  next();
}

/**
 * Allows a full OM or a Sub-OM. A Sub-OM gets the same Operations section
 * apart from Leave Requests, so shared operations endpoints gate on this.
 */
export function requireOperations(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.isOM && !req.isSubOM) {
    res.status(403).json({ message: 'Operations access required' });
    return;
  }
  next();
}
