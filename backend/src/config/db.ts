import { Pool, PoolClient } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn('⚠️ تحذير: المتغير DATABASE_URL غير مضبوط في ملف .env');
}

const isLocalhost =
  connectionString?.includes('localhost') ||
  connectionString?.includes('127.0.0.1');

const useSsl =
  process.env.DB_SSL === 'true' ||
  (Boolean(connectionString) && !isLocalhost && process.env.DB_SSL !== 'false');

// تحذير أمني: القيمة الافتراضية false لتعطيل التحقق الصارم من شهادة SSL مع بعض مزودي Pooler في التطوير؛
// يُنصح بضبط DB_SSL_REJECT_UNAUTHORIZED=true مع شهادة موثوقة في بيئة الإنتاج لتجنب هجمات MITM.
const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true';

export const pool = new Pool({
  connectionString,
  ssl: useSsl ? { rejectUnauthorized } : false,
});

/**
 * ينفذ دالة داخل Transaction آمنة مع COMMIT أو ROLLBACK تلقائي.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
