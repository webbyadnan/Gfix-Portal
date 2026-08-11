import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../lib/jwtSecret';
import { prisma } from '../lib/prisma';

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
  isOM?: boolean;    // Operations Manager flag — TODO: include in JWT payload to avoid this per-request DB call
  isSubOM?: boolean; // Sub-OM: OM operations section minus Leave Requests
  isSupportAgent?: boolean; // Support queue only, no Operations section
  isCoLeader?: boolean; // Task-only leader powers, scoped to this user's own department
}

export async function verifyToken(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.error('401 - No token provided for URL:', req.originalUrl);
    res.status(401).json({ message: 'No token provided' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as {
      userId: string;
      role: string;
    };
    req.userId = payload.userId;
    req.userRole = payload.role;

    // Attach isOM — one extra DB call per request.
    // TODO: include isOM in the JWT payload at login/invite to eliminate this call.
    const dbUser = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { isOM: true, isSubOM: true, isSupportAgent: true, isCoLeader: true, isActive: true } as any,
    });

    // Suspension has to bite immediately. JWTs are stateless, so a suspended
    // user keeps a structurally valid token until it expires — without this
    // check they'd keep working for up to 7 days. This turns the very next
    // request into a 401, and the client's interceptor logs them out.
    // ACCOUNT_SUSPENDED is a distinct code so the client can show the real
    // reason instead of a generic "session expired".
    if (dbUser && !dbUser.isActive) {
      res.status(401).json({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended. Contact your administrator.',
      });
      return;
    }

    req.isOM = !!(dbUser?.isOM);
    req.isSubOM = !!((dbUser as any)?.isSubOM);
    req.isSupportAgent = !!((dbUser as any)?.isSupportAgent);
    req.isCoLeader = !!((dbUser as any)?.isCoLeader);


    next();
  } catch (err) {
    console.error('401 - Invalid token for URL:', req.originalUrl);
    console.error('Token length:', token.length);
    console.error('Error details:', err);
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

export function requireRole(allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.userRole || !allowedRoles.includes(req.userRole)) {
      res.status(403).json({ message: 'Forbidden: Insufficient permissions' });
      return;
    }
    next();
  };
}
