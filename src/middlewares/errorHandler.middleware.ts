// File: src/middlewares/errorHandler.middleware.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import winston from 'winston';
import fs from 'fs';
import path from 'path';

// Create logs directory if it doesn't exist
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Setup Winston logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'trasolve-backend' },
  transports: [
    new winston.transports.File({ filename: path.join(logsDir, 'error.log'), level: 'error' }),
    new winston.transports.File({ filename: path.join(logsDir, 'combined.log') }),
  ],
});

// Add console transport in development
if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    )
  }));
}

// Custom Error Classes
export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    
    // Maintain proper stack trace
    Error.captureStackTrace(this, this.constructor);
  }
}

// Error types for better handling
export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
  }
}

export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication required') {
    super(message, 401);
  }
}

export class AuthorizationError extends AppError {
  constructor(message: string = 'Access forbidden') {
    super(message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Resource not found') {
    super(message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}

// Main error handler middleware
export const errorHandler = (
  error: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let statusCode = 500;
  let message = 'Terjadi kesalahan server internal';

  // Log the error
  logger.error('Error occurred:', {
    message: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: (req as any).user?.userId,
    timestamp: new Date().toISOString()
  });

  // Handle different error types
  if (error instanceof AppError) {
    // Our custom application errors
    statusCode = error.statusCode;
    message = error.message;
  } 
  else if (error.name === 'ZodError') {
    // Zod validation errors (handle without importing ZodError)
    statusCode = 400;
    const zodError = error as any;
    if (zodError.errors && Array.isArray(zodError.errors)) {
      const errorMessages = zodError.errors.map((err: any) => 
        `${err.path?.join('.')}: ${err.message}`
      ).join('; ');
      message = `Validasi gagal: ${errorMessages}`;
    } else {
      message = 'Data tidak valid';
    }
  }
  else if (error instanceof PrismaClientKnownRequestError) {
    // Prisma database errors
    switch (error.code) {
      case 'P2002':
        statusCode = 409;
        const target = (error.meta?.target as string[])?.join(', ') || 'field';
        message = `Data dengan ${target} yang sama sudah ada`;
        break;
      case 'P2025':
        statusCode = 404;
        message = 'Data yang dicari tidak ditemukan';
        break;
      case 'P2003':
        statusCode = 400;
        message = 'Operasi tidak dapat dilakukan karena melanggar constraint data';
        break;
      case 'P2021':
        statusCode = 404;
        message = 'Tabel tidak ditemukan di database';
        break;
      default:
        statusCode = 500;
        message = 'Terjadi kesalahan database';
        break;
    }
  }
  else if (error.name === 'JsonWebTokenError') {
    // JWT errors
    statusCode = 401;
    message = 'Token tidak valid';
  }
  else if (error.name === 'TokenExpiredError') {
    // JWT expiration
    statusCode = 401;
    message = 'Token telah kadaluarsa';
  }
  else if (error.message?.includes('CORS')) {
    // CORS errors
    statusCode = 403;
    message = 'Akses ditolak: CORS policy violation';
  }
  else {
    // Unknown errors - don't leak details in production
    if (process.env.NODE_ENV !== 'production') {
      message = error.message;
    }
  }

  // Send error response
  const errorResponse: any = {
    success: false,
    message,
    statusCode
  };

  // Include error details in development
  if (process.env.NODE_ENV !== 'production') {
    errorResponse.stack = error.stack;
    errorResponse.timestamp = new Date().toISOString();
  }

  res.status(statusCode).json(errorResponse);
};

// Async wrapper to catch async errors
export const asyncHandler = (fn: Function) => 
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

// 404 Not Found handler
export const notFoundHandler = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
    statusCode: 404
  });
};

export { logger };