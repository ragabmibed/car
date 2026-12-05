import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { pool, withTransaction } from '../config/db';
import { authenticate, requireRole } from '../middleware/auth';
import { computeOilMetrics, isValidExpenseCategory } from '../utils/calculations';
import { AppError } from '../utils/errors';
import { normalizeUsername, SQL_NORMALIZE_USERNAME_EXPR } from '../utils/username';

const router = Router();

router.use(authenticate, requireRole('admin'));

interface AdminCarRow {
  id: number;
  code: string;
  plate_number: string;
  model: string;
  model_year: number | null;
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
    const [
      carsRes,
      tripsSumRes,
      expensesSumRes,
      custodySumRes,
      recentTripsRes,
      fuelAnalyticsRes,
    ] = await Promise.all([
      pool.query<AdminCarRow & { driver_is_active: boolean | null }>(
        `SELECT c.*, u.is_active AS driver_is_active
         FROM cars c
         LEFT JOIN users u ON u.id = c.driver_id`
      ),
      pool.query<{ total_distance: string; total_trips: string }>(
        'SELECT COALESCE(SUM(distance_km), 0) AS total_distance, COUNT(*) AS total_trips FROM trips'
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
      pool.query<{
        car_id: number;
        code: string;
        plate_number: string;
        model: string;
        fuel_type: string;
        total_distance_km: string;
        total_fuel_liters: string;
        total_fuel_cost: string;
      }>(
        `SELECT
           c.id AS car_id,
           c.code,
           c.plate_number,
           c.model,
           c.fuel_type,
           COALESCE(t_agg.total_distance_km, 0) AS total_distance_km,
           COALESCE(t_agg.total_fuel_liters, 0) AS total_fuel_liters,
           COALESCE(e_agg.total_fuel_cost, 0) AS total_fuel_cost
         FROM cars c
         LEFT JOIN (
           SELECT car_id,
                  SUM(distance_km) AS total_distance_km,
                  SUM(fuel_liters) AS total_fuel_liters
           FROM trips
           GROUP BY car_id
         ) t_agg ON t_agg.car_id = c.id
         LEFT JOIN (
           SELECT car_id,
                  SUM(amount) AS total_fuel_cost
           FROM expenses
           WHERE category = 'وقود'
           GROUP BY car_id
         ) e_agg ON e_agg.car_id = c.id
         ORDER BY c.id ASC`
      ),
    ]);

    const enrichedCars = carsRes.rows.map((car) => ({
      ...car,
      ...computeOilMetrics(car),
    }));

    const activeCarsCount = carsRes.rows.filter(
      (c) => c.driver_id !== null && c.driver_is_active === true
    ).length;

    const carsNeedingOil = enrichedCars.filter(
      (c) => c.oil_status === 'warning' || c.oil_status === 'overdue'
    );

    const totalInitial = Number(custodySumRes.rows[0]?.total_initial ?? 0);
    const totalCustodySpent = Number(custodySumRes.rows[0]?.total_spent ?? 0);

    const fuelAnalytics = fuelAnalyticsRes.rows.map((row) => {
      const totalDistanceKm = Number(row.total_distance_km);
      const totalFuelLiters = Number(row.total_fuel_liters);
      const totalFuelCost = Number(row.total_fuel_cost);

      const litersPer100Km =
        totalDistanceKm > 0 && totalFuelLiters > 0
          ? Number(((totalFuelLiters / totalDistanceKm) * 100).toFixed(1))
          : null;
      const costPerKm =
        totalDistanceKm > 0 && totalFuelCost > 0
          ? Number((totalFuelCost / totalDistanceKm).toFixed(2))
          : null;

      return {
        car_id: row.car_id,
        code: row.code,
        plate_number: row.plate_number,
        model: row.model,
        fuel_type: row.fuel_type,
        total_distance_km: totalDistanceKm,
        total_fuel_liters: totalFuelLiters,
        total_fuel_cost: totalFuelCost,
        liters_per_100km: litersPer100Km,
        cost_per_km: costPerKm,
      };
    });

    res.json({
      kpis: {
        total_cars: enrichedCars.length,
        active_cars_count: activeCarsCount,
        total_distance_km: Number(tripsSumRes.rows[0]?.total_distance ?? 0),
        total_trips_count: Number(tripsSumRes.rows[0]?.total_trips ?? 0),
        total_expenses: Number(expensesSumRes.rows[0]?.total_expenses ?? 0),
        total_remaining_custody: totalInitial - totalCustodySpent,
        cars_needing_oil_count: carsNeedingOil.length,
      },
      oil_alerts: carsNeedingOil,
      recent_trips: recentTripsRes.rows,
      fuel_analytics: fuelAnalytics,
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
    .transform(normalizeUsername)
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
  phone: z
    .string()
    .trim()
    .max(30, 'رقم الهاتف يجب ألا يتجاوز 30 حرفًا.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  license_number: z
    .string()
    .trim()
    .max(40, 'رقم رخصة القيادة يجب ألا يتجاوز 40 حرفًا.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  license_expiry_date: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ انتهاء الرخصة يجب أن يكون بصيغة YYYY-MM-DD.')
      .nullable()
  ),
  initial_custody: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : v),
    z.coerce
      .number('العهدة المبدئية يجب أن تكون رقمًا صحيحًا.')
      .finite('العهدة المبدئية يجب أن تكون رقمًا صحيحًا.')
      .min(0, 'العهدة المبدئية لا يمكن أن تكون سالبة.')
  ),
});

