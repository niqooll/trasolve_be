import { Router } from 'express';
import * as authController from './auth.controller';
import { validate } from '../../middlewares/validation.middleware';
import { 
  authenticateToken,
  logoutAndBlacklistToken,
  requireAdmin // Assuming you might have admin-specific auth routes later
} from '../../middlewares/auth.middleware';
import { 
  registerSchema, 
  loginSchema, 
  refreshTokenSchema, 
  changePasswordSchema 
} from './auth.validation';

const router = Router();

// === Public Routes ===
router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.post('/refresh', authController.refresh);

// === Protected Routes (require valid access token) ===
router.post(
  '/logout', 
  authenticateToken, 
  logoutAndBlacklistToken, // 1. Blacklists the access token
  authController.logout    // 2. Invalidates the refresh token from DB
);
router.post('/logout-all', authenticateToken, authController.logoutAll);
router.get('/me', authenticateToken, authController.me);
router.put('/change-password', authenticateToken, validate(changePasswordSchema), authController.changePassword);

export default router;

