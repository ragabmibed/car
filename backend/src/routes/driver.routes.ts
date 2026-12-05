import { Router } from 'express';
import { pool, withTransaction } from '../config/db';
import { authenticate, requireRole } from '../middleware/auth';
import {
  deleteUploadedFileBestEffort,
  SavedImage,
  saveValidatedImage,
  uploadImage,
} from '../middleware/upload';
import { computeOilMetrics, isValidExpenseCategory } from '../utils/calculations';

const router = Router();

router.use(authenticate, requireRole('driver'));

interface CarRow {
  id: number;
  code: string;
  plate_number: string;
  model: string;
  fuel_type: string;
  driver_id: number;
  current_odometer: number;
  oil_change_interval_km: number;
  last_oil_change_odometer: number;
  oil_alert_threshold_km: number;
  license_expiry: string | null;
}

interface CustodyAggRow {
  initial_custody: string;
  total_spent: string;
  spent_with_receipt: string;
}

async function getDriverCustodySummary(driverId: number) {
  const result = await pool.query<CustodyAggRow>(
    `SELECT
       u.initial_custody,
       COALESCE(SUM(e.amount) FILTER (WHERE e.payment_source = 'عهدة السائق'), 0) AS total_spent,
       COALESCE(
         SUM(e.amount) FILTER (
           WHERE e.payment_source = 'عهدة السائق'
             AND (e.receipt_image_url IS NOT NULL OR COALESCE(TRIM(e.invoice_number), '') <> '')
         ),
         0
       ) AS spent_with_receipt
     FROM users u
     LEFT JOIN expenses e ON e.driver_id = u.id
     WHERE u.id = $1
     GROUP BY u.id`,
    [driverId]
  );

  const row = result.rows[0];
  const initial = Number(row?.initial_custody ?? 0);
  const totalSpent = Number(row?.total_spent ?? 0);
  const spentWithReceipt = Number(row?.spent_with_receipt ?? 0);

  return {
    initial_custody: initial,
    total_spent: totalSpent,
    spent_with_receipt: spentWithReceipt,
    spent_without_receipt: Math.max(0, totalSpent - spentWithReceipt),
    remaining_custody: initial - totalSpent,
  };
}

router.get('/dashboard', async (req, res) => {
  try {
    const driverId = req.user!.userId;

    const [userRes, carRes, custody, tripsRes, expensesRes] = await Promise.all([
      pool.query<{ id: number; name: string; custody_code: string | null; phone: string | null }>(
        'SELECT id, name, custody_code, phone FROM users WHERE id = $1',
        [driverId]
      ),
      pool.query<CarRow>(
        'SELECT * FROM cars WHERE driver_id = $1 ORDER BY id ASC LIMIT 1',
        [driverId]
      ),
      getDriverCustodySummary(driverId),
      pool.query(
        `SELECT t.*, c.plate_number, c.model
         FROM trips t
         JOIN cars c ON c.id = t.car_id
         WHERE t.driver_id = $1
         ORDER BY t.created_at DESC
         LIMIT 15`,
        [driverId]
      ),
      pool.query(
        `SELECT e.*, c.plate_number,
                (e.receipt_image_url IS NOT NULL OR COALESCE(TRIM(e.invoice_number), '') <> '') AS has_receipt
         FROM expenses e
         JOIN cars c ON c.id = e.car_id
         WHERE e.driver_id = $1
         ORDER BY e.created_at DESC
         LIMIT 20`,
        [driverId]
      ),
    ]);

    const car = carRes.rows[0] ?? null;

    res.json({
      driver: userRes.rows[0],
      car: car ? { ...car, ...computeOilMetrics(car) } : null,
      custody,
      trips: tripsRes.rows,
      expenses: expensesRes.rows.map((e) => ({
        ...e,
        amount: Number(e.amount),
      })),
    });
  } catch (err) {
    console.error('Driver dashboard error:', err);
    res.status(500).json({ error: 'تعذر تحميل بيانات السائق.' });
  }
});

