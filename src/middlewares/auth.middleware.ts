import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '../generated/prisma';
import { AuthenticationError, AuthorizationError } from './errorHandler.middleware';

const prisma = new PrismaClient();

// Memperluas tipe Request dari Express untuk menyertakan detail pengguna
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

// Daftar hitam in-memory untuk access token yang dicabut.
// CATATAN: Untuk produksi, gunakan penyimpanan persisten seperti Redis.
const tokenBlacklist = new Set<string>();

/**
 * Menambahkan token ke daftar hitam (mencabutnya).
 * @param token - Access token JWT yang akan dimasukkan ke daftar hitam.
 */
export const blacklistToken = (token: string) => tokenBlacklist.add(token);

/**
 * Memeriksa apakah sebuah token ada di dalam daftar hitam.
 * @param token - Access token JWT yang akan diperiksa.
 * @returns True jika token ada di daftar hitam, false jika sebaliknya.
 */
export const isTokenBlacklisted = (token: string): boolean => tokenBlacklist.has(token);

/**
 * Middleware untuk mengautentikasi permintaan menggunakan access token JWT.
 * Melakukan validasi ketat termasuk daftar hitam, klaim, dan konsistensi role.
 */
export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader?.split(' ')[1];

    if (!token) throw new AuthenticationError('Token akses diperlukan');
    if (isTokenBlacklisted(token)) throw new AuthenticationError('Token telah dicabut');

    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET as string, {
      algorithms: ['HS256'],
      issuer: process.env.JWT_ISSUER || 'trasolve-api',
      audience: process.env.JWT_AUDIENCE || 'trasolve-users'
    }) as any;
    
    if (!decoded.userId || !decoded.role) throw new AuthenticationError('Token tidak valid: struktur tidak sesuai');

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });

    if (!user) throw new AuthenticationError('User tidak ditemukan atau tidak aktif');
    if (user.role !== decoded.role) throw new AuthenticationError('Role user telah berubah, silakan login ulang');

    req.user = { userId: user.id, role: user.role, iat: decoded.iat, exp: decoded.exp };
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return next(new AuthenticationError('Token tidak valid'));
    if (error instanceof jwt.TokenExpiredError) return next(new AuthenticationError('Token telah kadaluarsa'));
    next(error);
  }
};

/**
 * Middleware untuk digunakan pada route logout. Middleware ini memasukkan access token saat ini ke daftar hitam.
 */
export const logoutAndBlacklistToken = (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers['authorization']?.split(' ')[1];
  if (token) {
    blacklistToken(token);
  }
  next();
};

/**
 * Fungsi tingkat tinggi untuk membuat middleware otorisasi berbasis peran.
 * @param allowedRoles - Array berisi peran yang diizinkan untuk mengakses route.
 */
export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return next(new AuthenticationError('Authentication required'));
    if (!allowedRoles.includes(req.user.role)) return next(new AuthorizationError('Akses ditolak: Role tidak memiliki izin'));
    next();
  };
};

/**
 * Middleware pintasan untuk memeriksa peran ADMIN.
 */
export const requireAdmin = requireRole(['ADMIN']);