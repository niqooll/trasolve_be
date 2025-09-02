// File: src/api/withdrawal/withdrawal.service.ts
import { PrismaClient } from '../../generated/prisma';

const prisma = new PrismaClient();

// === SEMUA ATURAN BISNIS TERPUSAT DI SINI ===
const POINT_TO_RUPIAH_RATE = 10; // 1 Poin = Rp 10
const MINIMUM_WITHDRAWAL_POINTS = 10000; // Minimum penarikan adalah 10.000 poin

type WithdrawalInput = {
  userId: string;
  amount: number;
  destination: string;
  account: string;
}

export const createWithdrawalRequest = async (input: WithdrawalInput) => {
  const { userId, amount, destination, account } = input;

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new Error('User tidak ditemukan.');
    }

    // --- VALIDASI DIPERKUAT DI BACKEND ---
    // 1. Validasi tipe data dan nilai amount
    if (typeof amount !== 'number' || isNaN(amount) || amount <= 0) {
      throw new Error('Jumlah penarikan tidak valid.');
    }

    // 2. Validasi jumlah minimum penarikan
    if (amount < MINIMUM_WITHDRAWAL_POINTS) {
      throw new Error(`Minimum penarikan adalah ${MINIMUM_WITHDRAWAL_POINTS.toLocaleString('id-ID')} poin.`);
    }

    // 3. Validasi poin yang dimiliki pengguna
    if (user.points < amount) {
      throw new Error('Poin Anda tidak mencukupi untuk melakukan penarikan ini.');
    }

    // --- Logika Inti ---
    await tx.user.update({
      where: { id: userId },
      data: { points: { decrement: amount } },
    });

    const rupiahAmount = amount * POINT_TO_RUPIAH_RATE;

    const newTransaction = await tx.transaction.create({
      data: {
        userId: userId,
        type: 'WITHDRAWAL',
        amount: -amount,
        status: 'PENDING',
        metadata: {
          destination,
          account,
          rupiahAmount,
        },
      },
    });

    return newTransaction;
  });
};