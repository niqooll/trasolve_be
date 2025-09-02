// File: src/middlewares/apiKey.middleware.ts
import { Request, Response, NextFunction } from 'express';

export const verifyApiKey = (req: Request, res: Response, next: NextFunction) => {
  const apiKey = req.headers['x-api-key']; // Mesin akan mengirim kunci di header ini

  if (!apiKey || apiKey !== process.env.MACHINE_API_KEY) {
    return res.status(401).json({ message: 'Akses ditolak: API Key tidak valid.' });
  }

  next(); // Jika kunci valid, lanjutkan
};