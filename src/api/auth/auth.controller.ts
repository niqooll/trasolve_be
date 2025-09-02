// File: src/api/auth/auth.controller.ts
import { Request, Response } from 'express';
import * as authService from './auth.service';

export const register = async (req: Request, res: Response) => {
  try {
    const user = await authService.registerUser(req.body);
    res.status(201).json({ 
      message: 'Registrasi berhasil', 
      data: user 
    });
  } catch (error) {
    if (error instanceof Error) {
      // Jika error adalah karena email sudah terdaftar
      if (error.message.includes('Email ini sudah terdaftar')) {
        // Kirim status 409 Conflict
        return res.status(409).json({ message: error.message });
      }
      // Untuk error lainnya
      return res.status(500).json({ message: error.message });
    }
    res.status(500).json({ message: 'Terjadi kesalahan yang tidak diketahui' });
  }
};

// Controller untuk menangani permintaan login
export const login = async (req: Request, res: Response) => {
  try {
    const { token } = await authService.loginUser(req.body);
    
    res.status(200).json({ 
      message: 'Login berhasil', 
      data: { token } 
    });
  } catch (error) {
    // Lakukan pengecekan tipe yang sama di sini
    if (error instanceof Error) {
      // Untuk error login, kita gunakan status 401
      res.status(401).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Terjadi kesalahan yang tidak diketahui' });
    }
  }
};

