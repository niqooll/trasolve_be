import { z } from 'zod';

// Password validation regex: at least 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

// Strong password schema
const strongPasswordSchema = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .max(128, 'Password maksimal 128 karakter')
  .regex(passwordRegex, 'Password harus mengandung 1 huruf besar, 1 kecil, 1 angka, dan 1 karakter khusus.');

// Basic password schema (for login)
const basicPasswordSchema = z.string().min(1, 'Password wajib diisi');

// Name validation
const nameSchema = z
  .string()
  .min(2, 'Nama minimal 2 karakter')
  .max(100, 'Nama maksimal 100 karakter')
  .regex(/^[a-zA-Z\s'-]+$/, 'Nama hanya boleh mengandung huruf, spasi, apostrof, atau tanda hubung.')
  .transform(val => val.trim());

// Email validation
const emailSchema = z
  .string()
  .email('Format email tidak valid')
  .max(254, 'Email terlalu panjang')
  .transform(val => val.toLowerCase().trim());

// Register schema
export const registerSchema = z.object({
  body: z.object({
    name: nameSchema,
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string()
  }).refine(data => data.password === data.confirmPassword, {
    message: 'Konfirmasi password tidak cocok',
    path: ['confirmPassword']
  })
});

// Login schema
export const loginSchema = z.object({
  body: z.object({
    email: emailSchema,
    password: basicPasswordSchema
  })
});

// Refresh token schema
export const refreshTokenSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token wajib diisi')
  })
});

// Change password schema
export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: basicPasswordSchema,
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string()
  }).refine(data => data.newPassword === data.confirmNewPassword, {
    message: 'Konfirmasi password baru tidak cocok',
    path: ['confirmNewPassword']
  }).refine(data => data.currentPassword !== data.newPassword, {
    message: 'Password baru harus berbeda dari password saat ini',
    path: ['newPassword']
  })
});
