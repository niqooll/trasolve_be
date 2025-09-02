// File: src/api/auth/auth.routes.ts
import { Router } from 'express';
import * as authController from './auth.controller';
import { validate } from '../../middlewares/validate.middleware'; // Impor middleware
import { registerSchema, loginSchema } from './auth.validation'; // Impor skema

const router = Router();

// Terapkan validasi sebelum controller dijalankan
router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);

export default router;