import { NextFunction, Request, Response } from 'express';
import multer from 'multer';

export class AppError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'AppError';
    this.status = status;
  }
}

interface BodyParserError extends Error {
  type?: string;
  status?: number;
}

/**
 * معالج أخطاء مركزي: يعيد رسالة AppError المعروفة فقط،
 * ويخفي تفاصيل أي خطأ غير متوقع خلف رسالة عامة 500.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'حجم الملف يتجاوز الحد الأقصى المسموح (5 ميجابايت).' });
      return;
    }
    res.status(400).json({ error: 'تعذر رفع الملف المرفق.' });
    return;
  }

  const bodyErr = err as BodyParserError | null;
  if (bodyErr?.type === 'entity.too.large' || bodyErr?.status === 413) {
    res.status(413).json({ error: 'حجم البيانات المرسلة يتجاوز الحد المسموح (100 كيلوبايت).' });
    return;
  }

  if (err instanceof SyntaxError && bodyErr?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'تنسيق البيانات المرسلة غير صالح.' });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'حدث خطأ غير متوقع' });
}
