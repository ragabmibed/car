import React, { useEffect, useState } from 'react';
import {
  Truck,
  PieChart,
  Route,
  Receipt,
  Shield,
  LogOut,
  AlertTriangle,
  MapPin,
  Wallet,
  Gauge,
  Droplets,
  Plus,
  Phone,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  UserPlus,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ProtectedImageLink } from '../components/ProtectedImageLink';
import { useAuth } from '../context/AuthContext';
import {
  AdminCustodyItem,
  AdminDriverItem,
  AdminOverviewData,
  CarWithOil,
  Expense,
  Trip,
} from '../types';
import {
  formatCurrency,
  formatDateArabic,
  formatNumber,
  getTodayArabic,
} from '../utils/format';

type AdminTab = 'overview' | 'cars' | 'trips' | 'expenses' | 'services';

const EXPENSE_FILTERS = [
  'الكل',
  'وقود',
  'كارتات',
  'صيانة',
  'غيار زيت',
  'إكراميات',
];

export function AdminDashboard() {
  const { logout } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [cars, setCars] = useState<CarWithOil[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [custodies, setCustodies] = useState<AdminCustodyItem[]>([]);
  const [drivers, setDrivers] = useState<AdminDriverItem[]>([]);

  const [selectedCarFilter, setSelectedCarFilter] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] =
    useState<string>('الكل');

  // Add car modal/drawer
  const [showAddCar, setShowAddCar] = useState(false);
  const [driverMode, setDriverMode] = useState<'new' | 'existing' | 'none'>('new');
  const [newCar, setNewCar] = useState({
    code: '',
    plate_number: '',
    model: '',
    fuel_type: 'سولار',
    current_odometer: '',
    oil_change_interval_km: '10000',
    driver_id: '',
    driver_name: '',
    driver_phone: '',
    driver_username: '',
    driver_password: '',
    initial_custody: '',
  });

  // Assign driver inline state for existing unassigned cars
  const [assignCarId, setAssignCarId] = useState<number | null>(null);
  const [assignDriverName, setAssignDriverName] = useState('');
  const [assignDriverPhone, setAssignDriverPhone] = useState('');
  const [assignDriverPassword, setAssignDriverPassword] = useState('');

  // Topup custody state
  const [topupDriverId, setTopupDriverId] = useState<number | null>(null);
  const [topupAmount, setTopupAmount] = useState('');

  const [banner, setBanner] = useState<string | null>(null);

  // Standalone Add Driver modal state
  const [showAddDriver, setShowAddDriver] = useState(false);
  const [newDriver, setNewDriver] = useState({
    name: '',
    username: '',
    password: '',
  });
  const [showDriverPassword, setShowDriverPassword] = useState(false);
  const [creatingDriver, setCreatingDriver] = useState(false);
  const [driverModalError, setDriverModalError] = useState<string | null>(null);
  const [createdDriverUsername, setCreatedDriverUsername] = useState<string | null>(null);

  async function loadAllData() {
    try {
      const [ovRes, carsRes, tripsRes, expRes, custRes, drvRes] = await Promise.all([
        apiRequest<AdminOverviewData>('/api/admin/overview'),
        apiRequest<{ cars: CarWithOil[] }>('/api/admin/cars'),
        apiRequest<{ trips: Trip[] }>(
          selectedCarFilter
            ? `/api/admin/trips?carId=${selectedCarFilter}`
            : '/api/admin/trips'
        ),
        apiRequest<{ expenses: Expense[] }>(
          selectedCategoryFilter !== 'الكل'
            ? `/api/admin/expenses?category=${encodeURIComponent(
                selectedCategoryFilter
              )}`
            : '/api/admin/expenses'
        ),
        apiRequest<{ custodies: AdminCustodyItem[] }>('/api/admin/custody'),
        apiRequest<{ drivers: AdminDriverItem[] }>('/api/admin/drivers'),
      ]);

      setOverview(ovRes);
      setCars(carsRes.cars);
      setTrips(tripsRes.trips);
      setExpenses(expRes.expenses);
      setCustodies(custRes.custodies);
      setDrivers(drvRes.drivers);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'تعذر تحديث البيانات.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAllData();
  }, [selectedCarFilter, selectedCategoryFilter]);

  async function handleResetOil(carId: number) {
    await apiRequest(`/api/admin/cars/${carId}/reset-oil`, {
      method: 'PATCH',
    });
    setBanner('تم تسجيل غيار الزيت وتحديث عداد الغيار القادم.');
    await loadAllData();
  }

  async function handleCreateCar(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload: Record<string, unknown> = {
        code: newCar.code,
        plate_number: newCar.plate_number,
        model: newCar.model,
        fuel_type: newCar.fuel_type,
        current_odometer: Number(newCar.current_odometer || 0),
        oil_change_interval_km: Number(newCar.oil_change_interval_km || 10000),
      };

      if (driverMode === 'existing' && newCar.driver_id) {
        payload.driver_id = Number(newCar.driver_id);
      } else if (driverMode === 'new' && newCar.driver_name.trim()) {
        payload.driver_name = newCar.driver_name.trim();
        payload.driver_phone = newCar.driver_phone.trim();
        payload.driver_username = newCar.driver_username.trim();
        payload.driver_password = newCar.driver_password;
        payload.initial_custody = Number(newCar.initial_custody || 0);
      }

      await apiRequest('/api/admin/cars', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShowAddCar(false);
      setDriverMode('new');
      setNewCar({
        code: '',
        plate_number: '',
        model: '',
        fuel_type: 'سولار',
        current_odometer: '',
        oil_change_interval_km: '10000',
        driver_id: '',
        driver_name: '',
        driver_phone: '',
        driver_username: '',
        driver_password: '',
        initial_custody: '',
      });
      setBanner('تمت إضافة السيارة وربط السائق بنجاح.');
      await loadAllData();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'تعذر إضافة السيارة.');
    }
  }

  async function handleAssignDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!assignCarId || !assignDriverName.trim()) return;
    try {
      await apiRequest(`/api/admin/cars/${assignCarId}/driver`, {
        method: 'PATCH',
        body: JSON.stringify({
          driver_name: assignDriverName.trim(),
          driver_phone: assignDriverPhone.trim(),
          driver_password: assignDriverPassword,
        }),
      });
      setAssignCarId(null);
      setAssignDriverName('');
      setAssignDriverPhone('');
      setAssignDriverPassword('');
      setBanner('تم تخصيص السائق للسيارة بنجاح.');
      await loadAllData();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'تعذر تخصيص السائق.');
    }
  }

  async function handleTopupSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!topupDriverId) return;
    await apiRequest('/api/admin/custody/topup', {
      method: 'POST',
      body: JSON.stringify({
        driverId: topupDriverId,
        amount: Number(topupAmount),
      }),
    });
    setTopupDriverId(null);
    setTopupAmount('');
    setBanner('تم صرف العهدة الإضافية للسائق بنجاح.');
    await loadAllData();
  }

  function openAddDriverModal() {
    setNewDriver({ name: '', username: '', password: '' });
    setShowDriverPassword(false);
    setDriverModalError(null);
    setCreatedDriverUsername(null);
    setShowAddDriver(true);
  }

  function closeAddDriverModal() {
    setNewDriver({ name: '', username: '', password: '' });
    setShowDriverPassword(false);
    setDriverModalError(null);
    setCreatedDriverUsername(null);
    setShowAddDriver(false);
  }

  async function handleCreateDriver(e: React.FormEvent) {
    e.preventDefault();
    setDriverModalError(null);
    setCreatingDriver(true);
    try {
      const created = await apiRequest<{
        id: number;
        name: string;
        username: string;
        role: string;
        is_active: boolean;
      }>('/api/admin/drivers', {
        method: 'POST',
        body: JSON.stringify({
          name: newDriver.name,
          username: newDriver.username,
          password: newDriver.password,
        }),
      });
      setNewDriver({ name: '', username: '', password: '' });
      setShowDriverPassword(false);
      setCreatedDriverUsername(created.username);
      await loadAllData();
    } catch (err) {
      setDriverModalError(
        err instanceof Error ? err.message : 'تعذر إنشاء حساب السائق.'
      );
    } finally {
      setCreatingDriver(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 font-semibold">
        جاري تحميل لوحة الإدارة...
      </div>
    );
  }

  const kpis = overview?.kpis;

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      {/* Dark Navy Top Header (Matching Canvas) */}
      <header className="bg-slate-900 text-white px-4 py-3.5 shadow-lg sticky top-0 z-30">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-600/30">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold">عربيتي</h1>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-blue-300 border border-slate-700 font-semibold">
                  إدارة الأسطول
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{getTodayArabic()}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => loadAllData()}
              title="تحديث البيانات"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl transition"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        {banner && (
          <div className="flex items-center justify-between bg-blue-50 border border-blue-200 text-blue-800 px-4 py-2.5 rounded-2xl text-sm font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{banner}</span>
            </div>
            <button
              onClick={() => setBanner(null)}
              className="text-xs font-bold underline"
            >
              إخفاء
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-5">
            {/* Top 4 KPI Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span>عدد السيارات</span>
                  <Truck className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-2xl font-extrabold text-slate-900">
                  {kpis?.total_cars ?? 0}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  مركبة مسجلة
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span>إجمالي المسافات</span>
                  <Gauge className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="text-2xl font-extrabold text-slate-900">
                  {formatNumber(kpis?.total_distance_km ?? 0)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">كيلومتر</div>
              </div>

              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span>إجمالي المصروفات</span>
                  <Receipt className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-extrabold text-emerald-600">
                  {formatNumber(kpis?.total_expenses ?? 0)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">جنيه مصري</div>
              </div>

              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span>متبقي العهد</span>
                  <Wallet className="w-4 h-4 text-purple-600" />
                </div>
                <div className="text-2xl font-extrabold text-purple-700">
                  {formatNumber(kpis?.total_remaining_custody ?? 0)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  طرف السائقين
                </div>
              </div>
            </div>

            {/* Oil Alerts Banner */}
            {overview && overview.oil_alerts.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                    <span>
                      تنبيه غيار زيت ({overview.oil_alerts.length} سيارة)
                    </span>
                  </div>
                  <button
                    onClick={() => setTab('services')}
                    className="text-xs font-bold text-amber-800 underline"
                  >
                    إدارة الزيوت
                  </button>
                </div>
                <div className="space-y-1.5">
                  {overview.oil_alerts.map((car) => (
                    <div
                      key={car.id}
                      className="text-xs bg-white/80 rounded-xl px-3 py-2 flex items-center justify-between border border-amber-100"
                    >
                      <span className="font-bold text-slate-800">
                        {car.plate_number} ({car.model})
                      </span>
                      <span className="font-bold text-amber-700">
                        {car.oil_alert_message}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Trips Card (Matching Canvas Image 1) */}
            <section className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                  <MapPin className="w-4 h-4 text-slate-500" />
                  <span>آخر الرحلات المسجلة</span>
                </h2>
                <button
                  onClick={() => setTab('trips')}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  عرض الكل
                </button>
              </div>

              <div className="space-y-2.5">
                {overview?.recent_trips.map((trip) => (
                  <div
                    key={trip.id}
                    className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-100"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-bold text-sm text-slate-900">
                          {trip.route_to}
                        </div>
                        <div className="text-xs text-slate-500">
                          {trip.plate_number} • من {trip.route_from} (
                          {trip.driver_name})
                        </div>
                      </div>
                    </div>

                    <div className="text-left shrink-0">
                      <div className="text-sm font-extrabold text-blue-600">
                        {formatNumber(trip.distance_km)} كم
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {formatDateArabic(trip.created_at)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: FLEET / CARS (Matching Canvas Image 2) */}
        {tab === 'cars' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  أسطول السيارات
                </h2>
                <p className="text-xs text-slate-500">
                  متابعة العدادات والسائقين وحالة غيار الزيت
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openAddDriverModal}
                  className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl transition"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>إضافة سائق</span>
                </button>
                <button
                  onClick={() => setShowAddCar((v) => !v)}
                  className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة سيارة</span>
                </button>
              </div>
            </div>

            {showAddCar && (
              <form
                onSubmit={handleCreateCar}
                className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="الكود (مثال: CAR-04)"
                    value={newCar.code}
                    onChange={(e) => setNewCar({ ...newCar, code: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                  <input
                    type="text"
                    placeholder="رقم اللوحة"
                    value={newCar.plate_number}
                    onChange={(e) =>
                      setNewCar({ ...newCar, plate_number: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                  <input
                    type="text"
                    placeholder="الموديل (مثال: نيسان نقل 2023)"
                    value={newCar.model}
                    onChange={(e) =>
                      setNewCar({ ...newCar, model: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm col-span-2"
                    required
                  />
                  <input
                    type="number"
                    placeholder="العداد الحالي"
                    value={newCar.current_odometer}
                    onChange={(e) =>
                      setNewCar({ ...newCar, current_odometer: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                  <select
                    value={newCar.fuel_type}
                    onChange={(e) =>
                      setNewCar({ ...newCar, fuel_type: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  >
                    <option value="سولار">سولار</option>
                    <option value="بنزين 92">بنزين 92</option>
                    <option value="بنزين 95">بنزين 95</option>
                  </select>
                </div>

                {/* Driver Assignment Section */}
                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      السائق المسؤول
                    </span>
                    <div className="flex gap-1.5 text-[11px]">
                      {[
                        { id: 'new', label: 'سائق جديد' },
                        { id: 'existing', label: 'سائق حالي' },
                        { id: 'none', label: 'بدون سائق' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setDriverMode(m.id as 'new' | 'existing' | 'none')
                          }
                          className={`px-2.5 py-1 rounded-lg font-bold border transition ${
                            driverMode === m.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {driverMode === 'new' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="اسم السائق المسؤول"
                        value={newCar.driver_name}
                        onChange={(e) =>
                          setNewCar({ ...newCar, driver_name: e.target.value })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                      <input
                        type="text"
                        placeholder="رقم هاتف السائق"
                        value={newCar.driver_phone}
                        onChange={(e) =>
                          setNewCar({ ...newCar, driver_phone: e.target.value })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="اسم مستخدم للدخول (اختياري)"
                        value={newCar.driver_username}
                        onChange={(e) =>
                          setNewCar({
                            ...newCar,
                            driver_username: e.target.value,
                          })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                      <input
                        type="password"
                        minLength={8}
                        placeholder="كلمة مرور السائق (8 أحرف على الأقل)"
                        value={newCar.driver_password}
                        onChange={(e) =>
                          setNewCar({
                            ...newCar,
                            driver_password: e.target.value,
                          })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="العهدة المبدئية ج.م (اختياري)"
                        value={newCar.initial_custody}
                        onChange={(e) =>
                          setNewCar({
                            ...newCar,
                            initial_custody: e.target.value,
                          })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm col-span-2"
                      />
                    </div>
                  )}

                  {driverMode === 'existing' && (
                    <select
                      value={newCar.driver_id}
                      onChange={(e) =>
                        setNewCar({ ...newCar, driver_id: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      required
                    >
                      <option value="">اختر السائق من القائمة</option>
                      {custodies.map((c) => (
                        <option key={c.driver_id} value={c.driver_id}>
                          {c.driver_name} ({c.driver_phone || 'بدون هاتف'})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-xl text-sm transition"
                >
                  حفظ السيارة
                </button>
              </form>
            )}

            <div className="space-y-3">
              {cars.map((car) => (
                <div
                  key={car.id}
                  className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
                        <Truck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900">
                            {car.plate_number}
                          </span>
                          <span className="text-[11px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md font-bold">
                            {car.code}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">{car.model}</p>
                      </div>
                    </div>

                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                      {car.fuel_type}
                    </span>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-400">قراءة العداد الحالية</div>
                      <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                        {formatNumber(car.current_odometer)} كم
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">السائق المسؤول</div>
                      <div className="font-bold text-slate-800 text-sm mt-0.5">
                        {car.driver_name || 'غير مخصص'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold ${
                          car.oil_status === 'overdue'
                            ? 'bg-red-100 text-red-700'
                            : car.oil_status === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {car.oil_alert_message
                          ? `⚠️ ${car.oil_alert_message}`
                          : `غيار الزيت بعد ${formatNumber(
                              car.remaining_to_oil_km
                            )} كم`}
                      </span>
                    </div>

                    {car.driver_phone ? (
                      <span className="flex items-center gap-1 text-xs text-slate-500">
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{car.driver_phone}</span>
                      </span>
                    ) : !car.driver_name ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAssignCarId(car.id);
                          setAssignDriverName('');
                          setAssignDriverPhone('');
                          setAssignDriverPassword('');
                        }}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        + تخصيص سائق
                      </button>
                    ) : null}
                  </div>

                  {assignCarId === car.id && (
                    <form
                      onSubmit={handleAssignDriver}
                      className="pt-2 border-t border-slate-100 flex flex-wrap gap-2"
                    >
                      <input
                        type="text"
                        placeholder="اسم السائق"
                        value={assignDriverName}
                        onChange={(e) => setAssignDriverName(e.target.value)}
                        className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        required
                      />
                      <input
                        type="text"
                        placeholder="رقم الهاتف"
                        value={assignDriverPhone}
                        onChange={(e) => setAssignDriverPhone(e.target.value)}
                        className="w-32 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                      <input
                        type="password"
                        minLength={8}
                        placeholder="كلمة المرور (8+ أحرف)"
                        value={assignDriverPassword}
                        onChange={(e) => setAssignDriverPassword(e.target.value)}
                        className="w-36 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        required
                      />
                      <button
                        type="submit"
                        className="bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                      >
                        حفظ
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssignCarId(null)}
                        className="text-xs text-slate-500 px-2"
                      >
                        إلغاء
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>

            {/* Drivers List */}
            <section className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  قائمة السائقين ({drivers.length})
                </h3>
              </div>

              {drivers.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد سائقون مسجلون بعد.</p>
              ) : (
                <div className="space-y-2">
                  {drivers.map((drv) => (
                    <div
                      key={drv.id}
                      className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{drv.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          @{drv.username} • {drv.car_plate || 'بدون سيارة'}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                          drv.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {drv.is_active ? 'نشط' : 'معطّل'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: TRIPS (Matching Canvas Image 3) */}
        {tab === 'trips' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  خطوط السير والعدادات
                </h2>
                <p className="text-xs text-slate-500">
                  متابعة المسافات المقطوعة وسجل العدادات
                </p>
              </div>
            </div>

            <select
              value={selectedCarFilter}
              onChange={(e) => setSelectedCarFilter(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-2.5 text-sm font-semibold text-slate-700 outline-none"
            >
              <option value="">جميع سيارات الأسطول</option>
              {cars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.plate_number} — {c.model}
                </option>
              ))}
            </select>

            <div className="space-y-3">
              {trips.map((trip) => (
                <div
                  key={trip.id}
                  className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      <strong className="text-slate-900">
                        {trip.plate_number}
                      </strong>{' '}
                      • {trip.model} ({trip.driver_name})
                    </span>
                    <span>{formatDateArabic(trip.created_at)}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                      <span className="text-emerald-600">{trip.route_from}</span>
                      <ArrowLeft className="w-4 h-4 text-slate-400" />
                      <span className="text-rose-600">{trip.route_to}</span>
                    </div>
                    <span className="bg-blue-50 text-blue-700 text-xs font-extrabold px-3 py-1 rounded-full">
                      {formatNumber(trip.distance_km)} كم
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                    <span>
                      العداد: {formatNumber(trip.previous_odometer)} ←{' '}
                      {formatNumber(trip.new_odometer)}
                    </span>
                    {trip.odometer_image_url && (
                      <ProtectedImageLink
                        url={trip.odometer_image_url}
                        label="صورة العداد"
                        className="text-blue-600 font-bold underline"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Drivers List */}
            <section className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  قائمة السائقين ({drivers.length})
                </h3>
              </div>

              {drivers.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد سائقون مسجلون بعد.</p>
              ) : (
                <div className="space-y-2">
                  {drivers.map((drv) => (
                    <div
                      key={drv.id}
                      className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{drv.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          @{drv.username} • {drv.car_plate || 'بدون سيارة'}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                          drv.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {drv.is_active ? 'نشط' : 'معطّل'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: EXPENSES (Matching Canvas Image 4) */}
        {tab === 'expenses' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                المصروفات والفواتير
              </h2>
              <p className="text-xs text-slate-500">
                وقود، كارتات، صيانة، غيار زيت، وإكراميات
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {EXPENSE_FILTERS.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategoryFilter(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition border ${
                    selectedCategoryFilter === cat
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {exp.category}
                        </span>
                        <span className="text-xs text-slate-400">
                          • {exp.plate_number} ({exp.driver_name})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {exp.description || 'بدون ملاحظات'}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                        <span>{formatDateArabic(exp.created_at)}</span>
                        <span>•</span>
                        <span>
                          فاتورة: {exp.invoice_number || (exp.has_receipt ? 'مرفقة' : '-')}
                        </span>
                        {exp.receipt_image_url && (
                          <ProtectedImageLink
                            url={exp.receipt_image_url}
                            label="عرض الصورة"
                            className="text-emerald-600 font-bold underline"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-left shrink-0">
                    <div className="text-sm font-extrabold text-emerald-700">
                      {formatCurrency(exp.amount)}
                    </div>
                    <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                      {exp.payment_source}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Drivers List */}
            <section className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  قائمة السائقين ({drivers.length})
                </h3>
              </div>

              {drivers.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد سائقون مسجلون بعد.</p>
              ) : (
                <div className="space-y-2">
                  {drivers.map((drv) => (
                    <div
                      key={drv.id}
                      className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{drv.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          @{drv.username} • {drv.car_plate || 'بدون سيارة'}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                          drv.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {drv.is_active ? 'نشط' : 'معطّل'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 5: SERVICES — OIL & CUSTODY (Matching Canvas Image 5) */}
        {tab === 'services' && (
          <div className="space-y-5">
            {/* Oil Change Tracking */}
            <section className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
                    <Droplets className="w-5 h-5 text-amber-500" />
                    <span>متابعة غيارات الزيوت والإنذار المبكر</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    تنبيه تلقائي عند اقتراب السيارة من موعد غيار الزيت
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {cars.map((car) => (
                  <div
                    key={car.id}
                    className="p-3.5 rounded-2xl border border-slate-100 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-sm text-slate-900">
                          {car.plate_number} ({car.model})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          دورة الغيار: كل{' '}
                          {formatNumber(car.oil_change_interval_km)} كم • آخر
                          غيار عند {formatNumber(car.last_oil_change_odometer)} كم
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                            car.oil_status === 'overdue'
                              ? 'bg-red-100 text-red-700'
                              : car.oil_status === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {car.oil_status === 'overdue'
                            ? 'متأخر'
                            : car.oil_status === 'warning'
                            ? 'قريب من الغيار'
                            : 'حالة ممتازة'}
                        </span>
                        <button
                          onClick={() => handleResetOil(car.id)}
                          className="text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white px-2.5 py-1 rounded-lg transition"
                        >
                          تسجيل غيار
                        </button>
                      </div>
                    </div>

                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          car.oil_status === 'overdue'
                            ? 'bg-red-500'
                            : car.oil_status === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${car.oil_progress_percent}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>
                        المستهلك: {formatNumber(car.consumed_since_oil_km)} كم
                      </span>
                      <span>
                        المتبقي: {formatNumber(car.remaining_to_oil_km)} كم
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Custody Settlement */}
            <section className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 space-y-4">
              <div>
                <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-purple-600" />
                  <span>إدارة وتصفية العهد النقدية</span>
                </h2>
                <p className="text-xs text-slate-500">
                  تفصيل العهدة الأصلية، المنصرف الإجمالي، المنصرف بفواتير،
                  والمتبقي لكل سائق
                </p>
              </div>

              <div className="space-y-3">
                {custodies.map((c) => {
                  const spentRatio =
                    c.initial_custody > 0
                      ? Math.min(
                          100,
                          Math.round((c.total_spent / c.initial_custody) * 100)
                        )
                      : 0;
                  return (
                    <div
                      key={c.driver_id}
                      className="p-4 rounded-2xl border border-slate-100 bg-slate-50/70 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[11px] font-bold text-purple-600">
                            {c.custody_code || `DRV-${c.driver_id}`}
                          </div>
                          <div className="font-bold text-sm text-slate-900">
                            {c.driver_name} — {c.plate_number || 'بدون سيارة'}
                          </div>
                        </div>
                        <div className="text-left">
                          <div className="text-[11px] text-slate-400">
                            العهدة الأصلية
                          </div>
                          <div className="font-extrabold text-sm text-slate-900">
                            {formatCurrency(c.initial_custody)}
                          </div>
                        </div>
                      </div>

                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-purple-600 rounded-full"
                          style={{ width: `${spentRatio}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                        <div className="bg-white rounded-xl p-2 border border-slate-100">
                          <div className="text-slate-400 text-[10px]">
                            إجمالي المنصرف
                          </div>
                          <div className="font-bold text-slate-800">
                            {formatCurrency(c.total_spent)}
                          </div>
                        </div>
                        <div className="bg-white rounded-xl p-2 border border-slate-100">
                          <div className="text-slate-400 text-[10px]">
                            منصرف بفواتير
                          </div>
                          <div className="font-bold text-blue-700">
                            {formatCurrency(c.spent_with_receipt)}
                          </div>
                        </div>
                        <div className="bg-white rounded-xl p-2 border border-slate-100">
                          <div className="text-slate-400 text-[10px]">
                            المتبقي
                          </div>
                          <div className="font-extrabold text-emerald-700">
                            {formatCurrency(c.remaining_custody)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-500">
                          بدون فواتير:{' '}
                          <strong>{formatCurrency(c.spent_without_receipt)}</strong>
                        </span>
                        <button
                          onClick={() => setTopupDriverId(c.driver_id)}
                          className="text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white px-3 py-1 rounded-lg transition"
                        >
                          + صرف عهدة
                        </button>
                      </div>

                      {topupDriverId === c.driver_id && (
                        <form
                          onSubmit={handleTopupSubmit}
                          className="flex items-center gap-2 pt-2 border-t border-slate-200"
                        >
                          <input
                            type="number"
                            min="1"
                            step="1"
                            placeholder="المبلغ (ج.م)"
                            value={topupAmount}
                            onChange={(e) => setTopupAmount(e.target.value)}
                            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                            required
                          />
                          <button
                            type="submit"
                            className="bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                          >
                            تأكيد
                          </button>
                          <button
                            type="button"
                            onClick={() => setTopupDriverId(null)}
                            className="text-xs text-slate-500 px-2"
                          >
                            إلغاء
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Add Driver Modal */}
      {showAddDriver && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
          onClick={closeAddDriverModal}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-600" />
                <span>إضافة سائق جديد</span>
              </h3>
              <button
                type="button"
                onClick={closeAddDriverModal}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdDriverUsername ? (
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>تم إنشاء حساب السائق بنجاح</span>
                  </div>
                  <div className="text-xs text-slate-700">
                    اسم المستخدم:{' '}
                    <strong className="font-mono text-slate-900">
                      {createdDriverUsername}
                    </strong>
                  </div>
                  <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    سجّل بيانات الدخول، كلمة المرور لن تظهر مرة أخرى
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeAddDriverModal}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-sm transition"
                >
                  إغلاق
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateDriver} className="space-y-3">
                {driverModalError && (
                  <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{driverModalError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    الاسم
                  </label>
                  <input
                    type="text"
                    minLength={2}
                    maxLength={60}
                    placeholder="مثال: علي حسن"
                    value={newDriver.name}
                    onChange={(e) =>
                      setNewDriver({ ...newDriver, name: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    اسم المستخدم
                  </label>
                  <input
                    type="text"
                    minLength={3}
                    maxLength={30}
                    placeholder="مثال: ahmed hamdy أو احمد حمدى"
                    value={newDriver.username}
                    onChange={(e) =>
                      setNewDriver({ ...newDriver, username: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    كلمة المرور (8 أحرف على الأقل)
                  </label>
                  <div className="relative">
                    <input
                      type={showDriverPassword ? 'text' : 'password'}
                      minLength={8}
                      placeholder="••••••••"
                      value={newDriver.password}
                      onChange={(e) =>
                        setNewDriver({ ...newDriver, password: e.target.value })
                      }
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowDriverPassword((v) => !v)}
                      className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600"
                      aria-label={
                        showDriverPassword
                          ? 'إخفاء كلمة المرور'
                          : 'إظهار كلمة المرور'
                      }
                    >
                      {showDriverPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={creatingDriver}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-sm transition"
                  >
                    {creatingDriver ? 'جاري الحفظ...' : 'حفظ السائق'}
                  </button>
                  <button
                    type="button"
                    onClick={closeAddDriverModal}
                    disabled={creatingDriver}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Bottom Navigation Bar (Matching Canvas 5-tab bar) */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 shadow-lg z-30">
        <div className="max-w-lg mx-auto grid grid-cols-5">
          {[
            { id: 'overview', label: 'الرئيسية', icon: PieChart },
            { id: 'cars', label: 'السيارات', icon: Truck },
            { id: 'trips', label: 'الرحلات', icon: Route },
            { id: 'expenses', label: 'المصروفات', icon: Receipt },
            { id: 'services', label: 'الخدمات', icon: Shield },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as AdminTab)}
                className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-bold transition ${
                  active
                    ? 'text-blue-600 border-t-2 border-blue-600 bg-blue-50/40'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
