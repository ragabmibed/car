export interface CarOilInput {
  current_odometer: number;
  oil_change_interval_km: number;
  last_oil_change_odometer: number;
  oil_alert_threshold_km: number;
}

export interface CarOilMetrics {
  consumed_since_oil_km: number;
  remaining_to_oil_km: number;
  oil_progress_percent: number;
  oil_status: 'overdue' | 'warning' | 'good';
  oil_alert_message: string | null;
}

/**
 * يحسب المسافة المستهلكة والمتبقية لغيار الزيت وحالة التنبيه المبكر.
 */
export function computeOilMetrics(car: CarOilInput): CarOilMetrics {
  const consumed = Math.max(0, car.current_odometer - car.last_oil_change_odometer);
  const remaining = car.oil_change_interval_km - consumed;
  const rawProgress = (consumed / car.oil_change_interval_km) * 100;
  const progress = Math.min(100, Math.max(0, Math.round(rawProgress)));

  if (remaining <= 0) {
    return {
      consumed_since_oil_km: consumed,
      remaining_to_oil_km: remaining,
      oil_progress_percent: 100,
      oil_status: 'overdue',
      oil_alert_message: `تجاوز موعد غيار الزيت بـ ${Math.abs(remaining).toLocaleString('en-US')} كم`,
    };
  }

  if (remaining <= car.oil_alert_threshold_km) {
    return {
      consumed_since_oil_km: consumed,
      remaining_to_oil_km: remaining,
      oil_progress_percent: progress,
      oil_status: 'warning',
      oil_alert_message: `قريب من غيار الزيت — متبقي ${remaining.toLocaleString('en-US')} كم`,
    };
  }

  return {
    consumed_since_oil_km: consumed,
    remaining_to_oil_km: remaining,
    oil_progress_percent: progress,
    oil_status: 'good',
    oil_alert_message: null,
  };
}

export const EXPENSE_CATEGORIES = [
  'وقود',
  'كارتات',
  'صيانة',
  'غيار زيت',
  'إكراميات',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export function isValidExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}
