// File: src/api/transaction/transaction.service.ts
import { PrismaClient } from '../../generated/prisma';

const prisma = new PrismaClient();
const POINTS_PER_BOTTLE = 10;

export const getTransactionHistory = async (userId: string) => {
  const transactions = await prisma.transaction.findMany({
    where: {
      userId: userId,
    },
    orderBy: {
      createdAt: 'desc',
    },
    include: {
      processedBy: { // Ambil data dari relasi processedBy
        select: {
          name: true, // Kita hanya butuh namanya
        },
      },
    },
  });
  return transactions;
};

type DepositInput = {
  userId: string;
  machineId: string;
  bottleCount: number;
}

export const createDeposit = async (input: DepositInput) => {
  const { userId, machineId, bottleCount } = input;

  if (bottleCount <= 0) {
    throw new Error('Jumlah botol tidak valid.');
  }

  const pointsToAdd = bottleCount * POINTS_PER_BOTTLE;

  // Gunakan Prisma Transaction agar aman
  return prisma.$transaction(async (tx) => {
    // Validasi user dan machine ada
    const user = await tx.user.findUnique({ where: { id: userId } });
    const machine = await tx.vendingMachine.findUnique({ where: { id: machineId } });

    if (!user) throw new Error('User tidak ditemukan.');
    if (!machine) throw new Error('Vending machine tidak ditemukan.');

    // 1. Tambah poin pengguna
    await tx.user.update({
      where: { id: userId },
      data: { points: { increment: pointsToAdd } },
    });

    const newTransaction = await tx.transaction.create({
      data: {
        userId,
        machineId,
        type: 'DEPOSIT',
        amount: pointsToAdd,
        status: 'COMPLETED',
        metadata: {
          bottleCount: bottleCount 
        }
      },
    });

    return newTransaction;
  });
};