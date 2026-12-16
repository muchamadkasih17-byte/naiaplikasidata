/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  Download,
  LayoutDashboard,
  LogOut,
  MapPin,
  RefreshCw,
  Settings,
  Table,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { ClientRecord } from './types/client';
import {
  fetchClientsWithNotifications,
  fetchStaffFromGas,
  saveStaffToGas,
  uploadBrandLogoToGas,
  uploadStaffAvatarToGas,
} from './services/api';
import {
  addEarlyDischargeNotification,
  addStaffAssignmentNotification,
  canStaffEditClient,
  dismissEarlyDischargeNotification,
  dismissStaffAssignmentNotification,
  exportClientsToCsv,
  formatCellValue,
  getEarlyDischargeAlertsForMasterAdmin,
  getPendingStaffClientTasks,
  getStoredBrandLogo,
  getStoredStaffAvatars,
  isClientDischarged,
  isClientFilledByAccount,
  recordLocalClientOwnership,
  replaceStoredStaffAvatars,
  saveStoredBrandLogo,
  saveStoredStaffAvatar,
  syncDischargeSnapshotAndDetectNew,
} from './utils/helpers';
import { AppLoginScreen } from './components/AppLoginScreen';
import { BrandLogoImage } from './components/BrandLogoImage';
import { StaffAvatar } from './components/StaffAvatar';
import { ClientDirectory } from './components/ClientDirectory';
import { ClientFormModal } from './components/ClientFormModal';
import { ClientDetailModal } from './components/ClientDetailModal';
import { DeleteClientModal } from './components/DeleteClientModal';
import { MonthlySummaryView } from './components/MonthlySummaryView';
import { ArrivalDischargeChartsView } from './components/ArrivalDischargeChartsView';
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

