// File: src/api/user/user.routes.ts
import { Router } from 'express';
import * as userController from './user.controller';
import { authenticateToken } from '../../middlewares/auth.middleware';

const router = Router();

router.get('/me', authenticateToken, userController.getMe);
router.put('/me', authenticateToken, userController.updateMe);

export default router;