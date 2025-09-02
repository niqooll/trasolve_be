// File: src/middlewares/auth.middleware.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '../generated/prisma';
import { AuthenticationError, AuthorizationError } from './errorHandler.middleware';

const prisma = new PrismaClient();

// Extend Request interface to include user data
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        role: string;
        iat?: number;
        exp?: number;
      };
    }
  }
}

// Main authentication middleware
export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      throw new AuthenticationError('Token akses diperlukan');
    }

    // Verify JWT access token
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET as string) as any;
    
    // Check if user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, role: true, email: true, name: true }
    });

    if (!user) {
      throw new AuthenticationError('User tidak ditemukan atau tidak aktif');
    }

    // Attach user info to request
    req.user = {
      userId: user.id,
      role: user.role,
      iat: decoded.iat,
      exp: decoded.exp
    };

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return next(new AuthenticationError('Token tidak valid'));
    }
    if (error instanceof jwt.TokenExpiredError) {
      return next(new AuthenticationError('Token telah kadaluarsa'));
    }
    next(error);
  }
};

// Optional authentication (for endpoints that work with or without auth)
export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET as string) as any;
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, role: true, email: true, name: true }
      });

      if (user) {
        req.user = {
          userId: user.id,
          role: user.role,
          iat: decoded.iat,
          exp: decoded.exp
        };
      }
    }
    
    next();
  } catch {
    // If token is invalid, just continue without authentication
    next();
  }
};

// Role-based authorization middleware
export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AuthorizationError('Akses ditolak: Role tidak memiliki izin'));
    }

    next();
  };
};

// Admin-only middleware (shorthand for requireRole(['ADMIN']))
export const requireAdmin = requireRole(['ADMIN']);

// User or Admin middleware
export const requireUserOrAdmin = requireRole(['USER', 'ADMIN']);

// API Key authentication for vending machines
export const authenticateApiKey = (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-api-key'] as string;
    
    if (!apiKey) {
      throw new AuthenticationError('API Key diperlukan');
    }

    if (apiKey !== process.env.MACHINE_API_KEY) {
      throw new AuthenticationError('API Key tidak valid');
    }

    next();
  } catch (error) {
    next(error);
  }
};

// Refresh token validation
export const validateRefreshToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      throw new AuthenticationError('Refresh token diperlukan');
    }

    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET as string) as any;
    
    // Check if refresh token exists in database and is still valid
    const storedToken = await prisma.refreshToken.findFirst({
      where: {
        token: refreshToken,
        userId: decoded.userId,
        expiresAt: { gt: new Date() }
      },
      include: { user: true }
    });

    if (!storedToken) {
      throw new AuthenticationError('Refresh token tidak valid atau telah kadaluarsa');
    }

    // Attach user info to request
    req.user = {
      userId: storedToken.user.id,
      role: storedToken.user.role
    };

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return next(new AuthenticationError('Refresh token tidak valid'));
    }
    if (error instanceof jwt.TokenExpiredError) {
      return next(new AuthenticationError('Refresh token telah kadaluarsa'));
    }
    next(error);
  }
};

// Check if user owns the resource (for user-specific endpoints)
export const requireOwnership = (userIdParam: string = 'userId') => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }

    // Admin can access any resource
    if (req.user.role === 'ADMIN') {
      return next();
    }

    // Check if user owns the resource
    const resourceUserId = req.params[userIdParam] || req.body[userIdParam];
    
    if (resourceUserId && resourceUserId !== req.user.userId) {
      return next(new AuthorizationError('Akses ditolak: Anda hanya dapat mengakses data Anda sendiri'));
    }

    next();
  };
};