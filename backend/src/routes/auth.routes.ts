import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../config/db';
import { authenticate, AuthPayload, getJwtSecret, UserRole } from '../middleware/auth';
import { normalizeUsername, SQL_NORMALIZE_USERNAME_EXPR } from '../utils/username';

const router = Router();

// هاش وهمي بنفس تكلفة bcrypt (10) لمساواة زمن الاستجابة عند عدم وجود المستخدم
const DUMMY_PASSWORD_HASH =
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'يرجى إدخال اسم المستخدم وكلمة المرور.'),
  password: z.string().min(1, 'يرجى إدخال اسم المستخدم وكلمة المرور.'),
  role: z.enum(['admin', 'driver']).optional(),
});

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: 'تم تجاوز الحد الأقصى لمحاولات تسجيل الدخول. يرجى المحاولة بعد 15 دقيقة.',
    });
  },
});

interface UserRow {
  id: number;
  name: string;
  username: string;
  password_hash: string;
  role: UserRole;
  phone: string | null;
  custody_code: string | null;
  initial_custody: string;
  is_active: boolean;
}

router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
      return;
    }

    const username = normalizeUsername(parsed.data.username);
    const password = parsed.data.password;

    const result = await pool.query<UserRow>(
      `SELECT id, name, username, password_hash, role, phone, custody_code, initial_custody, is_active
       FROM users WHERE ${SQL_NORMALIZE_USERNAME_EXPR} = $1 LIMIT 1`,
      [username]
    );

    const user = result.rows[0];
    const hashToCompare = user ? user.password_hash : DUMMY_PASSWORD_HASH;
    const valid = await bcrypt.compare(password, hashToCompare);

    if (!user || !valid || !user.is_active) {
      res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
      return;
    }

    if (parsed.data.role && parsed.data.role !== user.role) {
      res.status(403).json({
        error: 'نوع الحساب المحدد غير مطابق لصلاحيات هذا الحساب.',
      });
      return;
    }

    const payload: AuthPayload = {
      userId: user.id,
    };

    const token = jwt.sign(payload, getJwtSecret(), { expiresIn: '8h' });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        phone: user.phone,
        custody_code: user.custody_code,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const result = await pool.query<Omit<UserRow, 'password_hash'>>(
      `SELECT id, name, username, role, phone, custody_code, initial_custody, is_active
       FROM users WHERE id = $1 LIMIT 1`,
      [req.user!.userId]
    );

    const user = result.rows[0];
    if (!user) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }

    res.json({
      user: {
        ...user,
        initial_custody: Number(user.initial_custody),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
