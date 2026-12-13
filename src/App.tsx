/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  HeartHandshake,
  LogOut,
  MapPin,
  RefreshCw,
  Settings,
  ShieldCheck,
  Table,
  UserPlus,
  X,
} from 'lucide-react';
import { ClientRecord } from './types/client';
import { fetchClients, fetchStaffFromGas, saveStaffToGas } from './services/api';
import { exportClientsToCsv } from './utils/helpers';
import { AppLoginScreen } from './components/AppLoginScreen';
import { ClientDirectory } from './components/ClientDirectory';
import { ClientFormModal } from './components/ClientFormModal';
import { ClientDetailModal } from './components/ClientDetailModal';
import { DeleteClientModal } from './components/DeleteClientModal';
import { MonthlySummaryView } from './components/MonthlySummaryView';
import { AsalKedatanganView } from './components/AsalKedatanganView';
import { FullSpreadsheetView } from './components/FullSpreadsheetView';
import { SpreadsheetImportView } from './components/SpreadsheetImportView';
import { TarikDataSection } from './components/TarikDataSection';
import {
  DEFAULT_STAFF_MEMBERS,
  normalizeStaffMembers,
  StaffMember,
  StaffSettingsView,
} from './components/StaffSettingsView';

type MainView = 'kedatangan' | 'bulanan' | 'asal' | 'spreadsheet' | 'impor' | 'pengaturan';

const STAFF_STORAGE_KEY = 'nawasena_rehab_staff_v1';
const AUTH_SESSION_STORAGE_KEY = 'nawasena_auth_session_v1';
const AUTH_LAST_STAFF_KEY = 'nawasena_auth_last_staff_v1';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 menit

interface StoredAuthSession {
  staffId: string;
  loginAt: number;
  lastSeenAt: number;
}

