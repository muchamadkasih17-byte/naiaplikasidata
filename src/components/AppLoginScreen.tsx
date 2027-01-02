import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_STAFF_PASSWORD, StaffMember } from './StaffSettingsView';
import { BrandLogoImage } from './BrandLogoImage';
import { StaffAvatar } from './StaffAvatar';
import { PWAInstallBanner } from './PWAInstallBanner';

interface AppLoginScreenProps {
  staffMembers: StaffMember[];
  isSyncingStaff?: boolean;
  defaultStaffId?: string;
  sessionExpiredNotice?: boolean;
  brandLogo?: string | null;
  staffAvatars?: Record<string, string>;
  onLoginSuccess: (staff: StaffMember) => void;
}

export const AppLoginScreen: React.FC<AppLoginScreenProps> = ({
  staffMembers,
  isSyncingStaff = false,
  defaultStaffId = '',
  sessionExpiredNotice = false,
  brandLogo = null,
  staffAvatars = {},
  onLoginSuccess,
}) => {
  const [selectedStaffId, setSelectedStaffId] = useState<string>(() => {
    if (defaultStaffId && staffMembers.some((s) => s.id === defaultStaffId)) {
      return defaultStaffId;
    }
    const firstMaster = staffMembers.find((s) => s.roles.masterAdmin) || staffMembers[0];
    return firstMaster?.id || '';
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedStaffId && staffMembers.some((s) => s.id === selectedStaffId)) return;
    if (defaultStaffId && staffMembers.some((s) => s.id === defaultStaffId)) {
      setSelectedStaffId(defaultStaffId);
      return;
    }
    const fallback = staffMembers.find((s) => s.roles.masterAdmin) || staffMembers[0];
    if (fallback) {
      setSelectedStaffId(fallback.id);
    }
  }, [staffMembers, selectedStaffId, defaultStaffId]);

  const selectedStaff = staffMembers.find((s) => s.id === selectedStaffId) || null;
  const selectedStaffAvatar = selectedStaff
    ? staffAvatars[selectedStaff.id] || selectedStaff.fotoProfil
    : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const target = staffMembers.find((s) => s.id === selectedStaffId);
    if (!target) {
      setError('Silakan pilih nama karyawan terlebih dahulu.');
      return;
    }

    const expectedPassword = target.password || DEFAULT_STAFF_PASSWORD;
    if (password !== expectedPassword) {
      setError(`Password salah untuk ${target.name}. (Password awal default: 123456)`);
      return;
    }

    setPassword('');
    onLoginSuccess(target);
  };

  return (
    <div className="min-h-screen bg-[#F7F9F2] flex flex-col justify-center items-center px-4 py-10 font-sans antialiased">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Top Accent Stripe */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#8CC63F] via-[#6AAE1F] to-[#5E217A]" />

        {/* Header Brand Putih + Logo Terbaru + Jargon */}
        <div className="px-6 py-5 bg-white border-b border-slate-100 text-center">
          <div className="flex flex-col items-center gap-2.5">
            <BrandLogoImage
              wrapperClassName="h-20 w-auto max-w-[200px] rounded-xl bg-white px-2 py-1 flex items-center justify-center shrink-0 overflow-hidden"
              imgClassName="h-full w-auto object-contain"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold leading-snug text-[#3E1252]">
                NAI - Yayasan Rehabilitasi Nawasena Arsa Indonesia
              </h1>
              <p className="text-[11px] sm:text-xs font-extrabold tracking-widest text-[#6AAE1F] uppercase mt-1">
                PEDULI - MENGEDUKASI - MENGISPIRASI
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            {selectedStaff ? (
              <StaffAvatar
                foto={selectedStaffAvatar}
                name={selectedStaff.name}
                sizeClass="w-11 h-11"
                textClass="text-xs"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#F7F9F2] text-[#5E217A] border border-[#8CC63F]/40 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
            )}
            <div>
              <h2 className="text-sm font-bold text-slate-900">Masuk ke Aplikasi</h2>
              <p className="text-xs text-slate-500">
                Pilih nama karyawan dan masukkan password untuk mengakses data klien.
              </p>
            </div>
          </div>

          {sessionExpiredNotice && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900"
            >
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Anda telah keluar dari aplikasi selama 30 menit atau lebih. Silakan isi password
                kembali untuk melanjutkan.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="app-login-staff"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Karyawan
              </label>
              <select
                id="app-login-staff"
                value={selectedStaffId}
                onChange={(e) => {
                  setSelectedStaffId(e.target.value);
                  setError(null);
                }}
                className="w-full px-3.5 py-2.5 text-sm font-medium border border-slate-300 rounded-xl bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8CC63F] focus:border-[#6AAE1F]"
              >
                {staffMembers.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.name}
                    {staff.roles.masterAdmin ? ' (Master Admin)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="app-login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="app-login-password"
                  type={showPassword ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="current-password"
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value.replace(/\D/g, ''));
                    if (error) setError(null);
                  }}
                  placeholder="Masukkan password angka..."
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono tabular-nums tracking-wider border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#8CC63F] focus:border-[#6AAE1F]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Password hanya angka. Password awal standar:{' '}
                <span className="font-mono font-semibold text-[#5E217A]">123456</span> (dapat
                diubah di menu Pengaturan).
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-sm transition min-h-[44px]"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk Aplikasi</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#5E217A]" />
              <span>Kunci otomatis setelah 30 menit keluar</span>
            </span>
            {isSyncingStaff && <span className="text-[#5E217A] font-medium">Menyinkronkan akun...</span>}
          </div>

          <PWAInstallBanner variant="login-card" />
        </div>
      </div>
    </div>
  );
};
