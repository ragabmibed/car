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
  Fuel,
  ChevronDown,
  ChevronUp,
  Bell,
  Copy,
  Check,
  KeyRound,
  Power,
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
  const [creatingCar, setCreatingCar] = useState(false);
  const [driverMode, setDriverMode] = useState<'existing' | 'none'>('existing');
  const [newCar, setNewCar] = useState({
    code: '',
    plate_number: '',
    model: '',
    fuel_type: 'سولار',
    current_odometer: '',
    oil_change_interval_km: '10000',
    driver_id: '',
  });

  // Assign driver inline state for existing unassigned cars
  const [assignCarId, setAssignCarId] = useState<number | null>(null);
  const [assignDriverId, setAssignDriverId] = useState('');
  const [assigningDriver, setAssigningDriver] = useState(false);

  // Topup custody state
  const [topupDriverId, setTopupDriverId] = useState<number | null>(null);
  const [topupAmount, setTopupAmount] = useState('');

  const [banner, setBanner] = useState<string | null>(null);
  const [bannerUsername, setBannerUsername] = useState<string | null>(null);
  const [copiedUsername, setCopiedUsername] = useState<string | null>(null);

  // Driver management actions state
  const [togglingDriverId, setTogglingDriverId] = useState<number | null>(null);
  const [passwordModalDriver, setPasswordModalDriver] = useState<AdminDriverItem | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [resetPasswordError, setResetPasswordError] = useState<string | null>(null);
  const [resetPasswordSuccess, setResetPasswordSuccess] = useState(false);

  // Standalone Add Driver modal state
  const [showAddDriver, setShowAddDriver] = useState(false);
  const [newDriver, setNewDriver] = useState({
    name: '',
    username: '',
    password: '',
    phone: '',
    initial_custody: '',
  });
  const [showDriverPassword, setShowDriverPassword] = useState(false);
  const [creatingDriver, setCreatingDriver] = useState(false);
  const [driverModalError, setDriverModalError] = useState<string | null>(null);
  const [createdDriverUsername, setCreatedDriverUsername] = useState<string | null>(null);

  // Quick Add modal state
  type QuickActionType = 'trip' | 'expense' | 'oil' | 'custody';
  const [quickModal, setQuickModal] = useState<QuickActionType | null>(null);
  const [quickSubmitting, setQuickSubmitting] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedFuelCarId, setExpandedFuelCarId] = useState<number | null>(null);

  const [quickTrip, setQuickTrip] = useState({
    carId: '',
    driverId: '',
    tripDate: new Date().toISOString().slice(0, 10),
    purpose: '',
    routeFrom: '',
    routeTo: '',
    previousOdometer: '',
    newOdometer: '',
    fuelLiters: '0',
  });
  const [quickExpense, setQuickExpense] = useState({
    carId: '',
    driverId: '',
    category: 'وقود',
    amount: '',
    paymentSource: 'عهدة السائق',
    invoiceNumber: '',
    description: '',
  });
  const [quickOilCarId, setQuickOilCarId] = useState('');
  const [quickCustody, setQuickCustody] = useState({
    driverId: '',
    amount: '',
  });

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
    if (creatingCar) return;
    setCreatingCar(true);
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
      }

      const res = await apiRequest<{ car: CarWithOil; driver_username?: string | null }>(
        '/api/admin/cars',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setShowAddCar(false);
      setDriverMode('existing');
      setNewCar({
        code: '',
        plate_number: '',
        model: '',
        fuel_type: 'سولار',
        current_odometer: '',
        oil_change_interval_km: '10000',
        driver_id: '',
      });
      setBanner(
        res.driver_username
          ? `تمت إضافة السيارة وربط السائق (@${res.driver_username}) بنجاح.`
          : 'تمت إضافة السيارة بنجاح.'
      );
      setBannerUsername(res.driver_username ?? null);
      await loadAllData();
    } catch (err) {
      setBannerUsername(null);
      setBanner(err instanceof Error ? err.message : 'تعذر إضافة السيارة.');
    } finally {
      setCreatingCar(false);
    }
  }

  async function handleAssignDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!assignCarId || !assignDriverId || assigningDriver) return;
    setAssigningDriver(true);
    try {
      const res = await apiRequest<{ car: CarWithOil; driver_username?: string | null }>(
        `/api/admin/cars/${assignCarId}/driver`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            driver_id: Number(assignDriverId),
          }),
        }
      );
      setAssignCarId(null);
      setAssignDriverId('');
      setBanner(
        res.driver_username
          ? `تم تخصيص السائق (@${res.driver_username}) للسيارة بنجاح.`
          : 'تم تخصيص السائق للسيارة بنجاح.'
      );
      setBannerUsername(res.driver_username ?? null);
      await loadAllData();
    } catch (err) {
      setBannerUsername(null);
      setBanner(err instanceof Error ? err.message : 'تعذر تخصيص السائق.');
    } finally {
      setAssigningDriver(false);
    }
  }

  async function copyUsername(username: string) {
    try {
      await navigator.clipboard.writeText(username);
      setCopiedUsername(username);
      setTimeout(() => {
        setCopiedUsername((prev) => (prev === username ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable in some contexts
    }
  }

  async function handleToggleDriverActive(drv: AdminDriverItem) {
    if (togglingDriverId === drv.id) return;
    setTogglingDriverId(drv.id);
    setBannerUsername(null);
    try {
      const res = await apiRequest<{ driver: { id: number; is_active: boolean } }>(
        `/api/admin/drivers/${drv.id}/active`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isActive: !drv.is_active }),
        }
      );
      setDrivers((prev) =>
        prev.map((item) =>
          item.id === drv.id ? { ...item, is_active: res.driver.is_active } : item
        )
      );
      setBanner(
        res.driver.is_active
          ? `تم تفعيل حساب السائق ${drv.name}.`
          : `تم تعطيل حساب السائق ${drv.name}.`
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'تعذر تحديث حالة السائق.');
    } finally {
      setTogglingDriverId(null);
    }
  }

  function openResetPasswordModal(drv: AdminDriverItem) {
    setPasswordModalDriver(drv);
    setResetPasswordValue('');
    setShowResetPassword(false);
    setResetPasswordError(null);
    setResetPasswordSuccess(false);
  }

  function closeResetPasswordModal() {
    if (resettingPassword) return;
    setPasswordModalDriver(null);
    setResetPasswordValue('');
    setShowResetPassword(false);
    setResetPasswordError(null);
    setResetPasswordSuccess(false);
  }

  async function handleResetDriverPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!passwordModalDriver || resettingPassword) return;
    setResetPasswordError(null);
    setResettingPassword(true);
    try {
      await apiRequest(`/api/admin/drivers/${passwordModalDriver.id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: resetPasswordValue }),
      });
      setResetPasswordValue('');
      setResetPasswordSuccess(true);
    } catch (err) {
      setResetPasswordError(
        err instanceof Error ? err.message : 'تعذر تحديث كلمة مرور السائق.'
      );
    } finally {
      setResettingPassword(false);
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
    setNewDriver({ name: '', username: '', password: '', phone: '', initial_custody: '' });
    setShowDriverPassword(false);
    setDriverModalError(null);
    setCreatedDriverUsername(null);
    setShowAddDriver(true);
  }

  function closeAddDriverModal() {
    setNewDriver({ name: '', username: '', password: '', phone: '', initial_custody: '' });
    setShowDriverPassword(false);
    setDriverModalError(null);
    setCreatedDriverUsername(null);
    setShowAddDriver(false);
  }

  async function handleCreateDriver(e: React.FormEvent) {
    e.preventDefault();
    if (creatingDriver) return;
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
          phone: newDriver.phone.trim() || undefined,
          initial_custody: newDriver.initial_custody ? Number(newDriver.initial_custody) : 0,
        }),
      });
      setNewDriver({ name: '', username: '', password: '', phone: '', initial_custody: '' });
      setShowDriverPassword(false);
      setCreatedDriverUsername(created.username);
      if (showAddCar) {
        setDriverMode('existing');
        setNewCar((prev) => ({ ...prev, driver_id: String(created.id) }));
      }
      if (assignCarId !== null) {
        setAssignDriverId(String(created.id));
      }
      await loadAllData();
    } catch (err) {
      setDriverModalError(
        err instanceof Error ? err.message : 'تعذر إنشاء حساب السائق.'
      );
    } finally {
      setCreatingDriver(false);
    }
  }

  async function handleQuickRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await loadAllData();
    } finally {
      setRefreshing(false);
    }
  }

  function openQuickModal(type: QuickActionType) {
    setQuickError(null);
    const defaultCar = cars[0];
    if (type === 'trip') {
      const todayIso = new Date().toISOString().slice(0, 10);
      setQuickTrip({
        carId: defaultCar ? String(defaultCar.id) : '',
        driverId: defaultCar?.driver_id ? String(defaultCar.driver_id) : '',
        tripDate: todayIso,
        purpose: '',
        routeFrom: '',
        routeTo: '',
        previousOdometer: defaultCar ? String(defaultCar.current_odometer) : '',
        newOdometer: defaultCar ? String(defaultCar.current_odometer) : '',
        fuelLiters: '0',
      });
    } else if (type === 'expense') {
      setQuickExpense({
        carId: defaultCar ? String(defaultCar.id) : '',
        driverId: defaultCar?.driver_id ? String(defaultCar.driver_id) : '',
        category: 'وقود',
        amount: '',
        paymentSource: 'عهدة السائق',
        invoiceNumber: '',
        description: '',
      });
    } else if (type === 'oil') {
      const alertCar = overview?.oil_alerts?.[0] ?? defaultCar;
      setQuickOilCarId(alertCar ? String(alertCar.id) : '');
    } else if (type === 'custody') {
      const firstDriver = drivers[0];
      setQuickCustody({
        driverId: firstDriver ? String(firstDriver.id) : '',
        amount: '',
      });
    }
    setQuickModal(type);
  }

  function closeQuickModal() {
    if (quickSubmitting) return;
    setQuickModal(null);
    setQuickError(null);
  }

  async function handleQuickTripSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickSubmitting) return;
    setQuickError(null);

    const startOdo = Number(quickTrip.previousOdometer);
    const endOdo = Number(quickTrip.newOdometer);
    const liters = quickTrip.fuelLiters !== '' ? Number(quickTrip.fuelLiters) : 0;

    if (!Number.isInteger(startOdo) || startOdo < 0) {
      setQuickError('يرجى إدخال قراءة عداد البداية بشكل صحيح (صفر أو أكثر).');
      return;
    }
    if (!Number.isInteger(endOdo) || endOdo < 0) {
      setQuickError('يرجى إدخال قراءة عداد النهاية بشكل صحيح (صفر أو أكثر).');
      return;
    }
    if (endOdo < startOdo) {
      setQuickError('لا يمكن أن تكون قراءة عداد النهاية أقل من عداد البداية.');
      return;
    }
    if (!Number.isFinite(liters) || liters < 0) {
      setQuickError('لترات الوقود لا يمكن أن تكون قيمة سالبة.');
      return;
    }

    setQuickSubmitting(true);
    try {
      await apiRequest('/api/admin/trips', {
        method: 'POST',
        body: JSON.stringify({
          carId: Number(quickTrip.carId),
          driverId: quickTrip.driverId ? Number(quickTrip.driverId) : undefined,
          tripDate: quickTrip.tripDate || undefined,
          purpose: quickTrip.purpose || undefined,
          routeFrom: quickTrip.routeFrom,
          routeTo: quickTrip.routeTo,
          previousOdometer: startOdo,
          newOdometer: endOdo,
          fuelLiters: liters,
        }),
      });
      setQuickTrip({
        carId: '',
        driverId: '',
        tripDate: new Date().toISOString().slice(0, 10),
        purpose: '',
        routeFrom: '',
        routeTo: '',
        previousOdometer: '',
        newOdometer: '',
        fuelLiters: '0',
      });
      setQuickModal(null);
      setBanner('تم تسجيل الرحلة وتحديث العداد بنجاح.');
      await loadAllData();
    } catch (err) {
      setQuickError(
        err instanceof Error ? err.message : 'تعذر تسجيل الرحلة وتحديث العداد.'
      );
    } finally {
      setQuickSubmitting(false);
    }
  }

  async function handleQuickExpenseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickSubmitting) return;
    setQuickError(null);
    setQuickSubmitting(true);
    try {
      await apiRequest('/api/admin/expenses', {
        method: 'POST',
        body: JSON.stringify({
          carId: Number(quickExpense.carId),
          driverId: quickExpense.driverId ? Number(quickExpense.driverId) : undefined,
          category: quickExpense.category,
          amount: Number(quickExpense.amount),
          paymentSource: quickExpense.paymentSource,
          invoiceNumber: quickExpense.invoiceNumber || undefined,
          description: quickExpense.description || undefined,
        }),
      });
      setQuickModal(null);
      setBanner('تم تسجيل المصروف بنجاح.');
      await loadAllData();
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'تعذر تسجيل المصروف.');
    } finally {
      setQuickSubmitting(false);
    }
  }

  async function handleQuickOilSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickSubmitting) return;
    if (!quickOilCarId) {
      setQuickError('يرجى اختيار السيارة.');
      return;
    }
    setQuickError(null);
    setQuickSubmitting(true);
    try {
      await apiRequest(`/api/admin/cars/${quickOilCarId}/reset-oil`, {
        method: 'PATCH',
      });
      setQuickModal(null);
      setBanner('تم تسجيل تغيير الزيت وتصفير عداد الزيت بنجاح.');
      await loadAllData();
    } catch (err) {
      setQuickError(
        err instanceof Error ? err.message : 'تعذر تسجيل تغيير الزيت.'
      );
    } finally {
      setQuickSubmitting(false);
    }
  }

  async function handleQuickCustodySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quickSubmitting) return;
    setQuickError(null);
    setQuickSubmitting(true);
    try {
      await apiRequest('/api/admin/custody/topup', {
        method: 'POST',
        body: JSON.stringify({
          driverId: Number(quickCustody.driverId),
          amount: Number(quickCustody.amount),
        }),
      });
      setQuickModal(null);
      setBanner('تم صرف العهدة للسائق بنجاح.');
      await loadAllData();
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'تعذر صرف العهدة.');
    } finally {
      setQuickSubmitting(false);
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
      {/* Dark Navy Top Header */}
      <header className="bg-slate-900 text-white px-4 py-3.5 shadow-lg sticky top-0 z-30">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0 shadow-md shadow-blue-600/30">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold truncate">عربيتي</h1>
                <span className="hidden sm:inline-flex text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-blue-300 border border-slate-700 font-semibold">
                  إدارة الأسطول
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">{getTodayArabic()}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openQuickModal('trip')}
              className="flex items-center gap-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-xl transition shadow-md shadow-blue-600/20"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>إضافة سريعة</span>
            </button>
            <button
              type="button"
              onClick={handleQuickRefresh}
              disabled={refreshing}
              title="تحديث البيانات"
              aria-label="تحديث البيانات"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 transition"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 px-2.5 sm:px-3 py-2 rounded-xl transition"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        {banner && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 border border-blue-200 text-blue-800 px-4 py-2.5 rounded-2xl text-sm font-medium">
            <div className="flex items-center gap-2 flex-wrap">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{banner}</span>
              {bannerUsername && (
                <button
                  type="button"
                  onClick={() => copyUsername(bannerUsername)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-blue-200 text-xs font-bold text-blue-700 hover:bg-blue-100 transition"
                >
                  {copiedUsername === bannerUsername ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ اسم المستخدم</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <button
              onClick={() => {
                setBanner(null);
                setBannerUsername(null);
              }}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 h-full flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-semibold text-slate-500">
                    عدد السيارات
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-slate-900">
                    {kpis?.total_cars ?? 0}{' '}
                    <span className="text-xs font-bold text-slate-400">
                      سيارة
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <span className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      نشط: {kpis?.active_cars_count ?? 0} أسطول نشط
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 h-full flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-semibold text-slate-500">
                    إجمالي المسافات
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Route className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-slate-900">
                    {formatNumber(kpis?.total_distance_km ?? 0)}{' '}
                    <span className="text-xs font-bold text-slate-400">كم</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5 font-medium">
                    {formatNumber(kpis?.total_trips_count ?? 0)} رحلة مسجلة
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 h-full flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-semibold text-slate-500">
                    إجمالي المصروفات
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-slate-900">
                    {formatNumber(kpis?.total_expenses ?? 0)}{' '}
                    <span className="text-xs font-bold text-slate-400">
                      ج.م
                    </span>
                  </div>
                  <div className="text-[11px] text-rose-600 mt-1.5 font-medium">
                    شامل الوقود والصيانة
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 h-full flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-semibold text-slate-500">
                    متبقي العهد
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-slate-900">
                    {formatNumber(kpis?.total_remaining_custody ?? 0)}{' '}
                    <span className="text-xs font-bold text-slate-400">
                      ج.م
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-700 mt-1.5 font-medium">
                    طرف السائقين
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Add Section */}
            <section
              id="quick-add-section"
              className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100"
            >
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="font-bold text-slate-800 text-sm">إجراء سريع</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <button
                  type="button"
                  onClick={() => openQuickModal('trip')}
                  className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-100 hover:border-blue-200 transition text-center group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center group-hover:scale-105 transition">
                    <Gauge className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    تسجيل قراءة العداد / السير
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openQuickModal('expense')}
                  className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-slate-50 hover:bg-emerald-50 border border-slate-100 hover:border-emerald-200 transition text-center group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition">
                    <Fuel className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    إضافة مصروف / وقود
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openQuickModal('oil')}
                  className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-100 hover:border-amber-200 transition text-center group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center group-hover:scale-105 transition">
                    <Droplets className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    تسجيل تغيير زيت
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openQuickModal('custody')}
                  className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-slate-50 hover:bg-purple-50 border border-slate-100 hover:border-purple-200 transition text-center group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center group-hover:scale-105 transition">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    صرف عهدة
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openAddDriverModal}
                  className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-slate-50 hover:bg-indigo-50 border border-slate-100 hover:border-indigo-200 transition text-center group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    إضافة سائق
                  </span>
                </button>
              </div>
            </section>

            {/* Oil Alerts Banner */}
            {overview && overview.oil_alerts.length > 0 && (
              <div className="space-y-2.5">
                {overview.oil_alerts.map((car) => (
                  <div
                    key={car.id}
                    className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Bell className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-amber-900">
                          {car.oil_status === 'overdue'
                            ? 'تنبيه: تجاوز موعد غيار الزيت'
                            : 'تنبيه مبكر: موعد غيار زيت قريب'}
                        </div>
                        <div className="text-xs text-amber-800 mt-0.5">
                          السيارة <span className="font-bold">{car.plate_number}</span> ({car.model}) — {car.oil_alert_message}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTab('services')}
                      className="self-end sm:self-center bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition shrink-0 shadow-sm"
                    >
                      جدولة
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Fuel Consumption & Cost Per Km Analytics */}
            <section className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                  <Fuel className="w-4 h-4 text-blue-600" />
                  <span>كفاءة استهلاك الوقود وتكلفة الكيلومتر</span>
                </h2>
                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                  بيانات فعلية
                </span>
              </div>

              {!overview?.fuel_analytics || overview.fuel_analytics.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-4">
                  لا توجد سيارات مسجلة لعرض تحليل الاستهلاك.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {(() => {
                    const maxCostPerKm = Math.max(
                      0,
                      ...overview.fuel_analytics.map((f) => f.cost_per_km ?? 0)
                    );
                    const maxLitersPer100 = Math.max(
                      0,
                      ...overview.fuel_analytics.map(
                        (f) => f.liters_per_100km ?? 0
                      )
                    );

                    return overview.fuel_analytics.map((item) => {
                      const isExpanded = expandedFuelCarId === item.car_id;
                      const barPercent =
                        item.liters_per_100km !== null && maxLitersPer100 > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (item.liters_per_100km / maxLitersPer100) * 100
                              )
                            )
                          : item.cost_per_km !== null && maxCostPerKm > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (item.cost_per_km / maxCostPerKm) * 100
                                )
                              )
                            : 0;

                      const hasAnyRate =
                        item.liters_per_100km !== null ||
                        item.cost_per_km !== null;

                      return (
                        <div
                          key={item.car_id}
                          className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 transition"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFuelCarId(
                                isExpanded ? null : item.car_id
                              )
                            }
                            className="w-full text-right space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                                <span>{item.plate_number}</span>
                                <span className="text-slate-400 font-normal">
                                  ({item.model})
                                </span>
                              </div>

                              <div className="flex items-center gap-2 text-xs font-bold">
                                <span
                                  className={
                                    item.liters_per_100km !== null
                                      ? 'text-blue-700'
                                      : 'text-slate-400 font-medium'
                                  }
                                >
                                  {item.liters_per_100km !== null
                                    ? `${item.liters_per_100km} لتر/100 كم`
                                    : 'الاستهلاك: غير متوفر'}
                                </span>
                                <span className="text-slate-300">|</span>
                                <span
                                  className={
                                    item.cost_per_km !== null
                                      ? 'text-emerald-700'
                                      : 'text-slate-400 font-medium'
                                  }
                                >
                                  {item.cost_per_km !== null
                                    ? `${item.cost_per_km} ج.م/كم`
                                    : 'التكلفة: غير متوفرة'}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-slate-400" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                            </div>

                            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  hasAnyRate ? 'bg-blue-600' : 'bg-slate-300'
                                }`}
                                style={{ width: `${barPercent}%` }}
                              />
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="mt-3 pt-3 border-t border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                              <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                                <div className="text-[11px] text-slate-400">
                                  المسافة المقطوعة
                                </div>
                                <div className="font-bold text-slate-800 mt-0.5">
                                  {formatNumber(item.total_distance_km)} كم
                                </div>
                              </div>
                              <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                                <div className="text-[11px] text-slate-400">
                                  الوقود المستهلك
                                </div>
                                <div className="font-bold text-slate-800 mt-0.5">
                                  {item.total_fuel_liters > 0
                                    ? `${formatNumber(item.total_fuel_liters)} لتر`
                                    : 'غير مسجل'}
                                </div>
                              </div>
                              <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                                <div className="text-[11px] text-slate-400">
                                  إجمالي تكلفة الوقود
                                </div>
                                <div className="font-bold text-slate-800 mt-0.5">
                                  {formatCurrency(item.total_fuel_cost)}
                                </div>
                              </div>
                              <div className="bg-white rounded-xl p-2.5 border border-slate-100">
                                <div className="text-[11px] text-slate-400">
                                  نوع الوقود
                                </div>
                                <div className="font-bold text-slate-800 mt-0.5">
                                  {item.fuel_type}
                                </div>
                              </div>
                              {(item.liters_per_100km === null ||
                                item.cost_per_km === null) && (
                                <div className="col-span-2 sm:col-span-4 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                                  البيانات غير كافية لحساب بعض المؤشرات:{' '}
                                  {item.total_distance_km === 0
                                    ? 'لم تُسجَّل مسافات رحلات لهذه السيارة بعد.'
                                    : item.total_fuel_liters === 0 &&
                                        item.total_fuel_cost === 0
                                      ? 'لم تُسجَّل كميات لترات أو مصروفات وقود لهذه السيارة بعد.'
                                      : item.total_fuel_liters === 0
                                        ? 'لم تُسجَّل كمية لترات الوقود في الرحلات.'
                                        : 'لم تُسجَّل مصروفات وقود لهذه السيارة.'}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </section>

            {/* Recent Trips Card */}
            <section className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                  <MapPin className="w-4 h-4 text-slate-500" />
                  <span>آخر الرحلات المسجلة</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('trips')}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  عرض الكل
                </button>
              </div>

              {!overview?.recent_trips || overview.recent_trips.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-4">
                  لا توجد رحلات مسجلة حتى الآن.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {overview.recent_trips.map((trip) => (
                    <div
                      key={trip.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <MapPin className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 truncate">
                              {trip.route_to}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                              مكتملة
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 truncate mt-0.5">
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
              )}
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
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {[
                        { id: 'existing', label: 'سائق حالي' },
                        { id: 'none', label: 'بدون سائق' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setDriverMode(m.id as 'existing' | 'none')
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
                      <button
                        type="button"
                        onClick={openAddDriverModal}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>+ سائق جديد</span>
                      </button>
                    </div>
                  </div>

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
                      {drivers.map((drv) => (
                        <option
                          key={drv.id}
                          value={drv.id}
                          disabled={!drv.is_active}
                        >
                          {drv.name} (@{drv.username})
                          {drv.car_plate ? ` — ${drv.car_plate}` : ''}
                          {!drv.is_active ? ' [معطّل]' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={creatingCar}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-sm transition"
                >
                  {creatingCar ? 'جاري حفظ السيارة...' : 'حفظ السيارة'}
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
                          setAssignDriverId('');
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
                      className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2"
                    >
                      <select
                        value={assignDriverId}
                        onChange={(e) => setAssignDriverId(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                        required
                      >
                        <option value="">اختر السائق من القائمة</option>
                        {drivers.map((drv) => (
                          <option
                            key={drv.id}
                            value={drv.id}
                            disabled={!drv.is_active}
                          >
                            {drv.name} (@{drv.username})
                            {drv.car_plate ? ` — ${drv.car_plate}` : ''}
                            {!drv.is_active ? ' [معطّل]' : ''}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={openAddDriverModal}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold transition"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>+ سائق جديد</span>
                        </button>
                        <button
                          type="submit"
                          disabled={assigningDriver || !assignDriverId}
                          className="bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
                        >
                          {assigningDriver ? 'جاري التخصيص...' : 'حفظ'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssignCarId(null)}
                          disabled={assigningDriver}
                          className="text-xs text-slate-500 px-2 py-2"
                        >
                          إلغاء
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>

            {/* Drivers List */}
            <section className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  قائمة السائقين ({drivers.length})
                </h3>
                <button
                  type="button"
                  onClick={openAddDriverModal}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إضافة سائق</span>
                </button>
              </div>

              {drivers.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد سائقون مسجلون بعد.</p>
              ) : (
                <div className="space-y-2">
                  {drivers.map((drv) => (
                    <div
                      key={drv.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{drv.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              drv.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {drv.is_active ? 'نشط' : 'معطّل'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 mt-1">
                          <span className="font-mono text-slate-700">@{drv.username}</span>
                          <button
                            type="button"
                            onClick={() => copyUsername(drv.username)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 transition"
                            title="نسخ اسم المستخدم"
                          >
                            {copiedUsername === drv.username ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-700">تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>نسخ</span>
                              </>
                            )}
                          </button>
                          <span>• {drv.car_plate || 'بدون سيارة'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleToggleDriverActive(drv)}
                          disabled={togglingDriverId === drv.id}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-[11px] border transition disabled:opacity-60 ${
                            drv.is_active
                              ? 'bg-white border-amber-200 text-amber-700 hover:bg-amber-50'
                              : 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>
                            {togglingDriverId === drv.id
                              ? 'جاري...'
                              : drv.is_active
                                ? 'تعطيل'
                                : 'تفعيل'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openResetPasswordModal(drv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-[11px] bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>كلمة المرور</span>
                        </button>
                      </div>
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
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  قائمة السائقين ({drivers.length})
                </h3>
                <button
                  type="button"
                  onClick={openAddDriverModal}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إضافة سائق</span>
                </button>
              </div>

              {drivers.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد سائقون مسجلون بعد.</p>
              ) : (
                <div className="space-y-2">
                  {drivers.map((drv) => (
                    <div
                      key={drv.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{drv.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              drv.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {drv.is_active ? 'نشط' : 'معطّل'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 mt-1">
                          <span className="font-mono text-slate-700">@{drv.username}</span>
                          <button
                            type="button"
                            onClick={() => copyUsername(drv.username)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 transition"
                            title="نسخ اسم المستخدم"
                          >
                            {copiedUsername === drv.username ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-700">تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>نسخ</span>
                              </>
                            )}
                          </button>
                          <span>• {drv.car_plate || 'بدون سيارة'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleToggleDriverActive(drv)}
                          disabled={togglingDriverId === drv.id}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-[11px] border transition disabled:opacity-60 ${
                            drv.is_active
                              ? 'bg-white border-amber-200 text-amber-700 hover:bg-amber-50'
                              : 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>
                            {togglingDriverId === drv.id
                              ? 'جاري...'
                              : drv.is_active
                                ? 'تعطيل'
                                : 'تفعيل'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openResetPasswordModal(drv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-[11px] bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>كلمة المرور</span>
                        </button>
                      </div>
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  المصروفات والفواتير
                </h2>
                <p className="text-xs text-slate-500">
                  وقود، كارتات، صيانة، غيار زيت، وإكراميات
                </p>
              </div>
              <button
                type="button"
                onClick={() => openQuickModal('expense')}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl transition shadow-sm shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مصروف</span>
              </button>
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
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  قائمة السائقين ({drivers.length})
                </h3>
                <button
                  type="button"
                  onClick={openAddDriverModal}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إضافة سائق</span>
                </button>
              </div>

              {drivers.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد سائقون مسجلون بعد.</p>
              ) : (
                <div className="space-y-2">
                  {drivers.map((drv) => (
                    <div
                      key={drv.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{drv.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              drv.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {drv.is_active ? 'نشط' : 'معطّل'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 mt-1">
                          <span className="font-mono text-slate-700">@{drv.username}</span>
                          <button
                            type="button"
                            onClick={() => copyUsername(drv.username)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 transition"
                            title="نسخ اسم المستخدم"
                          >
                            {copiedUsername === drv.username ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-700">تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>نسخ</span>
                              </>
                            )}
                          </button>
                          <span>• {drv.car_plate || 'بدون سيارة'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleToggleDriverActive(drv)}
                          disabled={togglingDriverId === drv.id}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-[11px] border transition disabled:opacity-60 ${
                            drv.is_active
                              ? 'bg-white border-amber-200 text-amber-700 hover:bg-amber-50'
                              : 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>
                            {togglingDriverId === drv.id
                              ? 'جاري...'
                              : drv.is_active
                                ? 'تعطيل'
                                : 'تفعيل'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openResetPasswordModal(drv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-[11px] bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>كلمة المرور</span>
                        </button>
                      </div>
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
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
                    <div>
                      اسم المستخدم:{' '}
                      <strong className="font-mono text-slate-900">
                        {createdDriverUsername}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyUsername(createdDriverUsername)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition shrink-0"
                    >
                      {copiedUsername === createdDriverUsername ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      رقم الهاتف (اختياري)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      placeholder="مثال: 01012345678"
                      value={newDriver.phone}
                      onChange={(e) =>
                        setNewDriver({ ...newDriver, phone: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      العهدة المبدئية ج.م (اختياري)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="مثال: 1000"
                      value={newDriver.initial_custody}
                      onChange={(e) =>
                        setNewDriver({
                          ...newDriver,
                          initial_custody: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    />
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

      {/* Reset Driver Password Modal */}
      {passwordModalDriver && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
          onClick={closeResetPasswordModal}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-blue-600 shrink-0" />
                <span>تغيير كلمة مرور السائق</span>
              </h3>
              <button
                type="button"
                onClick={closeResetPasswordModal}
                disabled={resettingPassword}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-60"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
              السائق: <strong className="text-slate-900">{passwordModalDriver.name}</strong>{' '}
              (<span className="font-mono">@{passwordModalDriver.username}</span>)
            </div>

            {resetPasswordSuccess ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-3 rounded-2xl text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>تم تحديث كلمة مرور السائق بنجاح.</span>
                </div>
                <button
                  type="button"
                  onClick={closeResetPasswordModal}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-sm transition"
                >
                  إغلاق
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetDriverPassword} className="space-y-3">
                {resetPasswordError && (
                  <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{resetPasswordError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    كلمة المرور الجديدة (8 أحرف على الأقل)
                  </label>
                  <div className="relative">
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      minLength={8}
                      placeholder="••••••••"
                      value={resetPasswordValue}
                      onChange={(e) => setResetPasswordValue(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((v) => !v)}
                      className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600"
                      aria-label={
                        showResetPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                      }
                    >
                      {showResetPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      رقم الهاتف (اختياري)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      placeholder="مثال: 01012345678"
                      value={newDriver.phone}
                      onChange={(e) =>
                        setNewDriver({ ...newDriver, phone: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      العهدة المبدئية ج.م (اختياري)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="مثال: 1000"
                      value={newDriver.initial_custody}
                      onChange={(e) =>
                        setNewDriver({
                          ...newDriver,
                          initial_custody: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={resettingPassword}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-xs transition"
                  >
                    {resettingPassword ? 'جاري التحديث...' : 'حفظ كلمة المرور'}
                  </button>
                  <button
                    type="button"
                    onClick={closeResetPasswordModal}
                    disabled={resettingPassword}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Quick Add Modal */}
      {quickModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {quickModal === 'trip' && (
                  <Route className="w-5 h-5 text-blue-600 shrink-0" />
                )}
                <h3 className="text-base font-extrabold text-slate-900">
                  {quickModal === 'trip' && 'تسجيل خط سير وعداد رحلة'}
                  {quickModal === 'expense' && 'إضافة مصروف / وقود'}
                  {quickModal === 'oil' && 'تسجيل تغيير زيت'}
                  {quickModal === 'custody' && 'صرف عهدة'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeQuickModal}
                disabled={quickSubmitting}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 hover:bg-slate-200 flex items-center justify-center disabled:opacity-50 transition"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-medium">
                {quickError}
              </div>
            )}

            {quickModal === 'trip' && (() => {
              const startNum = Number(quickTrip.previousOdometer);
              const endNum = Number(quickTrip.newOdometer);
              const hasValidOdometers =
                quickTrip.previousOdometer !== '' &&
                quickTrip.newOdometer !== '' &&
                Number.isFinite(startNum) &&
                Number.isFinite(endNum) &&
                startNum >= 0 &&
                endNum >= startNum;
              const calculatedDistance = hasValidOdometers ? endNum - startNum : 0;
              const litersNum =
                quickTrip.fuelLiters !== '' ? Number(quickTrip.fuelLiters) : 0;
              const hasValidBurnRate =
                calculatedDistance > 0 &&
                Number.isFinite(litersNum) &&
                litersNum > 0;
              const burnRate = hasValidBurnRate
                ? ((litersNum / calculatedDistance) * 100).toFixed(1)
                : null;

              return (
                <form onSubmit={handleQuickTripSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      اختار السيارة
                    </label>
                    <select
                      value={quickTrip.carId}
                      onChange={(e) => {
                        const car = cars.find(
                          (c) => String(c.id) === e.target.value
                        );
                        setQuickTrip((prev) => ({
                          ...prev,
                          carId: e.target.value,
                          driverId: car?.driver_id ? String(car.driver_id) : '',
                          previousOdometer: car
                            ? String(car.current_odometer)
                            : '',
                          newOdometer: car ? String(car.current_odometer) : '',
                        }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                      required
                    >
                      <option value="">اختر السيارة...</option>
                      {cars.map((car) => (
                        <option key={car.id} value={car.id}>
                          {car.plate_number} - {car.model} (
                          {car.driver_name || 'بدون سائق'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        تاريخ الرحلة
                      </label>
                      <input
                        type="date"
                        value={quickTrip.tripDate}
                        onChange={(e) =>
                          setQuickTrip({ ...quickTrip, tripDate: e.target.value })
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        الغرض من المأمورية
                      </label>
                      <input
                        type="text"
                        value={quickTrip.purpose}
                        onChange={(e) =>
                          setQuickTrip({ ...quickTrip, purpose: e.target.value })
                        }
                        placeholder="توريد / شحن بضاعة"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        نقطة الانطلاق
                      </label>
                      <input
                        type="text"
                        value={quickTrip.routeFrom}
                        onChange={(e) =>
                          setQuickTrip({
                            ...quickTrip,
                            routeFrom: e.target.value,
                          })
                        }
                        placeholder="مثال: مخزن أكتوبر"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        الوجهة المقصودة
                      </label>
                      <input
                        type="text"
                        value={quickTrip.routeTo}
                        onChange={(e) =>
                          setQuickTrip({ ...quickTrip, routeTo: e.target.value })
                        }
                        placeholder="مثال: ميناء الإسكندرية"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-blue-50/50 border border-blue-100 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        عداد البداية (كم)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={quickTrip.previousOdometer}
                        onChange={(e) =>
                          setQuickTrip({
                            ...quickTrip,
                            previousOdometer: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        عداد النهاية (كم)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={quickTrip.newOdometer}
                        onChange={(e) =>
                          setQuickTrip({
                            ...quickTrip,
                            newOdometer: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        المسافة المقطوعة (كم)
                      </label>
                      <div className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-extrabold text-blue-600">
                        {formatNumber(calculatedDistance)}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        لترات الوقود المعبأة
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={quickTrip.fuelLiters}
                        onChange={(e) =>
                          setQuickTrip({
                            ...quickTrip,
                            fuelLiters: e.target.value,
                          })
                        }
                        placeholder="0"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                      />
                    </div>
                  </div>

                  <div className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-center text-xs font-semibold text-slate-600">
                    {burnRate !== null
                      ? `معدل حرق الوقود: ${burnRate} لتر / 100 كم`
                      : 'معدل حرق الوقود: غير متاح (يتطلب مسافة ولترات أكبر من صفر)'}
                  </div>

                  <button
                    type="submit"
                    disabled={quickSubmitting}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl text-sm transition shadow-md shadow-blue-600/20"
                  >
                    {quickSubmitting
                      ? 'جاري تسجيل الرحلة...'
                      : 'تسجيل الرحلة وتحديث العداد'}
                  </button>
                </form>
              );
            })()}

            {quickModal === 'expense' && (
              <form onSubmit={handleQuickExpenseSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    السيارة
                  </label>
                  <select
                    value={quickExpense.carId}
                    onChange={(e) => {
                      const car = cars.find((c) => String(c.id) === e.target.value);
                      setQuickExpense((prev) => ({
                        ...prev,
                        carId: e.target.value,
                        driverId: car?.driver_id ? String(car.driver_id) : prev.driverId,
                      }));
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    required
                  >
                    <option value="">اختر السيارة...</option>
                    {cars.map((car) => (
                      <option key={car.id} value={car.id}>
                        {car.plate_number} — {car.model}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    السائق
                  </label>
                  <select
                    value={quickExpense.driverId}
                    onChange={(e) =>
                      setQuickExpense({ ...quickExpense, driverId: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    required
                  >
                    <option value="">اختر السائق...</option>
                    {drivers.map((drv) => (
                      <option key={drv.id} value={drv.id}>
                        {drv.name} ({drv.username})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      نوع المصروف
                    </label>
                    <select
                      value={quickExpense.category}
                      onChange={(e) =>
                        setQuickExpense({ ...quickExpense, category: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="وقود">وقود</option>
                      <option value="كارتات">كارتات</option>
                      <option value="صيانة">صيانة</option>
                      <option value="غيار زيت">غيار زيت</option>
                      <option value="إكراميات">إكراميات</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      المبلغ (ج.م)
                    </label>
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={quickExpense.amount}
                      onChange={(e) =>
                        setQuickExpense({ ...quickExpense, amount: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      مصدر الدفع
                    </label>
                    <select
                      value={quickExpense.paymentSource}
                      onChange={(e) =>
                        setQuickExpense({
                          ...quickExpense,
                          paymentSource: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="عهدة السائق">عهدة السائق</option>
                      <option value="خزينة الشركة">خزينة الشركة</option>
                    </select>
                    {quickExpense.paymentSource === 'عهدة السائق' &&
                      quickExpense.driverId && (() => {
                        const cust = custodies.find(
                          (c) => String(c.driver_id) === quickExpense.driverId
                        );
                        return cust ? (
                          <p className="text-[11px] text-slate-500 mt-1">
                            العهدة المتاحة:{' '}
                            <strong className="text-emerald-700">
                              {formatCurrency(cust.remaining_custody)}
                            </strong>
                          </p>
                        ) : null;
                      })()}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      رقم الفاتورة (اختياري)
                    </label>
                    <input
                      type="text"
                      value={quickExpense.invoiceNumber}
                      onChange={(e) =>
                        setQuickExpense({
                          ...quickExpense,
                          invoiceNumber: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    البيان / الوصف (اختياري)
                  </label>
                  <input
                    type="text"
                    value={quickExpense.description}
                    onChange={(e) =>
                      setQuickExpense({
                        ...quickExpense,
                        description: e.target.value,
                      })
                    }
                    placeholder="مثال: تموين سولار 50 لتر"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={quickSubmitting}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-sm transition"
                  >
                    {quickSubmitting ? 'جاري الحفظ...' : 'حفظ المصروف'}
                  </button>
                  <button
                    type="button"
                    onClick={closeQuickModal}
                    disabled={quickSubmitting}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            {quickModal === 'oil' && (
              <form onSubmit={handleQuickOilSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اختر السيارة لتسجيل تغيير الزيت
                  </label>
                  <select
                    value={quickOilCarId}
                    onChange={(e) => setQuickOilCarId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    required
                  >
                    <option value="">اختر السيارة...</option>
                    {cars.map((car) => (
                      <option key={car.id} value={car.id}>
                        {car.plate_number} — {car.model} (العداد: {formatNumber(car.current_odometer)} كم)
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const selectedCar = cars.find(
                    (c) => String(c.id) === quickOilCarId
                  );
                  if (!selectedCar) return null;
                  return (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">العداد الحالي:</span>
                        <span className="font-bold text-slate-900">
                          {formatNumber(selectedCar.current_odometer)} كم
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">آخر غيار زيت عند:</span>
                        <span className="font-bold text-slate-900">
                          {formatNumber(selectedCar.last_oil_change_odometer)} كم
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">المتبقي للغيار:</span>
                        <span className="font-bold text-amber-700">
                          {formatNumber(selectedCar.remaining_to_oil_km)} كم
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={quickSubmitting}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-sm transition"
                  >
                    {quickSubmitting ? 'جاري التسجيل...' : 'تأكيد تغيير الزيت'}
                  </button>
                  <button
                    type="button"
                    onClick={closeQuickModal}
                    disabled={quickSubmitting}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            {quickModal === 'custody' && (
              <form onSubmit={handleQuickCustodySubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    السائق
                  </label>
                  <select
                    value={quickCustody.driverId}
                    onChange={(e) =>
                      setQuickCustody({ ...quickCustody, driverId: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    required
                  >
                    <option value="">اختر السائق...</option>
                    {drivers.map((drv) => {
                      const c = custodies.find((x) => x.driver_id === drv.id);
                      return (
                        <option key={drv.id} value={drv.id}>
                          {drv.name}
                          {c ? ` (المتبقي: ${formatNumber(c.remaining_custody)} ج.م)` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    المبلغ المراد صرفه (ج.م)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    value={quickCustody.amount}
                    onChange={(e) =>
                      setQuickCustody({ ...quickCustody, amount: e.target.value })
                    }
                    placeholder="مثال: 1000"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={quickSubmitting}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-sm transition"
                  >
                    {quickSubmitting ? 'جاري الصرف...' : 'صرف العهدة'}
                  </button>
                  <button
                    type="button"
                    onClick={closeQuickModal}
                    disabled={quickSubmitting}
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

      {/* Reset Driver Password Modal */}
      {passwordModalDriver && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
          onClick={closeResetPasswordModal}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-blue-600 shrink-0" />
                <span>تغيير كلمة مرور السائق</span>
              </h3>
              <button
                type="button"
                onClick={closeResetPasswordModal}
                disabled={resettingPassword}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-60"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
              السائق: <strong className="text-slate-900">{passwordModalDriver.name}</strong>{' '}
              (<span className="font-mono">@{passwordModalDriver.username}</span>)
            </div>

            {resetPasswordSuccess ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-3 rounded-2xl text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>تم تحديث كلمة مرور السائق بنجاح.</span>
                </div>
                <button
                  type="button"
                  onClick={closeResetPasswordModal}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-sm transition"
                >
                  إغلاق
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetDriverPassword} className="space-y-3">
                {resetPasswordError && (
                  <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{resetPasswordError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    كلمة المرور الجديدة (8 أحرف على الأقل)
                  </label>
                  <div className="relative">
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      minLength={8}
                      placeholder="••••••••"
                      value={resetPasswordValue}
                      onChange={(e) => setResetPasswordValue(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((v) => !v)}
                      className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600"
                      aria-label={
                        showResetPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                      }
                    >
                      {showResetPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      رقم الهاتف (اختياري)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      placeholder="مثال: 01012345678"
                      value={newDriver.phone}
                      onChange={(e) =>
                        setNewDriver({ ...newDriver, phone: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      العهدة المبدئية ج.م (اختياري)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="مثال: 1000"
                      value={newDriver.initial_custody}
                      onChange={(e) =>
                        setNewDriver({
                          ...newDriver,
                          initial_custody: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={resettingPassword}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-xs transition"
                  >
                    {resettingPassword ? 'جاري التحديث...' : 'حفظ كلمة المرور'}
                  </button>
                  <button
                    type="button"
                    onClick={closeResetPasswordModal}
                    disabled={resettingPassword}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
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
