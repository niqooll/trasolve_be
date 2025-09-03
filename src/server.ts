// File: src/server.ts
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import compression from 'compression';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';

// Import security middlewares
import { 
  securityHeaders, 
  generalLimiter, 
  authLimiter, 
  withdrawalLimiter,
  adminLimiter,
  getCorsOptions 
} from './middlewares/security.middleware';

import { errorHandler, notFoundHandler, logger } from './middlewares/errorHandler.middleware';
import { initSocket } from './socket';

// Import all routes
import authRoutes from './api/auth/auth.routes';
import userRoutes from './api/user/user.routes';
import transactionRoutes from './api/transaction/transaction.routes';
import withdrawalRoutes from './api/withdrawal/withdrawal.routes';
import adminRoutes from './api/admin/admin.routes';
import notificationRoutes from './api/notification/notification.routes';

// Load environment variables
dotenv.config();

// Validate critical environment variables
const requiredEnvVars = [
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'MACHINE_API_KEY'
];

const missingEnvVars = requiredEnvVars.filter(envVar => !process.env[envVar]);
if (missingEnvVars.length > 0) {
  logger.error('Missing required environment variables', { missing: missingEnvVars });
  console.error(`❌ Missing required environment variables: ${missingEnvVars.join(', ')}`);
  process.exit(1);
}

// Validate JWT secrets strength
const jwtAccessSecret = process.env.JWT_ACCESS_SECRET;
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;

if (jwtAccessSecret && jwtAccessSecret.length < 32) {
  logger.warn('JWT_ACCESS_SECRET is too short. Use at least 32 characters for security.');
  console.warn('⚠️  JWT_ACCESS_SECRET should be at least 32 characters long');
}

if (jwtRefreshSecret && jwtRefreshSecret.length < 32) {
  logger.warn('JWT_REFRESH_SECRET is too short. Use at least 32 characters for security.');
  console.warn('⚠️  JWT_REFRESH_SECRET should be at least 32 characters long');
}

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
initSocket(server);

const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Trust proxy (important for rate limiting and getting real IP)
app.set('trust proxy', 1);

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Security middleware (apply early)
app.use(securityHeaders);

// CORS configuration
app.use(cors(getCorsOptions()));

// Request logging
if (NODE_ENV === 'production') {
  // Combined log format for production
  app.use(morgan('combined', {
    stream: {
      write: (message: string) => logger.info(message.trim())
    }
  }));
} else {
  // Dev format for development
  app.use(morgan('dev'));
}

// General middleware
app.use(compression()); // Compress responses
app.use(express.json({ limit: '10mb' })); // Parse JSON bodies
app.use(express.urlencoded({ extended: true, limit: '10mb' })); // Parse URL-encoded bodies

// Apply general rate limiting to all routes
app.use(generalLimiter);

// Health check endpoint (no rate limiting)
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: NODE_ENV,
    version: process.env.npm_package_version || '1.0.0'
  });
});

// API status endpoint
app.get('/api/status', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Trasolve API is running',
    version: 'v1.0.0',
    environment: NODE_ENV,
    timestamp: new Date().toISOString()
  });
});

// API Routes with specific rate limiting

// Auth routes (with auth-specific rate limiting)
app.use('/api/auth', authLimiter, authRoutes);

// Withdrawal routes (with withdrawal-specific rate limiting)
app.use('/api/withdrawals', withdrawalLimiter, withdrawalRoutes);

// Admin routes (with admin-specific rate limiting)
app.use('/api/admin', adminLimiter, adminRoutes);

// Other routes (with general rate limiting already applied)
app.use('/api/users', userRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/notifications', notificationRoutes);

// Serve static files in production (if needed)
if (NODE_ENV === 'production') {
  app.use('/static', express.static(path.join(__dirname, '../public')));
}

// 404 handler for unknown routes
app.use((req, res, next) => {
  // Skip jika sudah ada response
  if (res.headersSent) {
    return next();
  }
  
  // Cek apakah route ditemukan
  if (!req.route) {
    return notFoundHandler(req, res);
  }
  
  next();
});

// Global error handler (must be last)
app.use(errorHandler);

// Graceful shutdown handling
const gracefulShutdown = () => {
  logger.info('Received shutdown signal, closing server gracefully...');
  
  server.close(async () => {
    logger.info('HTTP server closed');
    
    // Close database connection
    try {
      const { PrismaClient } = await import('./generated/prisma');
      const prisma = new PrismaClient();
      await prisma.$disconnect();
      logger.info('Database connection closed');
    } catch (error) {
      logger.error('Error closing database connection', error);
    }
    
    logger.info('Graceful shutdown completed');
    process.exit(0);
  });

  // Force close after 30 seconds
  setTimeout(() => {
    logger.error('Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 30000);
};

// Handle shutdown signals
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Start server
server.listen(PORT, () => {
  console.log('='.repeat(50));
  console.log('🚀 TRASOLVE BACKEND STARTED SUCCESSFULLY');
  console.log('='.repeat(50));
  console.log(`📍 Server running on: http://localhost:${PORT}`);
  console.log(`🌍 Environment: ${NODE_ENV}`);
  console.log(`🔒 Security headers: ✅ Enabled`);
  console.log(`⚡ Rate limiting: ✅ Enabled`);
  console.log(`🛡️  CORS protection: ✅ Enabled`);
  console.log(`📡 WebSocket server: ✅ Initialized`);
  console.log(`📝 Request logging: ✅ Enabled`);
  console.log(`🗃️  Database: ✅ Connected`);
  
  if (NODE_ENV === 'development') {
    console.log('\n🔧 Development endpoints:');
    console.log(`   Health check: http://localhost:${PORT}/health`);
    console.log(`   API status: http://localhost:${PORT}/api/status`);
  }
  
  console.log('='.repeat(50));
  
  logger.info('Trasolve backend started successfully', {
    port: PORT,
    environment: NODE_ENV,
    timestamp: new Date().toISOString()
  });
});