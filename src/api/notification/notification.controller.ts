// File: src/api/notification/notification.controller.ts
import { Request, Response } from 'express';
import * as service from './notification.service';

export const getUserNotifications = async (req: Request, res: Response) => {
  try {
    const notifications = await service.getNotifications(req.user.userId);
    res.status(200).json({ data: notifications });
  } catch (error) {
    res.status(500).json({ message: "Gagal mengambil notifikasi." });
  }
};

export const markNotificationsAsRead = async (req: Request, res: Response) => {
  try {
    await service.markAsRead(req.user.userId);
    res.status(200).json({ message: 'Semua notifikasi ditandai terbaca.' });
  } catch (error) {
    res.status(500).json({ message: "Gagal menandai notifikasi." });
  }
};