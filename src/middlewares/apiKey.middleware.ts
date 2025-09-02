// File: src/middlewares/apiKey.middleware.ts
import { Request, Response, NextFunction } from 'express';
import { AuthenticationError } from './errorHandler.middleware';
import { PrismaClient } from '../generated/prisma';

const prisma = new PrismaClient();

// Enhanced API key verification with logging
export const verifyApiKey = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-api-key'] as string;
    const clientInfo = {
      ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent') || 'unknown'
    };

    if (!apiKey) {
      // Log unauthorized API access attempt
      await prisma.auditLog.create({
        data: {
          action: 'API_ACCESS_DENIED',
          ipAddress: clientInfo.ipAddress,
          userAgent: clientInfo.userAgent,
          newValues: { reason: 'Missing API key' }
        }
      });

      throw new AuthenticationError('API Key diperlukan untuk mengakses endpoint ini');
    }

    if (apiKey !== process.env.MACHINE_API_KEY) {
      // Log invalid API key attempt
      await prisma.auditLog.create({
        data: {
          action: 'API_ACCESS_DENIED',
          ipAddress: clientInfo.ipAddress,
          userAgent: clientInfo.userAgent,
          newValues: { reason: 'Invalid API key', providedKey: apiKey.substring(0, 8) + '...' }
        }
      });

      throw new AuthenticationError('API Key tidak valid');
    }

    // Log successful API access
    await prisma.auditLog.create({
      data: {
        action: 'API_ACCESS_GRANTED',
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent,
        newValues: { endpoint: req.originalUrl, method: req.method }
      }
    });

    next();
  } catch (error) {
    next(error);
  }
};

// Multiple API keys support (for different machines/services)
export const verifyApiKeyWithType = (keyType: 'MACHINE' | 'ADMIN' | 'WEBHOOK') => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const apiKey = req.headers['x-api-key'] as string;
      const clientInfo = {
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.get('User-Agent') || 'unknown'
      };

      if (!apiKey) {
        throw new AuthenticationError(`API Key ${keyType} diperlukan`);
      }

      let expectedKey: string | undefined;
      switch (keyType) {
        case 'MACHINE':
          expectedKey = process.env.MACHINE_API_KEY;
          break;
        case 'ADMIN':
          expectedKey = process.env.ADMIN_API_KEY;
          break;
        case 'WEBHOOK':
          expectedKey = process.env.WEBHOOK_API_KEY;
          break;
      }

      if (!expectedKey || apiKey !== expectedKey) {
        await prisma.auditLog.create({
          data: {
            action: 'API_ACCESS_DENIED',
            ipAddress: clientInfo.ipAddress,
            userAgent: clientInfo.userAgent,
            newValues: { 
              reason: 'Invalid API key', 
              keyType,
              providedKey: apiKey.substring(0, 8) + '...' 
            }
          }
        });

        throw new AuthenticationError(`API Key ${keyType} tidak valid`);
      }

      // Log successful access
      await prisma.auditLog.create({
        data: {
          action: 'API_ACCESS_GRANTED',
          ipAddress: clientInfo.ipAddress,
          userAgent: clientInfo.userAgent,
          newValues: { 
            endpoint: req.originalUrl, 
            method: req.method, 
            keyType 
          }
        }
      });

      next();
    } catch (error) {
      next(error);
    }
  };
};

// Rate limiting specifically for API key endpoints
import rateLimit from 'express-rate-limit';

export const apiKeyLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 20, // 20 requests per window for API key endpoints
  message: { 
    message: 'Terlalu banyak permintaan dari API key ini. Coba lagi dalam 5 menit.',
    retryAfter: '5 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request, res: Response): string => {
    const apiKey = req.headers['x-api-key'] as string;
    return apiKey || req.ip || 'unknown';
  }
});