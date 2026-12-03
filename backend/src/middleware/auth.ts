import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db';

export type UserRole = 'driver' | 'admin';

export interface AuthPayload {
  userId: number;
}

export interface AuthenticatedUser {
  userId: number;
  role: UserRole;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

const MIN_JWT_SECRET_LENGTH = 32;

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `المتغير JWT_SECRET مفقود أو أقصر من ${MIN_JWT_SECRET_LENGTH} حرفًا. يرجى ضبطه في ملف البيئة قبل تشغيل الخادم.`
    );
  }
  return secret;
}

/**
 * يتحقق من صلاحية التوكن في الهيدر Authorization: Bearer <token>،
 * ثم يحمّل المستخدم من قاعدة البيانات في كل طلب للتحقق من وجوده ونشاطه وصلاحيته.
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    return;
  }

  const token = header.slice(7).trim();
  let userId: number;

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as Partial<AuthPayload>;
    if (!decoded || typeof decoded.userId !== 'number' || !Number.isInteger(decoded.userId) || decoded.userId <= 0) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة أو التوكن غير صالح.' });
      return;
    }
    userId = decoded.userId;
  } catch {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة أو التوكن غير صالح.' });
    return;
  }

  try {
    const result = await pool.query<{
      id: number;
      role: UserRole;
      is_active: boolean;
    }>('SELECT id, role, is_active FROM users WHERE id = $1 LIMIT 1', [userId]);

    const user = result.rows[0];
    if (!user || !user.is_active) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الحساب غير نشط.' });
      return;
    }

    req.user = {
      userId: user.id,
      role: user.role,
      isActive: user.is_active,
    };
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * يقيد الوصول لصلاحية محددة مأخوذة من قاعدة البيانات.
 */
export function requireRole(role: UserRole) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({ error: 'ليس لديك صلاحية للوصول إلى هذا القسم.' });
      return;
    }
    next();
  };
}
