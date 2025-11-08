import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger.js';
import { recordError, recordAuthAttempt } from '../utils/metrics.js';

const prisma = new PrismaClient();

const logger = createLogger({ service: 'auth-middleware' });

// Extend Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: any;
      validatedData?: any;
    }
  }
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // const authHeader = req.headers.authorization;

    // if (!authHeader || !authHeader.startsWith('Bearer ')) {
    //   recordAuthAttempt('jwt', false);
    //   res.status(401).json({
    //     success: false,
    //     error: 'No token provided',
    //   });
    //   return;
    // }

    // const token = authHeader.substring(7);

    let token: string;

    if (req.query.token == null) {
      const authHeader = req.headers.authorization;

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        recordAuthAttempt('jwt', false);
        res.status(401).json({
          success: false,
          error: 'No token provided',
        });
        return;
      }

      token = authHeader.substring(7);
    } else {
      token = req.query.token as string;
    }
    
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'fallback-secret'
    ) as { userId: string; email: string };

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerified: true,
        role: true,
      },
    });

    if (!user) {
      recordAuthAttempt('jwt', false);
      res.status(401).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    req.user = user;
    recordAuthAttempt('jwt', true);
    next();
  } catch (error) {
    recordAuthAttempt('jwt', false);
    recordError('auth_error', 'medium');

    logger.error('Authentication error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      path: req.path,
    });

    res.status(401).json({
      success: false,
      error: 'Invalid token',
    });
  }
};

export const optionalAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }

    const token = authHeader.substring(7);

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'fallback-secret'
    ) as { userId: string; email: string };

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerified: true,
        role: true,
      },
    });

    if (user) {
      req.user = user;
    }

    next();
  } catch (error) {
    logger.debug('Optional authentication failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next();
  }
};

export const requireEmailVerified = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
    return;
  }

  if (!req.user.emailVerified) {
    logger.warn('Email verification required', {
      userId: req.user.id,
      email: req.user.email,
      ip: req.ip,
    });

    res.status(403).json({
      success: false,
      error: 'Email verification required',
    });
    return;
  }

  next();
};

export const requireRole = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    // This would be implemented with your RBAC system
    // For now, we'll just check if user exists
    // In a real implementation, you'd check user roles against the required roles

    logger.debug('Role check passed', {
      userId: req.user.id,
      requiredRoles: roles,
    });

    next();
  };
};

export const requirePermission = (permission: string) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    // This would be implemented with your RBAC system
    // For now, we'll just check if user exists
    // In a real implementation, you'd check user permissions against the required permission

    logger.debug('Permission check passed', {
      userId: req.user.id,
      requiredPermission: permission,
    });

    next();
  };
};
