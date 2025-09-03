import { PrismaClient, Prisma } from '../../generated/prisma';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { ConflictError, AuthenticationError, ValidationError } from '../../middlewares/errorHandler.middleware';
import { logger } from '../../middlewares/errorHandler.middleware';

const prisma = new PrismaClient();

// --- Type Definitions ---
type RegisterUserInput = {
  name: string;
  email: string;
  password: string;
};

type LoginUserInput = {
  email: string;
  password: string;
};

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// --- AuthService Class ---
export class AuthService {
  private static readonly ACCESS_TOKEN_EXPIRY = '15m';
  private static readonly REFRESH_TOKEN_EXPIRY = '7d';
  private static readonly SALT_ROUNDS = 12;

  static async registerUser(userData: RegisterUserInput, ipAddress?: string, userAgent?: string) {
    const { name, email, password } = userData;

    try {
      const hashedPassword = await bcrypt.hash(password, this.SALT_ROUNDS);
      const newUser = await prisma.user.create({
        data: {
          name: name.trim(),
          email: email.toLowerCase().trim(),
          password: hashedPassword,
        },
      });

      const tokens = await this.generateTokenPair(newUser.id, newUser.role, ipAddress, userAgent);

      await prisma.auditLog.create({
        data: {
          action: 'USER_REGISTER',
          userId: newUser.id,
          ipAddress,
          userAgent,
          newValues: { name: newUser.name, email: newUser.email, role: newUser.role }
        }
      });
      
      logger.info('User registered successfully', { userId: newUser.id, email: newUser.email, ipAddress });
      
      const { password: _, ...userWithoutPassword } = newUser;
      return { user: userWithoutPassword, tokens };

    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('Email sudah terdaftar. Silakan gunakan email lain atau login.');
      }
      throw error;
    }
  }

  static async loginUser(loginData: LoginUserInput, ipAddress?: string, userAgent?: string) {
    const { email, password } = loginData;

    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      await prisma.auditLog.create({
        data: { action: 'LOGIN_FAILED', ipAddress, userAgent, newValues: { email } }
      });
      throw new AuthenticationError('Email atau password salah');
    }

    await this.cleanupOldTokens(user.id);
    const tokens = await this.generateTokenPair(user.id, user.role, ipAddress, userAgent);

    await prisma.auditLog.create({
      data: { action: 'LOGIN_SUCCESS', userId: user.id, ipAddress, userAgent }
    });

    logger.info('User logged in successfully', { userId: user.id, email: user.email, ipAddress });
    
    const { password: _, ...userWithoutPassword } = user;
    return { user: userWithoutPassword, tokens };
  }

  static async refreshAccessToken(refreshToken: string, ipAddress?: string, userAgent?: string): Promise<TokenPair> {
    if (!refreshToken) {
      throw new ValidationError('Refresh token diperlukan');
    }

    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!) as any;
      const storedToken = await prisma.refreshToken.findFirst({
        where: { token: refreshToken, userId: decoded.userId },
        include: { user: true },
      });

      if (!storedToken || storedToken.expiresAt < new Date()) {
        logger.warn('Attempt to use invalid, expired, or replayed refresh token', { userId: decoded.userId, ipAddress });
        throw new AuthenticationError('Refresh token tidak valid atau telah kadaluarsa');
      }

      if (storedToken.ipAddress !== ipAddress || storedToken.userAgent !== userAgent) {
        logger.error('Suspicious refresh token usage: IP/UA mismatch. Invalidating all sessions.', {
            userId: storedToken.userId,
            storedIp: storedToken.ipAddress,
            currentIp: ipAddress
        });
        await this.logoutAllDevices(storedToken.userId);
        throw new AuthenticationError('Aktivitas mencurigakan terdeteksi. Semua sesi telah dihentikan.');
      }

      await prisma.refreshToken.delete({ where: { id: storedToken.id } });
      const newTokens = await this.generateTokenPair(storedToken.userId, storedToken.user.role, ipAddress, userAgent);
      logger.info('Token refreshed successfully with rotation', { userId: storedToken.userId });
      return newTokens;

    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
        throw new AuthenticationError('Refresh token tidak valid atau telah kadaluarsa');
      }
      throw error;
    }
  }

  static async logoutUser(refreshToken: string, userId?: string, ipAddress?: string, userAgent?: string) {
    if (refreshToken) {
      await prisma.refreshToken.deleteMany({ where: { token: refreshToken } });
    }
    if (userId) {
      await prisma.auditLog.create({
        data: { action: 'LOGOUT', userId, ipAddress, userAgent }
      });
      logger.info('User logged out successfully', { userId });
    }
  }

  static async logoutAllDevices(userId: string, ipAddress?: string, userAgent?: string) {
    await prisma.refreshToken.deleteMany({ where: { userId } });
    await prisma.auditLog.create({
      data: { action: 'LOGOUT_ALL_DEVICES', userId, ipAddress, userAgent }
    });
    logger.info('User logged out from all devices', { userId });
  }

  private static async generateTokenPair(userId: string, role: string, ipAddress?: string, userAgent?: string): Promise<TokenPair> {
    const accessTokenPayload = { 
      userId, 
      role,
      iss: process.env.JWT_ISSUER || 'trasolve-api',
      aud: process.env.JWT_AUDIENCE || 'trasolve-users'
    };
    
    const accessToken = jwt.sign(accessTokenPayload, process.env.JWT_ACCESS_SECRET!, { expiresIn: this.ACCESS_TOKEN_EXPIRY });
    const refreshToken = jwt.sign({ userId, tokenId: crypto.randomUUID() }, process.env.JWT_REFRESH_SECRET!, { expiresIn: this.REFRESH_TOKEN_EXPIRY });

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        ipAddress,
        userAgent,
      }
    });

    return { accessToken, refreshToken, expiresIn: 15 * 60 };
  }

  private static async cleanupOldTokens(userId: string) {
    try {
      const tokens = await prisma.refreshToken.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { id: true }
      });

      if (tokens.length > 5) {
        const tokensToDelete = tokens.slice(5);
        await prisma.refreshToken.deleteMany({
          where: { id: { in: tokensToDelete.map(t => t.id) } }
        });
      }
    } catch (error) {
      logger.error('Error during old token cleanup', { error, userId });
    }
  }

  static validatePassword(password: string): boolean {
    const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*])/;
    return password.length >= 8 && strongRegex.test(password);
  }
}