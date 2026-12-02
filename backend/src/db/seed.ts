import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../config/db';

async function runSeed() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');

  console.log('⏳ جاري إنشاء الجداول في PostgreSQL...');
  await pool.query(schemaSql);
  console.log('✅ تم التحقق من الجداول بنجاح.');

  const existing = await pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM users');
  if (Number(existing.rows[0].count) > 0) {
    console.log('ℹ️ قاعدة البيانات تحتوي بالفعل على بيانات. لم يتم إعادة التهيئة.');
    return;
  }

  console.log('⏳ جاري إدخال البيانات التجريبية...');
  const passwordHash = await bcrypt.hash('123456', 10);

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO users (name, username, password_hash, role, phone, custody_code, initial_custody)
       VALUES ($1, $2, $3, 'admin', $4, NULL, 0)`,
      ['مدير الأسطول', 'admin', passwordHash, '01000000000']
    );

    const ahmedRes = await client.query<{ id: number }>(
      `INSERT INTO users (name, username, password_hash, role, phone, custody_code, initial_custody)
       VALUES ($1, $2, $3, 'driver', $4, $5, $6) RETURNING id`,
      ['أحمد عبد الله', 'ahmed', passwordHash, '01012345678', 'PETTY-101', 4000]
    );
    const mahmoudRes = await client.query<{ id: number }>(
      `INSERT INTO users (name, username, password_hash, role, phone, custody_code, initial_custody)
       VALUES ($1, $2, $3, 'driver', $4, $5, $6) RETURNING id`,
      ['محمود حسن', 'mahmoud', passwordHash, '01122334455', 'PETTY-102', 2500]
    );
    const ibrahimRes = await client.query<{ id: number }>(
      `INSERT INTO users (name, username, password_hash, role, phone, custody_code, initial_custody)
       VALUES ($1, $2, $3, 'driver', $4, $5, $6) RETURNING id`,
      ['إبراهيم فرج', 'ibrahim', passwordHash, '01234567890', 'PETTY-103', 3000]
    );

    const ahmedId = ahmedRes.rows[0].id;
    const mahmoudId = mahmoudRes.rows[0].id;
    const ibrahimId = ibrahimRes.rows[0].id;

    const car1Res = await client.query<{ id: number }>(
      `INSERT INTO cars (code, plate_number, model, fuel_type, driver_id, current_odometer, oil_change_interval_km, last_oil_change_odometer, oil_alert_threshold_km, license_expiry)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      ['CAR-01', 'ق ب د 1234', 'جامبو 7000 نقل (2022)', 'سولار', ahmedId, 124500, 10000, 115000, 500, '2026-08-15']
    );
    const car2Res = await client.query<{ id: number }>(
      `INSERT INTO cars (code, plate_number, model, fuel_type, driver_id, current_odometer, oil_change_interval_km, last_oil_change_odometer, oil_alert_threshold_km, license_expiry)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      ['CAR-02', 'م ن ر 5678', 'شيفروليه دبابة TFR (2023)', 'سولار', mahmoudId, 68200, 10000, 60000, 500, '2026-11-20']
    );
    const car3Res = await client.query<{ id: number }>(
      `INSERT INTO cars (code, plate_number, model, fuel_type, driver_id, current_odometer, oil_change_interval_km, last_oil_change_odometer, oil_alert_threshold_km, license_expiry)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      ['CAR-03', 'س و ج 9102', 'تويوتا هايس ميكروباص (2021)', 'بنزين 92', ibrahimId, 142100, 5000, 138000, 500, '2027-03-10']
    );

    const car1Id = car1Res.rows[0].id;
    const car2Id = car2Res.rows[0].id;
    const car3Id = car3Res.rows[0].id;

    await client.query(
      `INSERT INTO trips (car_id, driver_id, route_from, route_to, previous_odometer, new_odometer, distance_km, created_at)
       VALUES
         ($1, $2, 'المقر الرئيسي', 'فرع السويس', 141850, 142100, 250, NOW() - INTERVAL '2 days'),
         ($3, $4, 'مصنع العاشر', 'مخزن أكتوبر', 68020, 68200, 180, NOW() - INTERVAL '1 day'),
         ($5, $6, 'مخزن السادات', 'ميناء الإسكندرية', 124150, 124500, 350, NOW() - INTERVAL '6 hours')`,
      [car3Id, ibrahimId, car2Id, mahmoudId, car1Id, ahmedId]
    );

    await client.query(
      `INSERT INTO expenses (car_id, driver_id, category, amount, description, invoice_number, payment_source, created_at)
       VALUES
         ($1, $2, 'صيانة', 850.00, 'تغيير تيل فرامل أمامي', 'REP-99', 'عهدة السائق', NOW() - INTERVAL '2 days'),
         ($3, $4, 'إكراميات', 150.00, 'عمال تحميل وتفريغ', NULL, 'عهدة السائق', NOW() - INTERVAL '12 hours'),
         ($3, $4, 'كارتات', 160.00, 'بوابة الإسكندرية الصحراوي وميزان', 'T-440', 'عهدة السائق', NOW() - INTERVAL '8 hours'),
         ($3, $4, 'وقود', 1012.50, 'تموين 75 لتر سولار', 'F-5021', 'عهدة السائق', NOW() - INTERVAL '4 hours')`,
      [car3Id, ibrahimId, car1Id, ahmedId]
    );
  });

  console.log('✅ تم إدخال البيانات التجريبية بنجاح!');
  console.log('   الإدارة: admin / 123456');
  console.log('   السائقون: ahmed, mahmoud, ibrahim / 123456');
}

runSeed()
  .catch((err) => {
    console.error('❌ خطأ أثناء تهيئة قاعدة البيانات:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
