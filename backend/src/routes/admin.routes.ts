import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { pool, withTransaction } from '../config/db';
import { authenticate, requireRole } from '../middleware/auth';
import { computeOilMetrics } from '../utils/calculations';
import { AppError } from '../utils/errors';

const router = Router();

router.use(authenticate, requireRole('admin'));

interface AdminCarRow {
  id: number;
  code: string;
  plate_number: string;
  model: string;
  fuel_type: string;
  driver_id: number | null;
  driver_name: string | null;
  driver_phone: string | null;
  current_odometer: number;
  oil_change_interval_km: number;
  last_oil_change_odometer: number;
  oil_alert_threshold_km: number;
  license_expiry: string | null;
}

router.get('/overview', async (_req, res) => {
  try {
    const [carsRes, tripsSumRes, expensesSumRes, custodySumRes, recentTripsRes] =
      await Promise.all([
        pool.query<AdminCarRow>('SELECT * FROM cars'),
        pool.query<{ total_distance: string }>(
          'SELECT COALESCE(SUM(distance_km), 0) AS total_distance FROM trips'
        ),
        pool.query<{ total_expenses: string }>(
          'SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM expenses'
        ),
        pool.query<{ total_initial: string; total_spent: string }>(
          `SELECT
             COALESCE((SELECT SUM(initial_custody) FROM users WHERE role = 'driver'), 0) AS total_initial,
             COALESCE((SELECT SUM(amount) FROM expenses WHERE payment_source = 'عهدة السائق'), 0) AS total_spent`
        ),
        pool.query(
          `SELECT t.*, c.plate_number, c.model, u.name AS driver_name
           FROM trips t
           JOIN cars c ON c.id = t.car_id
           JOIN users u ON u.id = t.driver_id
           ORDER BY t.created_at DESC
           LIMIT 6`
        ),
      ]);

    const enrichedCars = carsRes.rows.map((car) => ({
      ...car,
      ...computeOilMetrics(car),
    }));

    const carsNeedingOil = enrichedCars.filter(
      (c) => c.oil_status === 'warning' || c.oil_status === 'overdue'
    );

    const totalInitial = Number(custodySumRes.rows[0]?.total_initial ?? 0);
    const totalCustodySpent = Number(custodySumRes.rows[0]?.total_spent ?? 0);

    res.json({
      kpis: {
        total_cars: enrichedCars.length,
        total_distance_km: Number(tripsSumRes.rows[0]?.total_distance ?? 0),
        total_expenses: Number(expensesSumRes.rows[0]?.total_expenses ?? 0),
        total_remaining_custody: totalInitial - totalCustodySpent,
        cars_needing_oil_count: carsNeedingOil.length,
      },
      oil_alerts: carsNeedingOil,
      recent_trips: recentTripsRes.rows,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'تعذر تحميل ملخص لوحة الإدارة.' });
  }
});

router.get('/cars', async (_req, res) => {
  try {
    const result = await pool.query<AdminCarRow>(
      `SELECT c.*, u.name AS driver_name, u.phone AS driver_phone
       FROM cars c
       LEFT JOIN users u ON u.id = c.driver_id
       ORDER BY c.id ASC`
    );

    res.json({
      cars: result.rows.map((car) => ({
        ...car,
        ...computeOilMetrics(car),
      })),
    });
  } catch (err) {
    console.error('Admin cars error:', err);
    res.status(500).json({ error: 'تعذر تحميل قائمة السيارات.' });
  }
});

interface DriverAssignmentBody {
  driver_id?: unknown;
  driver_name?: unknown;
  driver_phone?: unknown;
  driver_username?: unknown;
  driver_password?: unknown;
  initial_custody?: unknown;
}

const driverPasswordSchema = z
  .string('كلمة مرور السائق مطلوبة.')
  .min(8, 'كلمة مرور السائق يجب ألا تقل عن 8 أحرف.');

