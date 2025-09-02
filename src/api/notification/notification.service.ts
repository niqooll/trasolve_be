// File: src/api/notification/notification.service.ts
import { PrismaClient } from '../../generated/prisma';

const prisma = new PrismaClient();

/**
 * Mengambil semua notifikasi milik seorang pengguna.
 */
export const getNotifications = (userId: string) => {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' }, // Tampilkan yang terbaru di atas
  });
};

/**
 * Menandai semua notifikasi yang belum dibaca milik seorang pengguna menjadi sudah dibaca.
 */
export const markAsRead = (userId: string) => {
  return prisma.notification.updateMany({
    where: { 
      userId, 
      isRead: false 
    },
    data: { 
      isRead: true 
    },
  });
};