const createCarSchema = z.object({
  code: z
    .string('كود السيارة مطلوب.')
    .trim()
    .min(1, 'يرجى إدخال كود السيارة.')
    .transform((v) => v.toUpperCase()),
  plate_number: z
    .string('رقم اللوحة مطلوب.')
    .trim()
    .min(1, 'يرجى إدخال رقم اللوحة.'),
  model: z
    .string('موديل السيارة مطلوب.')
    .trim()
    .min(1, 'يرجى إدخال الموديل.'),
  model_year: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce
      .number('سنة الصنع غير صالحة.')
      .int('سنة الصنع يجب أن تكون رقمًا صحيحًا.')
      .min(1980, 'سنة الصنع يجب أن تكون 1980 أو أحدث.')
      .max(2035, 'سنة الصنع غير صالحة.')
      .nullable()
  ),
  fuel_type: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : 'سولار')),
  current_odometer: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : v),
    z.coerce
      .number('قراءة العداد غير صالحة.')
      .int('قراءة العداد يجب أن تكون رقمًا صحيحًا.')
      .min(0, 'قراءة العداد لا يمكن أن تكون سالبة.')
  ),
  oil_change_interval_km: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 10000 : v),
    z.coerce
      .number('فترة غيار الزيت غير صالحة.')
      .int('فترة غيار الزيت يجب أن تكون رقمًا صحيحًا.')
      .positive('فترة غيار الزيت يجب أن تكون أكبر من صفر.')
  ),
  license_expiry: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ انتهاء رخصة السيارة يجب أن يكون بصيغة YYYY-MM-DD.')
      .nullable()
  ),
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
  phone: string | null;
  license_number: string | null;
  license_expiry_date: string | null;
  initial_custody: number;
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
    phone?: unknown;
    licenseNumber?: unknown;
    licenseExpiryDate?: unknown;
    initialCustody?: unknown;
  }
): Promise<CreatedDriverRecord> {
  const parsed = createDriverSchema.safeParse({
    name: input.name,
    username: input.username,
    password: input.password,
    phone: input.phone,
    license_number: input.licenseNumber,
    license_expiry_date: input.licenseExpiryDate,
    initial_custody: input.initialCustody,
  });

  if (!parsed.success) {
    throw new AppError(
      400,
      parsed.error.issues[0]?.message || 'بيانات السائق غير صالحة.'
    );
  }

  const {
    name,
    username,
    password,
    phone,
    license_number,
    license_expiry_date,
    initial_custody,
  } = parsed.data;

  const existing = await db.query(
    `SELECT 1 FROM users WHERE ${SQL_NORMALIZE_USERNAME_EXPR} = $1 LIMIT 1`,
    [username]
  );
  if (existing.rows.length > 0) {
    throw new AppError(409, 'اسم المستخدم مستخدم بالفعل');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const custodyCode = `PETTY-${Math.floor(200 + Math.random() * 799)}`;

  try {
    const userRes = await db.query<Omit<CreatedDriverRecord, 'initial_custody'> & { initial_custody: string }>(
      `INSERT INTO users (name, username, password_hash, role, phone, license_number, license_expiry_date, custody_code, initial_custody)
       VALUES ($1, $2, $3, 'driver', $4, $5, $6, $7, $8)
       RETURNING id, name, username, role, phone, license_number, license_expiry_date::text AS license_expiry_date, initial_custody, is_active`,
      [name, username, passwordHash, phone, license_number, license_expiry_date, custodyCode, initial_custody]
    );
    const row = userRes.rows[0];
    return {
      ...row,
      initial_custody: Number(row.initial_custody),
    };
  } catch (err) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      throw new AppError(409, 'اسم المستخدم مستخدم بالفعل');
    }
    throw err;
  }
}

