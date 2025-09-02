// File: src/api/transaction/transaction.controller.ts
import { Request, Response } from 'express';
import * as transactionService from './transaction.service';

export const getHistory = async (req: Request, res: Response) => {
  try {
    const userId = req.user.userId; // Ambil ID dari token JWT
    const history = await transactionService.getTransactionHistory(userId);
    res.status(200).json({ data: history });
  } catch (error) {
    if (error instanceof Error) {
      res.status(500).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Terjadi kesalahan internal' });
    }
  }
};

export const deposit = async (req: Request, res: Response) => {
  try {
    const { userId, machineId, bottleCount } = req.body;
    const newTransaction = await transactionService.createDeposit({
      userId,
      machineId,
      bottleCount: Number(bottleCount),
    });
    res.status(201).json({ message: 'Deposit berhasil dicatat.', data: newTransaction });
  } catch (error) {
    if (error instanceof Error) {
      res.status(400).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Terjadi kesalahan internal' });
    }
  }
};