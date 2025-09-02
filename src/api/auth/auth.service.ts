// File: src/api/auth/auth.service.ts
import { PrismaClient, Prisma } from '../../generated/prisma';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const prisma = new PrismaClient();

type RegisterUserInput = {
  name: string;
  email: string;
  password: string;
};

type LoginUserInput = {
  email: string;
  password: string;
};

export const registerUser = async (userData: RegisterUserInput) => {
  const { name, email, password } = userData;
  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    // Coba buat pengguna baru
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
      },
    });

    const { password: _, ...userWithoutPassword } = newUser;
    return userWithoutPassword;

  } catch (error) {
    // 2. Tangkap error dari Prisma
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      // 'P2002' adalah kode error Prisma untuk 'unique constraint failed'
      if (error.code === 'P2002') {
        throw new Error('Email ini sudah terdaftar. Silakan gunakan email lain.');
      }
    }
    // Lempar error lain jika bukan karena email duplikat
    throw error;
  }
};

export const loginUser = async (loginData: LoginUserInput) => {
  const { email, password } = loginData;
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new Error('Email atau password yang Anda masukkan salah.');
  }

  const token = jwt.sign(
    { userId: user.id, role: user.role }, // <-- Tambahkan role di sini
    process.env.JWT_SECRET as string,
    { expiresIn: '1d' }
  );
  
  return { token };
};
