// File: src/api/user/user.controller.ts
import { Request, Response } from 'express';
import * as userService from './user.service';

export const getMe = async (req: Request, res: Response) => {
  try {
    // Ambil userId dari object req yang sudah diisi oleh middleware
    const userId = req.user.userId; 
    const user = await userService.getUserById(userId);
    res.status(200).json({ data: user });
  } catch (error) {
    if (error instanceof Error) {
      res.status(404).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Terjadi kesalahan internal' });
    }
  }
};

export const updateMe = async (req: Request, res: Response) => {
  try {
    const userId = req.user.userId;
    const updatedUser = await userService.updateUserById(userId, req.body);
    res.status(200).json({ message: 'Profil berhasil diperbarui', data: updatedUser });
  } catch (error) {
    if (error instanceof Error) {
      res.status(500).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Terjadi kesalahan internal' });
    }
  }
};