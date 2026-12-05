import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';

export interface CreatedDriverInfo {
  id: number;
  name: string;
  username: string;
  role: string;
  is_active: boolean;
}

interface AddDriverModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (driver: CreatedDriverInfo) => void | Promise<void>;
}

const INITIAL_FORM = {
  name: '',
  username: '',
  password: '',
  phone: '',
  license_number: '',
  license_expiry_date: '',
  initial_custody: '',
};

/**
 * نافذة موحدة لإضافة سائق جديد عبر POST /api/admin/drivers،
 * تُعاد استخدامها من الصفحة الرئيسية وصفحة السيارات ونموذج إضافة/تخصيص السيارة.
 */
export function AddDriverModal({
  isOpen,
  onClose,
  onCreated,
}: AddDriverModalProps) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdUsername, setCreatedUsername] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(INITIAL_FORM);
      setShowPassword(false);
      setError(null);
      setCreatedUsername(null);
      setCopied(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  function handleClose() {
    if (submitting) return;
    setForm(INITIAL_FORM);
    setShowPassword(false);
    setError(null);
    setCreatedUsername(null);
    setCopied(false);
    onClose();
  }

  async function handleCopyUsername(username: string) {
    try {
      await navigator.clipboard.writeText(username);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in some contexts
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const created = await apiRequest<CreatedDriverInfo>('/api/admin/drivers', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          username: form.username,
          password: form.password,
          phone: form.phone.trim() || undefined,
          license_number: form.license_number.trim() || undefined,
          license_expiry_date: form.license_expiry_date || undefined,
          initial_custody: form.initial_custody
            ? Number(form.initial_custody)
            : 0,
        }),
      });
      setForm(INITIAL_FORM);
      setShowPassword(false);
      setCreatedUsername(created.username);
      if (onCreated) {
        await onCreated(created);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'تعذر إنشاء حساب السائق.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/70 flex items-center justify-center p-4"
      onClick={handleClose}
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
            onClick={handleClose}
            disabled={submitting}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-60"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdUsername ? (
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
                    {createdUsername}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyUsername(createdUsername)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition shrink-0"
                >
                  {copied ? (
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
              onClick={handleClose}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-sm transition"
            >
              إغلاق
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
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
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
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
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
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
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600"
                  aria-label={
                    showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                  }
                >
                  {showPassword ? (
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
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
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
                  value={form.initial_custody}
                  onChange={(e) =>
                    setForm({ ...form, initial_custody: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم رخصة القيادة (اختياري)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="درجة أولى / ثانية"
                  value={form.license_number}
                  onChange={(e) =>
                    setForm({ ...form, license_number: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  تاريخ انتهاء الرخصة (اختياري)
                </label>
                <input
                  type="date"
                  value={form.license_expiry_date}
                  onChange={(e) =>
                    setForm({ ...form, license_expiry_date: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-sm transition"
              >
                {submitting ? 'جاري الحفظ...' : 'حفظ السائق'}
              </button>
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
