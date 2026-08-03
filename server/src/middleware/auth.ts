import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../lib/jwtSecret';
import { prisma } from '../lib/prisma';

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
  isOM?: boolean;    // Operations Manager flag — TODO: include in JWT payload to avoid this per-request DB call
  isSubOM?: boolean; // Sub-OM: OM operations section minus Leave Requests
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
      select: { isOM: true, isSubOM: true },
    });
    req.isOM = dbUser?.isOM ?? false;
    req.isSubOM = dbUser?.isSubOM ?? false;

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
