import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { asyncHandler } from '../../middlewares/errorHandler.middleware';
import { PrismaClient } from '../../generated/prisma';
import bcrypt from 'bcryptjs';
import { AuthenticationError, ValidationError } from '../../middlewares/errorHandler.middleware';

const prisma = new PrismaClient();

// Fungsi bantuan untuk mengekstrak info klien dari request
const getClientInfo = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('User-Agent')
});

// Controller untuk registrasi pengguna
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { ipAddress, userAgent } = getClientInfo(req);
  const result = await AuthService.registerUser(req.body, ipAddress, userAgent);
  res.status(201).json({
    success: true,
    message: 'Registrasi berhasil',
    data: result // Service sudah mengembalikan format { user, tokens }
  });
});

// Controller untuk login pengguna
export const login = asyncHandler(async (req: Request, res: Response) => {
  const { ipAddress, userAgent } = getClientInfo(req);
  const result = await AuthService.loginUser(req.body, ipAddress, userAgent);
  res.status(200).json({
    success: true,
    message: 'Login berhasil',
    data: result // Service sudah mengembalikan format { user, tokens }
  });
});

// Controller untuk memperbarui access token
export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  const { ipAddress, userAgent } = getClientInfo(req);
  // Service sekarang mengembalikan pasangan token baru yang lengkap saat refresh berhasil
  const result = await AuthService.refreshAccessToken(refreshToken, ipAddress, userAgent);
  res.status(200).json({
    success: true,
    message: 'Token berhasil diperbarui',
    data: result
  });
});

// Controller untuk logout dari satu sesi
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

// Controller untuk logout dari semua perangkat
export const logoutAll = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { ipAddress, userAgent } = getClientInfo(req);
  await AuthService.logoutAllDevices(userId, ipAddress, userAgent);
  res.status(200).json({
    success: true,
    message: 'Berhasil logout dari semua perangkat'
  });
});

// Controller untuk mendapatkan profil pengguna saat ini
export const me = asyncHandler(async (req: Request, res: Response) => {
    const user = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: { 
            id: true, name: true, email: true, points: true, 
            role: true, createdAt: true, updatedAt: true 
        }
    });
    res.status(200).json({ success: true, data: user });
});

// Controller untuk mengganti password pengguna
export const changePassword = asyncHandler(async (req: Request, res: Response) => {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user!.userId;
    const { ipAddress, userAgent } = getClientInfo(req);
    
    // CATATAN: Untuk pemisahan yang lebih baik, logika ini sebaiknya dipindahkan ke AuthService.
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
        throw new AuthenticationError('User tidak ditemukan');
    }
    
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
        throw new ValidationError('Password saat ini salah');
    }

    if (!AuthService.validatePassword(newPassword)) {
        throw new ValidationError('Password baru tidak memenuhi syarat keamanan.');
    }
    
    const hashedNewPassword = await bcrypt.hash(newPassword, 12);
    
    await prisma.$transaction(async (tx) => {
        await tx.user.update({
            where: { id: userId },
            data: { password: hashedNewPassword }
        });
        // Batalkan semua sesi untuk keamanan
        await tx.refreshToken.deleteMany({ where: { userId } });
        await tx.auditLog.create({
            data: { action: 'PASSWORD_CHANGE', userId, ipAddress, userAgent }
        });
    });
    
    res.status(200).json({
        success: true,
        message: 'Password berhasil diubah. Silakan login kembali di semua perangkat.'
    });
});