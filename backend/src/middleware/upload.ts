import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { AppError } from '../utils/errors';

export const uploadsDir = path.join(__dirname, '..', '..', 'uploads');

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export interface DetectedImageType {
  ext: '.jpg' | '.png' | '.webp';
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
}

/**
 * يفحص البايتات السحرية (Magic Bytes) للتحقق من النوع الحقيقي للصورة.
 */
export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }

  return null;
}

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_MIMES.has(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'مسموح برفع صور JPEG أو PNG أو WEBP فقط.'));
    }
  },
});

export interface SavedImage {
  filename: string;
  filePath: string;
  url: string;
}

/**
 * يتحقق من البايتات الحقيقية للصورة ثم يكتبها على القرص باسم عشوائي فقط بعد نجاح التحقق.
 */
export async function saveValidatedImage(
  file: Express.Multer.File
): Promise<SavedImage> {
  const detected = detectImageType(file.buffer);
  if (!detected) {
    throw new AppError(
      400,
      'محتوى الملف غير صالح أو غير مدعوم. مسموح برفع صور JPEG أو PNG أو WEBP فقط.'
    );
  }

  await fs.promises.mkdir(uploadsDir, { recursive: true });

  const filename = `${crypto.randomUUID()}${detected.ext}`;
  const filePath = path.join(uploadsDir, filename);
  await fs.promises.writeFile(filePath, file.buffer);

  return {
    filename,
    filePath,
    url: `/api/files/${filename}`,
  };
}

/**
 * حذف أفضل جهد (best-effort) للملف المرفوع عند فشل معاملة قاعدة البيانات.
 */
export async function deleteUploadedFileBestEffort(
  filePath: string | null | undefined
): Promise<void> {
  if (!filePath) return;
  await fs.promises.unlink(filePath).catch(() => undefined);
}
