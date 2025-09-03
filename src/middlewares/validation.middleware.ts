// File: src/middlewares/validation.middleware.ts
import { Request, Response, NextFunction } from 'express';
import DOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { ZodError } from 'zod'; // <-- TAMBAHKAN INI
import { ValidationError } from './errorHandler.middleware';

// Setup DOMPurify for server-side XSS prevention
const window = new JSDOM('').window;
const purify = DOMPurify(window);

// Enhanced validation middleware with XSS protection - TANPA ZodError import
export const validate = (schema: any) => 
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Sanitize request body for XSS prevention
      if (req.body && typeof req.body === 'object') {
        req.body = sanitizeObject(req.body);
      }
      
      // Validate request data
      const validatedData = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      
      // Replace request data with validated data
      req.body = validatedData.body || req.body;
      Object.assign(req.query, validatedData.query);
      Object.assign(req.params, validatedData.params);

      return next();
    } catch (error) {
      // --- INI BAGIAN YANG DIPERBAIKI ---
      if (error instanceof ZodError) {
        // Format pesan error dari Zod
        const errorMessages = error.errors.map((err) => {
          return `${err.path.join('.')}: ${err.message}`;
        }).join('; ');
        
        // Buat error kustom dan teruskan ke errorHandler pusat
        const validationError = new ValidationError(`Validasi gagal: ${errorMessages}`);
        return next(validationError); // <-- GUNAKAN next(error)
      }
      
      // Untuk error tak terduga lainnya, biarkan errorHandler yang menangani
      return next(error); // <-- GUNAKAN next(error)
    }
};

// Sanitize object recursively to prevent XSS
function sanitizeObject(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  if (typeof obj === 'string') {
    // Clean HTML and script tags, but preserve basic formatting
    return purify.sanitize(obj, {
      ALLOWED_TAGS: [], // No HTML tags allowed
      ALLOWED_ATTR: [], // No attributes allowed
      KEEP_CONTENT: true // Keep text content
    }).trim();
  }
  
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  
  if (typeof obj === 'object') {
    const sanitized: any = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        // Also sanitize keys to prevent prototype pollution
        const sanitizedKey = typeof key === 'string' ? 
          purify.sanitize(key, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }) : key;
        sanitized[sanitizedKey] = sanitizeObject(obj[key]);
      }
    }
    return sanitized;
  }
  
  return obj;
}

// Specific validation for file uploads (FIXED - handle undefined req.file)
export const validateFileUpload = (
  allowedMimeTypes: string[] = ['image/jpeg', 'image/png', 'image/gif'],
  maxSize: number = 5 * 1024 * 1024 // 5MB
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Type assertion untuk req.file
    const file = (req as any).file;
    
    if (!file) {
      return next();
    }
    
    // Check file type
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: `Tipe file tidak diizinkan. Hanya menerima: ${allowedMimeTypes.join(', ')}`,
        statusCode: 400
      });
    }
    
    // Check file size
    if (file.size > maxSize) {
      return res.status(400).json({
        success: false,
        message: `Ukuran file terlalu besar. Maksimal ${maxSize / (1024 * 1024)}MB`,
        statusCode: 400
      });
    }
    
    next();
  };
};

export { sanitizeObject };