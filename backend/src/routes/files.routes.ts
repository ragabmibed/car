import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { pool } from '../config/db';
import { authenticate } from '../middleware/auth';
import { uploadsDir } from '../middleware/upload';

const router = Router();

router.use(authenticate);

// يقبل أسماء UUID الجديدة وأسماء الملفات القديمة بصيغة timestamp-random بالامتدادات المسموحة فقط
const SAFE_FILENAME_REGEX =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+-\d+)\.(jpg|jpeg|png|webp)$/i;

const EXT_CONTENT_TYPE: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

router.get('/:filename', async (req, res, next) => {
  try {
    const rawFilename = String(req.params.filename ?? '');
    if (
      !SAFE_FILENAME_REGEX.test(rawFilename) ||
      path.basename(rawFilename) !== rawFilename
    ) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    const ext = path.extname(rawFilename).toLowerCase();
    const contentType = EXT_CONTENT_TYPE[ext];
    if (!contentType) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    const apiUrl = `/api/files/${rawFilename}`;
    const legacyUrl = `/uploads/${rawFilename}`;

    const dbRes = await pool.query<{ driver_id: number }>(
      `SELECT driver_id FROM trips WHERE odometer_image_url = $1 OR odometer_image_url = $2
       UNION ALL
       SELECT driver_id FROM expenses WHERE receipt_image_url = $1 OR receipt_image_url = $2`,
      [apiUrl, legacyUrl]
    );

    if (dbRes.rows.length === 0) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    if (
      req.user!.role === 'driver' &&
      !dbRes.rows.some((row) => row.driver_id === req.user!.userId)
    ) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    const baseDir = path.resolve(uploadsDir);
    const resolvedPath = path.resolve(baseDir, rawFilename);
    if (!resolvedPath.startsWith(baseDir + path.sep)) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(resolvedPath);
    } catch {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    if (!stat.isFile()) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'private, max-age=300');

    const stream = fs.createReadStream(resolvedPath);
    stream.on('error', (err) => {
      if (!res.headersSent) {
        next(err);
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  } catch (err) {
    next(err);
  }
});

export default router;
