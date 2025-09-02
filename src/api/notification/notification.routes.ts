// File: src/api/notification/notification.routes.ts
import { Router } from 'express';
import * as controller from './notification.controller';
import { authenticateToken } from '../../middlewares/auth.middleware';

const router = Router();

// Semua rute di sini diproteksi, hanya pengguna yang login yang bisa akses
router.use(authenticateToken);

router.get('/', controller.getUserNotifications);
router.put('/read', controller.markNotificationsAsRead);

export default router;