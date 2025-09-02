// File: src/api/admin/admin.routes.ts
import { Router } from 'express';
import * as adminController from './admin.controller';
import { authenticateToken } from '../../middlewares/auth.middleware';
import { isAdmin } from '../../middlewares/admin.middleware';

const router = Router();

// Apply authentication and admin check to all routes
router.use(authenticateToken, isAdmin);

// Admin routes
router.get('/withdrawals/pending', adminController.getPending);
router.get('/users', adminController.getUsers);
router.put('/users/:id/role', adminController.changeRole);
router.put('/withdrawals/:id/approve', adminController.approve);
router.put('/withdrawals/:id/reject', adminController.reject);
router.get('/transactions/all', adminController.getAll);

export default router;