/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  RefreshCw,
  Send,
  Settings,
  Table,
  TrendingUp,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ClientRecord } from './types/client';
import {
  fetchClientsWithNotifications,
  fetchProblemReportsFromGas,
  fetchStaffFromGas,
  ProblemReportRecord,
  replyProblemReportInGas,
  saveStaffToGas,
  saveTahapanStepToGas,
  sendAssistantNotificationToGas,
  setTahapanCukup1xInGas,
  submitProblemReportToGas,
  uploadBrandLogoToGas,
  uploadStaffAvatarToGas,
} from './services/api';
import {
  AssistantAssignmentNotification,
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanStepKey,
} from './types/tahapan';
import {
  addLocalAssistantNotification,
  buildTahapanClientNotifCards,
  createEmptyTahapanRow,
  dismissAssistantNotification,
  formatIsoToDdMmYyyy,
  getStoredAssistantNotifications,
  getStoredTahapanDecisions,
  getStoredTahapanRows,
  getTodayIsoLocal,
  getUnreadAssistantNotificationsForStaff,
  normalizeTahapanRm,
  saveStoredAssistantNotifications,
  saveStoredTahapanDecisions,
  saveStoredTahapanRows,
} from './utils/tahapan';
import {
  addEarlyDischargeNotification,
  addStaffAssignmentNotification,
  canStaffEditClient,
  dismissEarlyDischargeNotification,
  dismissStaffAssignmentNotification,
  exportClientsToCsv,
  formatCellValue,
  formatTimestampDisplay,
  getEarlyDischargeAlertsForMasterAdmin,
  getPendingStaffClientTasks,
  getStaffAssignmentRoleForClient,
  getStoredBrandLogo,
  getStoredStaffAvatars,
  isClientDischarged,
  isClientFilledByAccount,
  recordLocalClientOwnership,
  replaceStoredStaffAvatars,
  saveStoredBrandLogo,
  saveStoredStaffAvatar,
  syncDischargeSnapshotAndDetectNew,
  syncServerAdminUploadedClients,
} from './utils/helpers';
import { AppLoginScreen } from './components/AppLoginScreen';
import { BrandLogoImage } from './components/BrandLogoImage';
import { StaffAvatar } from './components/StaffAvatar';
import { DashboardView } from './components/DashboardView';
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
import { HelpCenterModal } from './components/HelpCenterModal';
import {
  DEFAULT_STAFF_MEMBERS,
  normalizeStaffMembers,
  StaffMember,
  StaffSettingsView,
} from './components/StaffSettingsView';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { useOfflineSync } from './hooks/useOfflineSync';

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

const PROBLEM_REPORTS_CACHE_KEY = 'nai_problem_reports_cache_v1';

function readCachedProblemReports(): ProblemReportRecord[] {
  try {
    const raw = localStorage.getItem(PROBLEM_REPORTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ProblemReportRecord[]) : [];
  } catch {
    return [];
  }
}