type MainView = 'dashboard' | 'klien' | 'notifikasi' | 'laporan' | 'impor' | 'pengaturan';
type KlienSubView = 'daftar' | 'spreadsheet';
type LaporanSubView = 'diagram' | 'bulanan' | 'asal' | 'tarik';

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
  const [activeView, setActiveView] = useState<MainView>('dashboard');
  const [klienSubView, setKlienSubView] = useState<KlienSubView>('daftar');
  const [laporanSubView, setLaporanSubView] = useState<LaporanSubView>('diagram');
  const [loginPopupMode, setLoginPopupMode] = useState<'blue' | 'red' | null>(null);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<ClientRecord | null>(null);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [formInitialTab, setFormInitialTab] = useState<1 | 2 | 3 | 4 | 5 | undefined>(
    undefined
  );
  const [deletingClients, setDeletingClients] = useState<ClientRecord[]>([]);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [notifTick, setNotifTick] = useState(0);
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
  const [brandLogo, setBrandLogo] = useState<string | null>(() => getStoredBrandLogo());
  const [staffAvatars, setStaffAvatars] = useState<Record<string, string>>(() =>
    getStoredStaffAvatars()
  );

  const initialAuth = useMemo(() => readInitialAuthState(staffMembers), []);
  const [loggedInStaffId, setLoggedInStaffId] = useState<string>(initialAuth.staffId);
  const [lastStaffId, setLastStaffId] = useState<string>(initialAuth.lastStaffId);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<boolean>(initialAuth.expired);
  const lastActivityWriteRef = useRef<number>(Date.now());
  const viewHistoryRef = useRef<MainView[]>([]);
  const formBackHandlerRef = useRef<(() => boolean) | null>(null);
  const lastRootBackRef = useRef<number>(0);
  const hasPushedSentinelRef = useRef<boolean>(false);
  const lastNotifiedLoginRef = useRef<string>('');
  const shownLoginPopupStaffRef = useRef<string>('');
  const prevKnownAlertKeysRef = useRef<Set<string> | null>(null);
  const lastClientFetchAtRef = useRef<number>(0);
  const [loadedForStaffId, setLoadedForStaffId] = useState<string>('');

  const loggedInStaff = useMemo(
    () => staffMembers.find((s) => s.id === loggedInStaffId) || null,
    [staffMembers, loggedInStaffId]
  );

  const loggedInStaffIdRef = useRef<string>(loggedInStaffId);
  loggedInStaffIdRef.current = loggedInStaffId;

  const isSuperAdmin = Boolean(loggedInStaff?.roles.masterAdmin);

  const pendingTasks = useMemo(
    () => getPendingStaffClientTasks(loggedInStaff, clients),
    [loggedInStaff, clients, notifTick]
  );

  const earlyDischargeAlerts = useMemo(
    () => getEarlyDischargeAlertsForMasterAdmin(loggedInStaff, clients),
    [loggedInStaff, clients, notifTick]
  );

  const totalNotificationCount = isSuperAdmin
    ? earlyDischargeAlerts.length
    : pendingTasks.length;

  const canEditClient = useCallback(
    (client: ClientRecord) => canStaffEditClient(client, loggedInStaff),
    [loggedInStaff]
  );

  const pushBackHistory = useCallback(() => {
    try {
      window.history.pushState({ nawasenaApp: true, ts: Date.now() }, '');
      hasPushedSentinelRef.current = true;
    } catch {
      // Abaikan jika browser membatasi history API
    }
  }, []);

  const registerFormBackHandler = useCallback((handler: (() => boolean) | null) => {
    formBackHandlerRef.current = handler;
  }, []);

  const activeViewRef = useRef<MainView>(activeView);
  activeViewRef.current = activeView;
  const isFormModalOpenRef = useRef<boolean>(isFormModalOpen);
  isFormModalOpenRef.current = isFormModalOpen;
  const selectedClientRef = useRef<ClientRecord | null>(selectedClient);
  selectedClientRef.current = selectedClient;
  const deletingCountRef = useRef<number>(deletingClients.length);
  deletingCountRef.current = deletingClients.length;
  const isSuperAdminRef = useRef<boolean>(isSuperAdmin);
  isSuperAdminRef.current = isSuperAdmin;
  const staffMembersRef = useRef<StaffMember[]>(staffMembers);
  staffMembersRef.current = staffMembers;

  const clearAuthSession = useCallback((expired = false) => {
    try {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    } catch {
      // Abaikan
    }
    viewHistoryRef.current = [];
    hasPushedSentinelRef.current = false;
    lastNotifiedLoginRef.current = '';
    shownLoginPopupStaffRef.current = '';
    prevKnownAlertKeysRef.current = null;
    setLoginPopupMode(null);
    setLoadedForStaffId('');
    setLoggedInStaffId('');
    setSessionExpiredNotice(expired);
    setSelectedClient(null);
    setEditingClient(null);
    setFormInitialTab(undefined);
    setDeletingClients([]);
    setIsFormModalOpen(false);
  }, []);

  const handleAppLoginSuccess = useCallback(
    (staff: StaffMember) => {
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
      viewHistoryRef.current = [];
      lastNotifiedLoginRef.current = '';
      shownLoginPopupStaffRef.current = '';
      prevKnownAlertKeysRef.current = null;
      setLoginPopupMode(null);
      setLoadedForStaffId('');
      setActiveView('dashboard');
      setKlienSubView('daftar');
      setLaporanSubView('diagram');
      setLastStaffId(staff.id);
      setSessionExpiredNotice(false);
      setLoggedInStaffId(staff.id);
      pushBackHistory();
    },
    [pushBackHistory]
  );

  const loadClients = useCallback(async (silent = false) => {
    const activeStaffAtStart = loggedInStaffIdRef.current;
    if (!silent) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const { clients: data, dischargeNotifications } =
        await fetchClientsWithNotifications();
      lastClientFetchAtRef.current = Date.now();
      syncDischargeSnapshotAndDetectNew(data, dischargeNotifications);
      setClients(data);
      setNotifTick((v) => v + 1);
      if (activeStaffAtStart) {
        setLoadedForStaffId(activeStaffAtStart);
      }
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : 'Tidak dapat terhubung ke server Google Apps Script.'
        );
      }
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  const syncStaffWithServer = useCallback(async (pushIfEmpty = false) => {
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

        const syncedAvatars: Record<string, string> = {};
        normalized.forEach((s) => {
          if (s.fotoProfil) {
            syncedAvatars[s.id] = s.fotoProfil;
          }
        });
        replaceStoredStaffAvatars(syncedAvatars);
        setStaffAvatars(syncedAvatars);

        if (typeof res.brandLogoUrl === 'string') {
          if (res.brandLogoUrl) {
            saveStoredBrandLogo(res.brandLogoUrl);
            setBrandLogo(res.brandLogoUrl);
          } else {
            saveStoredBrandLogo(null);
            setBrandLogo(null);
          }
        }
        setStaffSyncStatus('Tersinkron ke tab Data Karyawan Spreadsheet');
      } else if (pushIfEmpty) {
        const saved = await saveStaffToGas(staffMembersRef.current);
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
  }, []);

  const pushStaffNowToServer = useCallback(async () => {
    setIsSyncingStaff(true);
    try {
      const saved = await saveStaffToGas(staffMembers);
      setStaffSyncStatus(
        saved.synced ? 'Tersinkron ke tab Data Karyawan Spreadsheet' : saved.message
      );
      setToastVariant(saved.synced ? 'success' : 'warning');
      setToastMessage(
        saved.synced
          ? 'Data karyawan & password berhasil disinkronkan ke tab Data Karyawan Google Spreadsheet.'
          : saved.message
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyinkronkan Data Karyawan ke server.';
      setStaffSyncStatus(msg);
      setToastVariant('warning');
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
      void syncStaffWithServer(false);
    }
  }, [loggedInStaff?.id, loadClients, syncStaffWithServer]);

  // Sinkronkan data berkala & saat tab kembali aktif agar notifikasi kepulangan dari konselor & foto staf segera muncul
  useEffect(() => {
    if (!loggedInStaffId) return;

    const triggerSilentSync = () => {
      if (isFormModalOpenRef.current) return;
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastClientFetchAtRef.current < 15000) return;
      void loadClients(true);
      void syncStaffWithServer(false);
    };

    const intervalId = window.setInterval(() => {
      if (isFormModalOpenRef.current) return;
      if (document.visibilityState === 'hidden') return;
      void loadClients(true);
      void syncStaffWithServer(false);
    }, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentSync();
      }
    };

    window.addEventListener('focus', triggerSilentSync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', triggerSilentSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loggedInStaffId, loadClients]);

  // Tampilkan Pop-up Biru (Konselor) / Pop-up Merah (Admin < 23 hari) saat login pertama kali,
  // serta notifikasi real-time jika ada data baru masuk saat aplikasi terbuka
  useEffect(() => {
    if (!loggedInStaff || isLoading) return;
    if (loadedForStaffId !== loggedInStaff.id) return;

    const currentAlertKeys = new Set<string>([
      ...earlyDischargeAlerts.map((a) => `early:${a.clientKey}`),
      ...pendingTasks.map((t) => `task:${t.notificationId}`),
    ]);

    if (lastNotifiedLoginRef.current !== loggedInStaff.id) {
      lastNotifiedLoginRef.current = loggedInStaff.id;
      prevKnownAlertKeysRef.current = currentAlertKeys;

      if (shownLoginPopupStaffRef.current !== loggedInStaff.id) {
        shownLoginPopupStaffRef.current = loggedInStaff.id;
        if (!isSuperAdmin && pendingTasks.length > 0) {
          setLoginPopupMode('blue');
        } else if (isSuperAdmin && earlyDischargeAlerts.length > 0) {
          setLoginPopupMode('red');
        }
      }
      return;
    }

    const prevKeys = prevKnownAlertKeysRef.current;
    prevKnownAlertKeysRef.current = currentAlertKeys;
    if (!prevKeys) return;

    const newlyAddedEarly = earlyDischargeAlerts.find(
      (a) => !prevKeys.has(`early:${a.clientKey}`)
    );
    const newlyAddedTask = pendingTasks.find(
      (t) => !prevKeys.has(`task:${t.notificationId}`)
    );

    if (newlyAddedEarly) {
      setToastVariant('warning');
      setToastMessage(
        `${newlyAddedEarly.clientName} dipulangkan oleh Konselor ${newlyAddedEarly.dischargedByName} pada hari ke-${newlyAddedEarly.daysCount} - Belum sampai 23 hari.`
      );
    } else if (newlyAddedTask) {
      setToastVariant('warning');
      setToastMessage(
        `Klien baru untuk Anda: "${newlyAddedTask.clientName}" dibagi oleh Admin ${newlyAddedTask.assignedBy}.`
      );
    }
  }, [
    loggedInStaff,
    isSuperAdmin,
    isLoading,
    loadedForStaffId,
    pendingTasks,
    earlyDischargeAlerts,
  ]);

  // Pastikan Staf biasa tidak bisa membuka tab impor khusus Master Admin
  useEffect(() => {
    if (loggedInStaff && !isSuperAdmin && activeView === 'impor') {
      setActiveView('dashboard');
    }
    if (loggedInStaff && !isSuperAdmin && laporanSubView !== 'diagram') {
      setLaporanSubView('diagram');
    }
    if (loggedInStaff && !isSuperAdmin && klienSubView !== 'daftar') {
      setKlienSubView('daftar');
    }
  }, [loggedInStaff, isSuperAdmin, activeView, laporanSubView, klienSubView]);

  // Tangani tombol Back / gestur geser kembali di HP agar kembali ke bagian sebelumnya
  useEffect(() => {
    if (!loggedInStaff) return;

    if (!hasPushedSentinelRef.current) {
      pushBackHistory();
    }

    const ensureSentinelOnFirstTouch = () => {
      if (!hasPushedSentinelRef.current) {
        pushBackHistory();
      }
    };

    const handlePopState = () => {
      if (deletingCountRef.current > 0) {
        setDeletingClients([]);
        pushBackHistory();
        return;
      }

      if (isFormModalOpenRef.current) {
        if (formBackHandlerRef.current) {
          formBackHandlerRef.current();
        } else {
          setIsFormModalOpen(false);
          setEditingClient(null);
        }
        pushBackHistory();
        return;
      }

      if (selectedClientRef.current) {
        setSelectedClient(null);
        pushBackHistory();
        return;
      }

      while (viewHistoryRef.current.length > 0) {
        const prevView = viewHistoryRef.current.pop();
        if (!prevView) continue;
        const allowedForRole = isSuperAdminRef.current || prevView !== 'impor';
        if (allowedForRole && prevView !== activeViewRef.current) {
          setActiveView(prevView);
          pushBackHistory();
          return;
        }
      }

      if (activeViewRef.current !== 'dashboard') {
        setActiveView('dashboard');
        pushBackHistory();
        return;
      }

      const now = Date.now();
      if (now - lastRootBackRef.current < 2500) {
        return;
      }
      lastRootBackRef.current = now;
      pushBackHistory();
      setToastVariant('success');
      setToastMessage('Tekan Kembali sekali lagi untuk keluar dari aplikasi.');
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pointerdown', ensureSentinelOnFirstTouch, { passive: true });
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pointerdown', ensureSentinelOnFirstTouch);
    };
  }, [loggedInStaff, pushBackHistory]);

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

  const handleSaveStaff = async (next: StaffMember[]): Promise<void> => {
    const normalized = normalizeStaffMembers(next);
    staffMembersRef.current = normalized;
    setStaffMembers(normalized);
    try {
      localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Abaikan kesalahan penyimpanan localStorage
    }
    setIsSyncingStaff(true);
    try {
      const res = await saveStaffToGas(normalized);
      setStaffSyncStatus(
        res.synced
          ? 'Tersinkron ke tab Data Karyawan Spreadsheet'
          : res.message
      );
    } catch (err) {
      setStaffSyncStatus(
        err instanceof Error ? err.message : 'Gagal sinkron ke Spreadsheet'
      );
    } finally {
      setIsSyncingStaff(false);
    }
  };

  const handleSelectView = (nextView: MainView) => {
    if (nextView === activeView) return;
    if (!isSuperAdmin && nextView === 'impor') {
      setToastVariant('warning');
      setToastMessage('Menu Upload Data Dari Luar hanya dapat diakses oleh Master Admin.');
      return;
    }
    const hist = viewHistoryRef.current;
    if (hist[hist.length - 1] !== activeView) {
      hist.push(activeView);
      if (hist.length > 20) hist.shift();
    }
    pushBackHistory();
    setActiveView(nextView);
  };

  const handleOpenCreateForm = () => {
    if (!isSuperAdmin) return;
    pushBackHistory();
    setEditingClient(null);
    setFormInitialTab(1);
    setIsFormModalOpen(true);
  };

  const handleOpenDetailClient = (client: ClientRecord) => {
    if (!isSuperAdmin && !canEditClient(client)) {
      setToastVariant('warning');
      setToastMessage(
        'Akses terbatas: Hanya Master Admin, Konselor terpilih, atau Asisten Konselor terpilih yang dapat melihat detail klien ini.'
      );
      return;
    }
    pushBackHistory();
    setSelectedClient(client);
  };

  const handleEditClient = (client: ClientRecord, targetTab?: 1 | 2 | 3 | 4 | 5) => {
    if (!canEditClient(client)) {
      setToastVariant('warning');
      setToastMessage(
        'Akses terbatas: Hanya Master Admin, Konselor yang dipilih, atau Asisten Konselor yang ditunjuk yang dapat mengedit data klien ini.'
      );
      return;
    }
    pushBackHistory();
    setSelectedClient(null);
    setEditingClient(client);
    setFormInitialTab(targetTab);
    setIsFormModalOpen(true);
  };

  const handleRequestDeleteClient = (client: ClientRecord) => {
    if (!isSuperAdmin) {
      setToastVariant('warning');
      setToastMessage('Akses ditolak: Hanya Master Admin yang dapat menghapus data klien.');
      return;
    }
    pushBackHistory();
    setSelectedClient(null);
    setDeletingClients([client]);
  };

  const handleBulkDeleteClients = (targets: ClientRecord[]) => {
    if (!isSuperAdmin || targets.length === 0) {
      setToastVariant('warning');
      setToastMessage('Akses ditolak: Hanya Master Admin yang dapat menghapus data klien.');
      return;
    }
    pushBackHistory();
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

  const handleFormSuccess = async (
    savedName: string,
    isEdit = false,
    photoWarning?: string,
    customSuccessMessage?: string
  ) => {
    setIsFormModalOpen(false);
    setEditingClient(null);
    setFormInitialTab(undefined);
    if (photoWarning) {
      setToastVariant('warning');
      setToastMessage(photoWarning);
    } else {
      setToastVariant('success');
      setToastMessage(
        customSuccessMessage ||
          (isEdit
            ? `Perubahan data klien "${savedName}" berhasil disimpan ke Google Spreadsheet.`
            : `Data klien "${savedName}" berhasil disimpan ke Google Spreadsheet.`)
      );
    }
    await loadClients();
  };

  const handleUpdateBrandLogo = async (nextLogo: string | null) => {
    try {
      saveStoredBrandLogo(nextLogo);
      setBrandLogo(nextLogo);
    } catch (err) {
      setToastVariant('warning');
      setToastMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan logo yayasan ke browser.'
      );
      return;
    }

    try {
      if (!nextLogo) {
        const res = await uploadBrandLogoToGas({
          uploadedByName: loggedInStaff?.name || 'Master Admin',
          remove: true,
        });
        setToastVariant('success');
        setToastMessage(res.message || 'Logo yayasan dikembalikan ke ikon bawaan aplikasi.');
        return;
      }

      const isPng = nextLogo.startsWith('data:image/png');
      const isWebp = nextLogo.startsWith('data:image/webp');
      const ext = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
      const mimeType = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';
      const uploadRes = await uploadBrandLogoToGas({
        uploadedByName: loggedInStaff?.name || 'Master Admin',
        fileName: `Logo_Yayasan_Nawasena_${Date.now()}.${ext}`,
        mimeType,
        fotoBase64: nextLogo,
      });

      if (uploadRes.supported && uploadRes.logoUrl) {
        saveStoredBrandLogo(uploadRes.logoUrl);
        setBrandLogo(uploadRes.logoUrl);
        setToastVariant('success');
        setToastMessage(uploadRes.message);
      } else {
        setToastVariant('warning');
        setToastMessage(uploadRes.message);
      }
    } catch (err) {
      setToastVariant('warning');
      setToastMessage(
        err instanceof Error
          ? `Logo aktif di perangkat ini, namun gagal unggah ke Drive: ${err.message}`
          : 'Logo aktif di perangkat ini, namun gagal sinkron ke Google Drive.'
      );
    }
  };

  const handleUpdateStaffAvatar = async (staffId: string, nextAvatar: string | null) => {
    const currentList = staffMembersRef.current;
    const targetStaff = currentList.find((s) => s.id === staffId);
    const staffName = targetStaff?.name || 'Pegawai';

    if (!nextAvatar) {
      try {
        const updatedAvatars = saveStoredStaffAvatar(staffId, null);
        setStaffAvatars(updatedAvatars);
      } catch {
        // Abaikan error hapus cache lokal
      }
      const nextStaffList = normalizeStaffMembers(
        currentList.map((s) => (s.id === staffId ? { ...s, fotoProfil: undefined } : s))
      );
      setStaffMembers(nextStaffList);
      try {
        localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(nextStaffList));
      } catch {
        // Abaikan
      }
      try {
        const removeRes = await uploadStaffAvatarToGas({
          staffId,
          staffName,
          remove: true,
        });
        if (!removeRes.supported) {
          await saveStaffToGas(nextStaffList).catch(() => undefined);
          setToastVariant('warning');
          setToastMessage(
            `Foto profil "${staffName}" dihapus di daftar, namun perbarui Code.gs & Deploy Versi Baru agar file di Drive ikut terhapus.`
          );
          return;
        }
        setToastVariant('success');
        setToastMessage(
          removeRes.message ||
            `Foto profil "${staffName}" berhasil dihapus untuk semua akun staf.`
        );
      } catch (err) {
        await saveStaffToGas(nextStaffList).catch(() => undefined);
        setToastVariant('warning');
        setToastMessage(
          err instanceof Error
            ? `Foto profil "${staffName}" dihapus dari daftar, namun gagal menghapus file di Drive: ${err.message}`
            : `Foto profil "${staffName}" dihapus dari daftar.`
        );
      }
      return;
    }

    try {
      const updatedAvatars = saveStoredStaffAvatar(staffId, nextAvatar);
      setStaffAvatars(updatedAvatars);
    } catch (err) {
      setToastVariant('warning');
      setToastMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan foto profil pegawai ke browser.'
      );
      return;
    }

    // Perbarui state lokal & daftar staff dulu agar langsung terlihat & tersinkron
    const applyAvatarToStaffList = (photoValue: string, alsoSaveSheet: boolean) => {
      setStaffMembers((prev) => {
        const nextList = normalizeStaffMembers(
          prev.map((s) => (s.id === staffId ? { ...s, fotoProfil: photoValue } : s))
        );
        try {
          localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(nextList));
        } catch {
          // Abaikan
        }
        if (alsoSaveSheet) {
          void saveStaffToGas(nextList).catch(() => {
            // Abaikan error latar belakang
          });
        }
        return nextList;
      });
    };

    applyAvatarToStaffList(nextAvatar, false);

    try {
      const safeName =
        staffName
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'Pegawai';
      const isWebp = nextAvatar.startsWith('data:image/webp');
      const uploadRes = await uploadStaffAvatarToGas({
        staffId,
        staffName,
        fileName: `Profil_${safeName}_${staffId}.${isWebp ? 'webp' : 'jpg'}`,
        mimeType: isWebp ? 'image/webp' : 'image/jpeg',
        fotoBase64: nextAvatar,
      });

      if (uploadRes.supported && uploadRes.fotoUrl) {
        applyAvatarToStaffList(uploadRes.fotoUrl, true);
        try {
          const syncedAvatars = saveStoredStaffAvatar(staffId, uploadRes.fotoUrl);
          setStaffAvatars(syncedAvatars);
        } catch {
          // Abaikan
        }
        setToastVariant('success');
        setToastMessage(`${uploadRes.message} Foto langsung tampil untuk staf lainnya.`);
      } else {
        // Tetap simpan avatar terkompresi ke tab Data Karyawan agar staf lain tetap melihatnya
        applyAvatarToStaffList(nextAvatar, true);
        setToastVariant('success');
        setToastMessage(
          `Foto profil "${staffName}" tersimpan & disinkronkan ke tab Data Karyawan untuk staf lainnya.`
        );
      }
    } catch (err) {
      applyAvatarToStaffList(nextAvatar, true);
      setToastVariant('warning');
      setToastMessage(
        err instanceof Error
          ? `Foto tersimpan, namun unggah ke Drive gagal (${err.message}).`
          : 'Foto tersimpan, namun gagal unggah ke Drive.'
      );
    }
  };

  const staffKonselorNames = useMemo(
    () => staffMembers.filter((s) => s.roles.konselor).map((s) => s.name),
    [staffMembers]
  );

  const sidebarNavItems: Array<{
    id: MainView;
    label: string;
    icon: typeof LayoutDashboard;
    badgeCount?: number;
  }> = useMemo(
    () => [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'klien', label: 'Klien', icon: Users },
      {
        id: 'notifikasi',
        label: 'Notifikasi',
        icon: Bell,
        badgeCount: totalNotificationCount > 0 ? totalNotificationCount : undefined,
      },
      { id: 'laporan', label: 'Laporan', icon: BarChart3 },
      { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
    ],
    [totalNotificationCount]
  );

  const mobileBottomNavItems = useMemo(
    () => sidebarNavItems.filter((item) => item.id !== 'pengaturan'),
    [sidebarNavItems]
  );

  if (!loggedInStaff) {
    return (
      <AppLoginScreen
        staffMembers={staffMembers}
        isSyncingStaff={isSyncingStaff}
        defaultStaffId={lastStaffId}
        sessionExpiredNotice={sessionExpiredNotice}
        brandLogo={brandLogo}
        staffAvatars={staffAvatars}
        onLoginSuccess={handleAppLoginSuccess}
      />
    );
  }

  const loggedInStaffAvatar = staffAvatars[loggedInStaff.id] || loggedInStaff.fotoProfil;
  const firstPendingTask = pendingTasks[0] || null;
  const firstEarlyAlert = earlyDischargeAlerts[0] || null;

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-800 font-sans antialiased selection:bg-teal-100 selection:text-teal-900">
      {/* Toast Notification Container */}
      {toastMessage && (
        <div
          role={toastVariant === 'warning' ? 'alert' : 'status'}
          className={`fixed bottom-20 md:bottom-5 right-4 sm:right-5 z-50 max-w-md flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${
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

      {/* Top Dark Teal Header */}
      <header className="bg-teal-900 text-white sticky top-0 z-40 border-b border-teal-800/80 shadow-sm h-14 sm:h-16">
        <div className="h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <BrandLogoImage
              logo={brandLogo}
              alt="Logo Yayasan Rehabilitasi Nawasena Arsa Indonesia"
              wrapperClassName="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white p-0.5 flex items-center justify-center shadow-xs shrink-0 overflow-hidden"
              fallbackWrapperClassName="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-teal-700 border border-teal-600 flex items-center justify-center text-white shadow-xs shrink-0"
              iconClassName="w-5 h-5"
            />
            <div className="min-w-0">
              <h1 className="text-xs sm:text-base font-bold text-white leading-tight truncate">
                NAI - Yayasan Rehabilitasi Nawasena Arsa Indonesia
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectView('notifikasi')}
              title="Buka Notifikasi"
              aria-label="Buka Notifikasi"
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-teal-800/80 hover:bg-teal-700 border border-teal-700 text-white transition"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
              {totalNotificationCount > 0 && (
                <span
                  className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs ${
                    isSuperAdmin
                      ? 'bg-rose-500 text-white'
                      : 'bg-blue-500 text-white'
                  }`}
                >
                  {totalNotificationCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectView('pengaturan')}
              title={`${loggedInStaff.name} - Buka Pengaturan`}
              className="inline-flex items-center gap-2 pl-1.5 pr-2 sm:pr-3 py-1 rounded-xl bg-teal-800/80 hover:bg-teal-700 border border-teal-700 transition text-left"
            >
              <StaffAvatar
                foto={loggedInStaffAvatar}
                name={loggedInStaff.name}
                sizeClass="w-7 h-7 sm:w-8 sm:h-8"
                textClass="text-[11px]"
                className="border border-teal-200/70 shadow-xs"
              />
              <div className="hidden sm:block min-w-0">
                <p className="text-xs font-semibold text-white truncate max-w-[120px] leading-tight">
                  {loggedInStaff.name}
                </p>
                <p className="text-[10px] text-teal-200 leading-tight">
                  {isSuperAdmin ? 'Master Admin' : 'Konselor'}
                </p>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Laptop Left Sidebar (Dark Teal) */}
      <aside
        aria-label="Navigasi Utama Laptop"
        className="hidden md:flex md:w-60 md:flex-col md:fixed md:top-16 md:bottom-0 md:left-0 bg-teal-900 text-white z-30 border-r border-teal-800/80"
      >
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {sidebarNavItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeView === item.id || (activeView === 'impor' && item.id === 'dashboard');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectView(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm transition ${
                  isActive
                    ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                    : 'text-teal-100 hover:bg-teal-800/80 font-medium'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badgeCount !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                      isSuperAdmin
                        ? 'bg-rose-500 text-white'
                        : 'bg-blue-500 text-white'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-teal-800/80 space-y-2">
          <button
            type="button"
            onClick={() => {
              void loadClients();
              void syncStaffWithServer(false);
            }}
            disabled={isLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-teal-100 bg-teal-800/70 hover:bg-teal-800 rounded-xl transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Memuat...' : 'Muat Ulang Data'}</span>
          </button>
          <button
            type="button"
            onClick={() => clearAuthSession(false)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-100 bg-rose-900/50 hover:bg-rose-800 rounded-xl transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="md:pl-60 pb-20 md:pb-8">
        <main className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
          {/* Screen 1: Dashboard */}
          {activeView === 'dashboard' && (
            <ClientDirectory
              clients={clients}
              isLoading={isLoading}
              error={error}
              isSuperAdmin={isSuperAdmin}
              loggedInStaffName={loggedInStaff.name}
              canEditClient={canEditClient}
              canViewDetailClient={(client) =>
                isSuperAdmin ||
                canEditClient(client) ||
                isClientFilledByAccount(client, loggedInStaff)
              }
              isClientInCardsView={(client) => isClientFilledByAccount(client, loggedInStaff)}
              onRetry={() => void loadClients()}
              onSelectClient={handleOpenDetailClient}
              onEditClient={handleEditClient}
              onDeleteClient={handleRequestDeleteClient}
              onBulkDeleteClients={handleBulkDeleteClients}
              onNotify={(msg) => setToastMessage(msg)}
              onOpenForm={handleOpenCreateForm}
              onOpenUpload={isSuperAdmin ? () => handleSelectView('impor') : undefined}
            />
          )}

          {/* Klien Directory & Tabel Lengkap */}
          {activeView === 'klien' && (
            <div className="space-y-4">
              {isSuperAdmin && (
                <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs inline-flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setKlienSubView('daftar')}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm rounded-xl transition ${
                      klienSubView === 'daftar'
                        ? 'font-semibold bg-teal-800 text-white shadow-xs'
                        : 'font-medium text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Daftar Klien</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setKlienSubView('spreadsheet')}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm rounded-xl transition ${
                      klienSubView === 'spreadsheet'
                        ? 'font-semibold bg-teal-800 text-white shadow-xs'
                        : 'font-medium text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Table className="w-4 h-4" />
                    <span>Tabel Lengkap Spreadsheet</span>
                  </button>
                </div>
              )}

              {(!isSuperAdmin || klienSubView === 'daftar') && (
                <ClientDirectory
                  clients={clients}
                  isLoading={isLoading}
                  error={error}
                  isSuperAdmin={isSuperAdmin}
                  loggedInStaffName={loggedInStaff.name}
                  canEditClient={canEditClient}
                  canViewDetailClient={(client) =>
                    isSuperAdmin ||
                    canEditClient(client) ||
                    isClientFilledByAccount(client, loggedInStaff)
                  }
                  isClientInCardsView={(client) => isClientFilledByAccount(client, loggedInStaff)}
                  onRetry={() => void loadClients()}
                  onSelectClient={handleOpenDetailClient}
                  onEditClient={handleEditClient}
                  onDeleteClient={handleRequestDeleteClient}
                  onBulkDeleteClients={handleBulkDeleteClients}
                  onNotify={(msg) => setToastMessage(msg)}
                  onOpenForm={handleOpenCreateForm}
                  onOpenUpload={isSuperAdmin ? () => handleSelectView('impor') : undefined}
                />
              )}

              {isSuperAdmin && klienSubView === 'spreadsheet' && (
                <FullSpreadsheetView
                  clients={clients}
                  isLoading={isLoading}
                  onRefresh={() => void loadClients()}
                  onSelectClient={handleOpenDetailClient}
                  onEditClient={handleEditClient}
                  onDeleteClient={handleRequestDeleteClient}
                  onBulkDeleteClients={handleBulkDeleteClients}
                  onNotify={(msg) => setToastMessage(msg)}
                />
              )}
            </div>
          )}

          {/* Pusat Notifikasi */}
          {activeView === 'notifikasi' && (
            <div className="space-y-4">
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-900 text-white flex items-center justify-center shrink-0">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      Notifikasi
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isSuperAdmin
                        ? 'Menampilkan pemberitahuan khusus klien pulang cepat (< 23 hari).'
                        : 'Menampilkan daftar klien baru yang dibagi oleh Master Admin.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadClients()}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>Perbarui</span>
                </button>
              </div>

              {/* Notifikasi Konselor: Klien Baru (Biru) */}
              {pendingTasks.length > 0 && (
                <section className="space-y-3" aria-label="Notifikasi Klien Baru Untuk Konselor">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-blue-900">
                      Klien Baru Untuk Kamu ({pendingTasks.length})
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pendingTasks.map((task) => {
                      const tglDisplay =
                        formatCellValue(task.tanggalKedatangan, true) || '-';
                      return (
                        <div
                          key={task.notificationId}
                          className="bg-white border border-blue-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[11px] font-bold">
                              Klien Baru
                            </span>
                            <p className="text-sm font-bold text-slate-900">
                              {task.clientName}
                            </p>
                            <p className="text-xs text-slate-600">
                              Dibagi oleh Admin <span className="font-semibold">{task.assignedBy}</span>
                            </p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {task.noRekamMedis || 'Belum ada No. RM'} · Datang: {tglDisplay}
                            </p>
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => {
                                dismissStaffAssignmentNotification(loggedInStaff.name, task.client);
                                setNotifTick((v) => v + 1);
                              }}
                              className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                            >
                              Tutup
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditClient(task.client, 2)}
                              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition"
                            >
                              Lihat Klien
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Notifikasi Admin: Pulang Cepat < 23 Hari (Merah) */}
              {isSuperAdmin && earlyDischargeAlerts.length > 0 && (
                <section className="space-y-3" aria-label="Notifikasi Klien Dipulangkan Cepat">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-rose-900">
                      Klien Dipulangkan Cepat ({earlyDischargeAlerts.length})
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {earlyDischargeAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className="bg-white border border-rose-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[11px] font-bold">
                              Pulang Cepat
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-mono text-[11px] font-bold tabular-nums">
                              Hari ke-{alert.daysCount}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900">
                            {alert.clientName}
                          </p>
                          <p className="text-xs text-slate-600">
                            Dipulangkan oleh Konselor{' '}
                            <span className="font-semibold">{alert.dischargedByName || alert.konselorName}</span>{' '}
                            pada hari ke-{alert.daysCount} - Belum sampai 23 hari.
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {alert.noRekamMedis || 'Tanpa No. RM'} · Pulang:{' '}
                            {formatCellValue(alert.tanggalKepulangan, true) || alert.tanggalKepulangan}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              dismissEarlyDischargeNotification(alert.client, loggedInStaff.id);
                              setNotifTick((v) => v + 1);
                            }}
                            className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                          >
                            Tutup
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditClient(alert.client, 2)}
                            className="px-3 py-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition"
                          >
                            Lengkapi Tgl Rekom
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDetailClient(alert.client)}
                            className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition"
                          >
                            Lihat Detail
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {pendingTasks.length === 0 && earlyDischargeAlerts.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2 shadow-xs">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">
                    Belum ada notifikasi baru.
                  </p>
                  <p className="text-xs text-slate-500">
                    Semua tugas dan pemberitahuan penting sudah ditangani.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Laporan */}
          {activeView === 'laporan' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs inline-flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLaporanSubView('diagram')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm rounded-xl transition ${
                      laporanSubView === 'diagram'
                        ? 'font-semibold bg-teal-800 text-white shadow-xs'
                        : 'font-medium text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>Diagram Datang & Pulang</span>
                  </button>
                  {isSuperAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setLaporanSubView('bulanan')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm rounded-xl transition ${
                          laporanSubView === 'bulanan'
                            ? 'font-semibold bg-teal-800 text-white shadow-xs'
                            : 'font-medium text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <BarChart3 className="w-4 h-4" />
                        <span>Per Bulan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLaporanSubView('asal')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm rounded-xl transition ${
                          laporanSubView === 'asal'
                            ? 'font-semibold bg-teal-800 text-white shadow-xs'
                            : 'font-medium text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <MapPin className="w-4 h-4" />
                        <span>Asal Kedatangan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLaporanSubView('tarik')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm rounded-xl transition ${
                          laporanSubView === 'tarik'
                            ? 'font-semibold bg-teal-800 text-white shadow-xs'
                            : 'font-medium text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Download className="w-4 h-4" />
                        <span>Tarik Data</span>
                      </button>
                    </>
                  )}
                </div>

                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => exportClientsToCsv(clients)}
                    disabled={clients.length === 0 || isLoading}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition disabled:opacity-40"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>

              {laporanSubView === 'diagram' && (
                <ArrivalDischargeChartsView
                  clients={clients}
                  isLoading={isLoading}
                  isSuperAdmin={isSuperAdmin}
                  canEditClient={canEditClient}
                  onSelectClient={handleOpenDetailClient}
                />
              )}

              {isSuperAdmin && laporanSubView === 'bulanan' && (
                <MonthlySummaryView
                  clients={clients}
                  staffKonselorNames={staffKonselorNames}
                  isLoading={isLoading}
                />
              )}

              {isSuperAdmin && laporanSubView === 'asal' && (
                <AsalKedatanganView
                  clients={clients}
                  isLoading={isLoading}
                  onSelectClient={handleOpenDetailClient}
                />
              )}

              {isSuperAdmin && laporanSubView === 'tarik' && (
                <TarikDataSection
                  clients={clients}
                  isLoading={isLoading}
                  onNotify={(msg) => setToastMessage(msg)}
                />
              )}
            </div>
          )}

          {/* Screen 2: Upload Data Dari Luar (Admin Saja) */}
          {activeView === 'impor' && isSuperAdmin && (
            <SpreadsheetImportView
              existingClients={clients}
              onImportComplete={(summaryText) => {
                setToastMessage(summaryText);
                void loadClients();
              }}
              onCancel={() => handleSelectView('dashboard')}
              onNotify={(msg) => setToastMessage(msg)}
            />
          )}

          {/* Pengaturan */}
          {activeView === 'pengaturan' && (
            <StaffSettingsView
              staffMembers={staffMembers}
              loggedInStaff={loggedInStaff}
              isSyncingStaff={isSyncingStaff}
              staffSyncStatus={staffSyncStatus}
              brandLogo={brandLogo}
              onUpdateBrandLogo={handleUpdateBrandLogo}
              staffAvatars={staffAvatars}
              onUpdateStaffAvatar={handleUpdateStaffAvatar}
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
      </div>

      {/* HP Bottom Navigation Bar */}
      <nav
        aria-label="Menu Bawah HP"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 grid grid-cols-4 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(15,23,42,0.06)]"
      >
        {mobileBottomNavItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeView === item.id || (activeView === 'impor' && item.id === 'dashboard');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectView(item.id)}
              className={`relative min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-1 transition ${
                isActive ? 'text-teal-900 font-bold' : 'text-slate-500 font-medium'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-4 h-0.5 bg-teal-800 rounded-b-full" />
              )}
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.badgeCount !== undefined && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ${
                      isSuperAdmin ? 'bg-rose-500 text-white' : 'bg-blue-600 text-white'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-tight truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Screen 6: Pop-up Biru (Konselor, saat pertama kali masuk) */}
      {loginPopupMode === 'blue' && firstPendingTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-biru-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-blue-200 w-full max-w-md overflow-hidden">
            <div className="bg-blue-600 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 shrink-0" />
                <h2 id="popup-biru-title" className="text-base font-bold">
                  Klien Baru Untuk Kamu
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLoginPopupMode(null)}
                aria-label="Tutup pop-up"
                className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-blue-700/60 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-1">
                <p className="text-sm font-bold text-slate-900">
                  {firstPendingTask.clientName} - Dibagi oleh Admin {firstPendingTask.assignedBy}
                </p>
                {firstPendingTask.noRekamMedis && (
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    No. RM: {firstPendingTask.noRekamMedis}
                  </p>
                )}
                {pendingTasks.length > 1 && (
                  <p className="text-xs font-medium text-blue-700 pt-1">
                    +{pendingTasks.length - 1} klien baru lainnya menunggu dilengkapi.
                  </p>
                )}
              </div>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setLoginPopupMode(null)}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition min-h-[44px]"
                >
                  Nanti
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = firstPendingTask.client;
                    setLoginPopupMode(null);
                    handleEditClient(target, 2);
                  }}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition min-h-[44px]"
                >
                  Lihat Klien
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Screen 7: Pop-up Merah (Admin, hanya jika Pulang Cepat < 23 hari) */}
      {loginPopupMode === 'red' && firstEarlyAlert && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-merah-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-rose-200 w-full max-w-md overflow-hidden">
            <div className="bg-rose-600 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h2 id="popup-merah-title" className="text-base font-bold">
                  PERHATIAN - Klien Dipulangkan Cepat
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLoginPopupMode(null)}
                aria-label="Tutup pop-up"
                className="p-1.5 rounded-lg text-rose-100 hover:text-white hover:bg-rose-700/60 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-1">
                <p className="text-sm font-bold text-slate-900 leading-relaxed">
                  {firstEarlyAlert.clientName} dipulangkan oleh Konselor{' '}
                  {firstEarlyAlert.dischargedByName || firstEarlyAlert.konselorName} pada hari ke-
                  <span className="tabular-nums">{firstEarlyAlert.daysCount}</span> - Belum sampai 23 hari.
                </p>
                {earlyDischargeAlerts.length > 1 && (
                  <p className="text-xs font-medium text-rose-700 pt-1">
                    +{earlyDischargeAlerts.length - 1} klien pulang cepat lainnya perlu dicek.
                  </p>
                )}
              </div>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setLoginPopupMode(null)}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition min-h-[44px]"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = firstEarlyAlert.client;
                    setLoginPopupMode(null);
                    handleOpenDetailClient(target);
                  }}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition min-h-[44px]"
                >
                  Lihat Detail
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Form Catatan Kedatangan / Edit Klien */}
      <ClientFormModal
        isOpen={isFormModalOpen}
        editingClient={editingClient}
        initialTab={formInitialTab}
        existingClients={clients}
        staffMembers={staffMembers}
        loggedInStaff={loggedInStaff}
        onRegisterBackHandler={registerFormBackHandler}
        onPushBackHistory={pushBackHistory}
        onRecordCreatedByMe={(info) => recordLocalClientOwnership(loggedInStaff, info)}
        onNotifyAssignedCounselor={(info) => {
          addStaffAssignmentNotification({
            ...info,
            createdByName: loggedInStaff.name,
          });
          setNotifTick((v) => v + 1);
        }}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingClient(null);
          setFormInitialTab(undefined);
        }}
        onStepSynced={() => void loadClients()}
        onSuccess={(name, isEdit, photoWarning, customSuccessMessage) =>
          void handleFormSuccess(name, isEdit, photoWarning, customSuccessMessage)
        }
      />

      {/* Modal 2: Detail Lengkap Kolom */}
      <ClientDetailModal
        client={selectedClient}
        loggedInStaff={loggedInStaff}
        onEditClient={
          selectedClient &&
          !isClientDischarged(selectedClient) &&
          (isSuperAdmin || canEditClient(selectedClient))
            ? handleEditClient
            : undefined
        }
        onDeleteClient={
          selectedClient && isSuperAdmin ? handleRequestDeleteClient : undefined
        }
        onDischargedSuccess={(info) => {
          if (info.actualDays !== null && info.actualDays < 23) {
            addEarlyDischargeNotification({
              clientName: info.clientName,
              noRekamMedis: info.noRekamMedis,
              tanggalKedatangan: info.tanggalKedatangan,
              tanggalKepulangan: info.tanggalKepulangan,
              daysCount: info.actualDays,
              konselorName: String(info.client['NAMA KONSELOR'] || info.dischargedByName),
              dischargedById: info.dischargedById,
              dischargedByName: info.dischargedByName,
              rowNumber: info.client._rowNumber,
            });
            setNotifTick((v) => v + 1);
            setToastVariant('warning');
            setToastMessage(
              `"${info.clientName}" dipulangkan pada hari ke-${info.actualDays} (< 23 hari). Notifikasi dikirim ke Admin.`
            );
          } else {
            // Pulang >= 23 hari: TIDAK ADA notifikasi dan TIDAK ADA pop-up
            setToastVariant('success');
            setToastMessage(`Klien "${info.clientName}" berstatus Sudah Pulang.`);
          }
          setSelectedClient(null);
          void loadClients();
        }}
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
