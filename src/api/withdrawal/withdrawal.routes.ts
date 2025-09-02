// File: src/api/withdrawal/withdrawal.routes.ts
import { Router } from 'express';
import * as withdrawalController from './withdrawal.controller';
import { authenticateToken } from '../../middlewares/auth.middleware';

const router = Router();

router.post('/', authenticateToken, withdrawalController.requestWithdrawal);

export default router;