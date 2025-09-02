// File: src/api/auth/auth.routes.ts
import { Router } from 'express';
import * as authController from './auth.controller';
import { validate } from '../../middlewares/validation.middleware';
import { authenticateToken, validateRefreshToken } from '../../middlewares/auth.middleware';
import { 
  registerSchema, 
  loginSchema, 
  refreshTokenSchema, 
  changePasswordSchema 
} from './auth.validation';

const router = Router();

// Public routes
router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.post('/refresh', validate(refreshTokenSchema), validateRefreshToken, authController.refresh);

// Protected routes (require authentication)
router.post('/logout', authenticateToken, authController.logout);
router.post('/logout-all', authenticateToken, authController.logoutAll);
router.get('/me', authenticateToken, authController.me);
router.put('/change-password', authenticateToken, validate(changePasswordSchema), authController.changePassword);

export default router;