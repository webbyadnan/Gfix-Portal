import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { JWT_SECRET } from '../lib/jwtSecret';

export async function maintenanceMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Allow health checks, static files, and login/auth status routes to bypass maintenance blocks
  if (
    req.path.startsWith('/health') ||
    req.path.startsWith('/api/auth/login') ||
    req.path.startsWith('/api/auth/me')
  ) {
    return next();
  }

  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: 'maintenanceMode' },
    });
    const isMaintenance = setting?.value === 'true';

    if (isMaintenance) {
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

      if (token) {
        try {
          const decoded = jwt.verify(token, JWT_SECRET) as { role: string };
          if (decoded.role === 'CEO' || decoded.role === 'MD') {
            return next(); // Allow CEO or MD to bypass maintenance lock
          }
        } catch {
          // Token is invalid/expired, let it fall through to block
        }
      }

      res.status(503).json({
        maintenance: true,
        message: 'System is undergoing scheduled database maintenance. Please check back shortly.',
      });
      return;
    }
  } catch (err) {
    // If DB check fails (e.g. table not found/configured yet), allow the request to prevent locking out the app
    console.error('[Maintenance Middleware Error]', err);
  }

  next();
}
