// File: src/api/transaction/transaction.routes.ts
import { Router } from 'express';
import * as transactionController from './transaction.controller';
import { authenticateToken } from '../../middlewares/auth.middleware';
import { verifyApiKey } from '../../middlewares/apiKey.middleware'; // Impor penjaga mesin

const router = Router();

router.get('/history', authenticateToken, transactionController.getHistory);
router.post('/deposit', verifyApiKey, transactionController.deposit); // Tambahkan rute ini

export default router;