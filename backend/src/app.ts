import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/auth.routes';
import driverRoutes from './routes/driver.routes';
import adminRoutes from './routes/admin.routes';
import filesRoutes from './routes/files.routes';
import { pool } from './config/db';
import { AppError, errorHandler } from './utils/errors';

function getAllowedOrigins(): string[] {
  const raw = process.env.CLIENT_URL;
  if (raw && raw.trim()) {
    return raw
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
  if (process.env.NODE_ENV !== 'production') {
    return ['http://localhost:5173'];
  }
  return [];
}

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'غير مسموح بالوصول من هذا المصدر.'));
      },
    })
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, database: 'connected' });
    } catch {
      res.status(500).json({ ok: false, database: 'disconnected' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/driver', driverRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/files', filesRoutes);

  app.use(errorHandler);

  return app;
}
