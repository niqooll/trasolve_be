// File: src/api/auth/auth.controller.ts
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { asyncHandler } from '../../middlewares/errorHandler.middleware';

// Helper function to get client info
const getClientInfo = (req: Request) => ({
  ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
  userAgent: req.get('User-Agent') || 'unknown'
});

// Register new user
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { ipAddress, userAgent } = getClientInfo(req);
  
  const result = await AuthService.registerUser(req.body, ipAddress, userAgent);
  
  res.status(201).json({
    success: true,
    message: 'Registrasi berhasil',
    data: {
      user: result.user,
      accessToken: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      expiresIn: result.tokens.expiresIn
    }
  });
});

// Login user
export const login = asyncHandler(async (req: Request, res: Response) => {
  const { ipAddress, userAgent } = getClientInfo(req);
  
  const result = await AuthService.loginUser(req.body, ipAddress, userAgent);
  
  res.status(200).json({
    success: true,
    message: 'Login berhasil',
    data: {
      user: result.user,
      accessToken: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      expiresIn: result.tokens.expiresIn
    }
  });
});

// Refresh access token
export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  const { ipAddress, userAgent } = getClientInfo(req);
  
  const result = await AuthService.refreshAccessToken(refreshToken, ipAddress, userAgent);
  
  res.status(200).json({
    success: true,
    message: 'Token berhasil diperbarui',
    data: result
  });
});

// Logout user
export const logout = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  const userId = req.user?.userId;
  const { ipAddress, userAgent } = getClientInfo(req);
  
  await AuthService.logoutUser(refreshToken, userId, ipAddress, userAgent);
  
  res.status(200).json({
    success: true,
    message: 'Logout berhasil'
  });
});

// Logout from all devices
export const logoutAll = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { ipAddress, userAgent } = getClientInfo(req);
  
  await AuthService.logoutAllDevices(userId, ipAddress, userAgent);
  
  res.status(200).json({
    success: true,
    message: 'Berhasil logout dari semua perangkat'
  });
});

// Get current user info (protected endpoint)
export const me = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  
  // This could be moved to a user service
  const { PrismaClient } = await import('../../generated/prisma');
  const prisma = new PrismaClient();
  
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      points: true,
      role: true,
      createdAt: true,
      updatedAt: true
    }
  });
  
  res.status(200).json({
    success: true,
    data: user
  });
});

// Change password (protected endpoint)
export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.user!.userId;
  const { ipAddress, userAgent } = getClientInfo(req);
  
  // Import bcrypt here to avoid import issues
  const bcrypt = await import('bcryptjs');
  const { PrismaClient } = await import('../../generated/prisma');
  const prisma = new PrismaClient();
  
  // Get current user
  const user = await prisma.user.findUnique({
    where: { id: userId }
  });
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User tidak ditemukan'
    });
  }
  
  // Verify current password
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
  if (!isCurrentPasswordValid) {
    return res.status(400).json({
      success: false,
      message: 'Password saat ini salah'
    });
  }
  
  // Validate new password
  if (!AuthService.validatePassword(newPassword)) {
    return res.status(400).json({
      success: false,
      message: 'Password baru harus minimal 8 karakter dengan kombinasi huruf besar, kecil, angka, dan simbol'
    });
  }
  
  // Hash new password
  const hashedNewPassword = await bcrypt.hash(newPassword, 12);
  
  // Update password and logout from all devices for security
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { password: hashedNewPassword }
    });
    
    // Invalidate all refresh tokens
    await tx.refreshToken.deleteMany({
      where: { userId }
    });
    
    // Log password change
    await tx.auditLog.create({
      data: {
        action: 'PASSWORD_CHANGE',
        userId,
        ipAddress,
        userAgent,
      }
    });
  });
  
  res.status(200).json({
    success: true,
    message: 'Password berhasil diubah. Silakan login kembali di semua perangkat.'
  });
});