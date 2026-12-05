CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('driver', 'admin')),
  phone TEXT,
  license_number TEXT,
  license_expiry_date DATE,
  custody_code TEXT,
  initial_custody NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cars (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  plate_number TEXT UNIQUE NOT NULL,
  model TEXT NOT NULL,
  model_year INTEGER,
  fuel_type TEXT NOT NULL DEFAULT 'سولار',
  driver_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  current_odometer INTEGER NOT NULL DEFAULT 0 CHECK (current_odometer >= 0),
  oil_change_interval_km INTEGER NOT NULL DEFAULT 10000 CHECK (oil_change_interval_km > 0),
  last_oil_change_odometer INTEGER NOT NULL DEFAULT 0 CHECK (last_oil_change_odometer >= 0),
  oil_alert_threshold_km INTEGER NOT NULL DEFAULT 500 CHECK (oil_alert_threshold_km >= 0),
  license_expiry DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trips (
  id SERIAL PRIMARY KEY,
  car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  route_from TEXT NOT NULL,
  route_to TEXT NOT NULL,
  previous_odometer INTEGER NOT NULL,
  new_odometer INTEGER NOT NULL,
  distance_km INTEGER NOT NULL CHECK (distance_km >= 0),
  trip_date DATE NOT NULL DEFAULT CURRENT_DATE,
  purpose TEXT,
  fuel_liters NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (fuel_liters >= 0),
  odometer_image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('وقود', 'كارتات', 'صيانة', 'غيار زيت', 'إكراميات')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  description TEXT,
  invoice_number TEXT,
  receipt_image_url TEXT,
  payment_source TEXT NOT NULL DEFAULT 'عهدة السائق',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cars_driver_id ON cars(driver_id);
CREATE INDEX IF NOT EXISTS idx_trips_car_id ON trips(car_id);
CREATE INDEX IF NOT EXISTS idx_trips_driver_id ON trips(driver_id);
CREATE INDEX IF NOT EXISTS idx_expenses_driver_id ON expenses(driver_id);
CREATE INDEX IF NOT EXISTS idx_expenses_car_id ON expenses(car_id);
