import { Request, Response, NextFunction } from 'express';
import { createLogger } from '@/utils/logger';
import { recordHttpRequest } from '@/utils/metrics';

export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
  const startTime = Date.now();
  const requestId = req.headers['x-request-id'] as string || `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const logger = createLogger({
    requestId,
    ip: req.ip || 'unknown',
    userAgent: req.get('User-Agent') || 'unknown',
  });

  // Add request ID to response headers
  res.setHeader('X-Request-ID', requestId);

  // Log request
  logger.info('Incoming request', {
    method: req.method,
    url: req.url,
    userAgent: req.get('User-Agent'),
    ip: req.ip,
    userId: (req as any).user?.id,
  });

  // Override res.end to log response
  const originalEnd = res.end;
  res.end = function(chunk?: any, encoding?: any) {
    const duration = Date.now() - startTime;
    const statusCode = res.statusCode;

    // Record metrics
    recordHttpRequest(req.method, req.route?.path || req.path, statusCode, duration / 1000);

    // Log response
    const logLevel = statusCode >= 400 ? 'warn' : 'info';
    logger[logLevel]('Request completed', {
      method: req.method,
      url: req.url,
      statusCode,
      duration: `${duration}ms`,
      userId: (req as any).user?.id,
    });

    // Call original end
    return originalEnd.call(this, chunk, encoding);
  };

  next();
};
