// File: src/middlewares/admin.middleware.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '../generated/prisma';
import { AuthenticationError, AuthorizationError } from './errorHandler.middleware';

const prisma = new PrismaClient();

// Enhanced admin middleware with better error handling
export const isAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Check if user is authenticated
    if (!req.user?.userId) {
      throw new AuthenticationError('Authentication required');
    }

    // Get user from database to verify role
    const user = await prisma.user.findUnique({ 
      where: { id: req.user.userId },
      select: { id: true, role: true, email: true }
    });
    
    if (!user) {
      throw new AuthenticationError('User tidak ditemukan atau tidak aktif');
    }

    if (user.role !== 'ADMIN') {
      throw new AuthorizationError('Akses ditolak: Hanya admin yang dapat mengakses endpoint ini');
    }

    // Update req.user dengan data terbaru dari database
    req.user.role = user.role;

    next();
  } catch (error) {
    next(error);
  }
};

// Export alias untuk backward compatibility
export const requireAdmin = isAdmin;

// Middleware to check if user is admin or owner of resource
export const isAdminOrOwner = (userIdParam: string = 'userId') => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user?.userId) {
        throw new AuthenticationError('Authentication required');
      }

      // Get user from database
      const user = await prisma.user.findUnique({ 
        where: { id: req.user.userId },
        select: { id: true, role: true }
      });
      
      if (!user) {
        throw new AuthenticationError('User tidak ditemukan');
      }

      // If user is admin, allow access
      if (user.role === 'ADMIN') {
        return next();
      }

      // Check if user owns the resource
      const resourceUserId = req.params[userIdParam] || req.body[userIdParam];
      
      if (resourceUserId && resourceUserId !== req.user.userId) {
        throw new AuthorizationError('Akses ditolak: Anda hanya dapat mengakses data Anda sendiri');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};