router.post('/trips', uploadImage.single('odometerImage'), async (req, res, next) => {
  let savedImage: SavedImage | null = null;
  try {
    const driverId = req.user!.userId;
    const routeFrom = String(req.body?.routeFrom ?? '').trim();
    const routeTo = String(req.body?.routeTo ?? '').trim();
    const newOdometer = Number(req.body?.newOdometer);

    if (!routeFrom || !routeTo) {
      res.status(400).json({ error: 'يرجى إدخال نقطة الانطلاق والوجهة.' });
      return;
    }

    if (!Number.isInteger(newOdometer) || newOdometer < 0) {
      res.status(400).json({ error: 'يرجى إدخال قراءة عداد صحيحة.' });
      return;
    }

    if (req.file) {
      savedImage = await saveValidatedImage(req.file);
    }
    const odometerImageUrl = savedImage ? savedImage.url : null;

    const outcome = await withTransaction(async (client) => {
      const carRes = await client.query<CarRow>(
        'SELECT * FROM cars WHERE driver_id = $1 ORDER BY id ASC LIMIT 1 FOR UPDATE',
        [driverId]
      );
      const car = carRes.rows[0];
      if (!car) {
        return { ok: false, errorStatus: 404, error: 'لا توجد سيارة مخصصة لحسابك حاليًا.' } as const;
      }

      if (newOdometer < car.current_odometer) {
        return {
          ok: false,
          errorStatus: 400,
          error: `قراءة العداد الجديدة (${newOdometer.toLocaleString('en-US')}) لا يمكن أن تكون أقل من القراءة الحالية (${car.current_odometer.toLocaleString('en-US')}).`,
        } as const;
      }

      const distanceKm = newOdometer - car.current_odometer;

      const tripRes = await client.query(
        `INSERT INTO trips (car_id, driver_id, route_from, route_to, previous_odometer, new_odometer, distance_km, odometer_image_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [car.id, driverId, routeFrom, routeTo, car.current_odometer, newOdometer, distanceKm, odometerImageUrl]
      );

      const updatedCarRes = await client.query<CarRow>(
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
      await deleteUploadedFileBestEffort(savedImage?.filePath);
      res.status(outcome.errorStatus).json({ error: outcome.error });
      return;
    }

    res.status(201).json({ trip: outcome.trip, car: outcome.car });
  } catch (err) {
    await deleteUploadedFileBestEffort(savedImage?.filePath);
    next(err);
  }
});

router.post('/expenses', uploadImage.single('receiptImage'), async (req, res, next) => {
  let savedImage: SavedImage | null = null;
  try {
    const driverId = req.user!.userId;
    const category = String(req.body?.category ?? '').trim();
    const amount = Number(req.body?.amount);
    const description = String(req.body?.description ?? '').trim() || null;
    const invoiceNumber = String(req.body?.invoiceNumber ?? '').trim() || null;

    if (!isValidExpenseCategory(category)) {
      res.status(400).json({ error: 'نوع المصروف غير صالح.' });
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'يرجى إدخال مبلغ مصروف أكبر من صفر.' });
      return;
    }

    if (req.file) {
      savedImage = await saveValidatedImage(req.file);
    }
    const receiptImageUrl = savedImage ? savedImage.url : null;

    const outcome = await withTransaction(async (client) => {
      const userRes = await client.query<{ id: number; initial_custody: string }>(
        'SELECT id, initial_custody FROM users WHERE id = $1 FOR UPDATE',
        [driverId]
      );
      const user = userRes.rows[0];
      if (!user) {
        return { ok: false, errorStatus: 404, error: 'السائق غير موجود.' } as const;
      }

      const carRes = await client.query<CarRow>(
        'SELECT * FROM cars WHERE driver_id = $1 ORDER BY id ASC LIMIT 1 FOR UPDATE',
        [driverId]
      );
      const car = carRes.rows[0];
      if (!car) {
        return { ok: false, errorStatus: 404, error: 'لا توجد سيارة مخصصة لحسابك حاليًا.' } as const;
      }

      const spentRes = await client.query<{ total_spent: string }>(
        `SELECT COALESCE(SUM(amount), 0) AS total_spent
         FROM expenses
         WHERE driver_id = $1 AND payment_source = 'عهدة السائق'`,
        [driverId]
      );
      const initialCustody = Number(user.initial_custody);
      const totalSpent = Number(spentRes.rows[0].total_spent);
      const remaining = initialCustody - totalSpent;

      if (amount > remaining) {
        return {
          ok: false,
          errorStatus: 400,
          error: `رصيد العهدة المتبقي (${remaining.toLocaleString('en-US')} ج.م) لا يكفي لتغطية هذا المصروف.`,
        } as const;
      }

      const expenseRes = await client.query(
        `INSERT INTO expenses (car_id, driver_id, category, amount, description, invoice_number, receipt_image_url, payment_source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'عهدة السائق')
         RETURNING *`,
        [car.id, driverId, category, amount, description, invoiceNumber, receiptImageUrl]
      );

      let updatedCar = car;
      if (category === 'غيار زيت') {
        const oilResetRes = await client.query<CarRow>(
          'UPDATE cars SET last_oil_change_odometer = current_odometer WHERE id = $1 RETURNING *',
          [car.id]
        );
        updatedCar = oilResetRes.rows[0];
      }

      return {
        ok: true,
        expense: {
          ...expenseRes.rows[0],
          amount: Number(expenseRes.rows[0].amount),
        },
        car: { ...updatedCar, ...computeOilMetrics(updatedCar) },
      } as const;
    });

    if (!outcome.ok) {
      await deleteUploadedFileBestEffort(savedImage?.filePath);
      res.status(outcome.errorStatus).json({ error: outcome.error });
      return;
    }

    const custody = await getDriverCustodySummary(driverId);
    res.status(201).json({ expense: outcome.expense, car: outcome.car, custody });
  } catch (err) {
    await deleteUploadedFileBestEffort(savedImage?.filePath);
    next(err);
  }
});

export default router;