interface ResolvedDriver {
  driverId: number;
  driverUsername: string | null;
}

/**
 * يتحقق من وجود السائق المختار بدور 'driver' فقط ويرجع معرفه واسم المستخدم، أو null عند عدم تحديد سائق.
 */
async function resolveOrCreateDriver(
  client: PoolClient,
  body: DriverAssignmentBody
): Promise<ResolvedDriver | null> {
  if (body.driver_id === undefined || body.driver_id === null || body.driver_id === '') {
    return null;
  }

  const id = Number(body.driver_id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'معرف السائق غير صالح.');
  }

  const existingDriver = await client.query<{ username: string }>(
    "SELECT username FROM users WHERE id = $1 AND role = 'driver' LIMIT 1",
    [id]
  );
  if (existingDriver.rows.length === 0) {
    throw new AppError(404, 'السائق المحدد غير موجود.');
  }

  return {
    driverId: id,
    driverUsername: existingDriver.rows[0].username,
  };
}

router.post('/cars', async (req, res) => {
  try {
    const parsedCar = createCarSchema.safeParse(req.body ?? {});
    if (!parsedCar.success) {
      res.status(400).json({
        error: parsedCar.error.issues[0]?.message || 'بيانات السيارة غير صالحة.',
      });
      return;
    }

    const {
      code,
      plate_number: plateNumber,
      model,
      model_year: modelYear,
      fuel_type: fuelType,
      current_odometer: currentOdometer,
      oil_change_interval_km: oilInterval,
      license_expiry: licenseExpiry,
    } = parsedCar.data;

    const result = await withTransaction(async (client) => {
      const resolved = await resolveOrCreateDriver(client, req.body ?? {});

      const insertRes = await client.query<{ id: number }>(
        `INSERT INTO cars (code, plate_number, model, model_year, fuel_type, driver_id, current_odometer, oil_change_interval_km, last_oil_change_odometer, license_expiry)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $7, $9)
         RETURNING id`,
        [code, plateNumber, model, modelYear, fuelType, resolved?.driverId ?? null, currentOdometer, oilInterval, licenseExpiry]
      );

      const fullRes = await client.query<AdminCarRow>(
        `SELECT c.*, u.name AS driver_name, u.phone AS driver_phone
         FROM cars c
         LEFT JOIN users u ON u.id = c.driver_id
         WHERE c.id = $1`,
        [insertRes.rows[0].id]
      );

      return {
        car: fullRes.rows[0],
        driverUsername: resolved?.driverUsername ?? null,
      };
    });

    res.status(201).json({
      car: { ...result.car, ...computeOilMetrics(result.car) },
      driver_username: result.driverUsername,
    });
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
    const outcome = await withTransaction(async (client) => {
      const resolved = await resolveOrCreateDriver(client, req.body ?? {});
      if (!resolved) {
        return null;
      }

      const updRes = await client.query<{ id: number }>(
        'UPDATE cars SET driver_id = $1 WHERE id = $2 RETURNING id',
        [resolved.driverId, carId]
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
      return {
        car: fullRes.rows[0],
        driverUsername: resolved.driverUsername,
      };
    });

    if (outcome === null) {
      res.status(400).json({ error: 'يرجى اختيار سائق.' });
      return;
    }
    if (!outcome) {
      res.status(404).json({ error: 'السيارة غير موجودة.' });
      return;
    }

    res.json({
      car: { ...outcome.car, ...computeOilMetrics(outcome.car) },
      driver_username: outcome.driverUsername,
    });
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

const resetDriverPasswordSchema = z.object({
  password: driverPasswordSchema,
});

router.patch('/drivers/:id/password', async (req, res, next) => {
  try {
    const idResult = driverIdParamSchema.safeParse(req.params.id);
    const bodyResult = resetDriverPasswordSchema.safeParse(req.body);

    if (!idResult.success) {
      res.status(400).json({ error: 'معرف السائق غير صالح.' });
      return;
    }

    if (!bodyResult.success) {
      res.status(400).json({
        error: bodyResult.error.issues[0]?.message || 'كلمة المرور غير صالحة.',
      });
      return;
    }

    const driverId = idResult.data;
    const passwordHash = await bcrypt.hash(bodyResult.data.password, 10);

    const result = await pool.query(
      `UPDATE users
       SET password_hash = $1
       WHERE id = $2 AND role = 'driver'
       RETURNING id, name, username, role, is_active`,
      [passwordHash, driverId]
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
      phone: string | null;
      license_number: string | null;
      license_expiry_date: string | null;
      is_active: boolean;
      car_plate: string | null;
    }>(
      `SELECT
         u.id,
         u.name,
         u.username,
         u.phone,
         u.license_number,
         u.license_expiry_date::text AS license_expiry_date,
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
      phone: req.body?.phone,
      licenseNumber: req.body?.license_number,
      licenseExpiryDate: req.body?.license_expiry_date,
      initialCustody: req.body?.initial_custody,
    });

    res.status(201).json(driver);
  } catch (err) {
    next(err);
  }
});

router.delete('/drivers/:id', async (req, res, next) => {
  try {
    const idResult = driverIdParamSchema.safeParse(req.params.id);
    if (!idResult.success) {
      res.status(400).json({ error: 'معرف السائق غير صالح.' });
      return;
    }

    const driverId = idResult.data;
    const outcome = await withTransaction(async (client) => {
      const driverRes = await client.query<{ id: number }>(
        "SELECT id FROM users WHERE id = $1 AND role = 'driver' FOR UPDATE",
        [driverId]
      );
      if (driverRes.rows.length === 0) {
        return { ok: false, status: 404, error: 'السائق غير موجود.' } as const;
      }

      const refCheck = await client.query<{ has_refs: boolean }>(
        `SELECT (
           EXISTS (SELECT 1 FROM cars WHERE driver_id = $1)
           OR EXISTS (SELECT 1 FROM trips WHERE driver_id = $1)
           OR EXISTS (SELECT 1 FROM expenses WHERE driver_id = $1)
         ) AS has_refs`,
        [driverId]
      );

      if (refCheck.rows[0]?.has_refs) {
        return {
          ok: false,
          status: 409,
          error: 'لا يمكن حذف سائق مرتبط بسيارة أو رحلات أو مصروفات.',
        } as const;
      }

      await client.query("DELETE FROM users WHERE id = $1 AND role = 'driver'", [driverId]);
      return { ok: true } as const;
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({ deleted: true, id: driverId });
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

router.post('/trips', async (req, res) => {
  try {
    const carId = Number(req.body?.carId);
    const requestedDriverId =
      req.body?.driverId !== undefined && req.body?.driverId !== null && req.body?.driverId !== ''
        ? Number(req.body.driverId)
        : null;
    const routeFrom = String(req.body?.routeFrom ?? '').trim();
    const routeTo = String(req.body?.routeTo ?? '').trim();
    const previousOdometerInput =
      req.body?.previousOdometer !== undefined &&
      req.body?.previousOdometer !== null &&
      req.body?.previousOdometer !== ''
        ? Number(req.body.previousOdometer)
        : null;
    const newOdometer = Number(req.body?.newOdometer);
    const fuelLiters =
      req.body?.fuelLiters !== undefined && req.body?.fuelLiters !== ''
        ? Number(req.body.fuelLiters)
        : 0;
    const purpose = String(req.body?.purpose ?? '').trim() || null;
    const rawTripDate = String(req.body?.tripDate ?? '').trim();
    const tripDate = rawTripDate || null;

    if (!Number.isInteger(carId) || carId <= 0) {
      res.status(400).json({ error: 'يرجى اختيار السيارة.' });
      return;
    }

    if (tripDate && !/^\d{4}-\d{2}-\d{2}$/.test(tripDate)) {
      res.status(400).json({ error: 'صيغة تاريخ الرحلة غير صحيحة.' });
      return;
    }

    if (!routeFrom || !routeTo) {
      res.status(400).json({ error: 'يرجى إدخال نقطة الانطلاق والوجهة المقصودة.' });
      return;
    }

    if (
      previousOdometerInput !== null &&
      (!Number.isInteger(previousOdometerInput) || previousOdometerInput < 0)
    ) {
      res.status(400).json({ error: 'يرجى إدخال قراءة عداد البداية بشكل صحيح.' });
      return;
    }

    if (!Number.isInteger(newOdometer) || newOdometer < 0) {
      res.status(400).json({ error: 'يرجى إدخال قراءة عداد النهاية بشكل صحيح.' });
      return;
    }

    if (!Number.isFinite(fuelLiters) || fuelLiters < 0) {
      res.status(400).json({ error: 'يرجى إدخال كمية وقود صحيحة (صفر أو أكثر).' });
      return;
    }

    const outcome = await withTransaction(async (client) => {
      const carRes = await client.query<AdminCarRow>(
        'SELECT * FROM cars WHERE id = $1 FOR UPDATE',
        [carId]
      );
      const car = carRes.rows[0];
      if (!car) {
        return { ok: false, errorStatus: 404, error: 'السيارة غير موجودة.' } as const;
      }

      const driverId = requestedDriverId ?? car.driver_id;
      if (!driverId || !Number.isInteger(driverId)) {
        return {
          ok: false,
          errorStatus: 400,
          error: 'السيارة غير مخصصة لسائق حاليًا. يرجى تخصيص سائق للسيارة أولًا.',
        } as const;
      }

      const driverCheck = await client.query<{ id: number }>(
        `SELECT id FROM users WHERE id = $1 AND role = 'driver'`,
        [driverId]
      );
      if (driverCheck.rows.length === 0) {
        return { ok: false, errorStatus: 404, error: 'السائق المحدد غير موجود.' } as const;
      }

      const startOdometer = previousOdometerInput ?? car.current_odometer;

      if (newOdometer < startOdometer) {
        return {
          ok: false,
          errorStatus: 400,
          error: `قراءة عداد النهاية (${newOdometer.toLocaleString('en-US')}) لا يمكن أن تكون أقل من عداد البداية (${startOdometer.toLocaleString('en-US')}).`,
        } as const;
      }

      if (newOdometer < car.current_odometer) {
        return {
          ok: false,
          errorStatus: 400,
          error: `قراءة العداد النهاية (${newOdometer.toLocaleString('en-US')}) لا يمكن أن تكون أقل من العداد الحالي للسيارة (${car.current_odometer.toLocaleString('en-US')}).`,
        } as const;
      }

      const distanceKm = newOdometer - startOdometer;

      const tripRes = await client.query(
        `INSERT INTO trips (car_id, driver_id, route_from, route_to, previous_odometer, new_odometer, distance_km, trip_date, fuel_liters, purpose)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::date, CURRENT_DATE), $9, $10)
         RETURNING *`,
        [
          car.id,
          driverId,
          routeFrom,
          routeTo,
          startOdometer,
          newOdometer,
          distanceKm,
          tripDate,
          fuelLiters,
          purpose,
        ]
      );

      const updatedCarRes = await client.query<AdminCarRow>(
        'UPDATE cars SET current_odometer = $1 WHERE id = $2 RETURNING *',
        [newOdometer, car.id]
      );
      const updatedCar = updatedCarRes.rows[0];

      return {
        ok: true,
        trip: tripRes.rows[0],
        car: { ...updatedCar, ...computeOilMetrics(updatedCar) },
      } as const;
    });

    if (!outcome.ok) {
      res.status(outcome.errorStatus).json({ error: outcome.error });
      return;
    }

    res.status(201).json({ trip: outcome.trip, car: outcome.car });
  } catch (err) {
    console.error('Admin create trip error:', err);
    res.status(500).json({ error: 'تعذر تسجيل قراءة العداد والرحلة.' });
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

router.post('/expenses', async (req, res) => {
  try {
    const carId = Number(req.body?.carId);
    const requestedDriverId =
      req.body?.driverId !== undefined && req.body?.driverId !== null && req.body?.driverId !== ''
        ? Number(req.body.driverId)
        : null;
    const category = String(req.body?.category ?? '').trim();
    const amount = Number(req.body?.amount);
    const description = String(req.body?.description ?? '').trim() || null;
    const invoiceNumber = String(req.body?.invoiceNumber ?? '').trim() || null;
    const paymentSource =
      req.body?.paymentSource === 'خزينة الشركة' ? 'خزينة الشركة' : 'عهدة السائق';

    if (!Number.isInteger(carId) || carId <= 0) {
      res.status(400).json({ error: 'يرجى اختيار السيارة.' });
      return;
    }

    if (!isValidExpenseCategory(category)) {
      res.status(400).json({ error: 'نوع المصروف غير صالح.' });
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'يرجى إدخال مبلغ مصروف أكبر من صفر.' });
      return;
    }

    const outcome = await withTransaction(async (client) => {
      const carRes = await client.query<AdminCarRow>(
        'SELECT * FROM cars WHERE id = $1 FOR UPDATE',
        [carId]
      );
      const car = carRes.rows[0];
      if (!car) {
        return { ok: false, errorStatus: 404, error: 'السيارة غير موجودة.' } as const;
      }

      const driverId = requestedDriverId ?? car.driver_id;
      if (!driverId || !Number.isInteger(driverId)) {
        return {
          ok: false,
          errorStatus: 400,
          error: 'يرجى تحديد السائق لأن السيارة غير مخصصة لسائق حاليًا.',
        } as const;
      }

      const userRes = await client.query<{ id: number; initial_custody: string }>(
        `SELECT id, initial_custody FROM users WHERE id = $1 AND role = 'driver' FOR UPDATE`,
        [driverId]
      );
      const driver = userRes.rows[0];
      if (!driver) {
        return { ok: false, errorStatus: 404, error: 'السائق المحدد غير موجود.' } as const;
      }

      if (paymentSource === 'عهدة السائق') {
        const spentRes = await client.query<{ total_spent: string }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_spent
           FROM expenses
           WHERE driver_id = $1 AND payment_source = 'عهدة السائق'`,
          [driverId]
        );
        const initialCustody = Number(driver.initial_custody);
        const totalSpent = Number(spentRes.rows[0].total_spent);
        const remaining = initialCustody - totalSpent;

        if (amount > remaining) {
          return {
            ok: false,
            errorStatus: 400,
            error: `رصيد العهدة المتبقي (${remaining.toLocaleString('en-US')} ج.م) لا يكفي لتغطية هذا المصروف.`,
          } as const;
        }
      }

      const expenseRes = await client.query(
        `INSERT INTO expenses (car_id, driver_id, category, amount, description, invoice_number, payment_source)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [car.id, driverId, category, amount, description, invoiceNumber, paymentSource]
      );

      if (category === 'غيار زيت') {
        await client.query(
          'UPDATE cars SET last_oil_change_odometer = current_odometer WHERE id = $1',
          [car.id]
        );
      }

      return {
        ok: true,
        expense: {
          ...expenseRes.rows[0],
          amount: Number(expenseRes.rows[0].amount),
        },
      } as const;
    });

    if (!outcome.ok) {
      res.status(outcome.errorStatus).json({ error: outcome.error });
      return;
    }

    res.status(201).json({ expense: outcome.expense });
  } catch (err) {
    console.error('Admin create expense error:', err);
    res.status(500).json({ error: 'تعذر تسجيل المصروف.' });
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
         car_info.plate_number,
         car_info.car_model,
         COALESCE(SUM(e.amount) FILTER (WHERE e.payment_source = 'عهدة السائق'), 0) AS total_spent,
         COALESCE(
           SUM(e.amount) FILTER (
             WHERE e.payment_source = 'عهدة السائق'
               AND (e.receipt_image_url IS NOT NULL OR COALESCE(TRIM(e.invoice_number), '') <> '')
           ),
           0
         ) AS spent_with_receipt
       FROM users u
       LEFT JOIN LATERAL (
         SELECT c.plate_number, c.model AS car_model
         FROM cars c
         WHERE c.driver_id = u.id
         ORDER BY c.id ASC
         LIMIT 1
       ) car_info ON TRUE
       LEFT JOIN expenses e ON e.driver_id = u.id
       WHERE u.role = 'driver'
       GROUP BY u.id, car_info.plate_number, car_info.car_model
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
