import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export type UserRole = 'driver' | 'admin';

export interface AuthPayload {
  userId: number;
  username: string;
  role: UserRole;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'arabity_dev_secret';
}

/**
 * يتحقق من صلاحية التوكن في الهيدر Authorization: Bearer <token>.
 */
export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    return;
  }

  const token = header.slice(7).trim();
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthPayload;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة أو التوكن غير صالح.' });
  }
}

/**
 * يقيد الوصول لصلاحية محددة (سائق أو إدارة).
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
