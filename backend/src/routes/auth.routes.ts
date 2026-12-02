import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db';
import { authenticate, AuthPayload, getJwtSecret, UserRole } from '../middleware/auth';

const router = Router();

interface UserRow {
  id: number;
  name: string;
  username: string;
  password_hash: string;
  role: UserRole;
  phone: string | null;
  custody_code: string | null;
  initial_custody: string;
}

router.post('/login', async (req, res) => {
  try {
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!username || !password) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
      return;
    }

    const result = await pool.query<UserRow>(
      `SELECT id, name, username, password_hash, role, phone, custody_code, initial_custody
       FROM users WHERE LOWER(username) = $1 LIMIT 1`,
      [username]
    );

    const user = result.rows[0];
    if (!user) {
      res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
      return;
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
      return;
    }

    const payload: AuthPayload = {
      userId: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
    };

    const token = jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });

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
    console.error('Login error:', err);
    res.status(500).json({ error: 'حدث خطأ أثناء تسجيل الدخول.' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const result = await pool.query<Omit<UserRow, 'password_hash'>>(
      `SELECT id, name, username, role, phone, custody_code, initial_custody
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
    console.error('Me error:', err);
    res.status(500).json({ error: 'تعذر جلب بيانات المستخدم.' });
  }
});

export default router;
