import React, { useEffect, useState } from 'react';
import {
  Truck,
  Gauge,
  Wallet,
  Droplets,
  LogOut,
  MapPin,
  Receipt,
  Camera,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ProtectedImageLink } from '../components/ProtectedImageLink';
import { useAuth } from '../context/AuthContext';
import { DriverDashboardData, ExpenseCategory } from '../types';
import { formatCurrency, formatDateArabic, formatNumber } from '../utils/format';

const CATEGORIES: ExpenseCategory[] = [
  'وقود',
  'كارتات',
  'صيانة',
  'غيار زيت',
  'إكراميات',
];

export function DriverDashboard() {
  const { logout } = useAuth();
  const [data, setData] = useState<DriverDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'trip' | 'expense'>('trip');

  // Trip form state
  const [routeFrom, setRouteFrom] = useState('');
  const [routeTo, setRouteTo] = useState('');
  const [newOdometer, setNewOdometer] = useState('');
  const [odometerFile, setOdometerFile] = useState<File | null>(null);

  // Expense form state
  const [category, setCategory] = useState<ExpenseCategory>('وقود');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  async function loadDashboard() {
    try {
      const res = await apiRequest<DriverDashboardData>('/api/driver/dashboard');
      setData(res);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر تحميل البيانات.',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleTripSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('routeFrom', routeFrom);
      formData.append('routeTo', routeTo);
      formData.append('newOdometer', newOdometer);
      if (odometerFile) {
        formData.append('odometerImage', odometerFile);
      }

      await apiRequest('/api/driver/trips', {
        method: 'POST',
        body: formData,
      });

      setRouteFrom('');
      setRouteTo('');
      setNewOdometer('');
      setOdometerFile(null);
      setFeedback({
        type: 'success',
        message: 'تم تسجيل الرحلة وتحديث عداد السيارة بنجاح.',
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر تسجيل الرحلة.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleExpenseSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('category', category);
      formData.append('amount', amount);
      formData.append('description', description);
      formData.append('invoiceNumber', invoiceNumber);
      if (receiptFile) {
        formData.append('receiptImage', receiptFile);
      }

      await apiRequest('/api/driver/expenses', {
        method: 'POST',
        body: formData,
      });

      setAmount('');
      setDescription('');
      setInvoiceNumber('');
      setReceiptFile(null);
      setFeedback({
        type: 'success',
        message: 'تم تسجيل المصروف وخصمه من العهدة بنجاح.',
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر تسجيل المصروف.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 font-semibold">
        جاري تحميل بيانات السائق...
      </div>
    );
  }

  const car = data?.car;
  const custody = data?.custody;
  const parsedOdometer = Number(newOdometer);
  const previewDistance =
    car && newOdometer && Number.isFinite(parsedOdometer)
      ? parsedOdometer - car.current_odometer
      : null;

  return (
    <div className="min-h-screen bg-slate-100 pb-10">
      {/* Header */}
      <header className="bg-slate-900 text-white px-4 py-4 shadow-md sticky top-0 z-20">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-extrabold text-lg leading-tight">
                أهلاً، {data?.driver.name}
              </h1>
              <p className="text-xs text-slate-300">
                {car ? `${car.plate_number} • ${car.model}` : 'لم يتم تخصيص سيارة لك بعد'}
              </p>
            </div>
          </div>

          <button
            onClick={logout}
            className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl transition"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {feedback && (
          <div
            className={`flex items-center gap-2 p-3.5 rounded-2xl text-sm font-medium border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Driver KPI Summary Cards */}
        {data && !car && (
          <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-800 text-sm font-semibold">
            <Truck className="w-4 h-4 shrink-0" />
            <span>لم يتم تخصيص سيارة لك بعد</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
            <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
              <span>آخر قراءة عداد</span>
              <Gauge className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-xl font-extrabold text-slate-900">
              {car ? `${formatNumber(car.current_odometer)} كم` : '-'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {car?.fuel_type ?? ''}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
            <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
              <span>رصيد العهدة المتبقي</span>
              <Wallet className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-xl font-extrabold text-emerald-600">
              {custody ? formatCurrency(custody.remaining_custody) : '-'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              من أصل {custody ? formatCurrency(custody.initial_custody) : '-'}
            </div>
          </div>
        </div>

        {/* Oil Change Status Card */}
        {car && (
          <div
            className={`rounded-2xl p-4 shadow-sm border ${
              car.oil_status === 'overdue'
                ? 'bg-red-50 border-red-200'
                : car.oil_status === 'warning'
                ? 'bg-amber-50 border-amber-200'
                : 'bg-white border-slate-100'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Droplets
                  className={`w-4 h-4 ${
                    car.oil_status === 'overdue'
                      ? 'text-red-600'
                      : car.oil_status === 'warning'
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }`}
                />
                <span className="text-sm font-bold text-slate-800">
                  المتبقي على غيار الزيت
                </span>
              </div>
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                  car.oil_status === 'overdue'
                    ? 'bg-red-100 text-red-700'
                    : car.oil_status === 'warning'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {car.remaining_to_oil_km <= 0
                  ? `متأخر ${formatNumber(Math.abs(car.remaining_to_oil_km))} كم`
                  : `${formatNumber(car.remaining_to_oil_km)} كم`}
              </span>
            </div>

            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  car.oil_status === 'overdue'
                    ? 'bg-red-500'
                    : car.oil_status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${car.oil_progress_percent}%` }}
              />
            </div>

            {car.oil_alert_message && (
              <p className="text-xs font-semibold text-amber-800 mt-2">
                ⚠️ {car.oil_alert_message}
              </p>
            )}
          </div>
        )}

        {/* Action Switcher */}
        <div className="bg-white rounded-2xl p-1.5 shadow-sm border border-slate-200 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('trip')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
              activeTab === 'trip'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>تسجيل رحلة</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('expense')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
              activeTab === 'expense'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>تسجيل مصروف</span>
          </button>
        </div>

        {/* Form Card */}
        {activeTab === 'trip' ? (
          <form
            onSubmit={handleTripSubmit}
            className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-3.5"
          >
            <h2 className="font-bold text-slate-900 text-base">
              تسجيل رحلة وقراءة عداد جديدة
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  من
                </label>
                <input
                  type="text"
                  value={routeFrom}
                  onChange={(e) => setRouteFrom(e.target.value)}
                  placeholder="مثال: المقر الرئيسي"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  إلى
                </label>
                <input
                  type="text"
                  value={routeTo}
                  onChange={(e) => setRouteTo(e.target.value)}
                  placeholder="مثال: مخزن أكتوبر"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                قراءة العداد الجديدة (الحالي: {car ? formatNumber(car.current_odometer) : 0} كم)
              </label>
              <input
                type="number"
                min={car?.current_odometer ?? 0}
                value={newOdometer}
                onChange={(e) => setNewOdometer(e.target.value)}
                placeholder="أدخل القراءة الجديدة"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                required
              />
              {previewDistance !== null && (
                <p
                  className={`text-xs mt-1 font-semibold ${
                    previewDistance >= 0 ? 'text-blue-600' : 'text-red-600'
                  }`}
                >
                  {previewDistance >= 0
                    ? `المسافة المحسوبة: ${formatNumber(previewDistance)} كم`
                    : 'القراءة أقل من العداد الحالي!'}
                </p>
              )}
            </div>

            <div>
              <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 text-xs font-semibold text-slate-600 cursor-pointer hover:bg-slate-50">
                <Camera className="w-4 h-4 text-blue-600" />
                <span>
                  {odometerFile
                    ? `تم اختيار: ${odometerFile.name}`
                    : 'إرفاق صورة العداد (اختياري)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setOdometerFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || !car}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl transition"
            >
              {submitting ? 'جاري الحفظ...' : 'حفظ الرحلة وتحديث العداد'}
            </button>
            {!car && (
              <p className="text-xs text-amber-700 font-semibold text-center">
                لا يمكنك تسجيل رحلة قبل تخصيص سيارة لحسابك.
              </p>
            )}
          </form>
        ) : (
          <form
            onSubmit={handleExpenseSubmit}
            className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-3.5"
          >
            <h2 className="font-bold text-slate-900 text-base">
              تسجيل مصروف من العهدة
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                نوع المصروف
              </label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      category === cat
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  المبلغ (ج.م)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="مثال: 250"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-500 outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  رقم الفاتورة (اختياري)
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="مثال: F-5025"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ملاحظات / تفاصيل
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="مثال: تموين سولار أو كارتة طريق"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 text-xs font-semibold text-slate-600 cursor-pointer hover:bg-slate-50">
                <Camera className="w-4 h-4 text-emerald-600" />
                <span>
                  {receiptFile
                    ? `تم اختيار: ${receiptFile.name}`
                    : 'إرفاق صورة الفاتورة (اختياري)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || !car}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl transition"
            >
              {submitting ? 'جاري الخصم...' : 'حفظ المصروف وخصمه من العهدة'}
            </button>
            {!car && (
              <p className="text-xs text-amber-700 font-semibold text-center">
                لا يمكنك تسجيل مصروف قبل تخصيص سيارة لحسابك.
              </p>
            )}
          </form>
        )}

        {/* Recent Driver History */}
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-3">
          <h3 className="font-bold text-sm text-slate-800">
            {activeTab === 'trip' ? 'آخر رحلاتك المسجلة' : 'آخر مصروفاتك من العهدة'}
          </h3>

          {activeTab === 'trip' ? (
            data?.trips.length ? (
              <div className="space-y-2.5">
                {data.trips.map((trip) => (
                  <div
                    key={trip.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                        <span>{trip.route_from}</span>
                        <ArrowLeft className="w-3.5 h-3.5 text-slate-400" />
                        <span>{trip.route_to}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        العداد: {formatNumber(trip.previous_odometer)} ←{' '}
                        {formatNumber(trip.new_odometer)} •{' '}
                        {formatDateArabic(trip.created_at)}
                      </div>
                      {trip.odometer_image_url && (
                        <ProtectedImageLink
                          url={trip.odometer_image_url}
                          label="عرض صورة العداد"
                          className="text-[11px] text-blue-600 font-semibold underline mt-1 inline-block"
                        />
                      )}
                    </div>
                    <span className="text-sm font-extrabold text-blue-600 shrink-0">
                      {formatNumber(trip.distance_km)} كم
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">لا توجد رحلات مسجلة بعد.</p>
            )
          ) : data?.expenses.length ? (
            <div className="space-y-2.5">
              {data.expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-800">
                        {exp.category}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          exp.has_receipt
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {exp.has_receipt ? 'بفاتورة' : 'بدون فاتورة'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {exp.description || 'بدون وصف'} •{' '}
                      {formatDateArabic(exp.created_at)}
                    </div>
                    {exp.receipt_image_url && (
                      <ProtectedImageLink
                        url={exp.receipt_image_url}
                        label="عرض صورة الفاتورة"
                        className="text-[11px] text-emerald-600 font-semibold underline mt-1 inline-block"
                      />
                    )}
                  </div>
                  <span className="text-sm font-extrabold text-emerald-700 shrink-0">
                    {formatCurrency(exp.amount)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">لا توجد مصروفات مسجلة بعد.</p>
          )}
        </section>
      </main>
    </div>
  );
}
