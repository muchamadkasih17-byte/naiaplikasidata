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
  ClipboardList,
  Download,
  FileSpreadsheet,
  LogOut,
  MapPin,
  RefreshCw,
  Settings,
  Table,
  TrendingUp,
  UserPlus,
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
  addDischargeFeedbackNotification,
  addEarlyDischargeNotification,
  addStaffAssignmentNotification,
  canStaffEditClient,
  dismissDischargeFeedbackNotification,
  dismissEarlyDischargeNotification,
  dismissStaffAssignmentNotification,
  exportClientsToCsv,
  formatCellValue,
  getDischargeFeedbackAlertsForMasterAdmin,
  getEarlyDischargeAlertsForMasterAdmin,
  getPendingStaffClientTasks,
  getStoredBrandLogo,
  getStoredStaffAvatars,
  isClientFilledByAccount,
  recordLocalClientOwnership,
  removeDischargeNotificationsForClient,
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

type MainView = 'kedatangan' | 'diagram' | 'bulanan' | 'asal' | 'spreadsheet' | 'impor' | 'pengaturan';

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

  const earlyDischargeKeySet = useMemo(
    () => new Set(earlyDischargeAlerts.map((a) => a.clientKey)),
    [earlyDischargeAlerts]
  );

  const dischargeFeedbackAlerts = useMemo(
    () =>
      getDischargeFeedbackAlertsForMasterAdmin(
        loggedInStaff,
        clients,
        earlyDischargeKeySet
      ),
    [loggedInStaff, clients, earlyDischargeKeySet, notifTick]
  );

  const totalNotificationCount =
    pendingTasks.length + earlyDischargeAlerts.length + dischargeFeedbackAlerts.length;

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
    prevKnownAlertKeysRef.current = null;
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
      prevKnownAlertKeysRef.current = null;
      setLoadedForStaffId('');
      setActiveView('kedatangan');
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

  // Tampilkan notifikasi toast saat login dan secara real-time saat ada kepulangan klien / tugas baru
  useEffect(() => {
    if (!loggedInStaff || isLoading) return;
    if (loadedForStaffId !== loggedInStaff.id) return;

    const currentAlertKeys = new Set<string>([
      ...earlyDischargeAlerts.map((a) => `early:${a.clientKey}`),
      ...dischargeFeedbackAlerts.map((a) => `fb:${a.clientKey}`),
      ...pendingTasks.map((t) => `task:${t.notificationId}`),
    ]);

    if (lastNotifiedLoginRef.current !== loggedInStaff.id) {
      lastNotifiedLoginRef.current = loggedInStaff.id;
      prevKnownAlertKeysRef.current = currentAlertKeys;

      const totalDischargeAlerts =
        earlyDischargeAlerts.length + dischargeFeedbackAlerts.length;
      if (totalDischargeAlerts > 0) {
        const firstEarly = earlyDischargeAlerts[0];
        const firstFb = dischargeFeedbackAlerts[0];
        setToastVariant(firstEarly ? 'warning' : 'success');
        if (firstEarly && firstFb) {
          setToastMessage(
            `Notifikasi Master Admin: ${earlyDischargeAlerts.length} klien pulang < 23 hari (${firstEarly.clientName}) & ${dischargeFeedbackAlerts.length} klien baru dipulangkan (${firstFb.clientName} oleh ${firstFb.dischargedByName}).`
          );
        } else if (firstEarly) {
          setToastMessage(
            `Perhatian Master Admin: Terdapat ${earlyDischargeAlerts.length} klien pulang kurang dari 23 hari (${firstEarly.clientName}: ${firstEarly.status23Hari} · oleh ${firstEarly.dischargedByName}).`
          );
        } else if (firstFb) {
          setToastMessage(
            `Umpan Balik Kepulangan: ${dischargeFeedbackAlerts.length} klien dipulangkan konselor (${firstFb.clientName} oleh ${firstFb.dischargedByName}${
              dischargeFeedbackAlerts.length > 1
                ? ` & ${dischargeFeedbackAlerts.length - 1} lainnya`
                : ''
            }).`
          );
        }
        return;
      }

      if (pendingTasks.length > 0) {
        setToastVariant('warning');
        setToastMessage(
          `Anda memiliki ${pendingTasks.length} klien baru yang perlu dilengkapi datanya (${pendingTasks[0].clientName}${
            pendingTasks.length > 1 ? ` & ${pendingTasks.length - 1} lainnya` : ''
          }).`
        );
      }
      return;
    }

    const prevKeys = prevKnownAlertKeysRef.current;
    prevKnownAlertKeysRef.current = currentAlertKeys;
    if (!prevKeys) return;

    const newlyAddedEarly = earlyDischargeAlerts.find(
      (a) => !prevKeys.has(`early:${a.clientKey}`)
    );
    const newlyAddedFb = dischargeFeedbackAlerts.find(
      (a) => !prevKeys.has(`fb:${a.clientKey}`)
    );
    const newlyAddedTask = pendingTasks.find(
      (t) => !prevKeys.has(`task:${t.notificationId}`)
    );

    if (newlyAddedEarly) {
      setToastVariant('warning');
      setToastMessage(
        `Klien Pulang < 23 Hari: "${newlyAddedEarly.clientName}" (${newlyAddedEarly.status23Hari}) dipulangkan oleh ${newlyAddedEarly.dischargedByName}.`
      );
    } else if (newlyAddedFb) {
      setToastVariant('success');
      setToastMessage(
        `Umpan Balik Kepulangan: Klien "${newlyAddedFb.clientName}" baru saja dipulangkan oleh ${newlyAddedFb.dischargedByName}.`
      );
    } else if (newlyAddedTask) {
      setToastVariant('warning');
      setToastMessage(
        `Tugas Klien Baru: "${newlyAddedTask.clientName}" ditugaskan kepada Anda oleh ${newlyAddedTask.assignedBy}.`
      );
    }
  }, [
    loggedInStaff,
    isLoading,
    loadedForStaffId,
    pendingTasks,
    earlyDischargeAlerts,
    dischargeFeedbackAlerts,
  ]);

  // Pastikan Staf biasa tidak bisa membuka tab khusus Super Admin
  useEffect(() => {
    if (
      loggedInStaff &&
      !isSuperAdmin &&
      activeView !== 'kedatangan' &&
      activeView !== 'diagram' &&
      activeView !== 'pengaturan'
    ) {
      setActiveView('kedatangan');
    }
  }, [loggedInStaff, isSuperAdmin, activeView]);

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
        const allowedForRole =
          isSuperAdminRef.current ||
          prevView === 'kedatangan' ||
          prevView === 'diagram' ||
          prevView === 'pengaturan';
        if (allowedForRole && prevView !== activeViewRef.current) {
          setActiveView(prevView);
          pushBackHistory();
          return;
        }
      }

      if (activeViewRef.current !== 'kedatangan') {
        setActiveView('kedatangan');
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
    if (
      !isSuperAdmin &&
      nextView !== 'kedatangan' &&
      nextView !== 'diagram' &&
      nextView !== 'pengaturan'
    ) {
      setToastVariant('warning');
      setToastMessage('Menu ini hanya dapat diakses oleh Super Admin.');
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

  const navButtons = useMemo(() => {
    const allButtons: Array<{
      id: MainView;
      label: string;
      icon: typeof ClipboardList;
      superAdminOnly?: boolean;
    }> = [
      { id: 'kedatangan', label: 'Data Klien & Kedatangan', icon: ClipboardList },
      { id: 'diagram', label: 'Diagram Datang & Pulang', icon: TrendingUp },
      { id: 'bulanan', label: 'Jumlah Klien per Bulan', icon: BarChart3, superAdminOnly: true },
      { id: 'asal', label: 'Asal Kedatangan', icon: MapPin, superAdminOnly: true },
      { id: 'spreadsheet', label: 'Tampilan Tabel Spreadsheet', icon: Table, superAdminOnly: true },
      { id: 'impor', label: 'Impor File Spreadsheet', icon: FileSpreadsheet, superAdminOnly: true },
      { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
    ];
    return allButtons.filter((btn) => isSuperAdmin || !btn.superAdminOnly);
  }, [isSuperAdmin]);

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
              <BrandLogoImage
                logo={brandLogo}
                alt="Logo Yayasan Rehabilitasi Nawasena Arsa Indonesia"
                wrapperClassName="w-11 h-11 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-sm shrink-0 overflow-hidden"
                fallbackWrapperClassName="w-11 h-11 rounded-xl bg-gradient-to-br from-nawasena-600 to-emerald-700 flex items-center justify-center text-white shadow-md shrink-0"
                iconClassName="w-6 h-6"
              />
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
              {totalNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView('kedatangan');
                    window.requestAnimationFrame(() => {
                      const targetId =
                        earlyDischargeAlerts.length > 0
                          ? 'early-discharge-alerts-banner'
                          : dischargeFeedbackAlerts.length > 0
                            ? 'discharge-feedback-alerts-banner'
                            : 'pending-staff-tasks-banner';
                      document
                        .getElementById(targetId)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                  }}
                  title="Lihat notifikasi terbaru"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-xl hover:bg-amber-100 transition shadow-xs whitespace-nowrap shrink-0"
                >
                  <Bell className="w-4 h-4 text-amber-600" />
                  <span>{totalNotificationCount} Notifikasi</span>
                </button>
              )}

              <div className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-xl text-slate-700">
                <button
                  type="button"
                  onClick={() => handleSelectView('pengaturan')}
                  title="Buka Pengaturan untuk mengubah foto profil Anda"
                  className="inline-flex items-center gap-2 hover:opacity-85 transition text-left"
                >
                  <StaffAvatar
                    foto={loggedInStaffAvatar}
                    name={loggedInStaff.name}
                    sizeClass="w-6 h-6"
                    textClass="text-[10px]"
                    className="border border-white shadow-sm"
                  />
                  <span className="font-semibold text-slate-900 truncate max-w-[120px]">
                    {loggedInStaff.name}
                  </span>
                </button>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                    isSuperAdmin
                      ? 'bg-nawasena-100 text-nawasena-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isSuperAdmin ? 'Super Admin' : 'Staf'}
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
                onClick={() => {
                  void loadClients();
                  void syncStaffWithServer(false);
                }}
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition shadow-sm disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-4 h-4 text-emerald-600 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">Muat Ulang</span>
              </button>

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => exportClientsToCsv(clients)}
                  disabled={clients.length === 0 || isLoading}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition shadow-sm disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 text-slate-500" />
                  <span className="hidden md:inline">Unduh Excel (CSV)</span>
                </button>
              )}

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleOpenCreateForm}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-nawasena-600 rounded-xl hover:bg-nawasena-700 transition shadow-sm shadow-nawasena-600/20 flex-1 sm:flex-initial whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Catatan Kedatangan</span>
                </button>
              )}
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
                  onClick={() => handleSelectView(btn.id)}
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
              onClick={() => {
                void loadClients();
                void syncStaffWithServer(false);
              }}
              className="text-emerald-700 font-semibold hover:underline ml-2 whitespace-nowrap"
            >
              Muat Ulang Data
            </button>
          </div>
        </div>

        {/* View 1: Data Klien & Kedatangan */}
        {activeView === 'kedatangan' && (
          <div className="space-y-6">
            {earlyDischargeAlerts.length > 0 && (
              <section
                id="early-discharge-alerts-banner"
                aria-label="Notifikasi klien pulang kurang dari 23 hari"
                className="bg-rose-50 border border-rose-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-rose-950">
                        Notifikasi Klien Pulang Kurang dari 23 Hari ({earlyDischargeAlerts.length})
                      </h2>
                      <p className="text-xs text-rose-800">
                        Klien berikut berstatus <strong>DIPULANGKAN</strong> sebelum 23 hari perawatan. Silakan lengkapi <strong>Tgl Seharusnya Pulang</strong> bila diperlukan.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {earlyDischargeAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="bg-white border border-rose-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {alert.clientName}
                          </p>
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[11px] font-bold shrink-0">
                            {alert.status23Hari}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5 truncate">
                          {alert.noRekamMedis || 'Tanpa No. RM'} · Pulang:{' '}
                          {formatCellValue(alert.tanggalKepulangan, true) || alert.tanggalKepulangan}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          Dipulangkan oleh: <strong>{alert.dischargedByName || '-'}</strong> · Konselor: {alert.konselorName || '-'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditClient(alert.client, 2)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition whitespace-nowrap"
                        >
                          <span>Isi Tgl Seharusnya Pulang</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dismissEarlyDischargeNotification(alert.client, loggedInStaff.id);
                            setNotifTick((v) => v + 1);
                          }}
                          title="Tutup notifikasi ini"
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap"
                        >
                          Tutup
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {dischargeFeedbackAlerts.length > 0 && (
              <section
                id="discharge-feedback-alerts-banner"
                aria-label="Umpan balik kepulangan klien oleh konselor"
                className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-emerald-950">
                        Umpan Balik Kepulangan Klien oleh Konselor ({dischargeFeedbackAlerts.length})
                      </h2>
                      <p className="text-xs text-emerald-800">
                        Klien berikut telah berstatus <strong>DIPULANGKAN</strong> dan dikunci datanya oleh konselor.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {dischargeFeedbackAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="bg-white border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {alert.clientName}
                          </p>
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-bold shrink-0">
                            DIPULANGKAN
                          </span>
                          {alert.lamaPerawatan && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold shrink-0">
                              {alert.lamaPerawatan}
                            </span>
                          )}
                          {alert.status23Hari && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[10px] font-bold shrink-0">
                              {alert.status23Hari}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5 truncate">
                          {alert.noRekamMedis || 'Tanpa No. RM'} · Pulang:{' '}
                          {formatCellValue(alert.tanggalKepulangan, true) || alert.tanggalKepulangan || '-'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          Dipulangkan oleh: <strong>{alert.dischargedByName || '-'}</strong> · Konselor: {alert.konselorName || '-'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenDetailClient(alert.client)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition whitespace-nowrap"
                        >
                          <span>Lihat Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dismissDischargeFeedbackNotification(loggedInStaff.id, alert.client);
                            setNotifTick((v) => v + 1);
                          }}
                          title="Tandai sudah dibaca & tutup notifikasi ini"
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap"
                        >
                          Tandai Dibaca
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {pendingTasks.length > 0 && (
              <section
                id="pending-staff-tasks-banner"
                aria-label="Notifikasi pengisian data klien baru"
                className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-amber-950">
                        Notifikasi Pengisian Data Klien Baru ({pendingTasks.length})
                      </h2>
                      <p className="text-xs text-amber-800">
                        Master Admin telah mendaftarkan klien berikut dan memilih Anda sebagai konselor. Silakan lengkapi data klien.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pendingTasks.map((task) => {
                    const tglDisplay =
                      formatCellValue(task.tanggalKedatangan, true) || '-';
                    return (
                      <div
                        key={task.notificationId}
                        className="bg-white border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {task.clientName}
                          </p>
                          <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5 truncate">
                            {task.noRekamMedis || 'Belum ada No. RM'} · Datang: {tglDisplay}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                            Asal: {task.sumberPasien || '-'} · Dari: {task.assignedBy}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditClient(task.client, 2)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition whitespace-nowrap"
                          >
                            <span>Isi Data Klien</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              dismissStaffAssignmentNotification(loggedInStaff.name, task.client);
                              setNotifTick((v) => v + 1);
                            }}
                            title="Sembunyikan notifikasi ini"
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap"
                          >
                            Tutup
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <ClientDirectory
              clients={clients}
              isLoading={isLoading}
              error={error}
              isSuperAdmin={isSuperAdmin}
              loggedInStaffName={loggedInStaff.name}
              canEditClient={canEditClient}
              isClientInCardsView={(client) => isClientFilledByAccount(client, loggedInStaff)}
              onRetry={() => void loadClients()}
              onSelectClient={handleOpenDetailClient}
              onEditClient={handleEditClient}
              onDeleteClient={handleRequestDeleteClient}
              onBulkDeleteClients={handleBulkDeleteClients}
              onNotify={(msg) => setToastMessage(msg)}
              onOpenForm={handleOpenCreateForm}
              onOpenCharts={() => handleSelectView('diagram')}
            />

            {isSuperAdmin && (
              <TarikDataSection
                clients={clients}
                isLoading={isLoading}
                onNotify={(msg) => setToastMessage(msg)}
              />
            )}
          </div>
        )}

        {/* View 1b: Diagram Kedatangan & Kepulangan */}
        {activeView === 'diagram' && (
          <ArrivalDischargeChartsView
            clients={clients}
            isLoading={isLoading}
            isSuperAdmin={isSuperAdmin}
            canEditClient={canEditClient}
            onSelectClient={handleOpenDetailClient}
          />
        )}

        {/* View 2: Jumlah Klien per Bulan (Khusus Super Admin) */}
        {activeView === 'bulanan' && isSuperAdmin && (
          <MonthlySummaryView
            clients={clients}
            staffKonselorNames={staffKonselorNames}
            isLoading={isLoading}
          />
        )}

        {/* View 3: Asal Kedatangan (Khusus Super Admin) */}
        {activeView === 'asal' && isSuperAdmin && (
          <AsalKedatanganView
            clients={clients}
            isLoading={isLoading}
            onSelectClient={handleOpenDetailClient}
          />
        )}

        {/* View 4: Tampilan Tabel Spreadsheet (Khusus Super Admin) */}
        {activeView === 'spreadsheet' && isSuperAdmin && (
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

        {/* View 5: Impor File Spreadsheet (Khusus Super Admin) */}
        {activeView === 'impor' && isSuperAdmin && (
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
        onNotifyClientDischarged={(info) => {
          addDischargeFeedbackNotification({
            clientName: info.clientName,
            noRekamMedis: info.noRekamMedis,
            tanggalKedatangan: info.tanggalKedatangan,
            tanggalKepulangan: info.tanggalKepulangan,
            lamaPerawatan: info.lamaPerawatan,
            daysCount: info.actualDays,
            status23Hari: info.status23Hari,
            konselorName: String(info.client['NAMA KONSELOR'] || info.dischargedByName),
            dischargedById: info.dischargedById,
            dischargedByName: info.dischargedByName,
            rowNumber: info.rowNumber,
          });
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
              rowNumber: info.rowNumber,
            });
          }
          setNotifTick((v) => v + 1);
        }}
        onUndoClientDischarge={(client) => {
          removeDischargeNotificationsForClient(client);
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
        onEditClient={
          selectedClient && (isSuperAdmin || canEditClient(selectedClient))
            ? handleEditClient
            : undefined
        }
        onDeleteClient={
          selectedClient && isSuperAdmin ? handleRequestDeleteClient : undefined
        }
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
