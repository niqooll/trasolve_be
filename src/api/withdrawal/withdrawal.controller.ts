// File: src/api/withdrawal/withdrawal.controller.ts
import { Request, Response } from 'express';
import * as withdrawalService from './withdrawal.service';

export const requestWithdrawal = async (req: Request, res: Response) => {
  try {
    const userId = req.user.userId;
    const { amount, destination, account } = req.body;

    if (!amount || !destination || !account) {
      return res.status(400).json({ message: 'Jumlah, tujuan, dan nomor akun wajib diisi.' });
    }

    const newTransaction = await withdrawalService.createWithdrawalRequest({ 
      userId, 
      amount: Number(amount),
      destination, 
      account 
    });

    res.status(201).json({ message: 'Permintaan penarikan berhasil dibuat dan sedang diproses.', data: newTransaction });
  } catch (error) {
    if (error instanceof Error) {
      res.status(400).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Terjadi kesalahan yang tidak diketahui.' });
    }
  }
};