const createDriverSchema = z.object({
  name: z
    .string('يرجى إدخال اسم السائق.')
    .trim()
    .min(2, 'اسم السائق يجب أن يكون حرفين على الأقل.')
    .max(60, 'اسم السائق يجب ألا يتجاوز 60 حرفًا.'),
  username: z
    .string('يرجى إدخال اسم المستخدم.')
    .trim()
    .transform((val) => val.replace(/\s+/g, ' ').toLowerCase())
    .pipe(
      z
        .string()
        .min(3, 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل.')
        .max(30, 'اسم المستخدم يجب ألا يتجاوز 30 حرفًا.')
        .regex(
          /^[a-z0-9\u0600-\u06FF._ -]+$/,
          'اسم المستخدم يمكن أن يحتوي على حروف عربية أو إنجليزية أو أرقام أو مسافات أو (. _ -).'
        )
    ),
  password: driverPasswordSchema,
});

const driverIdParamSchema = z.coerce.number().int().positive();
const toggleDriverActiveSchema = z.object({
  isActive: z.boolean(),
});

interface CreatedDriverRecord {
  id: number;
  name: string;
  username: string;
  role: 'driver';
  is_active: boolean;
}

/**
 * دالة موحدة لإنشاء حساب سائق جديد بدور 'driver' فقط مع تشفير كلمة المرور والتحقق من التفرد.
 */
async function createDriverRecord(
  db: Pool | PoolClient,
  input: {
    name: unknown;
    username: unknown;
    password: unknown;
    phone?: string | null;
    initialCustody?: number;
  }
): Promise<CreatedDriverRecord> {
  const parsed = createDriverSchema.safeParse({
    name: input.name,
    username: input.username,
    password: input.password,
  });

  if (!parsed.success) {
    throw new AppError(
      400,
      parsed.error.issues[0]?.message || 'بيانات السائق غير صالحة.'
    );
  }

  const { name, username, password } = parsed.data;

  const existing = await db.query(
    'SELECT 1 FROM users WHERE LOWER(username) = $1 LIMIT 1',
    [username]
  );
  if (existing.rows.length > 0) {
    throw new AppError(409, 'اسم المستخدم مستخدم بالفعل');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const custodyCode = `PETTY-${Math.floor(200 + Math.random() * 799)}`;
  const initialCustody = Math.max(0, Number(input.initialCustody ?? 0) || 0);

  try {
    const userRes = await db.query<CreatedDriverRecord>(
      `INSERT INTO users (name, username, password_hash, role, phone, custody_code, initial_custody)
       VALUES ($1, $2, $3, 'driver', $4, $5, $6)
       RETURNING id, name, username, role, is_active`,
      [name, username, passwordHash, input.phone ?? null, custodyCode, initialCustody]
    );
    return userRes.rows[0];
  } catch (err) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      throw new AppError(409, 'اسم المستخدم مستخدم بالفعل');
    }
    throw err;
  }
}

/**
 * يربط السيارة بسائق موجود أو ينشئ حساب سائق جديد عبر الدالة الموحدة.
 */
async function resolveOrCreateDriver(
  client: PoolClient,
  body: DriverAssignmentBody
): Promise<number | null> {
  if (body.driver_id) {
    const id = Number(body.driver_id);
    if (Number.isInteger(id) && id > 0) {
      return id;
    }
  }

  const driverName = String(body.driver_name ?? '').trim();
  if (!driverName) {
    return null;
  }

  const driverPhone = String(body.driver_phone ?? '').trim() || null;
  const rawUsername = String(body.driver_username ?? '').trim().toLowerCase();
  const username = rawUsername || `drv_${Date.now().toString(36)}`;
  const initialCustody = Math.max(0, Number(body.initial_custody ?? 0) || 0);

  const created = await createDriverRecord(client, {
    name: driverName,
    username,
    password: body.driver_password,
    phone: driverPhone,
    initialCustody,
  });

  return created.id;
}

