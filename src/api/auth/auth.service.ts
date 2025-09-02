// File: src/api/auth/auth.service.ts
import { PrismaClient, Prisma } from '../../generated/prisma';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { ConflictError, AuthenticationError, ValidationError } from '../../middlewares/errorHandler.middleware';
import { logger } from '../../middlewares/errorHandler.middleware';

const prisma = new PrismaClient();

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

export class AuthService {
  private static readonly ACCESS_TOKEN_EXPIRY = '15m';
  private static readonly REFRESH_TOKEN_EXPIRY = '7d';
  private static readonly SALT_ROUNDS = 12; // Increased from 10 for better security

  // Register new user
  static async registerUser(userData: RegisterUserInput, ipAddress?: string, userAgent?: string) {
    const { name, email, password } = userData;

    // Additional validation
    if (password.length < 6) {
      throw new ValidationError('Password minimal 6 karakter');
    }

    if (!email.includes('@')) {
      throw new ValidationError('Format email tidak valid');
    }

    try {
      // Hash password with increased salt rounds
      const hashedPassword = await bcrypt.hash(password, this.SALT_ROUNDS);

      // Create user in transaction
      const newUser = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: name.trim(),
            email: email.toLowerCase().trim(),
            password: hashedPassword,
          },
        });

        // Log successful registration
        await tx.auditLog.create({
          data: {
            action: 'USER_REGISTER',
            userId: user.id,
            ipAddress,
            userAgent,
            newValues: {
              name: user.name,
              email: user.email,
              role: user.role
            }
          }
        });

        return user;
      });

      // Remove password from response
      const { password: _, ...userWithoutPassword } = newUser;
      
      // Generate token pair
      const tokens = await this.generateTokenPair(newUser.id, newUser.role);

      logger.info('User registered successfully', { 
        userId: newUser.id, 
        email: newUser.email,
        ipAddress 
      });

      return { 
        user: userWithoutPassword, 
        tokens 
      };

    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictError('Email sudah terdaftar. Silakan gunakan email lain atau login.');
        }
      }
      throw error;
    }
  }

  // Login user
  static async loginUser(loginData: LoginUserInput, ipAddress?: string, userAgent?: string) {
    const { email, password } = loginData;

    if (!email || !password) {
      throw new ValidationError('Email dan password wajib diisi');
    }

    try {
      const user = await prisma.user.findUnique({ 
        where: { email: email.toLowerCase().trim() } 
      });

      if (!user || !(await bcrypt.compare(password, user.password))) {
        // Log failed login attempt
        await prisma.auditLog.create({
          data: {
            action: 'LOGIN_FAILED',
            ipAddress,
            userAgent,
            newValues: { email }
          }
        });

        throw new AuthenticationError('Email atau password salah');
      }

      // Clean up old refresh tokens for this user (optional: keep last 5)
      await this.cleanupOldTokens(user.id);

      // Generate new token pair
      const tokens = await this.generateTokenPair(user.id, user.role);

      // Log successful login
      await prisma.auditLog.create({
        data: {
          action: 'LOGIN_SUCCESS',
          userId: user.id,
          ipAddress,
          userAgent,
        }
      });

      // Remove password from response
      const { password: _, ...userWithoutPassword } = user;

      logger.info('User logged in successfully', { 
        userId: user.id, 
        email: user.email,
        ipAddress 
      });

      return { 
        user: userWithoutPassword, 
        tokens 
      };

    } catch (error) {
      if (error instanceof AuthenticationError) {
        logger.warn('Failed login attempt', { email, ipAddress });
      }
      throw error;
    }
  }

  // Refresh access token
  static async refreshAccessToken(refreshToken: string, ipAddress?: string, userAgent?: string) {
    if (!refreshToken) {
      throw new ValidationError('Refresh token diperlukan');
    }

    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!) as any;
      
      // Find valid refresh token in database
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

      // Generate new access token
      const accessToken = jwt.sign(
        { userId: storedToken.userId, role: storedToken.user.role },
        process.env.JWT_ACCESS_SECRET!,
        { expiresIn: this.ACCESS_TOKEN_EXPIRY }
      );

      // Log token refresh
      await prisma.auditLog.create({
        data: {
          action: 'TOKEN_REFRESH',
          userId: storedToken.userId,
          ipAddress,
          userAgent,
        }
      });

      logger.info('Token refreshed successfully', { userId: storedToken.userId });

      return {
        accessToken,
        expiresIn: 15 * 60 // 15 minutes in seconds
      };

    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AuthenticationError('Refresh token tidak valid');
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new AuthenticationError('Refresh token telah kadaluarsa');
      }
      throw error;
    }
  }

  // Logout user (invalidate refresh token)
  static async logoutUser(refreshToken: string, userId?: string, ipAddress?: string, userAgent?: string) {
    try {
      if (refreshToken) {
        await prisma.refreshToken.deleteMany({
          where: { token: refreshToken }
        });
      }

      // Log logout
      if (userId) {
        await prisma.auditLog.create({
          data: {
            action: 'LOGOUT',
            userId,
            ipAddress,
            userAgent,
          }
        });
      }

      logger.info('User logged out successfully', { userId });
      
    } catch (error) {
      if (error instanceof Error) {
        logger.error('Error during logout', { error: error.message, userId });
      } else {
        logger.error('Error during logout', { error, userId });
      }
    }
  }

  // Logout from all devices (invalidate all refresh tokens)
  static async logoutAllDevices(userId: string, ipAddress?: string, userAgent?: string) {
    try {
      await prisma.refreshToken.deleteMany({
        where: { userId }
      });

      // Log logout from all devices
      await prisma.auditLog.create({
        data: {
          action: 'LOGOUT_ALL_DEVICES',
          userId,
          ipAddress,
          userAgent,
        }
      });

      logger.info('User logged out from all devices', { userId });

    } catch (error) {
      if (error instanceof Error) {
        logger.error('Error during logout', { error: error.message, userId });
      } else {
        logger.error('Error during logout', { error, userId });
      }
    }
  }

  // Generate token pair (access + refresh)
  private static async generateTokenPair(userId: string, role: string): Promise<TokenPair> {
    const payload = { userId, role };
    
    // Generate access token (short-lived)
    const accessToken = jwt.sign(
      payload,
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: this.ACCESS_TOKEN_EXPIRY }
    );

    // Generate refresh token (long-lived)
    const refreshToken = jwt.sign(
      { userId, tokenId: crypto.randomUUID() },
      process.env.JWT_REFRESH_SECRET!,
      { expiresIn: this.REFRESH_TOKEN_EXPIRY }
    );

    // Store refresh token in database
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
      }
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: 15 * 60 // 15 minutes in seconds
    };
  }

  // Clean up old refresh tokens (keep only last 5 per user)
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
          where: {
            id: { in: tokensToDelete.map(t => t.id) }
          }
        });
      }
    } catch (error) {
      if (error instanceof Error) {
        logger.error('Error during logout', { error: error.message, userId });
      } else {
        logger.error('Error during logout', { error, userId });
      }
    }
  }

  // Validate password strength
  static validatePassword(password: string): boolean {
    // At least 8 characters, 1 uppercase, 1 lowercase, 1 number
    const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\$%\^&\*])/;
    return password.length >= 8 && strongRegex.test(password);
  }
}

// Export individual functions for backward compatibility
export const registerUser = AuthService.registerUser;
export const loginUser = AuthService.loginUser;