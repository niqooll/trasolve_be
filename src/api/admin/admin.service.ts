// File: src/api/admin/admin.service.ts
import { PrismaClient } from '../../generated/prisma';
const prisma = new PrismaClient();
import { getIO } from '../../socket';

export const getPendingWithdrawals = () => {
  return prisma.transaction.findMany({
    where: { type: 'WITHDRAWAL', status: 'PENDING' },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  });
};

export const getAllUsers = () => {
  return prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    // Pilih kolom yang ingin ditampilkan, jangan sertakan password
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      points: true,
      createdAt: true,
    },
  });
};

export const updateUserRole = async (userId: string, newRole: string) => {
  // Validasi sederhana untuk memastikan role yang dimasukkan benar
  if (newRole !== 'ADMIN' && newRole !== 'USER') {
    throw new Error('Peran tidak valid. Gunakan "ADMIN" atau "USER".');
  }
  return prisma.user.update({
    where: { id: userId },
    data: { role: newRole },
  });
};

export const approveWithdrawal = async (transactionId: string, adminId: string) => {
  const transaction = await prisma.transaction.update({
    where: { id: transactionId, status: 'PENDING' },
    data: { 
      status: 'COMPLETED',
      processedById: adminId,
      processedAt: new Date(),
    },
  });

  const message = `Penarikan sebesar ${Math.abs(transaction.amount)} poin telah disetujui.`;
  
  // Buat notifikasi di database
  await prisma.notification.create({
    data: { userId: transaction.userId, message: message }
  });
  
  // Kirim notifikasi real-time
  getIO().to(transaction.userId).emit('notification', { message });

  return transaction;
};

export const rejectWithdrawal = async (transactionId: string, adminId: string) => {
  const updatedTransaction = await prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findUnique({
      where: { id: transactionId },
    });

    if (!transaction || transaction.status !== 'PENDING') {
      throw new Error('Transaksi tidak ditemukan atau sudah diproses.');
    }

    await tx.user.update({
      where: { id: transaction.userId },
      data: { points: { increment: Math.abs(transaction.amount) } },
    });

    return tx.transaction.update({
      where: { id: transactionId },
      data: { 
        status: 'FAILED',
        processedById: adminId,
        processedAt: new Date(),
      },
    });
  });

  const message = `Penarikan sebesar ${Math.abs(updatedTransaction.amount)} poin ditolak. Poin telah dikembalikan.`;
  
  // Buat notifikasi di database
  await prisma.notification.create({
    data: { userId: updatedTransaction.userId, message: message }
  });
  
  // Kirim notifikasi real-time
  getIO().to(updatedTransaction.userId).emit('notification', { message });

  return updatedTransaction;
};

export const getTransactionHistory = async (userId: string) => {
  const transactions = await prisma.transaction.findMany({
    where: { userId: userId },
    orderBy: { createdAt: 'desc' },
    include: {
      // Sertakan data admin yang memproses
      processedBy: { select: { name: true } } 
    }
  });
  return transactions;
};

export const getAllTransactions = () => {
  return prisma.transaction.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { name: true } },
      processedBy: { select: { name: true } },
    },
  });
};