router.post('/cars', async (req, res) => {
  try {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const plateNumber = String(req.body?.plate_number ?? '').trim();
    const model = String(req.body?.model ?? '').trim();
    const fuelType = String(req.body?.fuel_type ?? 'سولار').trim();
    const currentOdometer = Number(req.body?.current_odometer ?? 0);
    const oilInterval = Number(req.body?.oil_change_interval_km ?? 10000);

    if (!code || !plateNumber || !model) {
      res.status(400).json({ error: 'يرجى إدخال كود السيارة ورقم اللوحة والموديل.' });
      return;
    }

    const car = await withTransaction(async (client) => {
      const driverId = await resolveOrCreateDriver(client, req.body ?? {});

      const insertRes = await client.query<{ id: number }>(
        `INSERT INTO cars (code, plate_number, model, fuel_type, driver_id, current_odometer, oil_change_interval_km, last_oil_change_odometer)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $6)
         RETURNING id`,
        [code, plateNumber, model, fuelType, driverId, currentOdometer, oilInterval]
      );

      const fullRes = await client.query<AdminCarRow>(
        `SELECT c.*, u.name AS driver_name, u.phone AS driver_phone
         FROM cars c
         LEFT JOIN users u ON u.id = c.driver_id
         WHERE c.id = $1`,
        [insertRes.rows[0].id]
      );

      return fullRes.rows[0];
    });

    res.status(201).json({ car: { ...car, ...computeOilMetrics(car) } });
  } catch (err) {
    if (err instanceof AppError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Create car error:', err);
    res.status(400).json({ error: 'تعذر إضافة السيارة (تأكد من عدم تكرار الكود أو اللوحة أو اسم المستخدم).' });
  }
});

router.patch('/cars/:id/driver', async (req, res) => {
  try {
    const carId = Number(req.params.id);
    const car = await withTransaction(async (client) => {
      const driverId = await resolveOrCreateDriver(client, req.body ?? {});
      if (!driverId) {
        return null;
      }

      const updRes = await client.query<{ id: number }>(
        'UPDATE cars SET driver_id = $1 WHERE id = $2 RETURNING id',
        [driverId, carId]
      );
      if (updRes.rows.length === 0) {
        return undefined;
      }

      const fullRes = await client.query<AdminCarRow>(
        `SELECT c.*, u.name AS driver_name, u.phone AS driver_phone
         FROM cars c
         LEFT JOIN users u ON u.id = c.driver_id
         WHERE c.id = $1`,
        [carId]
      );
      return fullRes.rows[0];
    });

    if (car === null) {
      res.status(400).json({ error: 'يرجى اختيار سائق أو إدخال اسم السائق.' });
      return;
    }
    if (!car) {
      res.status(404).json({ error: 'السيارة غير موجودة.' });
      return;
    }

    res.json({ car: { ...car, ...computeOilMetrics(car) } });
  } catch (err) {
    if (err instanceof AppError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Assign driver error:', err);
    res.status(400).json({ error: 'تعذر تخصيص السائق للسيارة.' });
  }
});

router.patch('/drivers/:id/active', async (req, res, next) => {
  try {
    const idResult = driverIdParamSchema.safeParse(req.params.id);
    const bodyResult = toggleDriverActiveSchema.safeParse(req.body);

    if (!idResult.success || !bodyResult.success) {
      res.status(400).json({ error: 'معرف السائق أو حالة التفعيل غير صالحة.' });
      return;
    }

    const driverId = idResult.data;
    const { isActive } = bodyResult.data;

    if (driverId === req.user!.userId) {
      res.status(400).json({ error: 'لا يمكنك تعطيل حسابك الشخصي.' });
      return;
    }

    const result = await pool.query(
      `UPDATE users
       SET is_active = $1
       WHERE id = $2 AND role = 'driver'
       RETURNING id, name, username, role, is_active`,
      [isActive, driverId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'السائق غير موجود.' });
      return;
    }

    res.json({ driver: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/drivers', async (_req, res, next) => {
  try {
    const result = await pool.query<{
      id: number;
      name: string;
      username: string;
      is_active: boolean;
      car_plate: string | null;
    }>(
      `SELECT
         u.id,
         u.name,
         u.username,
         u.is_active,
         (
           SELECT c.plate_number
           FROM cars c
           WHERE c.driver_id = u.id
           ORDER BY c.id ASC
           LIMIT 1
         ) AS car_plate
       FROM users u
       WHERE u.role = 'driver'
       ORDER BY u.id ASC`
    );

    res.json({ drivers: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/drivers', async (req, res, next) => {
  try {
    const driver = await createDriverRecord(pool, {
      name: req.body?.name,
      username: req.body?.username,
      password: req.body?.password,
    });

    res.status(201).json(driver);
  } catch (err) {
    next(err);
  }
});

router.patch('/cars/:id/reset-oil', async (req, res) => {
  try {
    const carId = Number(req.params.id);
    const result = await pool.query<AdminCarRow>(
      `UPDATE cars
       SET last_oil_change_odometer = current_odometer
       WHERE id = $1
       RETURNING *`,
      [carId]
    );

    const car = result.rows[0];
    if (!car) {
      res.status(404).json({ error: 'السيارة غير موجودة.' });
      return;
    }

    res.json({ car: { ...car, ...computeOilMetrics(car) } });
  } catch (err) {
    console.error('Reset oil error:', err);
    res.status(500).json({ error: 'تعذر تصفير عداد غيار الزيت.' });
  }
});

router.get('/trips', async (req, res) => {
  try {
    const carId = req.query.carId ? Number(req.query.carId) : null;
    const params: unknown[] = [];
    let whereClause = '';

    if (carId && Number.isInteger(carId)) {
      params.push(carId);
      whereClause = 'WHERE t.car_id = $1';
    }

    const result = await pool.query(
      `SELECT t.*, c.plate_number, c.model, c.code AS car_code, u.name AS driver_name
       FROM trips t
       JOIN cars c ON c.id = t.car_id
       JOIN users u ON u.id = t.driver_id
       ${whereClause}
       ORDER BY t.created_at DESC`,
      params
    );

    res.json({ trips: result.rows });
  } catch (err) {
    console.error('Admin trips error:', err);
    res.status(500).json({ error: 'تعذر تحميل سجل الرحلات.' });
  }
});

router.get('/expenses', async (req, res) => {
  try {
    const category = String(req.query.category ?? '').trim();
    const params: unknown[] = [];
    let whereClause = '';

    if (category && category !== 'الكل') {
      params.push(category);
      whereClause = 'WHERE e.category = $1';
    }

    const result = await pool.query(
      `SELECT e.*, c.plate_number, c.model, u.name AS driver_name,
              (e.receipt_image_url IS NOT NULL OR COALESCE(TRIM(e.invoice_number), '') <> '') AS has_receipt
       FROM expenses e
       JOIN cars c ON c.id = e.car_id
       JOIN users u ON u.id = e.driver_id
       ${whereClause}
       ORDER BY e.created_at DESC`,
      params
    );

    res.json({
      expenses: result.rows.map((e) => ({
        ...e,
        amount: Number(e.amount),
      })),
    });
  } catch (err) {
    console.error('Admin expenses error:', err);
    res.status(500).json({ error: 'تعذر تحميل سجل المصروفات.' });
  }
});

router.get('/custody', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         u.id AS driver_id,
         u.name AS driver_name,
         u.phone AS driver_phone,
         u.custody_code,
         u.initial_custody,
         c.plate_number,
         c.model AS car_model,
         COALESCE(SUM(e.amount) FILTER (WHERE e.payment_source = 'عهدة السائق'), 0) AS total_spent,
         COALESCE(
           SUM(e.amount) FILTER (
             WHERE e.payment_source = 'عهدة السائق'
               AND (e.receipt_image_url IS NOT NULL OR COALESCE(TRIM(e.invoice_number), '') <> '')
           ),
           0
         ) AS spent_with_receipt
       FROM users u
       LEFT JOIN cars c ON c.driver_id = u.id
       LEFT JOIN expenses e ON e.driver_id = u.id
       WHERE u.role = 'driver'
       GROUP BY u.id, c.id
       ORDER BY u.id ASC`
    );

    res.json({
      custodies: result.rows.map((row) => {
        const initial = Number(row.initial_custody);
        const totalSpent = Number(row.total_spent);
        const withReceipt = Number(row.spent_with_receipt);
        return {
          driver_id: row.driver_id,
          driver_name: row.driver_name,
          driver_phone: row.driver_phone,
          custody_code: row.custody_code,
          plate_number: row.plate_number,
          car_model: row.car_model,
          initial_custody: initial,
          total_spent: totalSpent,
          spent_with_receipt: withReceipt,
          spent_without_receipt: Math.max(0, totalSpent - withReceipt),
          remaining_custody: initial - totalSpent,
        };
      }),
    });
  } catch (err) {
    console.error('Admin custody error:', err);
    res.status(500).json({ error: 'تعذر تحميل تصفية العهد.' });
  }
});

router.post('/custody/topup', async (req, res) => {
  try {
    const driverId = Number(req.body?.driverId);
    const amount = Number(req.body?.amount);

    if (!Number.isInteger(driverId) || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'يرجى تحديد السائق وإدخال مبلغ صحيح أكبر من صفر.' });
      return;
    }

    const result = await pool.query(
      `UPDATE users
       SET initial_custody = initial_custody + $1
       WHERE id = $2 AND role = 'driver'
       RETURNING id, name, initial_custody`,
      [amount, driverId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'السائق غير موجود.' });
      return;
    }

    res.json({
      driver: {
        ...result.rows[0],
        initial_custody: Number(result.rows[0].initial_custody),
      },
    });
  } catch (err) {
    console.error('Topup custody error:', err);
    res.status(500).json({ error: 'تعذر صرف العهدة.' });
  }
});

export default router;
