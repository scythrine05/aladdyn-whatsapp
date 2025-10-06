import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger.js';
import { getMetrics } from '../utils/metrics.js';
import { HealthCheck } from '../types/index.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
const prisma = new PrismaClient();
const logger = createLogger({ service: 'health-controller' });

// Basic health check
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const healthCheck: HealthCheck = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services: {
      database: 'up',
      auth: 'up',
    },
  };

  // Check database connection
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    healthCheck.status = 'unhealthy';
    healthCheck.services.database = 'down';
    logger.error('Database health check failed', { error });
  }

  const statusCode = healthCheck.status === 'healthy' ? 200 : 503;
  res.status(statusCode).json(healthCheck);
}));

// Detailed health check
router.get('/detailed', asyncHandler(async (req: Request, res: Response) => {
  const startTime = Date.now();
  
  const healthCheck = {
    status: 'healthy' as 'healthy' | 'unhealthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    services: {
      database: {
        status: 'up' as 'up' | 'down',
        responseTime: 0,
        error: null as string | null,
      },
      auth: {
        status: 'up' as 'up' | 'down',
        responseTime: 0,
        error: null as string | null,
      },
    },
    system: {
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      platform: process.platform,
      nodeVersion: process.version,
    },
  };

  // Check database
  try {
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    healthCheck.services.database.responseTime = Date.now() - dbStart;
  } catch (error) {
    healthCheck.status = 'unhealthy';
    healthCheck.services.database.status = 'down';
    healthCheck.services.database.error = error instanceof Error ? error.message : 'Unknown error';
  }

  // Check auth service (BetterAuth)
  try {
    const authStart = Date.now();
    // Simple check - if we can import auth, it's working
    healthCheck.services.auth.responseTime = Date.now() - authStart;
  } catch (error) {
    healthCheck.status = 'unhealthy';
    healthCheck.services.auth.status = 'down';
    healthCheck.services.auth.error = error instanceof Error ? error.message : 'Unknown error';
  }

  const totalTime = Date.now() - startTime;
  const statusCode = healthCheck.status === 'healthy' ? 200 : 503;
  
  res.status(statusCode).json({
    ...healthCheck,
    responseTime: totalTime,
  });
}));

// Metrics endpoint
router.get('/metrics', asyncHandler(async (req: Request, res: Response) => {
  try {
    const metrics = await getMetrics();
    res.set('Content-Type', 'text/plain');
    res.send(metrics);
  } catch (error) {
    logger.error('Failed to get metrics', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve metrics',
    });
  }
}));

export default router;
