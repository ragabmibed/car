export type UserRole = 'driver' | 'admin';

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  phone: string | null;
  custody_code: string | null;
}

export interface CarWithOil {
  id: number;
  code: string;
  plate_number: string;
  model: string;
  fuel_type: string;
  driver_id: number | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  current_odometer: number;
  oil_change_interval_km: number;
  last_oil_change_odometer: number;
  oil_alert_threshold_km: number;
  license_expiry: string | null;
  consumed_since_oil_km: number;
  remaining_to_oil_km: number;
  oil_progress_percent: number;
  oil_status: 'overdue' | 'warning' | 'good';
  oil_alert_message: string | null;
}

export interface CustodySummary {
  initial_custody: number;
  total_spent: number;
  spent_with_receipt: number;
  spent_without_receipt: number;
  remaining_custody: number;
}

export interface Trip {
  id: number;
  car_id: number;
  driver_id: number;
  route_from: string;
  route_to: string;
  previous_odometer: number;
  new_odometer: number;
  distance_km: number;
  odometer_image_url: string | null;
  created_at: string;
  plate_number?: string;
  model?: string;
  car_code?: string;
  driver_name?: string;
}

export type ExpenseCategory = 'وقود' | 'كارتات' | 'صيانة' | 'غيار زيت' | 'إكراميات';

export interface Expense {
  id: number;
  car_id: number;
  driver_id: number;
  category: ExpenseCategory;
  amount: number;
  description: string | null;
  invoice_number: string | null;
  receipt_image_url: string | null;
  payment_source: string;
  created_at: string;
  plate_number?: string;
  model?: string;
  driver_name?: string;
  has_receipt?: boolean;
}

export interface DriverDashboardData {
  driver: {
    id: number;
    name: string;
    custody_code: string | null;
    phone: string | null;
  };
  car: CarWithOil | null;
  custody: CustodySummary;
  trips: Trip[];
  expenses: Expense[];
}

export interface AdminOverviewData {
  kpis: {
    total_cars: number;
    total_distance_km: number;
    total_expenses: number;
    total_remaining_custody: number;
    cars_needing_oil_count: number;
  };
  oil_alerts: CarWithOil[];
  recent_trips: Trip[];
}

export interface AdminCustodyItem extends CustodySummary {
  driver_id: number;
  driver_name: string;
  driver_phone: string | null;
  custody_code: string | null;
  plate_number: string | null;
  car_model: string | null;
}

export interface AdminDriverItem {
  id: number;
  name: string;
  username: string;
  is_active: boolean;
  car_plate: string | null;
}
