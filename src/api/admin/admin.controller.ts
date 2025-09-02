// File: src/api/admin/admin.controller.ts
import { Request, Response } from 'express';
import * as adminService from './admin.service';

export const getPending = async (req: Request, res: Response) => {
  try {
    const withdrawals = await adminService.getPendingWithdrawals();
    res.json({ data: withdrawals });
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil data penarikan.' });
  }
};

export const getUsers = async (req: Request, res: Response) => {
  try {
    const users = await adminService.getAllUsers();
    res.json({ data: users });
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil data pengguna.' });
  }
};

export const changeRole = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    const updatedUser = await adminService.updateUserRole(id, role);
    res.json({ message: 'Peran pengguna berhasil diperbarui.', data: updatedUser });
  } catch (error) {
    if (error instanceof Error) res.status(400).json({ message: error.message });
  }
};

export const approve = async (req: Request, res: Response) => {
  const { id } = req.params;
  const adminId = req.user.userId; // Ambil ID admin dari token
  const transaction = await adminService.approveWithdrawal(id, adminId);
  res.json({ message: 'Transaksi disetujui.', data: transaction });
};

export const reject = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const adminId = req.user.userId; // Ambil ID admin dari token
    const transaction = await adminService.rejectWithdrawal(id, adminId);
    res.json({ message: 'Transaksi ditolak dan poin dikembalikan.', data: transaction });
  } catch (error) {
    if (error instanceof Error) res.status(400).json({ message: error.message });
  }
};

export const getAll = async (req: Request, res: Response) => {
  try {
    const transactions = await adminService.getAllTransactions();
    res.json({ data: transactions });
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil semua transaksi.' });
  }
};