// File: src/middlewares/admin.middleware.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '../generated/prisma'; 

const prisma = new PrismaClient();

export const isAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.userId) {
      return res.sendStatus(401);
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
    
    if (user && user.role === 'ADMIN') {
      next();
    } else {
      res.sendStatus(403);
    }
  } catch (error) {
    res.status(500).json({ message: 'Terjadi kesalahan internal' });
  }
};