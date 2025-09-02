// File: src/server.ts
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { initSocket } from './socket';

// Impor semua rute Anda
import authRoutes from './api/auth/auth.routes';
import userRoutes from './api/user/user.routes';
import transactionRoutes from './api/transaction/transaction.routes';
import withdrawalRoutes from './api/withdrawal/withdrawal.routes';
import adminRoutes from './api/admin/admin.routes';
import notificationRoutes from './api/notification/notification.routes';

dotenv.config();

const app = express();
const server = http.createServer(app);
initSocket(server);
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Daftarkan semua rute API Anda
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);

// Jalankan server
server.listen(PORT, () => {
  console.log(`✅ Server is running on http://localhost:${PORT}`);
});