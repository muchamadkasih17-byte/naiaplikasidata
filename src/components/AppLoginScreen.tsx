import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Eye,
  EyeOff,
  HeartHandshake,
  Lock,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_STAFF_PASSWORD, StaffMember } from './StaffSettingsView';
import { getStaffInitials } from '../utils/helpers';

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
  const selectedStaffAvatar = selectedStaff ? staffAvatars[selectedStaff.id] : undefined;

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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-10 font-sans antialiased">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Header Brand */}
        <div className="px-6 py-6 bg-gradient-to-r from-nawasena-700 to-emerald-700 text-white">
          <div className="flex items-center gap-3.5">
            {brandLogo ? (
              <div className="w-12 h-12 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow-inner overflow-hidden">
                <img
                  src={brandLogo}
                  alt="Logo Yayasan Rehabilitasi Nawasena Arsa Indonesia"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0 shadow-inner">
                <HeartHandshake className="w-6 h-6 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-base font-bold leading-snug">
                Yayasan Rehabilitasi Nawasena Arsa Indonesia
              </h1>
              <p className="text-xs text-emerald-100 mt-0.5">
                Sistem Informasi Manajemen &amp; Rekam Medis Klien
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            {selectedStaffAvatar ? (
              <img
                src={selectedStaffAvatar}
                alt={`Foto profil ${selectedStaff?.name || 'pegawai'}`}
                className="w-11 h-11 rounded-full object-cover border border-slate-200 shadow-sm shrink-0"
              />
            ) : selectedStaff ? (
              <div className="w-11 h-11 rounded-full bg-nawasena-100 text-nawasena-800 border border-nawasena-200 flex items-center justify-center text-xs font-bold shrink-0">
                {getStaffInitials(selectedStaff.name)}
              </div>
            ) : (
              <div className="w-11 h-11 rounded-full bg-nawasena-50 text-nawasena-700 flex items-center justify-center shrink-0">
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
                className="w-full px-3.5 py-2.5 text-sm font-medium border border-slate-300 rounded-xl bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500"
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
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Masukkan password karyawan..."
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500"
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
                Password awal standar: <span className="font-mono font-semibold">123456</span>{' '}
                (dapat diubah di menu Pengaturan).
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
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk Aplikasi</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-nawasena-600" />
              <span>Kunci otomatis setelah 30 menit keluar</span>
            </span>
            {isSyncingStaff && <span className="text-nawasena-700">Menyinkronkan akun...</span>}
          </div>
        </div>
      </div>
    </div>
  );
};
