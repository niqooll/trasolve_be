// File: src/api/user/user.service.ts
import { PrismaClient } from '../../generated/prisma';

const prisma = new PrismaClient();

export const getUserById = async (id: string) => {
  const user = await prisma.user.findUnique({
    where: { id },
    // Pilih kolom yang ingin dikembalikan, jangan sertakan password
    select: {
      id: true,
      name: true,
      email: true,
      points: true,
    },
  });

  if (!user) {
    throw new Error('User tidak ditemukan');
  }
  return user;
};

export const updateUserById = async (id: string, data: { name?: string }) => {
  const updatedUser = await prisma.user.update({
    where: { id },
    data: {
      name: data.name,
    },
    // Pilih data yang akan dikembalikan, tanpa password
    select: {
      id: true,
      name: true,
      email: true,
      points: true,
    },
  });
  return updatedUser;
};