function writeCachedProblemReports(reports: ProblemReportRecord[]): void {
  try {
    localStorage.setItem(PROBLEM_REPORTS_CACHE_KEY, JSON.stringify(reports.slice(0, 100)));
  } catch {
    // Abaikan kuota penyimpanan
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<MainView>('dashboard');
  const [klienSubView, setKlienSubView] = useState<KlienSubView>('daftar');
  const [initialClientCardFilter, setInitialClientCardFilter] = useState<
    'ALL' | 'AKTIF' | 'PULANG_CEPAT' | 'KLIEN_BARU'
  >('ALL');
  const [laporanSubView, setLaporanSubView] = useState<LaporanSubView>('diagram');
  const [loginPopupMode, setLoginPopupMode] = useState<'purple' | 'red' | 'admin_report' | null>(null);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [tahapanRows, setTahapanRows] = useState<TahapanClientRow[]>(() =>
    getStoredTahapanRows()
  );
  const [tahapanDecisions, setTahapanDecisions] = useState<
    Record<string, TahapanCukup1xDecision>
  >(() => getStoredTahapanDecisions());
  const [serverAsstNotifs, setServerAsstNotifs] = useState<
    AssistantAssignmentNotification[]
  >(() => getStoredAssistantNotifications());
  const [problemReports, setProblemReports] = useState<ProblemReportRecord[]>(() =>
    readCachedProblemReports()
  );
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [replyDraftByIdx, setReplyDraftByIdx] = useState<Record<number, string>>({});
  const [replyStatusByIdx, setReplyStatusByIdx] = useState<Record<number, string>>({});
  const [savingReplyIdx, setSavingReplyIdx] = useState<number | null>(null);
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
  const {
    pendingCount: offlinePendingCount,
    isSyncing: isOfflineSyncing,
    isOnline: isDeviceOnline,
    triggerSyncNow,
  } = useOfflineSync(true);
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

  const pendingProblemReports = useMemo(
    () =>
      problemReports.filter(
        (r) => String(r.Status || 'Baru').trim().toLowerCase() === 'baru'
      ),
    [problemReports]
  );

  const staffVisibleReports = useMemo(() => {
    if (!loggedInStaff) return [];
    if (isSuperAdmin) return problemReports;
    const me = loggedInStaff.name.trim().toLowerCase();
    return problemReports.filter(
      (r) => String(r.Nama || '').trim().toLowerCase() === me
    );
  }, [problemReports, loggedInStaff, isSuperAdmin]);

  const staffRepliedReportsCount = useMemo(() => {
    if (isSuperAdmin) return 0;
    return staffVisibleReports.filter(
      (r) => String(r.Balasan_Admin || '').trim() !== ''
    ).length;
  }, [staffVisibleReports, isSuperAdmin]);

  const tahapanClientCards = useMemo(
    () =>
      buildTahapanClientNotifCards({
        clients,
        tahapanRows,
        decisionsMap: tahapanDecisions,
        loggedInStaff,
      }),
    [clients, tahapanRows, tahapanDecisions, loggedInStaff, notifTick]
  );

  const unreadAssistantNotifs = useMemo(
    () =>
      getUnreadAssistantNotificationsForStaff(
        loggedInStaff?.name,
        serverAsstNotifs
      ),
    [loggedInStaff?.name, serverAsstNotifs, notifTick]
  );

  // Gabungkan notifikasi kedatangan / klien baru langsung ke dalam 1 kartu Tahapan Klien per klien
  const combinedSortedNotifCards = useMemo(() => {
    type AdminTask = (typeof pendingTasks)[number];
    type CombinedCard =
      | {
          priority: 1 | 2 | 3 | 4;
          kind: 'tahapan_client';
          id: string;
          card: (typeof tahapanClientCards)[number];
          adminTask?: AdminTask;
          asstNotif?: AssistantAssignmentNotification;
        }
      | {
          priority: 3;
          kind: 'klien_baru_admin';
          id: string;
          task: AdminTask;
        }
      | {
          priority: 3;
          kind: 'klien_baru_asisten';
          id: string;
          notif: AssistantAssignmentNotification;
        };

    const adminTaskByKey = new Map<string, AdminTask>();
    pendingTasks.forEach((task) => {
      const rmKey = normalizeTahapanRm(task.noRekamMedis);
      const nameKey = normalizeTahapanRm(task.clientName);
      if (rmKey && !adminTaskByKey.has(rmKey)) adminTaskByKey.set(rmKey, task);
      if (nameKey && !adminTaskByKey.has(`N:${nameKey}`)) adminTaskByKey.set(`N:${nameKey}`, task);
    });

    const asstNotifByKey = new Map<string, AssistantAssignmentNotification>();
    unreadAssistantNotifs.forEach((notif) => {
      const rmKey = normalizeTahapanRm(notif.noRekamMedis);
      const nameKey = normalizeTahapanRm(notif.clientName);
      if (rmKey && !asstNotifByKey.has(rmKey)) asstNotifByKey.set(rmKey, notif);
      if (nameKey && !asstNotifByKey.has(`N:${nameKey}`)) asstNotifByKey.set(`N:${nameKey}`, notif);
    });

    const matchedAdminIds = new Set<string>();
    const matchedAsstIds = new Set<string>();
    const items: CombinedCard[] = [];

    tahapanClientCards.forEach((tc) => {
      const rmKey = normalizeTahapanRm(tc.noRekamMedis);
      const nameKey = normalizeTahapanRm(tc.clientName);
      const matchedAdmin =
        (rmKey && adminTaskByKey.get(rmKey)) ||
        (nameKey && adminTaskByKey.get(`N:${nameKey}`)) ||
        undefined;
      const matchedAsst =
        !matchedAdmin
          ? (rmKey && asstNotifByKey.get(rmKey)) ||
            (nameKey && asstNotifByKey.get(`N:${nameKey}`)) ||
            undefined
          : undefined;

      if (matchedAdmin) matchedAdminIds.add(matchedAdmin.notificationId);
      if (matchedAsst) matchedAsstIds.add(matchedAsst.id);

      const mergedPriority: 1 | 2 | 3 | 4 =
        tc.priority === 1
          ? 1
          : tc.priority === 2
            ? 2
            : matchedAdmin || matchedAsst
              ? 3
              : 4;

      items.push({
        priority: mergedPriority,
        kind: 'tahapan_client',
        id: tc.id,
        card: tc,
        adminTask: matchedAdmin,
        asstNotif: matchedAsst,
      });
    });

    const seenNewClientKeys = new Set<string>();
    pendingTasks.forEach((task) => {
      if (matchedAdminIds.has(task.notificationId)) return;
      const k = normalizeTahapanRm(task.noRekamMedis || task.clientName);
      if (k) seenNewClientKeys.add(k);
      items.push({
        priority: 3,
        kind: 'klien_baru_admin',
        id: `kb-adm-${task.notificationId}`,
        task,
      });
    });

    unreadAssistantNotifs.forEach((notif) => {
      if (matchedAsstIds.has(notif.id)) return;
      const k = normalizeTahapanRm(notif.noRekamMedis || notif.clientName);
      if (k && seenNewClientKeys.has(k)) return;
      items.push({
        priority: 3,
        kind: 'klien_baru_asisten',
        id: `kb-ast-${notif.id}`,
        notif,
      });
    });

    return items.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.kind === 'tahapan_client' && b.kind === 'tahapan_client') {
        return a.card.minDaysDiff - b.card.minDaysDiff;
      }
      return 0;
    });
  }, [tahapanClientCards, pendingTasks, unreadAssistantNotifs]);

  const totalNotificationCount = isSuperAdmin
    ? earlyDischargeAlerts.length +
      pendingProblemReports.length +
      tahapanClientCards.filter((c) => c.priority === 1).length
    : combinedSortedNotifCards.length + staffRepliedReportsCount;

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

  const loadProblemReports = useCallback(async () => {
    try {
      const res = await fetchProblemReportsFromGas();
      if (res.supported) {
        setProblemReports(res.reports);
        writeCachedProblemReports(res.reports);
      }
    } catch {
      // Abaikan jika Code.gs belum diperbarui ke versi terbaru
    }
  }, []);

  const loadClients = useCallback(async (silent = false) => {
    const activeStaffAtStart = loggedInStaffIdRef.current;
    if (!silent) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const {
        clients: data,
        dischargeNotifications,
        adminUploadedClients,
        tahapanSupported,
        tahapanKlien,
        tahapanDecisions: srvDecisions,
        assistantNotifications: srvAsstNotifs,
      } = await fetchClientsWithNotifications();
      lastClientFetchAtRef.current = Date.now();
      syncDischargeSnapshotAndDetectNew(data, dischargeNotifications);
      syncServerAdminUploadedClients(adminUploadedClients);
      setClients(data);
      if (tahapanSupported) {
        setTahapanRows(tahapanKlien);
        saveStoredTahapanRows(tahapanKlien);
        const mergedDecisions = { ...getStoredTahapanDecisions(), ...srvDecisions };
        setTahapanDecisions(mergedDecisions);
        saveStoredTahapanDecisions(mergedDecisions);
        if (Array.isArray(srvAsstNotifs)) {
          setServerAsstNotifs(srvAsstNotifs);
          saveStoredAssistantNotifications(srvAsstNotifs);
        }
      }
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

  const handleSaveTahapanStep = useCallback(
    async (params: {
      client: ClientRecord;
      stepKey: TahapanStepKey;
      date: string;
      checked: boolean;
    }) => {
      const rm = String(params.client['NO REKAM MEDIS'] || '').trim();
      const rmKey = normalizeTahapanRm(rm);
      if (!rmKey) throw new Error('Nomor RM klien belum tersedia.');

      // Update optimis agar responsif di UI
      const fieldMap: Record<TahapanStepKey, { d: keyof TahapanClientRow; c: keyof TahapanClientRow }> = {
        assist: { d: 'assistDate', c: 'assistDone' },
        asesmen: { d: 'asesmenDate', c: 'asesmenDone' },
        rt1: { d: 'rt1Date', c: 'rt1Done' },
        konseling1: { d: 'konseling1Date', c: 'konseling1Done' },
        urica1: { d: 'urica1Date', c: 'urica1Done' },
        rt2: { d: 'rt2Date', c: 'rt2Done' },
        konseling2: { d: 'konseling2Date', c: 'konseling2Done' },
        urica2: { d: 'urica2Date', c: 'urica2Done' },
      };

      setTahapanRows((prev) => {
        const idx = prev.findIndex((r) => normalizeTahapanRm(r.rm) === rmKey);
        const target: TahapanClientRow =
          idx >= 0 ? { ...prev[idx] } : createEmptyTahapanRow(params.client);
        const pair = fieldMap[params.stepKey];
        const updated: TahapanClientRow = {
          ...target,
          [pair.d]: params.date,
          [pair.c]: params.checked,
        };
        const next = idx >= 0 ? prev.map((r, i) => (i === idx ? updated : r)) : [...prev, updated];
        saveStoredTahapanRows(next);
        return next;
      });
      setNotifTick((v) => v + 1);

      const res = await saveTahapanStepToGas({
        rm,
        stepKey: params.stepKey,
        date: params.date,
        checked: params.checked,
        clientFallback: {
          nama: String(params.client['NAMA LENGKAP'] || params.client['NAMA SEMENTARA'] || '').trim(),
          konselor: String(params.client['NAMA KONSELOR'] || '').trim(),
          tglKedatangan: String(params.client['TANGGAL KEDATANGAN'] || params.client['TANGGAL'] || '').trim(),
          tglKepulangan: String(params.client['TANGGAL KEPULANGAN'] || '').trim(),
        },
      });

      if (res.supported && res.row) {
        const serverRow = res.row;
        setTahapanRows((prev) => {
          const idx = prev.findIndex((r) => normalizeTahapanRm(r.rm) === rmKey);
          const next =
            idx >= 0 ? prev.map((r, i) => (i === idx ? serverRow : r)) : [...prev, serverRow];
          saveStoredTahapanRows(next);
          return next;
        });
      }
      setToastVariant(res.supported ? 'success' : 'warning');
      setToastMessage(res.message);
    },
    []
  );

  const handleToggleCukup1x = useCallback(
    async (params: { client: ClientRecord; enabled: boolean }) => {
      if (!loggedInStaff) return;
      const assignedRole = getStaffAssignmentRoleForClient(params.client, loggedInStaff);
      if (!isSuperAdmin && assignedRole !== 'KONSELOR') {
        throw new Error('Hanya Konselor atau Admin yang dapat menekan Cukup 1x.');
      }
      const rm = String(params.client['NO REKAM MEDIS'] || '').trim();
      const rmKey = normalizeTahapanRm(rm);
      if (!rmKey) throw new Error('Nomor RM klien belum tersedia.');

      const decidedAt = getTodayIsoLocal();
      setTahapanDecisions((prev) => {
        const next = { ...prev };
        if (params.enabled) {
          next[rmKey] = {
            rm,
            decidedBy: loggedInStaff.name,
            decidedAt,
            decidedAtIso: new Date().toISOString(),
          };
        } else {
          delete next[rmKey];
        }
        saveStoredTahapanDecisions(next);
        return next;
      });
      setNotifTick((v) => v + 1);

      const res = await setTahapanCukup1xInGas({
        rm,
        enabled: params.enabled,
        decidedBy: loggedInStaff.name,
        decidedAt,
      });

      if (res.supported && res.tahapanDecisions) {
        setTahapanDecisions(res.tahapanDecisions);
        saveStoredTahapanDecisions(res.tahapanDecisions);
      }
      setToastVariant('success');
      setToastMessage(res.message);
    },
    [loggedInStaff, isSuperAdmin]
  );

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
      void loadProblemReports();
      void syncStaffWithServer(false);
    }
  }, [loggedInStaff?.id, loadClients, loadProblemReports, syncStaffWithServer]);

  // Sinkronkan data berkala & saat tab kembali aktif agar notifikasi kepulangan dari konselor & foto staf segera muncul
  useEffect(() => {
    if (!loggedInStaffId) return;

    const triggerSilentSync = () => {
      if (isFormModalOpenRef.current) return;
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastClientFetchAtRef.current < 15000) return;
      void loadClients(true);
      void loadProblemReports();
      void syncStaffWithServer(false);
    };

    const intervalId = window.setInterval(() => {
      if (isFormModalOpenRef.current) return;
      if (document.visibilityState === 'hidden') return;
      void loadClients(true);
      void loadProblemReports();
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
  }, [loggedInStaffId, loadClients, loadProblemReports]);

  // Tampilkan Pop-up Ungu (Konselor) / Pop-up Merah (Admin < 23 hari) / Pop-up Laporan Masalah Baru (Admin) saat login pertama kali,
  // serta notifikasi real-time jika ada data baru masuk saat aplikasi terbuka
  useEffect(() => {
    if (!loggedInStaff || isLoading) return;
    if (loadedForStaffId !== loggedInStaff.id) return;

    const currentAlertKeys = new Set<string>([
      ...earlyDischargeAlerts.map((a) => `early:${a.clientKey}`),
      ...pendingTasks.map((t) => `task:${t.notificationId}`),
      ...(isSuperAdmin
        ? pendingProblemReports.map((r) => `rep:${r.Tanggal_Jam}:${r.Nama}`)
        : []),
    ]);

    if (lastNotifiedLoginRef.current !== loggedInStaff.id) {
      lastNotifiedLoginRef.current = loggedInStaff.id;
      prevKnownAlertKeysRef.current = currentAlertKeys;

      if (shownLoginPopupStaffRef.current !== loggedInStaff.id) {
        shownLoginPopupStaffRef.current = loggedInStaff.id;
        if (!isSuperAdmin && pendingTasks.length > 0) {
          setLoginPopupMode('purple');
        } else if (isSuperAdmin && earlyDischargeAlerts.length > 0) {
          setLoginPopupMode('red');
        } else if (isSuperAdmin && pendingProblemReports.length > 0) {
          setLoginPopupMode('admin_report');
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
    const newlyAddedReport = isSuperAdmin
      ? pendingProblemReports.find(
          (r) => !prevKeys.has(`rep:${r.Tanggal_Jam}:${r.Nama}`)
        )
      : undefined;

    if (newlyAddedEarly) {
      setToastVariant('warning');
      setToastMessage(
        `${newlyAddedEarly.clientName} dipulangkan oleh Konselor ${newlyAddedEarly.dischargedByName} pada hari ke-${newlyAddedEarly.daysCount} - Belum sampai 23 hari.`
      );
    } else if (newlyAddedReport) {
      setToastVariant('warning');
      setToastMessage(
        `Laporan Masalah Baru dari ${newlyAddedReport.Peran} ${newlyAddedReport.Nama}.`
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
    pendingProblemReports,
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
    if (
      !isSuperAdmin &&
      !canEditClient(client) &&
      !isClientFilledByAccount(client, loggedInStaff)
    ) {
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
    customSuccessMessage?: string,
    savedRecord?: ClientRecord,
    isOfflineQueued = false
  ) => {
    const prevEditing = editingClient;
    setIsFormModalOpen(false);
    setEditingClient(null);
    setFormInitialTab(undefined);

    if (savedRecord) {
      setClients((prev) => {
        const targetRow = savedRecord._rowNumber;
        const idx = prev.findIndex(
          (item) =>
            (prevEditing && item === prevEditing) ||
            (typeof targetRow === 'number' && item._rowNumber === targetRow)
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...prev[idx], ...savedRecord };
          return next;
        }
        return [...prev, savedRecord];
      });
    }

    if (!isSuperAdmin) {
      setActiveView('klien');
      setKlienSubView('daftar');
    }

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
    if (!isOfflineQueued) {
      await loadClients(true);
    }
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
  const firstPendingReport = pendingProblemReports[0] || null;

  const currentScreenLabel = isFormModalOpen
    ? editingClient
      ? 'Form Edit Klien'
      : 'Form Tambah Klien'
    : selectedClient
    ? 'Detail Klien'
    : activeView === 'impor'
    ? 'Upload Data Dari Luar'
    : activeView === 'klien'
    ? 'Daftar Klien'
    : activeView === 'notifikasi'
    ? 'Notifikasi'
    : activeView === 'laporan'
    ? 'Laporan'
    : activeView === 'pengaturan'
    ? 'Pengaturan'
    : 'Dashboard';

  const handleSubmitProblemReport = async (params: {
    tanggalJam: string;
    nama: string;
    peran: string;
    layar: string;
    perangkat: string;
    masalah: string;
    screenshotFileName?: string;
    screenshotMimeType?: string;
    screenshotBase64?: string;
    screenshotPreviewUrl?: string;
  }) => {
    setIsSubmittingReport(true);
    try {
      const res = await submitProblemReportToGas(params);
      const savedReport: ProblemReportRecord = {
        ...res.report,
        Link_Screenshot:
          res.report.Link_Screenshot || params.screenshotPreviewUrl || '',
      };
      setProblemReports((prev) => {
        const next = [savedReport, ...prev];
        writeCachedProblemReports(next);
        return next;
      });
      setToastVariant('success');
      setToastMessage(
        res.message || 'Laporanmu sudah dikirim ke Admin. Admin akan hubungi kamu.'
      );
      if (res.supported) {
        void loadProblemReports();
      }
      return {
        message:
          res.message || 'Laporanmu sudah dikirim ke Admin. Admin akan hubungi kamu.',
      };
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleReplyProblemReport = async (rep: ProblemReportRecord, idx: number) => {
    const nextStatus = replyStatusByIdx[idx] ?? rep.Status ?? 'Ditangani';
    const nextReply = replyDraftByIdx[idx] ?? rep.Balasan_Admin ?? '';
    setSavingReplyIdx(idx);
    try {
      if (rep.rowNumber) {
        await replyProblemReportInGas({
          rowNumber: rep.rowNumber,
          status: nextStatus,
          balasanAdmin: nextReply,
        });
      }
      setProblemReports((prev) => {
        const updated = prev.map((item, itemIdx) => {
          const matchesRow = rep.rowNumber ? item.rowNumber === rep.rowNumber : itemIdx === idx;
          return matchesRow
            ? { ...item, Status: nextStatus, Balasan_Admin: nextReply }
            : item;
        });
        writeCachedProblemReports(updated);
        return updated;
      });
      setToastVariant('success');
      setToastMessage('Balasan & status laporan berhasil disimpan.');
    } catch (err) {
      setToastVariant('warning');
      setToastMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan balasan Admin.'
      );
    } finally {
      setSavingReplyIdx(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9F2] text-slate-800 font-sans antialiased selection:bg-[#5E217A] selection:text-white">
      {/* Toast Notification Container (diletakkan di atas tombol Bantuan) */}
      {toastMessage && (
        <div
          role={toastVariant === 'warning' ? 'alert' : 'status'}
          className={`fixed bottom-36 md:bottom-20 right-4 sm:right-5 z-50 max-w-md flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${
            toastVariant === 'warning'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-[#6AAE1F] text-white border-[#8CC63F]'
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

      {/* Top White Header + Logo NAI Terbaru + Jargon */}
      <header className="bg-white text-slate-900 sticky top-0 z-40 border-b border-slate-200 shadow-xs h-16">
        <div className="h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <BrandLogoImage
              alt="Logo Yayasan Rehabilitasi Nawasena Arsa Indonesia"
              wrapperClassName="h-11 sm:h-12 px-1 rounded-xl bg-white flex items-center justify-center shrink-0 overflow-hidden"
              imgClassName="h-10 sm:h-11 w-auto max-w-[120px] object-contain"
              fallbackWrapperClassName="h-11 sm:h-12 w-20 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden"
              iconClassName="w-5 h-5"
            />
            <div className="min-w-0">
              <h1 className="text-xs sm:text-base font-extrabold text-[#3E1252] leading-tight truncate">
                NAI - Yayasan Rehabilitasi Nawasena Arsa Indonesia
              </h1>
              <p className="text-[9px] sm:text-[11px] font-extrabold tracking-wider text-[#6AAE1F] uppercase leading-tight truncate mt-0.5">
                PEDULI - MENGEDUKASI - MENGISPIRASI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallBanner variant="header-button" />
            {(offlinePendingCount > 0 || !isDeviceOnline) && (
              <button
                type="button"
                onClick={() => void triggerSyncNow()}
                title={
                  !isDeviceOnline
                    ? 'Sedang offline — data tersimpan aman di HP'
                    : `${offlinePendingCount} data menunggu terkirim — ketuk untuk kirim sekarang`
                }
                aria-label="Status antrian sinkronisasi"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition shrink-0 ${
                  !isDeviceOnline
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                }`}
              >
                {!isDeviceOnline ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                ) : isOfflineSyncing ? (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="tabular-nums">
                  {offlinePendingCount > 0 ? `${offlinePendingCount} Pending` : 'Offline'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSelectView('notifikasi')}
              title="Buka Notifikasi"
              aria-label="Buka Notifikasi"
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F7F9F2] hover:bg-[#8CC63F]/20 border border-slate-200 text-[#5E217A] transition"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
              {totalNotificationCount > 0 && (
                <span
                  className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs ${
                    isSuperAdmin
                      ? 'bg-rose-600 text-white'
                      : 'bg-[#5E217A] text-white'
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
              className="inline-flex items-center gap-2 pl-1.5 pr-2 sm:pr-3 py-1 rounded-xl bg-[#F7F9F2] hover:bg-[#8CC63F]/20 border border-slate-200 transition text-left"
            >
              <StaffAvatar
                foto={loggedInStaffAvatar}
                name={loggedInStaff.name}
                sizeClass="w-7 h-7 sm:w-8 sm:h-8"
                textClass="text-[11px]"
                className="border border-[#8CC63F] shadow-xs"
              />
              <div className="hidden sm:block min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate max-w-[120px] leading-tight">
                  {loggedInStaff.name}
                </p>
                <p className="text-[10px] font-semibold text-[#5E217A] leading-tight">
                  {isSuperAdmin ? 'Master Admin' : 'Konselor'}
                </p>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Laptop Left Sidebar (Hijau #8CC63F Teks Putih) */}
      <aside
        aria-label="Navigasi Utama Laptop"
        className="hidden md:flex md:w-60 md:flex-col md:fixed md:top-16 md:bottom-0 md:left-0 bg-[#8CC63F] text-white z-30 border-r border-[#6AAE1F]"
      >
        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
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
                    ? 'bg-[#6AAE1F] text-white font-bold shadow-sm'
                    : 'text-white/95 hover:bg-[#6AAE1F]/70 font-semibold'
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
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#5E217A] text-white'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/25 space-y-2">
          <PWAInstallBanner variant="sidebar" />
          <button
            type="button"
            onClick={() => {
              void loadClients();
              void loadProblemReports();
              void syncStaffWithServer(false);
              void triggerSyncNow();
            }}
            disabled={isLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#6AAE1F] hover:bg-[#5E217A] rounded-xl transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Memuat...' : 'Muat Ulang Data'}</span>
          </button>
          <button
            type="button"
            onClick={() => clearAuthSession(false)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="md:pl-60 pb-24 md:pb-12">
        <PWAInstallBanner variant="ios-banner" />
        <main className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
          {/* Screen 1: Dashboard (Statistik + Diagram Kedatangan Klien, tanpa daftar klien) */}
          {activeView === 'dashboard' && (
            <DashboardView
              clients={clients}
              isLoading={isLoading}
              error={error}
              isSuperAdmin={isSuperAdmin}
              loggedInStaffName={loggedInStaff.name}
              onRetry={() => void loadClients()}
              onOpenForm={handleOpenCreateForm}
              onOpenUpload={isSuperAdmin ? () => handleSelectView('impor') : undefined}
              onOpenKlien={(filter) => {
                setInitialClientCardFilter(filter || 'ALL');
                setKlienSubView('daftar');
                handleSelectView('klien');
              }}
              onNotify={(msg) => setToastMessage(msg)}
              tahapanRows={tahapanRows}
              tahapanDecisions={tahapanDecisions}
              loggedInStaff={loggedInStaff}
              onSelectClient={handleOpenDetailClient}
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
                        ? 'font-semibold bg-[#5E217A] text-white shadow-xs'
                        : 'font-medium text-slate-600 hover:bg-[#F7F9F2]'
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
                        ? 'font-semibold bg-[#5E217A] text-white shadow-xs'
                        : 'font-medium text-slate-600 hover:bg-[#F7F9F2]'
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
                  initialCardFilter={initialClientCardFilter}
                  canEditClient={canEditClient}
                  canViewDetailClient={(client) =>
                    isSuperAdmin ||
                    canEditClient(client) ||
                    isClientFilledByAccount(client, loggedInStaff)
                  }
                  isClientInCardsView={(client) => isClientFilledByAccount(client, loggedInStaff)}
                  getStaffRoleForClient={(client) =>
                    getStaffAssignmentRoleForClient(client, loggedInStaff)
                  }
                  onRetry={() => void loadClients()}
                  onSelectClient={handleOpenDetailClient}
                  onEditClient={handleEditClient}
                  onDeleteClient={handleRequestDeleteClient}
                  onBulkDeleteClients={handleBulkDeleteClients}
                  onNotify={(msg) => setToastMessage(msg)}
                  onOpenForm={handleOpenCreateForm}
                  onOpenUpload={isSuperAdmin ? () => handleSelectView('impor') : undefined}
                  tahapanRows={tahapanRows}
                  tahapanDecisions={tahapanDecisions}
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
                  <div className="w-10 h-10 rounded-xl bg-[#5E217A] text-white flex items-center justify-center shrink-0">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      Notifikasi
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isSuperAdmin
                        ? 'Pemberitahuan klien pulang cepat (< 23 hari) dan laporan masalah dari Staf/Konselor.'
                        : 'Daftar klien baru dari Admin serta balasan laporan masalah Anda.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void loadClients();
                    void loadProblemReports();
                  }}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5E217A] bg-purple-50 hover:bg-purple-100 border border-[#5E217A]/25 rounded-xl transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>Perbarui</span>
                </button>
              </div>

              {/* Kartu Notifikasi: 1 kartu ringkas per klien memuat semua tahapan dengan sinyal bulat berwarna */}
              {combinedSortedNotifCards.length > 0 && (
                <section className="space-y-3" aria-label="Notifikasi Tahapan dan Klien Baru">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#3E1252]">
                      Notifikasi Tahapan &amp; Klien Baru ({combinedSortedNotifCards.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-4 h-4 rounded-full bg-white border border-slate-300 inline-block" />
                        Belum
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-4 h-4 rounded-full bg-amber-400 border border-amber-500 inline-block" />
                        Mendekati
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-4 h-4 rounded-full bg-rose-500 border border-rose-600 inline-block" />
                        Terlambat
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-4 h-4 rounded-full bg-emerald-500 border border-emerald-600 text-white inline-flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        </span>
                        Tepat waktu
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-4 h-4 rounded-full bg-rose-500 border border-rose-600 text-white inline-flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        </span>
                        Selesai telat
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {combinedSortedNotifCards.map((card) => {
                      if (card.kind === 'tahapan_client') {
                        const tc = card.card;
                        const hasArrival = Boolean(card.adminTask || card.asstNotif);
                        const isLate = tc.priority === 1;
                        const isSoon = tc.priority === 2;
                        const allComplete = tc.doneCount === tc.steps.length;
                        const borderCls = isLate
                          ? 'border-rose-300 bg-rose-50/30'
                          : isSoon
                            ? 'border-amber-300 bg-amber-50/30'
                            : hasArrival
                              ? 'border-blue-300 bg-blue-50/35'
                              : allComplete
                                ? 'border-emerald-200 bg-emerald-50/25'
                                : 'border-slate-200 bg-white';
                        const badgeCls = isLate
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : isSoon
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : hasArrival
                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                              : allComplete
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-slate-100 text-slate-700 border border-slate-200';
                        const badgeText = isLate
                          ? `${tc.lateCount} Terlambat`
                          : isSoon
                            ? `${tc.soonCount} Mendekati`
                            : hasArrival
                              ? 'Klien Baru'
                              : allComplete
                                ? 'Selesai'
                                : 'Berjalan';
                        const btnCls = isLate
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : isSoon
                            ? 'bg-amber-600 hover:bg-amber-700 text-white'
                            : hasArrival
                              ? 'bg-blue-600 hover:bg-blue-700 text-white'
                              : 'bg-[#5E217A] hover:bg-[#4B1A62] text-white';

                        const arrivalDateDisplay = card.adminTask
                          ? formatCellValue(card.adminTask.tanggalKedatangan, true) || '-'
                          : card.asstNotif
                            ? formatIsoToDdMmYyyy(card.asstNotif.tanggalKedatangan) || '-'
                            : '';

                        return (
                          <div
                            key={card.id}
                            className={`border rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3 ${borderCls}`}
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-slate-900 truncate">
                                    {tc.clientName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                                    {tc.noRekamMedis}
                                    {isSuperAdmin && tc.konselorName ? ` · ${tc.konselorName}` : ''}
                                  </p>
                                </div>
                                <span className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold ${badgeCls}`}>
                                  {badgeText}
                                </span>
                              </div>

                              {hasArrival && (
                                <div className="flex items-start justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2">
                                  <div className="min-w-0 text-[11px] text-blue-900 space-y-0.5">
                                    <p className="font-bold">
                                      {card.adminTask ? 'Klien Baru' : 'Klien Baru (Asisten)'}
                                      <span className="font-mono font-semibold text-blue-700 ml-1.5 tabular-nums">
                                        Datang: {arrivalDateDisplay}
                                      </span>
                                    </p>
                                    <p className="text-blue-800 truncate">
                                      {card.adminTask
                                        ? `Dibagi oleh Admin ${card.adminTask.assignedBy}`
                                        : `Ditunjuk oleh ${card.asstNotif?.assignedByName} sebagai Asisten Konselor`}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (card.adminTask) {
                                        dismissStaffAssignmentNotification(
                                          loggedInStaff.name,
                                          card.adminTask.client
                                        );
                                      } else if (card.asstNotif) {
                                        dismissAssistantNotification(
                                          loggedInStaff.name,
                                          card.asstNotif.noRekamMedis || card.asstNotif.clientName
                                        );
                                      }
                                      setNotifTick((v) => v + 1);
                                    }}
                                    className="shrink-0 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-white hover:bg-blue-100 border border-blue-200 rounded-lg transition"
                                  >
                                    Tutup
                                  </button>
                                </div>
                              )}

                              <ul className="divide-y divide-slate-200/70 rounded-xl bg-white/85 border border-slate-200/70 px-3">
                                {tc.steps.map(({ step, signal, signalTitle }) => {
                                  const displayDate =
                                    step.deadlineDisplay || step.actualDateDisplay || '-';
                                  let dotEl;
                                  if (signal === 'selesai_tepat') {
                                    dotEl = (
                                      <span
                                        title={signalTitle}
                                        aria-label={signalTitle}
                                        className="w-5 h-5 rounded-full bg-emerald-500 border border-emerald-600 text-white inline-flex items-center justify-center shrink-0"
                                      >
                                        <Check className="w-3 h-3" strokeWidth={3} />
                                      </span>
                                    );
                                  } else if (signal === 'selesai_telat') {
                                    dotEl = (
                                      <span
                                        title={signalTitle}
                                        aria-label={signalTitle}
                                        className="w-5 h-5 rounded-full bg-rose-500 border border-rose-600 text-white inline-flex items-center justify-center shrink-0"
                                      >
                                        <Check className="w-3 h-3" strokeWidth={3} />
                                      </span>
                                    );
                                  } else if (signal === 'cukup_1x') {
                                    dotEl = (
                                      <span
                                        title={signalTitle}
                                        aria-label={signalTitle}
                                        className="w-5 h-5 rounded-full bg-[#5E217A]/15 border border-[#5E217A]/40 text-[#5E217A] inline-flex items-center justify-center shrink-0"
                                      >
                                        <Check className="w-3 h-3" strokeWidth={3} />
                                      </span>
                                    );
                                  } else if (signal === 'terlambat') {
                                    dotEl = (
                                      <span
                                        title={signalTitle}
                                        aria-label={signalTitle}
                                        className="w-5 h-5 rounded-full bg-rose-500 border border-rose-600 inline-block shrink-0"
                                      />
                                    );
                                  } else if (signal === 'mendekati') {
                                    dotEl = (
                                      <span
                                        title={signalTitle}
                                        aria-label={signalTitle}
                                        className="w-5 h-5 rounded-full bg-amber-400 border border-amber-500 inline-block shrink-0"
                                      />
                                    );
                                  } else if (signal === 'opsional_lewat') {
                                    dotEl = (
                                      <span
                                        title={signalTitle}
                                        aria-label={signalTitle}
                                        className="w-5 h-5 rounded-full bg-slate-300 border border-slate-400 inline-block shrink-0"
                                      />
                                    );
                                  } else {
                                    dotEl = (
                                      <span
                                        title={signalTitle}
                                        aria-label={signalTitle}
                                        className="w-5 h-5 rounded-full bg-white border-2 border-slate-300 inline-block shrink-0"
                                      />
                                    );
                                  }

                                  return (
                                    <li
                                      key={step.def.key}
                                      className="flex items-center justify-between gap-2 py-1.5"
                                    >
                                      <span className="text-xs font-medium text-slate-800 truncate">
                                        {step.def.shortLabel}
                                        <span className="ml-1.5 font-mono text-[11px] text-slate-500 tabular-nums">
                                          {displayDate}
                                        </span>
                                      </span>
                                      {dotEl}
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                {tc.doneCount}/{tc.steps.length} selesai
                              </span>
                              <div className="flex items-center gap-2">
                                {tc.canMarkCukup1x && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void handleToggleCukup1x({
                                        client: tc.client,
                                        enabled: true,
                                      }).catch((err) => {
                                        setToastVariant('warning');
                                        setToastMessage(
                                          err instanceof Error ? err.message : 'Gagal menyimpan Cukup 1x.'
                                        );
                                      });
                                    }}
                                    className="px-3 py-1.5 text-xs font-bold text-[#5E217A] bg-white hover:bg-purple-50 border border-[#5E217A]/35 rounded-xl transition"
                                  >
                                    Cukup 1x
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenDetailClient(tc.client)}
                                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition ${btnCls}`}
                                >
                                  Buka Klien
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      if (card.kind === 'klien_baru_admin') {
                        const task = card.task;
                        const tglDisplay = formatCellValue(task.tanggalKedatangan, true) || '-';
                        return (
                          <div
                            key={card.id}
                            className="bg-blue-50/50 border border-blue-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <span className="inline-block px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold">
                                Klien Baru
                              </span>
                              <p className="text-sm font-bold text-slate-900">
                                {task.clientName}
                              </p>
                              <p className="text-xs text-slate-600">
                                Dibagi oleh Admin <span className="font-semibold">{task.assignedBy}</span>
                              </p>
                              <p className="text-xs text-slate-600 font-mono tabular-nums">
                                {task.noRekamMedis || 'Belum ada No. RM'} · Datang: {tglDisplay}
                              </p>
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-blue-100">
                              <button
                                type="button"
                                onClick={() => {
                                  dismissStaffAssignmentNotification(loggedInStaff.name, task.client);
                                  setNotifTick((v) => v + 1);
                                }}
                                className="px-3 py-2 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition"
                              >
                                Tutup
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditClient(task.client, 2)}
                                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition"
                              >
                                Buka Klien
                              </button>
                            </div>
                          </div>
                        );
                      }

                      // Klien Baru untuk Asisten Konselor (dipilih oleh Konselor)
                      const n = card.notif;
                      const matchClient =
                        clients.find(
                          (c) =>
                            normalizeTahapanRm(c['NO REKAM MEDIS']) ===
                            normalizeTahapanRm(n.noRekamMedis)
                        ) || null;
                      const tglDisplay = formatIsoToDdMmYyyy(n.tanggalKedatangan) || '-';
                      return (
                        <div
                          key={card.id}
                          className="bg-blue-50/50 border border-blue-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold">
                              Klien Baru (Asisten)
                            </span>
                            <p className="text-sm font-bold text-slate-900">
                              {n.clientName}
                            </p>
                            <p className="text-xs text-slate-600">
                              Ditunjuk oleh <span className="font-semibold">{n.assignedByName}</span> sebagai Asisten Konselor
                            </p>
                            <p className="text-xs text-slate-600 font-mono tabular-nums">
                              {n.noRekamMedis || 'Belum ada No. RM'} · Datang: {tglDisplay}
                            </p>
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-blue-100">
                            <button
                              type="button"
                              onClick={() => {
                                dismissAssistantNotification(
                                  loggedInStaff.name,
                                  n.noRekamMedis || n.clientName
                                );
                                setNotifTick((v) => v + 1);
                              }}
                              className="px-3 py-2 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition"
                            >
                              Tutup
                            </button>
                            {matchClient && (
                              <button
                                type="button"
                                onClick={() => handleOpenDetailClient(matchClient)}
                                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition"
                              >
                                Buka Klien
                              </button>
                            )}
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

              {/* Screen 9: Laporan Masalah Staf / Konselor */}
              {staffVisibleReports.length > 0 && (
                <section className="space-y-3" aria-label="Laporan Masalah Staf dan Konselor">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#3E1252] flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#5E217A]" />
                      {isSuperAdmin
                        ? `Laporan Masalah Staf / Konselor (${staffVisibleReports.length})`
                        : `Laporan Masalah Saya & Balasan Admin (${staffVisibleReports.length})`}
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    {staffVisibleReports.map((rep, idx) => {
                      const currentStatus =
                        replyStatusByIdx[idx] ?? rep.Status ?? 'Baru';
                      const currentReply =
                        replyDraftByIdx[idx] ?? rep.Balasan_Admin ?? '';
                      const statusLower = String(currentStatus).trim().toLowerCase();
                      const statusBadgeCls =
                        statusLower === 'selesai'
                          ? 'bg-[#8CC63F]/20 text-[#3E1252] border-[#6AAE1F]/40'
                          : statusLower === 'ditangani'
                          ? 'bg-amber-100 text-amber-800 border-amber-200'
                          : 'bg-[#5E217A] text-white border-[#3E1252]';

                      return (
                        <div
                          key={`${rep.rowNumber || idx}-${rep.Tanggal_Jam}-${rep.Nama}`}
                          className="bg-white border border-[#5E217A]/25 rounded-2xl p-4 shadow-xs space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${statusBadgeCls}`}
                              >
                                {rep.Status || 'Baru'}
                              </span>
                              <span className="text-xs sm:text-sm font-bold text-slate-900">
                                Laporan Masalah dari {rep.Peran} {rep.Nama}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {formatTimestampDisplay(rep.Tanggal_Jam)} · {rep.Layar} ({rep.Perangkat})
                            </span>
                          </div>

                          <p className="text-xs sm:text-sm text-slate-800 bg-[#F7F9F2] rounded-xl p-3 border border-slate-200/70">
                            {rep.Masalah_Yang_Diketik}
                          </p>

                          {rep.Link_Screenshot && (
                            <div>
                              <a
                                href={rep.Link_Screenshot}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E217A] hover:underline"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Lihat Screenshot Masalah
                              </a>
                            </div>
                          )}

                          {isSuperAdmin ? (
                            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                              <select
                                value={currentStatus}
                                onChange={(e) =>
                                  setReplyStatusByIdx((prev) => ({
                                    ...prev,
                                    [idx]: e.target.value,
                                  }))
                                }
                                aria-label="Status laporan"
                                className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A] min-h-[40px]"
                              >
                                <option value="Baru">Baru</option>
                                <option value="Ditangani">Ditangani</option>
                                <option value="Selesai">Selesai</option>
                              </select>
                              <input
                                type="text"
                                value={currentReply}
                                onChange={(e) =>
                                  setReplyDraftByIdx((prev) => ({
                                    ...prev,
                                    [idx]: e.target.value,
                                  }))
                                }
                                placeholder="Tulis balasan Admin untuk staf/konselor..."
                                className="flex-1 px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5E217A] min-h-[40px]"
                              />
                              <button
                                type="button"
                                disabled={savingReplyIdx === idx}
                                onClick={() => void handleReplyProblemReport(rep, idx)}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl transition disabled:opacity-50 min-h-[40px] whitespace-nowrap"
                              >
                                {savingReplyIdx === idx ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Send className="w-3.5 h-3.5" />
                                )}
                                <span>Kirim Balasan</span>
                              </button>
                            </div>
                          ) : (
                            rep.Balasan_Admin && (
                              <div className="bg-[#8CC63F]/15 border border-[#6AAE1F]/35 rounded-xl p-3">
                                <span className="text-[11px] font-bold text-[#3E1252] block">
                                  Balasan Admin:
                                </span>
                                <p className="text-xs sm:text-sm text-slate-800 mt-0.5">
                                  {rep.Balasan_Admin}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {combinedSortedNotifCards.length === 0 &&
                earlyDischargeAlerts.length === 0 &&
                staffVisibleReports.length === 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2 shadow-xs">
                    <CheckCircle2 className="w-10 h-10 text-[#6AAE1F] mx-auto" />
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
                        ? 'font-semibold bg-[#5E217A] text-white shadow-xs'
                        : 'font-medium text-slate-600 hover:bg-[#F7F9F2]'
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
                            ? 'font-semibold bg-[#5E217A] text-white shadow-xs'
                            : 'font-medium text-slate-600 hover:bg-[#F7F9F2]'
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
                            ? 'font-semibold bg-[#5E217A] text-white shadow-xs'
                            : 'font-medium text-slate-600 hover:bg-[#F7F9F2]'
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
                            ? 'font-semibold bg-[#5E217A] text-white shadow-xs'
                            : 'font-medium text-slate-600 hover:bg-[#F7F9F2]'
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
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-xs transition disabled:opacity-40"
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
                isActive ? 'text-[#5E217A] font-bold' : 'text-slate-500 font-medium'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-4 h-0.5 bg-[#6AAE1F] rounded-b-full" />
              )}
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.badgeCount !== undefined && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ${
                      isSuperAdmin ? 'bg-rose-600 text-white' : 'bg-[#5E217A] text-white'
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

      {/* Screen 6: Pop-up Ungu (Konselor, saat pertama kali masuk) */}
      {loginPopupMode === 'purple' && firstPendingTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-ungu-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-[#5E217A]/30 w-full max-w-md overflow-hidden">
            <div className="bg-[#5E217A] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 shrink-0" />
                <h2 id="popup-ungu-title" className="text-base font-bold">
                  Klien Baru Untuk Kamu
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLoginPopupMode(null)}
                aria-label="Tutup pop-up"
                className="p-1.5 rounded-lg text-purple-100 hover:text-white hover:bg-[#3E1252] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-purple-50 border border-[#5E217A]/25 rounded-xl p-4 space-y-1">
                <p className="text-sm font-bold text-slate-900">
                  {firstPendingTask.clientName} - Dibagi oleh Admin {firstPendingTask.assignedBy}
                </p>
                {firstPendingTask.noRekamMedis && (
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    No. RM: {firstPendingTask.noRekamMedis}
                  </p>
                )}
                {pendingTasks.length > 1 && (
                  <p className="text-xs font-medium text-[#5E217A] pt-1">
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
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl shadow-xs transition min-h-[44px]"
                >
                  Lihat Klien
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pop-up Laporan Masalah Baru (Khusus Admin) */}
      {loginPopupMode === 'admin_report' && isSuperAdmin && firstPendingReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-laporan-admin-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-[#5E217A]/30 w-full max-w-md overflow-hidden">
            <div className="bg-[#5E217A] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-5 h-5 shrink-0" />
                <h2 id="popup-laporan-admin-title" className="text-base font-bold">
                  Laporan Masalah Baru dari {firstPendingReport.Peran} {firstPendingReport.Nama}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLoginPopupMode(null)}
                aria-label="Tutup pop-up"
                className="p-1.5 rounded-lg text-purple-100 hover:text-white hover:bg-[#3E1252] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-[#F7F9F2] border border-slate-200 rounded-xl p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#5E217A]">
                  Layar: {firstPendingReport.Layar} ({firstPendingReport.Perangkat})
                </p>
                <p className="text-sm font-medium text-slate-900">
                  {firstPendingReport.Masalah_Yang_Diketik}
                </p>
                {pendingProblemReports.length > 1 && (
                  <p className="text-xs font-semibold text-[#5E217A] pt-1">
                    +{pendingProblemReports.length - 1} laporan masalah lainnya menunggu dicek.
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
                    setLoginPopupMode(null);
                    handleSelectView('notifikasi');
                  }}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl shadow-xs transition min-h-[44px]"
                >
                  Buka Notifikasi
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
        onNotifyAssignedAssistant={(info) => {
          const entry: AssistantAssignmentNotification = {
            id: `ast-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            targetStaffName: info.targetStaffName,
            clientName: info.clientName,
            noRekamMedis: info.noRekamMedis,
            tanggalKedatangan: info.tanggalKedatangan,
            assignedByName: info.assignedByName,
            rowNumber: info.rowNumber,
            createdAt: new Date().toISOString(),
          };
          const updatedList = addLocalAssistantNotification(entry);
          setServerAsstNotifs(updatedList);
          setNotifTick((v) => v + 1);
          void sendAssistantNotificationToGas(entry);
        }}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingClient(null);
          setFormInitialTab(undefined);
        }}
        onStepSynced={() => void loadClients()}
        onSuccess={(
          name,
          isEdit,
          photoWarning,
          customSuccessMessage,
          savedRecord,
          isOfflineQueued
        ) =>
          void handleFormSuccess(
            name,
            isEdit,
            photoWarning,
            customSuccessMessage,
            savedRecord,
            isOfflineQueued
          )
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
        tahapanRows={tahapanRows}
        tahapanDecisions={tahapanDecisions}
        onSaveTahapanStep={handleSaveTahapanStep}
        onToggleCukup1x={handleToggleCukup1x}
        onClose={() => setSelectedClient(null)}
      />

      {/* Modal 3: Konfirmasi Hapus Klien (Satuan / Massal) */}
      <DeleteClientModal
        clients={deletingClients}
        onClose={() => setDeletingClients([])}
        onDeleted={(summaryText, deleted) => void handleClientsDeleted(summaryText, deleted)}
      />

      {/* Screen 8 & 9: Tombol Mengambang Bantuan (Ungu #5E217A) + Modal FAQ & Lapor Masalah */}
      <button
        type="button"
        onClick={() => setIsHelpOpen(true)}
        aria-label="Pusat Bantuan dan Laporkan Masalah"
        className="fixed bottom-20 md:bottom-5 right-4 z-50 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#5E217A] hover:bg-[#3E1252] text-white font-bold text-xs sm:text-sm shadow-xl border border-white/20 transition min-h-[44px]"
      >
        <HelpCircle className="w-5 h-5 shrink-0" />
        <span>Bantuan</span>
      </button>

      <HelpCenterModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        currentUserName={loggedInStaff.name}
        currentUserRoleLabel={isSuperAdmin ? 'Admin' : 'Konselor'}
        isAdmin={isSuperAdmin}
        currentScreenLabel={currentScreenLabel}
        reports={problemReports}
        isSubmittingReport={isSubmittingReport}
        onSubmitReport={handleSubmitProblemReport}
      />
    </div>
  );
}
