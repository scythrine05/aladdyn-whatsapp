import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { recordError } from '@/utils/metrics';
import { ApiResponse } from '@/types';

const logger = createLogger({ service: 'error-handler' });

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export class CustomError extends Error implements AppError {
  public statusCode: number;
  public isOperational: boolean;

  constructor(message: string, statusCode: number = 500, isOperational: boolean = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;

    Error.captureStackTrace(this, this.constructor);
  }
}

export const createError = (message: string, statusCode: number = 500): AppError => {
  return new CustomError(message, statusCode);
};

export const handlePrismaError = (error: Prisma.PrismaClientKnownRequestError): AppError => {
  switch (error.code) {
    case 'P2002':
      return createError('A record with this information already exists', 409);
    case 'P2025':
      return createError('Record not found', 404);
    case 'P2003':
      return createError('Foreign key constraint failed', 400);
    case 'P2014':
      return createError('Invalid ID provided', 400);
    case 'P2016':
      return createError('Query interpretation error', 400);
    case 'P2021':
      return createError('Table does not exist', 500);
    case 'P2022':
      return createError('Column does not exist', 500);
    default:
      return createError('Database operation failed', 500);
  }
};

export const errorHandler = (
  error: AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Internal Server Error';
  let isOperational = error.isOperational !== false;

  // Handle Prisma errors
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const prismaError = handlePrismaError(error);
    statusCode = prismaError.statusCode || 500;
    message = prismaError.message;
    isOperational = true;
  }

  // Handle validation errors
  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    isOperational = true;
  }

  // Handle JWT errors
  if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
    isOperational = true;
  }

  if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
    isOperational = true;
  }

  // Log error
  const logContext = {
    error: error.message,
    stack: error.stack,
    statusCode,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: (req as any).user?.id,
  };

  if (statusCode >= 500) {
    logger.error('Server error occurred', logContext);
    recordError('server_error', 'high');
  } else {
    logger.warn('Client error occurred', logContext);
    recordError('client_error', 'medium');
  }

  // Record metrics
  recordError('http_error', statusCode >= 500 ? 'high' : 'medium');

  // Send error response
  const response: ApiResponse = {
    success: false,
    error: message,
  };

  // Include stack trace in development
  if (process.env.NODE_ENV === 'development' && !isOperational) {
    (response as any).stack = error.stack;
  }

  res.status(statusCode).json(response);
};

export const notFoundHandler = (req: Request, res: Response): void => {
  const response: ApiResponse = {
    success: false,
    error: `Route ${req.method} ${req.path} not found`,
  };

  logger.warn('Route not found', {
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
  });

  recordError('not_found', 'low');
  res.status(404).json(response);
};

export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
