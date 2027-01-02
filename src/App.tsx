/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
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
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ClientRecord, createEmptyClientForm } from './types/client';
import {
  acceptAssistantNotificationInGas,
  fetchClientsWithNotifications,
  fetchProblemReportsFromGas,
  fetchStaffFromGas,
  ProblemReportRecord,
  removeAssistantNotificationInGas,
  replyProblemReportInGas,
  saveClient,
  saveHandlingDecisionToGas,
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
  ClientHandlingDecision,
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanStepKey,
} from './types/tahapan';
import {
  addLocalAssistantNotification,
  canUserToggleCukup1x,
  countActiveClientsHandledByAssistant,
  createEmptyTahapanRow,
  dismissAssistantNotification,
  formatIsoToDdMmYyyy,
  formatSharedDateTime,
  getAsesmenDeadlineWarning,
  getClientHandlingKey,
  getHandlingDecisionForClient,
  getStoredAssistantNotifications,
  getStoredHandlingDecisions,
  getStoredTahapanDecisions,
  getStoredTahapanRows,
  getTodayIsoLocal,
  getUnreadAssistantNotificationsForStaff,
  hasClientAssignedAssistant,
  mergeHandlingDecisions,
  MIN_CARE_DAYS,
  normalizeTahapanRm,
  removeLocalAssistantNotificationsForClient,
  saveStoredAssistantNotifications,
  saveStoredHandlingDecisions,
  saveStoredTahapanDecisions,
  saveStoredTahapanRows,
  upsertLocalHandlingDecision,
} from './utils/tahapan';
import {
  addEarlyDischargeNotification,
  addStaffAssignmentNotification,
  canStaffEditClient,
  dismissEarlyDischargeNotification,
  exportClientsToCsv,
  formatCellValue,
  formatTimestampDisplay,
  getClientDisplayName,
  getEarlyDischargeAlertsForMasterAdmin,
  getPendingStaffClientTasks,
  getStaffAssignmentRoleForClient,
  getStoredBrandLogo,
  getStoredStaffAvatars,
  getTanggalKedatanganRaw,
  isClientDischarged,
  isClientFilledByAccount,
  recordLocalClientOwnership,
  replaceStoredStaffAvatars,
  saveStoredBrandLogo,
  saveStoredStaffAvatar,
  syncDischargeSnapshotAndDetectNew,
  syncServerAdminUploadedClients,
  toDateInputValue,
} from './utils/helpers';
import { AppLoginScreen } from './components/AppLoginScreen';
import { AppLoadingScreen } from './components/AppLoadingScreen';
import { BrandLogoImage } from './components/BrandLogoImage';
import { StaffAvatar } from './components/StaffAvatar';
import { DashboardView } from './components/DashboardView';
import { ClientDirectory } from './components/ClientDirectory';
import { ClientFormModal } from './components/ClientFormModal';
import { ClientDetailModal } from './components/ClientDetailModal';
import { ClientQuickDataModal } from './components/ClientQuickDataModal';
import { DischargeClientModal } from './components/DischargeClientModal';
import { TahapanKlienModal } from './components/TahapanKlienModal';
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
import { useVirtualKeyboardOpen } from './hooks/useVirtualKeyboardOpen';
import {
  getMobileNotificationPermission,
  MobileNotifPermission,
  requestMobileNotificationPermission,
  showMobileNotification,
} from './utils/mobileNotifications';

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
  const isKeyboardOpen = useVirtualKeyboardOpen();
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
  const [handlingDecisions, setHandlingDecisions] = useState<
    Record<string, ClientHandlingDecision>
  >(() => getStoredHandlingDecisions());
  const [quickDataClient, setQuickDataClient] = useState<ClientRecord | null>(null);
  const [dischargeTargetClient, setDischargeTargetClient] = useState<ClientRecord | null>(null);
  const [tahapanModalClient, setTahapanModalClient] = useState<ClientRecord | null>(null);
  const [assistantPickerClient, setAssistantPickerClient] = useState<ClientRecord | null>(null);
  const [isHandlingActionBusy, setIsHandlingActionBusy] = useState<string | null>(null);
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
  const [mobileNotifPermission, setMobileNotifPermission] = useState<MobileNotifPermission>(
    () => getMobileNotificationPermission()
  );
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
  const [skipInitialLoadingScreen, setSkipInitialLoadingScreen] = useState<boolean>(false);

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

  const unreadAssistantNotifs = useMemo(
    () =>
      getUnreadAssistantNotificationsForStaff(
        loggedInStaff?.name,
        serverAsstNotifs
      ),
    [loggedInStaff?.name, serverAsstNotifs, notifTick]
  );

  // Menu Notifikasi HANYA menampilkan kartu klien baru yang belum diputuskan
  // (untuk Konselor: dibagikan Admin; untuk Asisten: diserahkan Konselor)
  const pendingNewClientNotifs = useMemo(() => {
    if (!loggedInStaff || isSuperAdmin) return [];
    const todayIso = getTodayIsoLocal();
    const myNameLower = loggedInStaff.name.trim().toLowerCase();

    type PendingNotifCard = {
      id: string;
      kind: 'admin_to_konselor' | 'konselor_to_asisten';
      client: ClientRecord | null;
      clientName: string;
      noRekamMedis: string;
      gender: string;
      arrivalIso: string;
      arrivalDisplay: string;
      asal: string;
      statusTat: string;
      sumberBiaya: string;
      penjelasanGrup: string;
      sharedAtDisplay: string;
      assignedByName: string;
      asesmenWarning: ReturnType<typeof getAsesmenDeadlineWarning>;
      asstNotif?: AssistantAssignmentNotification;
      sortDaysDiff: number;
    };

    const items: PendingNotifCard[] = [];
    const seenKeys = new Set<string>();

    // 1. Kartu klien baru untuk Konselor yang dibagikan Admin dan belum diputuskan
    if (loggedInStaff.roles.konselor) {
      clients.forEach((client) => {
        if (isClientDischarged(client)) return;
        const konselorName = String(client['NAMA KONSELOR'] || '').trim().toLowerCase();
        if (!konselorName || konselorName !== myNameLower) return;
        // Jika sudah ada Asisten yang dipilih, berarti Konselor sudah memutuskan
        if (hasClientAssignedAssistant(client)) return;

        const decision = getHandlingDecisionForClient(client, handlingDecisions);
        if (decision && decision.status !== 'belum_ditangani') return;

      const key = getClientHandlingKey(client);
      if (key && seenKeys.has(key)) return;
      if (key) seenKeys.add(key);

      const arrivalIso = toDateInputValue(getTanggalKedatanganRaw(client));
      const warning = getAsesmenDeadlineWarning(arrivalIso, todayIso);
      const matchedAdminTask = pendingTasks.find((t) => {
        const rmA = normalizeTahapanRm(t.noRekamMedis);
        const rmB = normalizeTahapanRm(client['NO REKAM MEDIS']);
        if (rmA && rmB) return rmA === rmB;
        return t.client._rowNumber && client._rowNumber && t.client._rowNumber === client._rowNumber;
      });

      items.push({
        id: `notif-konselor-${key || client['NO REKAM MEDIS']}`,
        kind: 'admin_to_konselor',
        client,
        clientName:
          getClientDisplayName(client) ||
          formatCellValue(client['NAMA SEMENTARA']) ||
          'Klien Baru',
        noRekamMedis: formatCellValue(client['NO REKAM MEDIS']) || 'Belum ada No. RM',
        gender: formatCellValue(client['L/P']) || '-',
        arrivalIso,
        arrivalDisplay: formatIsoToDdMmYyyy(arrivalIso) || '-',
        asal: formatCellValue(client['SUMBER PASIEN']) || '-',
        statusTat: formatCellValue(client['TAT / TAT MEDIS']) || '-',
        sumberBiaya: formatCellValue(client['SUMBER BIAYA']) || '-',
        penjelasanGrup: String(client['PENJELASAN DARI GRUP'] || '').trim(),
        sharedAtDisplay: formatSharedDateTime(
          decision?.sharedAt || matchedAdminTask?.createdAt
        ),
        assignedByName: decision?.sharedBy || matchedAdminTask?.assignedBy || 'Admin',
        asesmenWarning: warning,
        sortDaysDiff: warning ? warning.daysDiff : 9999,
      });
      });
    }

    // 2. Kartu klien yang diserahkan oleh Konselor kepada Asisten ini
    unreadAssistantNotifs.forEach((notif) => {
      if (notif.acceptedAt) return;
      const rmNorm = normalizeTahapanRm(notif.noRekamMedis);
      const matchClient =
        clients.find((c) => {
          if (rmNorm && normalizeTahapanRm(c['NO REKAM MEDIS']) === rmNorm) return true;
          return (
            Boolean(notif.rowNumber) &&
            c._rowNumber === notif.rowNumber
          );
        }) || null;

      if (matchClient && isClientDischarged(matchClient)) return;
      // Lewati notifikasi usang jika Asisten sudah diganti atau dibatalkan oleh Konselor/Admin
      if (matchClient) {
        const currentAsstLower = String(matchClient['ASST. KONSELOR'] || '').trim().toLowerCase();
        if (!currentAsstLower || currentAsstLower !== myNameLower) return;
      }
      const decision = matchClient
        ? getHandlingDecisionForClient(matchClient, handlingDecisions)
        : null;
      if (
        decision?.status === 'diterima_asisten' &&
        decision.acceptedAt &&
        (!decision.acceptedByAssistant ||
          decision.acceptedByAssistant.trim().toLowerCase() === myNameLower)
      ) {
        return;
      }
      if (
        decision?.status === 'tangani_sendiri' &&
        decision.decidedBy &&
        decision.decidedBy.trim().toLowerCase() === myNameLower
      ) {
        return;
      }

      const key = matchClient
        ? getClientHandlingKey(matchClient)
        : `asst:${rmNorm || notif.id}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);

      const arrivalIso = toDateInputValue(
        matchClient ? getTanggalKedatanganRaw(matchClient) : notif.tanggalKedatangan
      );
      const warning = getAsesmenDeadlineWarning(arrivalIso, todayIso);

      items.push({
        id: `notif-asst-${notif.id}`,
        kind: 'konselor_to_asisten',
        client: matchClient,
        clientName: matchClient
          ? getClientDisplayName(matchClient) || notif.clientName
          : notif.clientName,
        noRekamMedis:
          (matchClient ? formatCellValue(matchClient['NO REKAM MEDIS']) : notif.noRekamMedis) ||
          'Belum ada No. RM',
        gender: matchClient ? formatCellValue(matchClient['L/P']) || '-' : '-',
        arrivalIso,
        arrivalDisplay: formatIsoToDdMmYyyy(arrivalIso) || '-',
        asal: matchClient ? formatCellValue(matchClient['SUMBER PASIEN']) || '-' : '-',
        statusTat: matchClient ? formatCellValue(matchClient['TAT / TAT MEDIS']) || '-' : '-',
        sumberBiaya: matchClient ? formatCellValue(matchClient['SUMBER BIAYA']) || '-' : '-',
        penjelasanGrup: matchClient
          ? String(matchClient['PENJELASAN DARI GRUP'] || '').trim()
          : '',
        sharedAtDisplay: formatSharedDateTime(notif.createdAt),
        assignedByName: notif.assignedByName || 'Konselor',
        asesmenWarning: warning,
        asstNotif: notif,
        sortDaysDiff: warning ? warning.daysDiff : 9999,
      });
    });

    // Fallback: klien aktif yang sudah ditandai diserahkan ke Asisten ini di handlingDecisions
    // namun belum sempat diterima (memastikan notifikasi tetap muncul lintas perangkat).
    clients.forEach((client) => {
      if (isClientDischarged(client)) return;
      const role = getStaffAssignmentRoleForClient(client, loggedInStaff);
      if (role !== 'ASISTEN') return;
      const decision = getHandlingDecisionForClient(client, handlingDecisions);
      if (!decision || decision.status !== 'diserahkan_asisten' || decision.acceptedAt) return;
      if (
        decision.assignedAssistant &&
        decision.assignedAssistant.trim().toLowerCase() !== myNameLower
      ) {
        return;
      }

      const key = getClientHandlingKey(client);
      if (key && seenKeys.has(key)) return;
      if (key) seenKeys.add(key);

      const arrivalIso = toDateInputValue(getTanggalKedatanganRaw(client));
      const warning = getAsesmenDeadlineWarning(arrivalIso, todayIso);
      const rmStr = formatCellValue(client['NO REKAM MEDIS']) || 'Belum ada No. RM';
      const cName =
        getClientDisplayName(client) ||
        formatCellValue(client['NAMA SEMENTARA']) ||
        'Klien';

      items.push({
        id: `notif-asst-dec-${key || rmStr}-${decision.decidedAt || ''}`,
        kind: 'konselor_to_asisten',
        client,
        clientName: cName,
        noRekamMedis: rmStr,
        gender: formatCellValue(client['L/P']) || '-',
        arrivalIso,
        arrivalDisplay: formatIsoToDdMmYyyy(arrivalIso) || '-',
        asal: formatCellValue(client['SUMBER PASIEN']) || '-',
        statusTat: formatCellValue(client['TAT / TAT MEDIS']) || '-',
        sumberBiaya: formatCellValue(client['SUMBER BIAYA']) || '-',
        penjelasanGrup: String(client['PENJELASAN DARI GRUP'] || '').trim(),
        sharedAtDisplay: formatSharedDateTime(decision.sharedAt || decision.decidedAt),
        assignedByName:
          decision.sharedBy ||
          decision.decidedBy ||
          formatCellValue(client['NAMA KONSELOR']) ||
          'Konselor',
        asesmenWarning: warning,
        asstNotif: {
          id: `dec-${key || rmStr}`,
          targetStaffName: loggedInStaff.name,
          clientName: cName,
          noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
          tanggalKedatangan: arrivalIso,
          assignedByName:
            decision.sharedBy ||
            decision.decidedBy ||
            formatCellValue(client['NAMA KONSELOR']) ||
            'Konselor',
          createdAt: decision.sharedAt || decision.decidedAt || new Date().toISOString(),
          rowNumber: client._rowNumber,
        },
        sortDaysDiff: warning ? warning.daysDiff : 9999,
      });
    });

    // Urutkan batas asesmen paling dekat di atas
    return items.sort((a, b) => a.sortDaysDiff - b.sortDaysDiff);
  }, [loggedInStaff, isSuperAdmin, clients, handlingDecisions, pendingTasks, unreadAssistantNotifs, notifTick]);

  const pendingNotifClientKeys = useMemo(() => {
    const set = new Set<string>();
    pendingNewClientNotifs.forEach((item) => {
      if (item.client) {
        const key = getClientHandlingKey(item.client);
        if (key) set.add(key);
        const rmNorm = normalizeTahapanRm(item.client['NO REKAM MEDIS']);
        if (rmNorm) set.add(`rm:${rmNorm}`);
        if (typeof item.client._rowNumber === 'number') {
          set.add(`row:${item.client._rowNumber}`);
        }
      } else {
        const rmNorm = normalizeTahapanRm(item.noRekamMedis);
        if (rmNorm) set.add(`rm:${rmNorm}`);
      }
    });
    return set;
  }, [pendingNewClientNotifs]);

  const totalNotificationCount = isSuperAdmin
    ? earlyDischargeAlerts.length + pendingProblemReports.length
    : pendingNewClientNotifs.length;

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
      setSkipInitialLoadingScreen(false);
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
        handlingDecisions: srvHandlingDecisions,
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
      if (srvHandlingDecisions && Object.keys(srvHandlingDecisions).length > 0) {
        const mergedHandling = mergeHandlingDecisions(
          getStoredHandlingDecisions(),
          srvHandlingDecisions
        );
        setHandlingDecisions(mergedHandling);
        saveStoredHandlingDecisions(mergedHandling);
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
          asisten: String(params.client['ASST. KONSELOR'] || '').trim(),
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
      if (!canUserToggleCukup1x(params.client, loggedInStaff)) {
        throw new Error('Hanya penanggung jawab klien atau Admin yang dapat menekan Cukup 1x.');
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
      setToastMessage(
        params.enabled
          ? 'Tindakan Ke-2 dimunculkan (Rencana Terapi Ke-2, Konseling Ke-2, dan URICA & WHOQOL Ke-2).'
          : 'Tindakan Ke-2 disembunyikan kembali.'
      );
    },
    [loggedInStaff]
  );

  const handleTanganiSendiri = useCallback(
    async (client: ClientRecord) => {
      if (!loggedInStaff) return;
      const clientKey = getClientHandlingKey(client);
      if (!clientKey) return;
      setIsHandlingActionBusy(clientKey);
      try {
        const decision: ClientHandlingDecision = {
          rm: String(client['NO REKAM MEDIS'] || '').trim(),
          clientKey,
          status: 'tangani_sendiri',
          decidedBy: loggedInStaff.name,
          decidedAt: new Date().toISOString(),
        };
        const next = upsertLocalHandlingDecision(decision);
        setHandlingDecisions(next);
        setNotifTick((v) => v + 1);
        void saveHandlingDecisionToGas(decision);
        setToastVariant('success');
        setToastMessage(
          `"${getClientDisplayName(client)}" masuk ke menu Klien dan menjadi tanggung jawab Anda.`
        );
      } finally {
        setIsHandlingActionBusy(null);
      }
    },
    [loggedInStaff]
  );

  const handleSerahkanKeAsisten = useCallback(
    async (client: ClientRecord, assistantName: string) => {
      if (!loggedInStaff) return;
      const clientKey = getClientHandlingKey(client);
      if (!clientKey) return;
      const prevAsst = String(client['ASST. KONSELOR'] || '').trim();
      const isReplacing = Boolean(
        prevAsst && prevAsst.toLowerCase() !== assistantName.trim().toLowerCase()
      );
      setIsHandlingActionBusy(clientKey);
      try {
        // Seluruh data klien & tahapan yang sudah diisi asisten sebelumnya tetap dipertahankan utuh
        const updatedClient: ClientRecord = {
          ...client,
          'ASST. KONSELOR': assistantName,
        };
        const payload = {
          ...createEmptyClientForm(),
          ...updatedClient,
          action: 'update' as const,
          skipResequence: true,
          rowNumber: client._rowNumber,
          _rowNumber: client._rowNumber,
          originalNoRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
          originalNamaLengkap: String(client['NAMA LENGKAP'] || '').trim(),
        };
        await saveClient(payload);

        setClients((prev) =>
          prev.map((c) => {
            const matchRow = client._rowNumber && c._rowNumber === client._rowNumber;
            const matchRm =
              normalizeTahapanRm(client['NO REKAM MEDIS']) &&
              normalizeTahapanRm(c['NO REKAM MEDIS']) === normalizeTahapanRm(client['NO REKAM MEDIS']);
            return matchRow || matchRm ? updatedClient : c;
          })
        );

        const rmKey = normalizeTahapanRm(client['NO REKAM MEDIS']);
        if (rmKey) {
          setTahapanRows((prev) => {
            const next = prev.map((r) =>
              normalizeTahapanRm(r.rm) === rmKey ? { ...r, asisten: assistantName } : r
            );
            saveStoredTahapanRows(next);
            return next;
          });
        }

        // Hapus notifikasi lama dari asisten sebelumnya jika sedang mengganti asisten
        if (isReplacing) {
          const cleaned = removeLocalAssistantNotificationsForClient({
            noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
            clientName: getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || ''),
            previousStaffName: prevAsst,
          });
          setServerAsstNotifs(cleaned);
          void removeAssistantNotificationInGas({
            targetStaffName: prevAsst,
            noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
            clientName: getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || ''),
          });
        }

        const nowIso = new Date().toISOString();
        const decision: ClientHandlingDecision = {
          rm: String(client['NO REKAM MEDIS'] || '').trim(),
          clientKey,
          status: 'diserahkan_asisten',
          decidedBy: loggedInStaff.name,
          decidedAt: nowIso,
          assignedAssistant: assistantName,
          previousAssistant: isReplacing ? prevAsst : undefined,
          sharedBy: loggedInStaff.name,
          sharedAt: nowIso,
        };
        const next = upsertLocalHandlingDecision(decision);
        setHandlingDecisions(next);
        void saveHandlingDecisionToGas(decision);

        const notifEntry: AssistantAssignmentNotification = {
          id: `ast-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          targetStaffName: assistantName,
          clientName: getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || 'Klien'),
          noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
          tanggalKedatangan: toDateInputValue(getTanggalKedatanganRaw(client)),
          assignedByName: loggedInStaff.name,
          rowNumber: client._rowNumber,
          createdAt: nowIso,
        };
        const updatedList = addLocalAssistantNotification(notifEntry);
        setServerAsstNotifs(updatedList);
        void sendAssistantNotificationToGas(notifEntry);

        setAssistantPickerClient(null);
        setNotifTick((v) => v + 1);
        setToastVariant('success');
        setToastMessage(
          isReplacing
            ? `Asisten klien "${getClientDisplayName(client)}" diganti dari ${prevAsst} ke ${assistantName}. Seluruh data sebelumnya tetap utuh dan berpindah ke ${assistantName}.`
            : `Klien "${getClientDisplayName(client)}" diserahkan ke Asisten ${assistantName}.`
        );
      } catch (err) {
        setToastVariant('warning');
        setToastMessage(
          err instanceof Error ? err.message : 'Gagal menyerahkan klien ke Asisten.'
        );
      } finally {
        setIsHandlingActionBusy(null);
      }
    },
    [loggedInStaff]
  );

  const handleLepasAsisten = useCallback(
    async (client: ClientRecord) => {
      if (!loggedInStaff) return;
      const clientKey = getClientHandlingKey(client);
      if (!clientKey) return;
      const prevAsst = String(client['ASST. KONSELOR'] || '').trim();
      setIsHandlingActionBusy(clientKey);
      try {
        // Seluruh data klien & tahapan yang sudah diisi asisten sebelumnya tetap dipertahankan utuh
        const updatedClient: ClientRecord = {
          ...client,
          'ASST. KONSELOR': '',
        };
        const payload = {
          ...createEmptyClientForm(),
          ...updatedClient,
          action: 'update' as const,
          skipResequence: true,
          rowNumber: client._rowNumber,
          _rowNumber: client._rowNumber,
          originalNoRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
          originalNamaLengkap: String(client['NAMA LENGKAP'] || '').trim(),
        };
        await saveClient(payload);

        setClients((prev) =>
          prev.map((c) => {
            const matchRow = client._rowNumber && c._rowNumber === client._rowNumber;
            const matchRm =
              normalizeTahapanRm(client['NO REKAM MEDIS']) &&
              normalizeTahapanRm(c['NO REKAM MEDIS']) === normalizeTahapanRm(client['NO REKAM MEDIS']);
            return matchRow || matchRm ? updatedClient : c;
          })
        );

        const rmKey = normalizeTahapanRm(client['NO REKAM MEDIS']);
        if (rmKey) {
          setTahapanRows((prev) => {
            const next = prev.map((r) =>
              normalizeTahapanRm(r.rm) === rmKey ? { ...r, asisten: '' } : r
            );
            saveStoredTahapanRows(next);
            return next;
          });
        }

        if (prevAsst) {
          const cleaned = removeLocalAssistantNotificationsForClient({
            noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
            clientName: getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || ''),
            previousStaffName: prevAsst,
          });
          setServerAsstNotifs(cleaned);
          void removeAssistantNotificationInGas({
            targetStaffName: prevAsst,
            noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
            clientName: getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || ''),
          });
        }

        const nowIso = new Date().toISOString();
        const decision: ClientHandlingDecision = {
          rm: String(client['NO REKAM MEDIS'] || '').trim(),
          clientKey,
          status: 'tangani_sendiri',
          decidedBy: loggedInStaff.name,
          decidedAt: nowIso,
          assignedAssistant: '',
          previousAssistant: prevAsst || undefined,
        };
        const next = upsertLocalHandlingDecision(decision);
        setHandlingDecisions(next);
        void saveHandlingDecisionToGas(decision);

        setAssistantPickerClient(null);
        setNotifTick((v) => v + 1);
        setToastVariant('success');
        setToastMessage(
          `Klien "${getClientDisplayName(client)}" diambil alih untuk dikerjakan sendiri. Seluruh data sebelumnya tetap utuh dan berpindah ke menu Milik Saya.`
        );
      } catch (err) {
        setToastVariant('warning');
        setToastMessage(
          err instanceof Error ? err.message : 'Gagal melepas Asisten klien.'
        );
      } finally {
        setIsHandlingActionBusy(null);
      }
    },
    [loggedInStaff]
  );

  const handleTerimaAsisten = useCallback(
    async (notif: AssistantAssignmentNotification, matchedClient: ClientRecord | null) => {
      if (!loggedInStaff) return;
      dismissAssistantNotification(
        loggedInStaff.name,
        notif.noRekamMedis || notif.clientName
      );
      setServerAsstNotifs((prev) =>
        prev.map((item) =>
          item.id === notif.id ? { ...item, acceptedAt: new Date().toISOString() } : item
        )
      );
      void acceptAssistantNotificationInGas({
        notificationId: notif.id,
        targetStaffName: loggedInStaff.name,
        noRekamMedis: notif.noRekamMedis,
        clientName: notif.clientName,
      });

      if (matchedClient) {
        const clientKey = getClientHandlingKey(matchedClient);
        const nowIso = new Date().toISOString();
        const decision: ClientHandlingDecision = {
          rm: String(matchedClient['NO REKAM MEDIS'] || '').trim(),
          clientKey,
          status: 'diterima_asisten',
          decidedBy: loggedInStaff.name,
          decidedAt: nowIso,
          assignedAssistant: loggedInStaff.name,
          acceptedByAssistant: loggedInStaff.name,
          acceptedAt: nowIso,
        };
        const next = upsertLocalHandlingDecision(decision);
        setHandlingDecisions(next);
        void saveHandlingDecisionToGas(decision);
      }

      setNotifTick((v) => v + 1);
      setToastVariant('success');
      setToastMessage(`Klien "${notif.clientName}" diterima dan masuk ke menu Klien Anda.`);
    },
    [loggedInStaff]
  );

  const handleUndoDischarge = useCallback(
    async (client: ClientRecord) => {
      const updatedClient: ClientRecord = {
        ...client,
        'TANGGAL KEPULANGAN': '',
        'LAMA PERAWATAN': '',
        'JML PULANG': '',
        '23 HARI': '',
        'STATUS KEPULANGAN': '',
      };
      await saveClient({
        ...createEmptyClientForm(),
        ...updatedClient,
        action: 'update',
        cancelDischarge: true,
        skipResequence: true,
        rowNumber: client._rowNumber,
        _rowNumber: client._rowNumber,
        originalNoRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
        originalNamaLengkap: String(client['NAMA LENGKAP'] || '').trim(),
      });
      setToastVariant('success');
      setToastMessage(
        `Kepulangan "${getClientDisplayName(client)}" dibatalkan. Klien kembali berstatus Aktif.`
      );
      void loadClients();
    },
    [loadClients]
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

  // Jika koneksi lambat, langsung masuk ke aplikasi setelah 8 detik
  // sementara pemuatan data tetap berjalan di latar belakang.
  useEffect(() => {
    if (!loggedInStaff || loadedForStaffId === loggedInStaff.id || skipInitialLoadingScreen) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSkipInitialLoadingScreen(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [loggedInStaff?.id, loadedForStaffId, skipInitialLoadingScreen]);

  // Arahkan langsung ke tab Notifikasi ketika notifikasi di HP diketuk
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'notifikasi') {
        setActiveView('notifikasi');
      }
    } catch {
      // Abaikan
    }

    const handleOpenNotif = () => {
      setActiveView('notifikasi');
    };

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'NAI_OPEN_NOTIFIKASI') {
        setActiveView('notifikasi');
      }
    };

    window.addEventListener('nai-open-notifikasi', handleOpenNotif);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }
    return () => {
      window.removeEventListener('nai-open-notifikasi', handleOpenNotif);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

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

  // Tampilkan Pop-up Ungu (Konselor/Asisten) / Pop-up Merah (Admin < 28 hari) / Pop-up Laporan Masalah Baru (Admin) saat login pertama kali,
  // serta notifikasi real-time di aplikasi & HP jika ada klien baru atau operan masuk
  useEffect(() => {
    if (!loggedInStaff || isLoading) return;
    if (loadedForStaffId !== loggedInStaff.id) return;

    const currentAlertKeys = new Set<string>([
      ...earlyDischargeAlerts.map((a) => `early:${a.clientKey}`),
      ...pendingNewClientNotifs.map((n) => `new:${n.id}`),
      ...(isSuperAdmin
        ? pendingProblemReports.map((r) => `rep:${r.Tanggal_Jam}:${r.Nama}`)
        : []),
    ]);

    const notifyOnMobile = (item: (typeof pendingNewClientNotifs)[number]) => {
      const isOperan = item.kind === 'konselor_to_asisten';
      void showMobileNotification({
        title: isOperan ? 'Operan Klien Baru' : 'Klien Baru untuk Anda',
        body: isOperan
          ? `${item.clientName} (${item.noRekamMedis}) diserahkan oleh Konselor ${item.assignedByName}. Ketuk untuk menerima.`
          : `${item.clientName} (${item.noRekamMedis}) dibagikan oleh Admin ${item.assignedByName}. Ketuk untuk memilih.`,
        tag: `nai-client-${item.noRekamMedis || item.id}`,
        url: '/?view=notifikasi',
        dedupeKey: `${loggedInStaff.id}:${item.id}`,
      });
    };

    if (lastNotifiedLoginRef.current !== loggedInStaff.id) {
      lastNotifiedLoginRef.current = loggedInStaff.id;
      prevKnownAlertKeysRef.current = currentAlertKeys;

      if (!isSuperAdmin && pendingNewClientNotifs.length > 0) {
        notifyOnMobile(pendingNewClientNotifs[0]);
      }

      if (shownLoginPopupStaffRef.current !== loggedInStaff.id) {
        shownLoginPopupStaffRef.current = loggedInStaff.id;
        if (!isSuperAdmin && pendingNewClientNotifs.length > 0) {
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
    const newlyAddedNewClients = pendingNewClientNotifs.filter(
      (n) => !prevKeys.has(`new:${n.id}`)
    );
    const newlyAddedReport = isSuperAdmin
      ? pendingProblemReports.find(
          (r) => !prevKeys.has(`rep:${r.Tanggal_Jam}:${r.Nama}`)
        )
      : undefined;

    if (newlyAddedEarly) {
      setToastVariant('warning');
      setToastMessage(
        `${newlyAddedEarly.clientName} dipulangkan oleh Konselor ${newlyAddedEarly.dischargedByName} pada hari ke-${newlyAddedEarly.daysCount} - Belum sampai ${MIN_CARE_DAYS} hari.`
      );
    } else if (newlyAddedReport) {
      setToastVariant('warning');
      setToastMessage(
        `Laporan Masalah Baru dari ${newlyAddedReport.Peran} ${newlyAddedReport.Nama}.`
      );
    } else if (newlyAddedNewClients.length > 0) {
      const first = newlyAddedNewClients[0];
      setToastVariant('warning');
      setToastMessage(
        first.kind === 'konselor_to_asisten'
          ? `Operan klien baru: "${first.clientName}" diserahkan oleh Konselor ${first.assignedByName}.`
          : `Klien baru untuk Anda: "${first.clientName}" dibagi oleh Admin ${first.assignedByName}.`
      );
      newlyAddedNewClients.forEach((item) => notifyOnMobile(item));
    }
  }, [
    loggedInStaff,
    isSuperAdmin,
    isLoading,
    loadedForStaffId,
    pendingNewClientNotifs,
    earlyDischargeAlerts,
    pendingProblemReports,
  ]);

  const handleEnableMobileNotifications = useCallback(async () => {
    const next = await requestMobileNotificationPermission();
    setMobileNotifPermission(next);
    if (next === 'granted') {
      setToastVariant('success');
      setToastMessage('Notifikasi HP aktif. Anda akan mendapat pemberitahuan saat ada klien baru.');
      void showMobileNotification({
        title: 'Notifikasi HP Aktif',
        body: 'Anda akan menerima notifikasi saat mendapat klien baru atau operan klien.',
        tag: 'nai-notif-enabled',
        url: '/?view=notifikasi',
      });
    } else if (next === 'denied') {
      setToastVariant('warning');
      setToastMessage('Notifikasi HP diblokir. Izinkan notifikasi di pengaturan browser/HP.');
    }
  }, []);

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
    void loadClients(true);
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
      void loadClients(true);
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

  // Setelah memilih nama & sandi, tampilkan layar loading berlogo & jargon Yayasan
  // selama data klien masih dimuat pertama kali dari Google Spreadsheet.
  // Jika gagal atau terlalu lama, otomatis langsung masuk ke aplikasi.
  if (loadedForStaffId !== loggedInStaff.id && !error && !skipInitialLoadingScreen) {
    return (
      <AppLoadingScreen
        brandLogo={brandLogo}
        staffName={loggedInStaff.name}
      />
    );
  }

  const loggedInStaffAvatar = staffAvatars[loggedInStaff.id] || loggedInStaff.fotoProfil;
  const firstPendingNewNotif = pendingNewClientNotifs[0] || null;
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
              <p className="text-[10px] sm:text-[11px] font-bold tracking-wider text-[#4E8416] uppercase leading-tight truncate mt-0.5">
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

      {/* Laptop Left Sidebar (Hijau NAI Nyaman Dibaca Teks Putih) */}
      <aside
        aria-label="Navigasi Utama Laptop"
        className="hidden md:flex md:w-60 md:flex-col md:fixed md:top-16 md:bottom-0 md:left-0 bg-[#589119] text-white z-30 border-r border-[#477712]"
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
                    ? 'bg-[#3D690E] text-white font-bold shadow-xs'
                    : 'text-white/95 hover:bg-[#497B12] font-medium'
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
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#3D690E] hover:bg-[#5E217A] rounded-xl transition disabled:opacity-50"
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
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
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
                  loggedInStaff={loggedInStaff}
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
                  onOpenDataKlien={(client) => handleEditClient(client)}
                  onDeleteClient={handleRequestDeleteClient}
                  onBulkDeleteClients={handleBulkDeleteClients}
                  onNotify={(msg) => setToastMessage(msg)}
                  onOpenForm={handleOpenCreateForm}
                  onOpenUpload={isSuperAdmin ? () => handleSelectView('impor') : undefined}
                  tahapanRows={tahapanRows}
                  tahapanDecisions={tahapanDecisions}
                  handlingDecisions={handlingDecisions}
                  onSaveTahapanStep={handleSaveTahapanStep}
                  onToggleCukup1x={handleToggleCukup1x}
                  onOpenTahapanClient={(client) => setTahapanModalClient(client)}
                  onRequestDischarge={(client) => setDischargeTargetClient(client)}
                  onUndoDischarge={handleUndoDischarge}
                  onManageAssistant={(client) => setAssistantPickerClient(client)}
                  onTakeOverClient={handleLepasAsisten}
                  pendingNotifClientKeys={pendingNotifClientKeys}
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

          {/* Pusat Notifikasi (KHUSUS kartu klien baru, tanpa tahapan) */}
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
                    <p className="text-xs sm:text-sm font-semibold text-slate-700 mt-0.5">
                      {isSuperAdmin
                        ? earlyDischargeAlerts.length + pendingProblemReports.length > 0
                          ? `Anda memiliki ${earlyDischargeAlerts.length + pendingProblemReports.length} pemberitahuan Admin`
                          : 'Tidak ada klien baru'
                        : pendingNewClientNotifs.length > 0
                          ? `Anda memiliki ${pendingNewClientNotifs.length} klien baru menunggu keputusan`
                          : 'Tidak ada klien baru'}
                    </p>
                    {mobileNotifPermission === 'denied' && (
                      <p className="text-[11px] font-medium text-amber-700 mt-1">
                        Notifikasi HP diblokir di pengaturan browser/HP.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {mobileNotifPermission === 'default' && (
                    <button
                      type="button"
                      onClick={() => void handleEnableMobileNotifications()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl shadow-xs transition"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>Aktifkan Notifikasi HP</span>
                    </button>
                  )}
                  {mobileNotifPermission === 'granted' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl">
                      <BellRing className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Notifikasi HP Aktif</span>
                    </span>
                  )}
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
              </div>

              {/* Kartu Klien Baru (diurutkan batas asesmen paling dekat di atas) */}
              {!isSuperAdmin && pendingNewClientNotifs.length > 0 && (
                <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5" aria-label="Kartu Klien Baru">
                  {pendingNewClientNotifs.map((item) => {
                    const isWarningLate = item.asesmenWarning?.tone === 'merah';
                    const isBusy = Boolean(
                      item.client && isHandlingActionBusy === getClientHandlingKey(item.client)
                    );

                    return (
                      <article
                        key={item.id}
                        className={`bg-white rounded-2xl border shadow-xs p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                          isWarningLate ? 'border-rose-300' : 'border-amber-300'
                        }`}
                      >
                        <div className="space-y-3">
                          {/* Pengingat asal pembagian + waktu */}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#5E217A]">
                              {item.kind === 'admin_to_konselor'
                                ? 'Klien baru dibagikan oleh Admin'
                                : `Klien diserahkan oleh Konselor ${item.assignedByName}`}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {item.sharedAtDisplay}
                            </span>
                          </div>

                          {/* Nama & Nomor RM */}
                          <div>
                            <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                              {item.clientName}
                            </h3>
                            <p className="text-xs font-mono font-semibold text-[#5E217A] tabular-nums mt-0.5">
                              {item.noRekamMedis}
                            </p>
                          </div>

                          {/* Rincian singkat */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[13px] text-slate-700 pt-2.5 border-t border-slate-100 leading-relaxed">
                            <div>
                              <span className="text-slate-500">Jenis Kelamin:</span>{' '}
                              <strong className="font-semibold text-slate-900">{item.gender}</strong>
                            </div>
                            <div>
                              <span className="text-slate-500">Tgl Kedatangan:</span>{' '}
                              <strong className="font-mono font-semibold text-slate-900 tabular-nums">
                                {item.arrivalDisplay}
                              </strong>
                            </div>
                            <div>
                              <span className="text-slate-500">Asal:</span>{' '}
                              <strong className="font-semibold text-slate-900">{item.asal}</strong>
                            </div>
                            <div>
                              <span className="text-slate-500">Status:</span>{' '}
                              <strong className="font-semibold text-slate-900">{item.statusTat}</strong>
                            </div>
                            <div className="sm:col-span-2">
                              <span className="text-slate-500">Sumber Biaya:</span>{' '}
                              <strong className="font-semibold text-slate-900">{item.sumberBiaya}</strong>
                            </div>
                          </div>

                          {/* Penjelasan dari Grup — ditampilkan LENGKAP */}
                          {item.penjelasanGrup && (
                            <div className="rounded-xl bg-[#F7F9F2] border border-slate-200 p-3 space-y-1">
                              <p className="text-[11px] font-bold text-slate-500">
                                Penjelasan dari Grup
                              </p>
                              <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                                {item.penjelasanGrup}
                              </p>
                            </div>
                          )}

                          {/* Peringatan batas akhir Asesmen */}
                          {item.asesmenWarning && (
                            <div
                              className={`rounded-xl border px-3 py-2.5 text-xs font-bold flex items-start gap-2 ${
                                isWarningLate
                                  ? 'bg-rose-50 border-rose-300 text-rose-800'
                                  : 'bg-amber-50 border-amber-300 text-amber-900'
                              }`}
                            >
                              <AlertTriangle
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  isWarningLate ? 'text-rose-600' : 'text-amber-600'
                                }`}
                              />
                              <span>{item.asesmenWarning.text}</span>
                            </div>
                          )}
                        </div>

                        {/* Tombol aksi besar */}
                        {item.kind === 'admin_to_konselor' && item.client ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleTanganiSendiri(item.client!)}
                              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-[#6AAE1F] hover:bg-[#5B9819] rounded-xl shadow-xs transition disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                              <span>Tangani Sendiri</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setAssistantPickerClient(item.client!)}
                              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl shadow-xs transition disabled:opacity-60"
                            >
                              <Users className="w-4 h-4" />
                              <span>Serahkan ke Asisten</span>
                            </button>
                          </div>
                        ) : (
                          item.asstNotif && (
                            <div className="pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleTerimaAsisten(item.asstNotif!, item.client)
                                }
                                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-[#6AAE1F] hover:bg-[#5B9819] rounded-xl shadow-xs transition"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Terima</span>
                              </button>
                            </div>
                          )
                        )}
                      </article>
                    );
                  })}
                </section>
              )}

              {/* Notifikasi Admin: Pulang Cepat < 28 Hari (Merah) */}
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
                            pada hari ke-{alert.daysCount} - Belum sampai {MIN_CARE_DAYS} hari.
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

              {pendingNewClientNotifs.length === 0 &&
                earlyDischargeAlerts.length === 0 &&
                staffVisibleReports.length === 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2 shadow-xs">
                    <CheckCircle2 className="w-10 h-10 text-[#6AAE1F] mx-auto" />
                    <p className="text-sm font-bold text-slate-800">
                      Tidak ada klien baru
                    </p>
                    <p className="text-xs text-slate-500">
                      Semua klien baru dan pemberitahuan sudah ditangani.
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

      {/* HP Bottom Navigation Bar (disembunyikan saat keyboard HP terbuka) */}
      <nav
        aria-label="Menu Bawah HP"
        className={`md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 grid grid-cols-4 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] ${
          isKeyboardOpen ? 'hidden' : ''
        }`}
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

      {/* Screen 6: Pop-up Ungu (Konselor/Asisten, saat pertama kali masuk) */}
      {loginPopupMode === 'purple' && (firstPendingNewNotif || firstPendingTask) && (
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
                  {firstPendingNewNotif?.kind === 'konselor_to_asisten'
                    ? 'Operan Klien Baru'
                    : 'Klien Baru Untuk Kamu'}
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
                  {firstPendingNewNotif
                    ? firstPendingNewNotif.kind === 'konselor_to_asisten'
                      ? `${firstPendingNewNotif.clientName} - Diserahkan oleh Konselor ${firstPendingNewNotif.assignedByName}`
                      : `${firstPendingNewNotif.clientName} - Dibagi oleh Admin ${firstPendingNewNotif.assignedByName}`
                    : `${firstPendingTask!.clientName} - Dibagi oleh Admin ${firstPendingTask!.assignedBy}`}
                </p>
                {(firstPendingNewNotif?.noRekamMedis || firstPendingTask?.noRekamMedis) && (
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    No. RM: {firstPendingNewNotif?.noRekamMedis || firstPendingTask?.noRekamMedis}
                  </p>
                )}
                {pendingNewClientNotifs.length > 1 && (
                  <p className="text-xs font-medium text-[#5E217A] pt-1">
                    +{pendingNewClientNotifs.length - 1} klien baru lainnya menunggu keputusan di Notifikasi.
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

      {/* Screen 7: Pop-up Merah (Admin, hanya jika Pulang Cepat < 28 hari) */}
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
                  <span className="tabular-nums">{firstEarlyAlert.daysCount}</span> - Belum sampai {MIN_CARE_DAYS} hari.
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
        onManageAssistant={(client) => setAssistantPickerClient(client)}
        onTakeOverClient={handleLepasAsisten}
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
          if (info.actualDays !== null && info.actualDays < MIN_CARE_DAYS) {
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
              `"${info.clientName}" dipulangkan pada hari ke-${info.actualDays} (< ${MIN_CARE_DAYS} hari). Notifikasi dikirim ke Admin.`
            );
          } else {
            // Pulang >= 28 hari: TIDAK ADA notifikasi dan TIDAK ADA pop-up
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
        onRequestDischarge={(client) => {
          setSelectedClient(null);
          setDischargeTargetClient(client);
        }}
        onClose={() => setSelectedClient(null)}
      />

      {/* Modal 3: Konfirmasi Hapus Klien (Satuan / Massal) */}
      <DeleteClientModal
        clients={deletingClients}
        onClose={() => setDeletingClients([])}
        onDeleted={(summaryText, deleted) => void handleClientsDeleted(summaryText, deleted)}
      />

      {/* Modal Data Klien Ringkas (10 field + tombol Pulangkan Klien) */}
      <ClientQuickDataModal
        client={quickDataClient}
        staffMembers={staffMembers}
        loggedInStaff={loggedInStaff}
        onClose={() => setQuickDataClient(null)}
        onSaved={(updated, msg, previousClient) => {
          setClients((prev) =>
            prev.map((c) => {
              const matchRow = updated._rowNumber && c._rowNumber === updated._rowNumber;
              const matchRm =
                normalizeTahapanRm(updated['NO REKAM MEDIS']) &&
                normalizeTahapanRm(c['NO REKAM MEDIS']) ===
                  normalizeTahapanRm(updated['NO REKAM MEDIS']);
              return matchRow || matchRm ? updated : c;
            })
          );

          const prevAsst = String(previousClient?.['ASST. KONSELOR'] || '').trim();
          const nextAsst = String(updated['ASST. KONSELOR'] || '').trim();
          if (loggedInStaff && prevAsst.toLowerCase() !== nextAsst.toLowerCase()) {
            const clientKey = getClientHandlingKey(updated);
            const nowIso = new Date().toISOString();
            const rmStr = String(updated['NO REKAM MEDIS'] || '').trim();
            const displayName =
              getClientDisplayName(updated) || String(updated['NAMA SEMENTARA'] || 'Klien');

            if (prevAsst) {
              const cleaned = removeLocalAssistantNotificationsForClient({
                noRekamMedis: rmStr,
                clientName: displayName,
                previousStaffName: prevAsst,
              });
              setServerAsstNotifs(cleaned);
              void removeAssistantNotificationInGas({
                targetStaffName: prevAsst,
                noRekamMedis: rmStr,
                clientName: displayName,
              });
            }

            if (nextAsst) {
              const decision: ClientHandlingDecision = {
                rm: rmStr,
                clientKey,
                status: 'diserahkan_asisten',
                decidedBy: loggedInStaff.name,
                decidedAt: nowIso,
                assignedAssistant: nextAsst,
                previousAssistant: prevAsst || undefined,
                sharedBy: loggedInStaff.name,
                sharedAt: nowIso,
              };
              const nextDec = upsertLocalHandlingDecision(decision);
              setHandlingDecisions(nextDec);
              void saveHandlingDecisionToGas(decision);

              const notifEntry: AssistantAssignmentNotification = {
                id: `ast-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
                targetStaffName: nextAsst,
                clientName: displayName,
                noRekamMedis: rmStr,
                tanggalKedatangan: toDateInputValue(getTanggalKedatanganRaw(updated)),
                assignedByName: loggedInStaff.name,
                rowNumber: updated._rowNumber,
                createdAt: nowIso,
              };
              const updatedList = addLocalAssistantNotification(notifEntry);
              setServerAsstNotifs(updatedList);
              void sendAssistantNotificationToGas(notifEntry);
            } else {
              const decision: ClientHandlingDecision = {
                rm: rmStr,
                clientKey,
                status: 'tangani_sendiri',
                decidedBy: loggedInStaff.name,
                decidedAt: nowIso,
                assignedAssistant: '',
                previousAssistant: prevAsst || undefined,
              };
              const nextDec = upsertLocalHandlingDecision(decision);
              setHandlingDecisions(nextDec);
              void saveHandlingDecisionToGas(decision);
            }

            const rmKey = normalizeTahapanRm(rmStr);
            if (rmKey) {
              setTahapanRows((prev) => {
                const next = prev.map((r) =>
                  normalizeTahapanRm(r.rm) === rmKey ? { ...r, asisten: nextAsst } : r
                );
                saveStoredTahapanRows(next);
                return next;
              });
            }
            setNotifTick((v) => v + 1);
          }

          setQuickDataClient(null);
          setToastVariant('success');
          setToastMessage(msg);
          void loadClients(true);
        }}
        onRequestDischarge={(client) => {
          setQuickDataClient(null);
          setDischargeTargetClient(client);
        }}
        onUndoDischarge={handleUndoDischarge}
        onOpenFullForm={(client) => handleEditClient(client)}
      />

      {/* Modal Informasi Kepulangan dan Lama Perawatan (28 hari) */}
      <DischargeClientModal
        client={dischargeTargetClient}
        loggedInStaff={loggedInStaff}
        tahapanRows={tahapanRows}
        tahapanDecisions={tahapanDecisions}
        onClose={() => setDischargeTargetClient(null)}
        onSuccess={(info) => {
          if (info.actualDays !== null && info.actualDays < MIN_CARE_DAYS) {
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
              `"${info.clientName}" dipulangkan (${info.actualDays} hari, di bawah minimal 28 hari).`
            );
          } else {
            setToastVariant('success');
            setToastMessage(
              `Klien "${info.clientName}" berstatus Pulang (${info.actualDays ?? 0} hari).`
            );
          }
          setClients((prev) =>
            prev.map((c) => {
              const matchesRow =
                typeof info.client._rowNumber === 'number' &&
                c._rowNumber === info.client._rowNumber;
              const matchesRm =
                Boolean(info.noRekamMedis) &&
                normalizeTahapanRm(c['NO REKAM MEDIS']) ===
                  normalizeTahapanRm(info.noRekamMedis);
              if (!matchesRow && !matchesRm && c !== info.client) return c;
              return {
                ...c,
                STATUS: 'DIPULANGKAN',
                'TANGGAL KEPULANGAN': info.tanggalKepulangan,
                'LAMA PERAWATAN': info.lamaPerawatan,
                '28 HARI': info.status23Hari,
              };
            })
          );
          setDischargeTargetClient(null);
          void loadClients(true);
        }}
      />

      {/* Modal Khusus Tahapan Klien (hanya edit tanggal & tombol Selesai) */}
      <TahapanKlienModal
        client={tahapanModalClient}
        tahapanRows={tahapanRows}
        tahapanDecisions={tahapanDecisions}
        loggedInStaff={loggedInStaff}
        onSaveStep={handleSaveTahapanStep}
        onToggleCukup1x={handleToggleCukup1x}
        onClose={() => setTahapanModalClient(null)}
      />

      {/* Modal Pilih Asisten Konselor (saat Konselor menekan "Serahkan ke Asisten") */}
      {assistantPickerClient && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => {
            if (!isHandlingActionBusy) setAssistantPickerClient(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#5E217A] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold">
                  {String(assistantPickerClient['ASST. KONSELOR'] || '').trim()
                    ? 'Ganti Asisten / Ambil Alih'
                    : 'Limpahkan ke Asisten'}
                </h3>
                <p className="text-xs text-purple-100 truncate">
                  {getClientDisplayName(assistantPickerClient)}
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(isHandlingActionBusy)}
                onClick={() => setAssistantPickerClient(null)}
                aria-label="Tutup"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2.5">
              {String(assistantPickerClient['ASST. KONSELOR'] || '').trim() && (
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-slate-700 space-y-1">
                  <p>
                    Asisten saat ini:{' '}
                    <strong className="text-[#5E217A]">
                      {String(assistantPickerClient['ASST. KONSELOR'] || '').trim()}
                    </strong>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Jika asisten diganti atau dilepas, seluruh data klien dan tahapan yang sudah diisi sebelumnya tetap utuh dan dapat dilanjutkan oleh Konselor atau asisten baru.
                  </p>
                </div>
              )}
              {(() => {
                const currentAsstName = String(
                  assistantPickerClient['ASST. KONSELOR'] || ''
                ).trim();
                const currentAsstLower = currentAsstName.toLowerCase();
                const clientKonselorLower = String(
                  assistantPickerClient['NAMA KONSELOR'] || ''
                )
                  .trim()
                  .toLowerCase();
                const eligibleAssistants = staffMembers.filter((s) => {
                  if (!s.roles.asst) return false;
                  const sLower = s.name.trim().toLowerCase();
                  if (currentAsstLower && sLower === currentAsstLower) return true;
                  // Jangan tampilkan konselor utama klien sebagai asisten untuk kliennya sendiri
                  if (clientKonselorLower && sLower === clientKonselorLower) return false;
                  return true;
                });

                if (eligibleAssistants.length === 0) {
                  return (
                    <p className="text-xs text-slate-500 text-center py-6">
                      Belum ada staf lain dengan peran Asisten Konselor. Atur pembagian peran di menu Pengaturan Staf.
                    </p>
                  );
                }

                return eligibleAssistants.map((asst) => {
                  const activeHandled = countActiveClientsHandledByAssistant(asst.name, clients);
                  const busy = Boolean(isHandlingActionBusy);
                  const isCurrent =
                    Boolean(currentAsstLower) &&
                    currentAsstLower === asst.name.trim().toLowerCase();
                  const roleLabelParts = ['Asisten Konselor'];
                  if (asst.roles.masterAdmin) roleLabelParts.push('Admin');
                  else if (asst.roles.konselor) roleLabelParts.push('Konselor');

                  return (
                    <button
                      key={asst.id}
                      type="button"
                      disabled={busy || isCurrent}
                      onClick={() => void handleSerahkanKeAsisten(assistantPickerClient, asst.name)}
                      className={`w-full min-h-[54px] px-4 py-3 rounded-xl border transition flex items-center justify-between gap-3 text-left disabled:opacity-70 ${
                        isCurrent
                          ? 'border-[#5E217A] bg-purple-50 cursor-default'
                          : 'border-slate-200 hover:border-[#5E217A] hover:bg-purple-50/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-sm font-bold text-slate-900 block truncate">
                          {asst.name}
                        </span>
                        <span className="block text-[11px] font-medium text-slate-500">
                          {isCurrent ? 'Sedang ditugaskan' : roleLabelParts.join(' · ')}
                        </span>
                      </div>
                      <span className="text-xs font-semibold font-mono tabular-nums text-[#5E217A] bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg shrink-0">
                        {activeHandled} klien aktif
                      </span>
                    </button>
                  );
                });
              })()}
              {String(assistantPickerClient['ASST. KONSELOR'] || '').trim() && (
                <div className="pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={Boolean(isHandlingActionBusy)}
                    onClick={() => void handleLepasAsisten(assistantPickerClient)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#6AAE1F]/12 hover:bg-[#6AAE1F]/20 text-xs font-semibold text-[#3F6B0E] transition disabled:opacity-60"
                  >
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>Ambil Alih</span>
                  </button>
                </div>
              )}
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                disabled={Boolean(isHandlingActionBusy)}
                onClick={() => setAssistantPickerClient(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screen 8 & 9: Tombol Mengambang Bantuan (Ungu #5E217A) + Modal FAQ & Lapor Masalah */}
      <button
        type="button"
        onClick={() => setIsHelpOpen(true)}
        aria-label="Pusat Bantuan dan Laporkan Masalah"
        className={`fixed bottom-20 md:bottom-5 right-4 z-50 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#5E217A] hover:bg-[#3E1252] text-white font-bold text-xs sm:text-sm shadow-xl border border-white/20 transition min-h-[44px] ${
          isKeyboardOpen ? 'hidden md:inline-flex' : ''
        }`}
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