function readInitialAuthState(staffList: StaffMember[]): {
  staffId: string;
  expired: boolean;
  lastStaffId: string;
} {
  let lastStaffId = '';
  try {
    lastStaffId = localStorage.getItem(AUTH_LAST_STAFF_KEY) || '';
  } catch {
    // Abaikan
  }

  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) {
      return { staffId: '', expired: false, lastStaffId };
    }
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    const staffId = String(parsed?.staffId || '');
    const lastSeenAt = Number(parsed?.lastSeenAt || 0);
    if (!staffId || !lastSeenAt) {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return { staffId: '', expired: false, lastStaffId };
    }
    if (staffId) {
      lastStaffId = staffId;
      try {
        localStorage.setItem(AUTH_LAST_STAFF_KEY, staffId);
      } catch {
        // Abaikan
      }
    }
    const elapsed = Date.now() - lastSeenAt;
    if (elapsed >= SESSION_TIMEOUT_MS) {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return { staffId: '', expired: true, lastStaffId };
    }
    const exists = staffList.some((s) => s.id === staffId);
    if (!exists) {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return { staffId: '', expired: false, lastStaffId };
    }
    const updatedSession: StoredAuthSession = {
      staffId,
      loginAt: Number(parsed?.loginAt || Date.now()),
      lastSeenAt: Date.now(),
    };
    localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(updatedSession));
    return { staffId, expired: false, lastStaffId };
  } catch {
    return { staffId: '', expired: false, lastStaffId };
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<MainView>('kedatangan');
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<ClientRecord | null>(null);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [deletingClients, setDeletingClients] = useState<ClientRecord[]>([]);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastVariant, setToastVariant] = useState<'success' | 'warning'>('success');
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(() => {
    try {
      const saved = localStorage.getItem(STAFF_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return normalizeStaffMembers(parsed);
      }
    } catch {
      // Abaikan kesalahan pembacaan localStorage
    }
    return normalizeStaffMembers(DEFAULT_STAFF_MEMBERS);
  });
  const [isSyncingStaff, setIsSyncingStaff] = useState(false);
  const [staffSyncStatus, setStaffSyncStatus] = useState<string | null>(null);

  const initialAuth = useMemo(() => readInitialAuthState(staffMembers), []);
  const [loggedInStaffId, setLoggedInStaffId] = useState<string>(initialAuth.staffId);
  const [lastStaffId, setLastStaffId] = useState<string>(initialAuth.lastStaffId);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<boolean>(initialAuth.expired);
  const lastActivityWriteRef = useRef<number>(Date.now());

  const loggedInStaff = useMemo(
    () => staffMembers.find((s) => s.id === loggedInStaffId) || null,
    [staffMembers, loggedInStaffId]
  );

  const clearAuthSession = useCallback((expired = false) => {
    try {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    } catch {
      // Abaikan
    }
    setLoggedInStaffId('');
    setSessionExpiredNotice(expired);
    setSelectedClient(null);
    setEditingClient(null);
    setDeletingClients([]);
    setIsFormModalOpen(false);
  }, []);

  const handleAppLoginSuccess = useCallback((staff: StaffMember) => {
    const now = Date.now();
    lastActivityWriteRef.current = now;
    try {
      const session: StoredAuthSession = {
        staffId: staff.id,
        loginAt: now,
        lastSeenAt: now,
      };
      localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
      localStorage.setItem(AUTH_LAST_STAFF_KEY, staff.id);
    } catch {
      // Abaikan
    }
    setLastStaffId(staff.id);
    setSessionExpiredNotice(false);
    setLoggedInStaffId(staff.id);
  }, []);

  const loadClients = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchClients();
      setClients(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Tidak dapat terhubung ke server Google Apps Script.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const syncStaffWithServer = useCallback(
    async (pushIfEmpty = false) => {
      setIsSyncingStaff(true);
      try {
        const res = await fetchStaffFromGas();
        if (!res.supported) {
          setStaffSyncStatus(
            'Tersimpan lokal (perbarui Code.gs untuk sinkron tab Data Karyawan)'
          );
          return;
        }
        if (res.staff.length > 0) {
          const normalized = normalizeStaffMembers(res.staff);
          setStaffMembers(normalized);
          try {
            localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(normalized));
          } catch {
            // Abaikan
          }
          setStaffSyncStatus('Tersinkron ke tab Data Karyawan Spreadsheet');
        } else if (pushIfEmpty) {
          const saved = await saveStaffToGas(staffMembers);
          setStaffSyncStatus(
            saved.synced
              ? 'Tersinkron ke tab Data Karyawan Spreadsheet'
              : saved.message
          );
        }
      } catch {
        setStaffSyncStatus('Gagal menyinkronkan Data Karyawan ke server');
      } finally {
        setIsSyncingStaff(false);
      }
    },
    [staffMembers]
  );

  const pushStaffNowToServer = useCallback(async () => {
    setIsSyncingStaff(true);
    try {
      const saved = await saveStaffToGas(staffMembers);
      setStaffSyncStatus(
        saved.synced ? 'Tersinkron ke tab Data Karyawan Spreadsheet' : saved.message
      );
      setToastMessage(
        saved.synced
          ? 'Data karyawan & password berhasil disinkronkan ke tab Data Karyawan Google Spreadsheet.'
          : saved.message
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyinkronkan Data Karyawan ke server.';
      setStaffSyncStatus(msg);
      setToastMessage(msg);
    } finally {
      setIsSyncingStaff(false);
    }
  }, [staffMembers]);

  useEffect(() => {
    void syncStaffWithServer(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loggedInStaff) {
      void loadClients();
    }
  }, [loggedInStaff?.id, loadClients]);

  // Pantau keluar aplikasi / tidak aktif selama 30 menit
  useEffect(() => {
    if (!loggedInStaffId) return;

    const getStoredLastSeen = (): number => {
      try {
        const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
        if (!raw) return 0;
        const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
        return Number(parsed?.lastSeenAt || 0);
      } catch {
        return lastActivityWriteRef.current;
      }
    };

    const writeLastSeen = (now: number) => {
      lastActivityWriteRef.current = now;
      try {
        const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
        const parsed = raw ? (JSON.parse(raw) as Partial<StoredAuthSession>) : {};
        const nextSession: StoredAuthSession = {
          staffId: String(parsed?.staffId || loggedInStaffId),
          loginAt: Number(parsed?.loginAt || now),
          lastSeenAt: now,
        };
        localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(nextSession));
      } catch {
        // Abaikan
      }
    };

    const checkExpirationOrTouch = (shouldTouchIfValid: boolean) => {
      const now = Date.now();
      const storedLastSeen = getStoredLastSeen();
      if (!storedLastSeen || now - storedLastSeen >= SESSION_TIMEOUT_MS) {
        clearAuthSession(true);
        return false;
      }
      if (shouldTouchIfValid) {
        writeLastSeen(now);
      }
      return true;
    };

    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityWriteRef.current < 15000) {
        const storedLastSeen = getStoredLastSeen();
        if (storedLastSeen && now - storedLastSeen >= SESSION_TIMEOUT_MS) {
          clearAuthSession(true);
        }
        return;
      }
      checkExpirationOrTouch(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        checkExpirationOrTouch(true);
      } else if (document.visibilityState === 'visible') {
        checkExpirationOrTouch(true);
      }
    };

    const handleWindowFocus = () => {
      checkExpirationOrTouch(true);
    };

    const handlePageHide = () => {
      checkExpirationOrTouch(true);
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === AUTH_SESSION_STORAGE_KEY && !e.newValue) {
        clearAuthSession(false);
      }
    };

    const intervalId = window.setInterval(() => {
      checkExpirationOrTouch(false);
    }, 30000);

    window.addEventListener('mousedown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('scroll', handleUserActivity, { passive: true });
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    window.addEventListener('storage', handleStorageSync);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('mousedown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      window.removeEventListener('scroll', handleUserActivity);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener('storage', handleStorageSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loggedInStaffId, clearAuthSession]);

  useEffect(() => {
    if (!toastMessage) return;
    const duration = toastVariant === 'warning' ? 10000 : 4500;
    const timer = window.setTimeout(() => {
      setToastMessage(null);
      setToastVariant('success');
    }, duration);
    return () => window.clearTimeout(timer);
  }, [toastMessage, toastVariant]);

  const handleSaveStaff = (next: StaffMember[]) => {
    const normalized = normalizeStaffMembers(next);
    setStaffMembers(normalized);
    try {
      localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Abaikan kesalahan penyimpanan localStorage
    }
    setIsSyncingStaff(true);
    void saveStaffToGas(normalized)
      .then((res) => {
        setStaffSyncStatus(
          res.synced
            ? 'Tersinkron ke tab Data Karyawan Spreadsheet'
            : res.message
        );
      })
      .catch((err) => {
        setStaffSyncStatus(
          err instanceof Error ? err.message : 'Gagal sinkron ke Spreadsheet'
        );
      })
      .finally(() => {
        setIsSyncingStaff(false);
      });
  };

  const handleOpenCreateForm = () => {
    setEditingClient(null);
    setIsFormModalOpen(true);
  };

  const handleEditClient = (client: ClientRecord) => {
    setSelectedClient(null);
    setEditingClient(client);
    setIsFormModalOpen(true);
  };

  const handleRequestDeleteClient = (client: ClientRecord) => {
    setSelectedClient(null);
    setDeletingClients([client]);
  };

  const handleBulkDeleteClients = (targets: ClientRecord[]) => {
    if (targets.length === 0) return;
    setSelectedClient(null);
    setDeletingClients(targets);
  };

  const handleClientsDeleted = async (summaryText: string, deletedList: ClientRecord[]) => {
    setDeletingClients([]);
    const deletedSet = new Set(deletedList);
    setClients((prev) => prev.filter((item) => !deletedSet.has(item)));
    setToastMessage(summaryText);
    await loadClients();
  };

  const handleFormSuccess = async (savedName: string, isEdit = false, photoWarning?: string) => {
    setIsFormModalOpen(false);
    setEditingClient(null);
    if (photoWarning) {
      setToastVariant('warning');
      setToastMessage(photoWarning);
    } else {
      setToastVariant('success');
      setToastMessage(
        isEdit
          ? `Perubahan data klien "${savedName}" berhasil disimpan ke Google Spreadsheet.`
          : `Data klien "${savedName}" berhasil disimpan ke Google Spreadsheet.`
      );
    }
    await loadClients();
  };

  const staffKonselorNames = useMemo(
    () => staffMembers.filter((s) => s.roles.konselor).map((s) => s.name),
    [staffMembers]
  );

  const navButtons: Array<{
    id: MainView;
    label: string;
    icon: typeof ClipboardList;
  }> = [
    { id: 'kedatangan', label: 'Data Klien & Kedatangan', icon: ClipboardList },
    { id: 'bulanan', label: 'Jumlah Klien per Bulan', icon: BarChart3 },
    { id: 'asal', label: 'Asal Kedatangan', icon: MapPin },
    { id: 'spreadsheet', label: 'Tampilan Tabel Spreadsheet', icon: Table },
    { id: 'impor', label: 'Impor File Spreadsheet', icon: FileSpreadsheet },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  if (!loggedInStaff) {
    return (
      <AppLoginScreen
        staffMembers={staffMembers}
        isSyncingStaff={isSyncingStaff}
        defaultStaffId={lastStaffId}
        sessionExpiredNotice={sessionExpiredNotice}
        onLoginSuccess={handleAppLoginSuccess}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased selection:bg-nawasena-100 selection:text-nawasena-900">
      {/* Toast Notification Container */}
      {toastMessage && (
        <div
          role={toastVariant === 'warning' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 max-w-md flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${
            toastVariant === 'warning'
              ? 'bg-amber-600 text-white border-amber-500'
              : 'bg-emerald-700 text-white border-emerald-600'
          }`}
        >
          {toastVariant === 'warning' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => {
              setToastMessage(null);
              setToastVariant('success');
            }}
            aria-label="Tutup notifikasi"
            className="ml-1 opacity-80 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-center py-4 gap-4">
            {/* Brand / Logo */}
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-nawasena-600 to-emerald-700 flex items-center justify-center text-white shadow-md shrink-0">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">
                  Yayasan Rehabilitasi Nawasena Arsa Indonesia
                </h1>
                <p className="text-xs text-slate-500 font-medium truncate">
                  Sistem Informasi Manajemen & Rekam Medis Klien
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
              <div className="inline-flex items-center gap-2 px-3 py-2 text-xs bg-slate-100 border border-slate-200 rounded-xl text-slate-700">
                <ShieldCheck className="w-3.5 h-3.5 text-nawasena-600 shrink-0" />
                <span className="font-semibold text-slate-900 truncate max-w-[120px]">
                  {loggedInStaff.name}
                </span>
                <button
                  type="button"
                  onClick={() => clearAuthSession(false)}
                  title="Keluar dari aplikasi"
                  className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold pl-1.5 border-l border-slate-300"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void loadClients()}
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition shadow-sm disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-4 h-4 text-emerald-600 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">Muat Ulang</span>
              </button>

              <button
                type="button"
                onClick={() => exportClientsToCsv(clients)}
                disabled={clients.length === 0 || isLoading}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition shadow-sm disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span className="hidden md:inline">Unduh Excel (CSV)</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCreateForm}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-nawasena-600 rounded-xl hover:bg-nawasena-700 transition shadow-sm shadow-nawasena-600/20 flex-1 sm:flex-initial whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>Catatan Kedatangan</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Menu Navigasi Utama */}
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3">
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm inline-flex flex-wrap gap-1.5 w-full xl:w-auto">
            {navButtons.map((btn) => {
              const Icon = btn.icon;
              const isActive = activeView === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setActiveView(btn.id)}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm rounded-xl transition whitespace-nowrap ${
                    isActive
                      ? 'font-semibold bg-nawasena-600 text-white shadow-sm'
                      : 'font-medium text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 shadow-sm w-full xl:w-auto justify-between xl:justify-start shrink-0">
            <span className="font-medium text-slate-600">
              {error ? 'Koneksi API terganggu' : 'Terhubung ke Google Apps Script'}
            </span>
            <button
              type="button"
              onClick={() => void loadClients()}
              className="text-emerald-700 font-semibold hover:underline ml-2 whitespace-nowrap"
            >
              Muat Ulang Data
            </button>
          </div>
        </div>

        {/* View 1: Data Klien & Kedatangan */}
        {activeView === 'kedatangan' && (
          <div className="space-y-6">
            <ClientDirectory
              clients={clients}
              isLoading={isLoading}
              error={error}
              onRetry={() => void loadClients()}
              onSelectClient={(c) => setSelectedClient(c)}
              onEditClient={handleEditClient}
              onDeleteClient={handleRequestDeleteClient}
              onBulkDeleteClients={handleBulkDeleteClients}
              onNotify={(msg) => setToastMessage(msg)}
              onOpenForm={handleOpenCreateForm}
            />

            <TarikDataSection
              clients={clients}
              isLoading={isLoading}
              onNotify={(msg) => setToastMessage(msg)}
            />
          </div>
        )}

        {/* View 2: Jumlah Klien per Bulan */}
        {activeView === 'bulanan' && (
          <MonthlySummaryView
            clients={clients}
            staffKonselorNames={staffKonselorNames}
            isLoading={isLoading}
          />
        )}

        {/* View 3: Asal Kedatangan */}
        {activeView === 'asal' && (
          <AsalKedatanganView
            clients={clients}
            isLoading={isLoading}
            onSelectClient={(c) => setSelectedClient(c)}
          />
        )}

        {/* View 4: Tampilan Tabel Spreadsheet */}
        {activeView === 'spreadsheet' && (
          <FullSpreadsheetView
            clients={clients}
            isLoading={isLoading}
            onRefresh={() => void loadClients()}
            onSelectClient={(c) => setSelectedClient(c)}
            onEditClient={handleEditClient}
            onDeleteClient={handleRequestDeleteClient}
            onBulkDeleteClients={handleBulkDeleteClients}
            onNotify={(msg) => setToastMessage(msg)}
          />
        )}

        {/* View 5: Impor File Spreadsheet */}
        {activeView === 'impor' && (
          <SpreadsheetImportView
            existingClients={clients}
            onImportComplete={(summaryText) => {
              setToastMessage(summaryText);
              void loadClients();
            }}
            onNotify={(msg) => setToastMessage(msg)}
          />
        )}

        {/* View 6: Pengaturan */}
        {activeView === 'pengaturan' && (
          <StaffSettingsView
            staffMembers={staffMembers}
            loggedInStaff={loggedInStaff}
            isSyncingStaff={isSyncingStaff}
            staffSyncStatus={staffSyncStatus}
            onSaveStaff={handleSaveStaff}
            onSyncStaffNow={() => void pushStaffNowToServer()}
            onLogoutApp={() => clearAuthSession(false)}
            onNotify={(msg) => setToastMessage(msg)}
            onRefreshClients={() => {
              void loadClients();
              void syncStaffWithServer(true);
            }}
          />
        )}
      </main>

      {/* Modal 1: Form Catatan Kedatangan / Edit Klien */}
      <ClientFormModal
        isOpen={isFormModalOpen}
        editingClient={editingClient}
        existingClients={clients}
        staffMembers={staffMembers}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingClient(null);
        }}
        onStepSynced={() => void loadClients()}
        onSuccess={(name, isEdit, photoWarning) =>
          void handleFormSuccess(name, isEdit, photoWarning)
        }
      />

      {/* Modal 2: Detail Lengkap 54 Kolom */}
      <ClientDetailModal
        client={selectedClient}
        onEditClient={handleEditClient}
        onDeleteClient={handleRequestDeleteClient}
        onClose={() => setSelectedClient(null)}
      />

      {/* Modal 3: Konfirmasi Hapus Klien (Satuan / Massal) */}
      <DeleteClientModal
        clients={deletingClients}
        onClose={() => setDeletingClients([])}
        onDeleted={(summaryText, deleted) => void handleClientsDeleted(summaryText, deleted)}
      />
    </div>
  );
}
