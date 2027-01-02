import { ClientRecord } from '../types/client';
import {
  AssistantAssignmentNotification,
  ClientHandlingDecision,
  ClientHandlingStatus,
  TAHAPAN_STEP_DEFINITIONS,
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanEvaluatedStep,
  TahapanStepKey,
  TahapanStepStatus,
} from '../types/tahapan';
import {
  getClientDisplayName,
  getStaffAssignmentRoleForClient,
  getTanggalKedatanganRaw,
  isClientDischarged,
  toDateInputValue,
} from './helpers';

export const MIN_CARE_DAYS = 28;
const HANDLING_DECISIONS_STORAGE_KEY = 'nawasena_client_handling_decisions_v1';

const TAHAPAN_DECISIONS_STORAGE_KEY = 'nawasena_tahapan_cukup1x_v1';
const TAHAPAN_CACHE_STORAGE_KEY = 'nawasena_tahapan_rows_cache_v1';
const ASST_NOTIF_STORAGE_KEY = 'nawasena_asst_notifications_v1';
const ASST_DISMISSED_NOTIF_KEY = 'nawasena_asst_dismissed_notif_v1';

export function normalizeTahapanRm(rm: unknown): string {
  return String(rm || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseIsoLocal(iso: string): Date | null {
  const clean = toDateInputValue(iso);
  if (!clean) return null;
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function addDaysToIso(baseIso: string, days: number): string {
  const d = parseIsoLocal(baseIso);
  if (!d) return '';
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatIsoToDdMmYyyy(iso: string): string {
  const clean = toDateInputValue(iso);
  if (!clean) return '';
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clean;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function diffDaysSigned(fromIso: string, toIso: string): number | null {
  const d1 = parseIsoLocal(fromIso);
  const d2 = parseIsoLocal(toIso);
  if (!d1 || !d2) return null;
  return Math.round((d2.getTime() - d1.getTime()) / 86400000);
}

export function getTahapanScheduleFromArrival(arrivalIso: string): {
  assist: string;
  asesmen: string;
  urica1: string;
  urica2: string;
} {
  const clean = toDateInputValue(arrivalIso);
  if (!clean) {
    return { assist: '', asesmen: '', urica1: '', urica2: '' };
  }
  return {
    assist: formatIsoToDdMmYyyy(clean),
    asesmen: formatIsoToDdMmYyyy(addDaysToIso(clean, 3)),
    urica1: formatIsoToDdMmYyyy(addDaysToIso(clean, 7)),
    urica2: formatIsoToDdMmYyyy(addDaysToIso(clean, 21)),
  };
}

export function createEmptyTahapanRow(client: ClientRecord): TahapanClientRow {
  const tglDatang = toDateInputValue(getTanggalKedatanganRaw(client));
  const tglPulang = toDateInputValue(client['TANGGAL KEPULANGAN']);
  const totalHari =
    tglDatang && tglPulang ? Math.max(0, diffDaysSigned(tglDatang, tglPulang) ?? 0) : '';
  return {
    no: '',
    nama: getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || '').trim(),
    rm: String(client['NO REKAM MEDIS'] || '').trim(),
    konselor: String(client['NAMA KONSELOR'] || '').trim(),
    asisten: String(client['ASST. KONSELOR'] || '').trim(),
    tglKedatangan: tglDatang,
    tglKepulangan: tglPulang,
    totalHari,
    assistDate: tglDatang,
    assistDone: Boolean(tglDatang),
    asesmenDate: '',
    asesmenDone: false,
    rt1Date: '',
    rt1Done: false,
    konseling1Date: '',
    konseling1Done: false,
    urica1Date: '',
    urica1Done: false,
    rt2Date: '',
    rt2Done: false,
    konseling2Date: '',
    konseling2Done: false,
    urica2Date: '',
    urica2Done: false,
  };
}

export function findTahapanRowForClient(
  client: ClientRecord,
  rows: TahapanClientRow[]
): TahapanClientRow | null {
  const targetRm = normalizeTahapanRm(client['NO REKAM MEDIS']);
  if (!targetRm) return null;
  return rows.find((r) => normalizeTahapanRm(r.rm) === targetRm) || null;
}

export function evaluateTahapanSteps(
  client: ClientRecord,
  tahapanRow: TahapanClientRow | null | undefined,
  decision: TahapanCukup1xDecision | null | undefined,
  todayIso = getTodayIsoLocal()
): TahapanEvaluatedStep[] {
  const baseRow = tahapanRow || createEmptyTahapanRow(client);
  const arrivalIso =
    toDateInputValue(baseRow.tglKedatangan) ||
    toDateInputValue(getTanggalKedatanganRaw(client));

  return TAHAPAN_STEP_DEFINITIONS.map((def) => {
    const deadlineIso = arrivalIso ? addDaysToIso(arrivalIso, def.offsetDays) : '';
    const deadlineDisplay = formatIsoToDdMmYyyy(deadlineIso);
    const rawDate = String(baseRow[def.dateField] || '').trim();
    const isAssist = def.key === 'assist';
    const actualDateIso = isAssist
      ? toDateInputValue(rawDate) || arrivalIso
      : toDateInputValue(rawDate) || '';
    const actualDateDisplay = formatIsoToDdMmYyyy(actualDateIso);
    const checked = isAssist
      ? Boolean(arrivalIso || baseRow[def.checkField])
      : Boolean(baseRow[def.checkField]);
    const daysDiff = deadlineIso ? diffDaysSigned(todayIso, deadlineIso) : null;

    let status: TahapanStepStatus = 'belum';
    if (checked && (actualDateIso || isAssist)) {
      status = 'selesai';
    } else if (daysDiff !== null && daysDiff < 0) {
      status = def.wajib ? 'terlambat' : 'opsional_lewat_batas';
    } else if (daysDiff !== null && daysDiff >= 0 && daysDiff <= 3) {
      status = 'mendekati_batas';
    } else {
      status = 'belum';
    }

    return {
      def,
      deadlineIso,
      deadlineDisplay,
      actualDateIso,
      actualDateDisplay,
      checked,
      status,
      daysDiff,
    };
  });
}

export function getTahapanStatusBadgeMeta(status: TahapanStepStatus): {
  label: string;
  className: string;
  dotClass: string;
} {
  switch (status) {
    case 'selesai':
      return {
        label: 'Selesai',
        className: 'bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40',
        dotClass: 'bg-[#6AAE1F]',
      };
    case 'mendekati_batas':
      return {
        label: 'Mendekati batas',
        className: 'bg-amber-100 text-amber-900 border border-amber-300',
        dotClass: 'bg-amber-500',
      };
    case 'terlambat':
      return {
        label: 'Terlambat',
        className: 'bg-rose-100 text-rose-800 border border-rose-300',
        dotClass: 'bg-rose-600',
      };
    case 'opsional_lewat_batas':
      return {
        label: 'Opsional lewat batas',
        className: 'bg-slate-100 text-slate-600 border border-slate-300',
        dotClass: 'bg-slate-400',
      };
    case 'cukup_1x':
      return {
        label: 'Cukup 1x',
        className: 'bg-slate-100 text-[#5E217A] border border-slate-300',
        dotClass: 'bg-[#5E217A]',
      };
    default:
      return {
        label: 'Belum selesai',
        className: 'bg-white text-slate-600 border border-slate-200',
        dotClass: 'bg-slate-300',
      };
  }
}

export function getClientTahapanSummaryText(
  client: ClientRecord,
  tahapanRows: TahapanClientRow[],
  decisionsMap: Record<string, TahapanCukup1xDecision>,
  todayIso = getTodayIsoLocal()
): { text: string; tone: 'merah' | 'kuning' | 'hijau' | 'abu' | 'netral' } | null {
  const rmKey = normalizeTahapanRm(client['NO REKAM MEDIS']);
  if (!rmKey) return null;
  if (isClientDischarged(client)) return null;

  const arrivalIso = toDateInputValue(getTanggalKedatanganRaw(client));
  if (!arrivalIso) return null;

  const row = findTahapanRowForClient(client, tahapanRows);
  const decision = decisionsMap[rmKey] || null;
  const steps = evaluateTahapanSteps(client, row, decision, todayIso);

  const overdueMandatory = steps.find((s) => s.status === 'terlambat');
  if (overdueMandatory) {
    return {
      text: `${overdueMandatory.def.shortLabel} terlambat`,
      tone: 'merah',
    };
  }

  const dueSoonMandatory = steps.find(
    (s) => s.def.wajib && s.status === 'mendekati_batas'
  );
  if (dueSoonMandatory) {
    return {
      text: `${dueSoonMandatory.def.shortLabel} belum, batas ${dueSoonMandatory.deadlineDisplay}`,
      tone: 'kuning',
    };
  }

  const nextMandatory = steps.find((s) => s.def.wajib && s.status !== 'selesai');
  if (nextMandatory) {
    return {
      text: `${nextMandatory.def.shortLabel} belum, batas ${nextMandatory.deadlineDisplay}`,
      tone: 'netral',
    };
  }

  const dueSoonOptional = steps.find(
    (s) => !s.def.wajib && s.status === 'mendekati_batas'
  );
  if (dueSoonOptional) {
    return {
      text: `${dueSoonOptional.def.shortLabel} belum, batas ${dueSoonOptional.deadlineDisplay}`,
      tone: 'kuning',
    };
  }

  const urica2 = steps.find((s) => s.def.key === 'urica2');
  if (urica2?.status === 'cukup_1x') {
    return { text: 'Cukup 1x (tahapan selesai)', tone: 'hijau' };
  }
  if (urica2?.status === 'opsional_lewat_batas') {
    return { text: 'Tahap ke-2 opsional lewat batas', tone: 'abu' };
  }

  const allDone = steps.every((s) => s.status === 'selesai' || s.status === 'cukup_1x');
  if (allDone) {
    return { text: 'Semua tahapan selesai', tone: 'hijau' };
  }

  const nextOpt = steps.find((s) => !s.def.wajib && s.status === 'belum');
  if (nextOpt) {
    return {
      text: `${nextOpt.def.shortLabel} belum, batas ${nextOpt.deadlineDisplay}`,
      tone: 'abu',
    };
  }

  return null;
}

export function getStoredTahapanRows(): TahapanClientRow[] {
  try {
    const raw = localStorage.getItem(TAHAPAN_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredTahapanRows(rows: TahapanClientRow[]): void {
  try {
    localStorage.setItem(TAHAPAN_CACHE_STORAGE_KEY, JSON.stringify(rows));
  } catch {
    // Abaikan jika penyimpanan browser penuh
  }
}

export function getStoredTahapanDecisions(): Record<string, TahapanCukup1xDecision> {
  try {
    const raw = localStorage.getItem(TAHAPAN_DECISIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveStoredTahapanDecisions(
  map: Record<string, TahapanCukup1xDecision>
): void {
  try {
    localStorage.setItem(TAHAPAN_DECISIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan
  }
}

export function getStoredAssistantNotifications(): AssistantAssignmentNotification[] {
  try {
    const raw = localStorage.getItem(ASST_NOTIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredAssistantNotifications(
  list: AssistantAssignmentNotification[]
): void {
  try {
    localStorage.setItem(ASST_NOTIF_STORAGE_KEY, JSON.stringify(list.slice(-200)));
  } catch {
    // Abaikan
  }
}

export function addLocalAssistantNotification(
  entry: AssistantAssignmentNotification
): AssistantAssignmentNotification[] {
  const list = getStoredAssistantNotifications();
  const rmKey = normalizeTahapanRm(entry.noRekamMedis);
  const staffKey = entry.targetStaffName.trim().toLowerCase();
  const filtered = list.filter((item) => {
    const sameStaff = item.targetStaffName.trim().toLowerCase() === staffKey;
    const sameClient = rmKey
      ? normalizeTahapanRm(item.noRekamMedis) === rmKey
      : item.clientName.trim().toLowerCase() === entry.clientName.trim().toLowerCase();
    return !(sameStaff && sameClient);
  });
  filtered.push(entry);
  saveStoredAssistantNotifications(filtered);

  // Hapus dari dismissed bila ada penugasan baru
  try {
    const dRaw = localStorage.getItem(ASST_DISMISSED_NOTIF_KEY);
    if (dRaw) {
      const map = JSON.parse(dRaw) as Record<string, string[]>;
      const k = rmKey || entry.clientName.trim().toUpperCase();
      if (Array.isArray(map[staffKey])) {
        map[staffKey] = map[staffKey].filter((x) => x !== k);
        localStorage.setItem(ASST_DISMISSED_NOTIF_KEY, JSON.stringify(map));
      }
    }
  } catch {
    // Abaikan
  }
  return filtered;
}

export function dismissAssistantNotification(staffName: string, rmOrName: string): void {
  const staffKey = staffName.trim().toLowerCase();
  const k = normalizeTahapanRm(rmOrName);
  if (!staffKey || !k) return;
  try {
    const dRaw = localStorage.getItem(ASST_DISMISSED_NOTIF_KEY);
    const map: Record<string, string[]> = dRaw ? JSON.parse(dRaw) : {};
    const list = Array.isArray(map[staffKey]) ? map[staffKey] : [];
    if (!list.includes(k)) {
      map[staffKey] = [...list, k].slice(-200);
      localStorage.setItem(ASST_DISMISSED_NOTIF_KEY, JSON.stringify(map));
    }
  } catch {
    // Abaikan
  }
}

export function removeLocalAssistantNotificationsForClient(params: {
  noRekamMedis?: string;
  clientName?: string;
  previousStaffName?: string;
}): AssistantAssignmentNotification[] {
  const rmKey = normalizeTahapanRm(params.noRekamMedis);
  const nameKey = String(params.clientName || '').trim().toLowerCase();
  const prevStaffKey = String(params.previousStaffName || '').trim().toLowerCase();
  const list = getStoredAssistantNotifications();
  const filtered = list.filter((item) => {
    const sameClient = rmKey
      ? normalizeTahapanRm(item.noRekamMedis) === rmKey
      : Boolean(nameKey) && item.clientName.trim().toLowerCase() === nameKey;
    if (!sameClient) return true;
    if (!prevStaffKey) return false;
    return item.targetStaffName.trim().toLowerCase() !== prevStaffKey;
  });
  saveStoredAssistantNotifications(filtered);
  if (prevStaffKey) {
    dismissAssistantNotification(prevStaffKey, rmKey || params.clientName || '');
  }
  return filtered;
}

export function getUnreadAssistantNotificationsForStaff(
  staffName: string | undefined | null,
  serverList?: AssistantAssignmentNotification[]
): AssistantAssignmentNotification[] {
  const staffKey = String(staffName || '').trim().toLowerCase();
  if (!staffKey) return [];
  const merged = [...getStoredAssistantNotifications()];
  if (Array.isArray(serverList)) {
    serverList.forEach((srv) => {
      const exists = merged.some((m) => m.id === srv.id);
      if (!exists) merged.push(srv);
    });
  }
  let dismissed = new Set<string>();
  try {
    const dRaw = localStorage.getItem(ASST_DISMISSED_NOTIF_KEY);
    if (dRaw) {
      const map = JSON.parse(dRaw) as Record<string, string[]>;
      if (Array.isArray(map[staffKey])) dismissed = new Set(map[staffKey]);
    }
  } catch {
    // Abaikan
  }
  const seen = new Set<string>();
  return merged.filter((item) => {
    if (String(item.targetStaffName || '').trim().toLowerCase() !== staffKey) return false;
    const key = normalizeTahapanRm(item.noRekamMedis || item.clientName);
    if (!key || dismissed.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface TahapanAlertItem {
  id: string;
  priority: 1 | 2 | 4; // 1 = merah terlambat, 2 = kuning mendekati, 4 = abu opsional
  kind: 'terlambat' | 'mendekati_batas' | 'opsional';
  client: ClientRecord;
  clientName: string;
  noRekamMedis: string;
  konselorName: string;
  asstName: string;
  staffRoleForClient: 'KONSELOR' | 'ASISTEN' | 'ADMIN';
  step: TahapanEvaluatedStep;
  daysLabel: string;
  canMarkCukup1x: boolean;
}

export function buildTahapanAlertsForUser(params: {
  clients: ClientRecord[];
  tahapanRows: TahapanClientRow[];
  decisionsMap: Record<string, TahapanCukup1xDecision>;
  loggedInStaff: { id: string; name: string; roles: { masterAdmin: boolean } } | null;
  todayIso?: string;
}): TahapanAlertItem[] {
  const { clients, tahapanRows, decisionsMap, loggedInStaff } = params;
  if (!loggedInStaff) return [];
  const todayIso = params.todayIso || getTodayIsoLocal();
  const isAdmin = Boolean(loggedInStaff.roles.masterAdmin);

  const alerts: TahapanAlertItem[] = [];

  clients.forEach((client) => {
    if (isClientDischarged(client)) return;
    const rm = String(client['NO REKAM MEDIS'] || '').trim();
    const rmKey = normalizeTahapanRm(rm);
    if (!rmKey) return;

    const assignedRole = getStaffAssignmentRoleForClient(client, loggedInStaff);
    if (!isAdmin && !assignedRole) return;

    const effectiveRole: 'KONSELOR' | 'ASISTEN' | 'ADMIN' = isAdmin
      ? 'ADMIN'
      : (assignedRole as 'KONSELOR' | 'ASISTEN');

    const row = findTahapanRowForClient(client, tahapanRows);
    const decision = decisionsMap[rmKey] || null;
    const steps = evaluateTahapanSteps(client, row, decision, todayIso);
    const clientName = getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || 'Klien');
    const konselorName = String(client['NAMA KONSELOR'] || '').trim();
    const asstName = String(client['ASST. KONSELOR'] || '').trim();

    steps.forEach((step) => {
      if (step.status === 'selesai' || step.status === 'cukup_1x') return;
      if (step.daysDiff === null) return;

      // 1. Terlambat (hanya tahapan wajib, untuk Konselor, Asisten, dan Admin)
      if (step.def.wajib && step.daysDiff < 0) {
        const lateDays = Math.abs(step.daysDiff);
        alerts.push({
          id: `thp-${rmKey}-${step.def.key}-late`,
          priority: 1,
          kind: 'terlambat',
          client,
          clientName,
          noRekamMedis: rm,
          konselorName,
          asstName,
          staffRoleForClient: effectiveRole,
          step,
          daysLabel: `Terlambat ${lateDays} hari`,
          canMarkCukup1x: false,
        });
        return;
      }

      // 2. Pengingat mendekati batas untuk Konselor & Asisten: 3 hari, 1 hari, dan hari H (sisa <= 3)
      if (
        !isAdmin &&
        step.def.wajib &&
        (step.daysDiff === 3 || step.daysDiff === 1 || step.daysDiff === 0 || (step.daysDiff > 0 && step.daysDiff <= 3))
      ) {
        const label =
          step.daysDiff === 0
            ? 'Batas hari ini'
            : `Sisa ${step.daysDiff} hari`;
        alerts.push({
          id: `thp-${rmKey}-${step.def.key}-soon`,
          priority: 2,
          kind: 'mendekati_batas',
          client,
          clientName,
          noRekamMedis: rm,
          konselorName,
          asstName,
          staffRoleForClient: effectiveRole,
          step,
          daysLabel: label,
          canMarkCukup1x: false,
        });
        return;
      }

      // 3. Pengingat URICA dan WHOQOL Ke-2 (opsional) untuk Konselor & Asisten
      //    Berhenti jika sudah diisi atau Konselor menekan Cukup 1x
      if (!isAdmin && step.def.key === 'urica2' && step.daysDiff <= 3) {
        const label =
          step.daysDiff < 0
            ? `Opsional, lewat ${Math.abs(step.daysDiff)} hari`
            : step.daysDiff === 0
              ? 'Opsional, batas hari ini'
              : `Opsional, sisa ${step.daysDiff} hari`;
        alerts.push({
          id: `thp-${rmKey}-${step.def.key}-opt`,
          priority: step.daysDiff >= 0 ? 2 : 4,
          kind: 'opsional',
          client,
          clientName,
          noRekamMedis: rm,
          konselorName,
          asstName,
          staffRoleForClient: effectiveRole,
          step,
          daysLabel: label,
          canMarkCukup1x: effectiveRole === 'KONSELOR',
        });
      }
    });
  });

  // Urutkan paling mendesak dulu: merah (1), lalu kuning (2), lalu abu-abu (4)
  return alerts.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const da = a.step.daysDiff ?? 9999;
    const db = b.step.daysDiff ?? 9999;
    return da - db;
  });
}

export function getTahapanStepLabelByKey(key: TahapanStepKey): string {
  return TAHAPAN_STEP_DEFINITIONS.find((d) => d.key === key)?.label || key;
}

export type TahapanSignalStatus =
  | 'selesai_tepat'
  | 'selesai_telat'
  | 'cukup_1x'
  | 'terlambat'
  | 'mendekati'
  | 'opsional_lewat'
  | 'belum';

export interface TahapanClientNotifStepItem {
  step: TahapanEvaluatedStep;
  signal: TahapanSignalStatus;
  signalTitle: string;
}

export interface TahapanClientNotifCard {
  id: string;
  priority: 1 | 2 | 4; // 1 = merah terlambat, 2 = kuning mendekati, 4 = berjalan/selesai
  client: ClientRecord;
  clientName: string;
  noRekamMedis: string;
  konselorName: string;
  asstName: string;
  staffRoleForClient: 'KONSELOR' | 'ASISTEN' | 'ADMIN';
  steps: TahapanClientNotifStepItem[];
  minDaysDiff: number;
  lateCount: number;
  soonCount: number;
  doneCount: number;
  canMarkCukup1x: boolean;
}

export function getTahapanSignalForStep(step: TahapanEvaluatedStep): {
  signal: TahapanSignalStatus;
  signalTitle: string;
} {
  if (step.status === 'selesai') {
    const isLate = Boolean(
      step.actualDateIso &&
        step.deadlineIso &&
        step.actualDateIso > step.deadlineIso
    );
    if (isLate) {
      return {
        signal: 'selesai_telat',
        signalTitle: `Selesai terlambat (${step.actualDateDisplay || '-'})`,
      };
    }
    return {
      signal: 'selesai_tepat',
      signalTitle: `Selesai tepat waktu (${step.actualDateDisplay || '-'})`,
    };
  }
  if (step.status === 'cukup_1x') {
    return { signal: 'cukup_1x', signalTitle: 'Cukup 1x' };
  }
  if (step.status === 'terlambat') {
    return {
      signal: 'terlambat',
      signalTitle: `Belum dikerjakan — terlambat ${Math.abs(step.daysDiff ?? 0)} hari`,
    };
  }
  if (step.status === 'mendekati_batas') {
    const d = step.daysDiff ?? 0;
    return {
      signal: 'mendekati',
      signalTitle:
        d === 0
          ? 'Mendekati batas — jatuh tempo hari ini'
          : `Mendekati batas — sisa ${d} hari`,
    };
  }
  if (step.status === 'opsional_lewat_batas') {
    return {
      signal: 'opsional_lewat',
      signalTitle: 'Opsional lewat batas',
    };
  }
  return { signal: 'belum', signalTitle: 'Belum dikerjakan' };
}

export function buildTahapanClientNotifCards(params: {
  clients: ClientRecord[];
  tahapanRows: TahapanClientRow[];
  decisionsMap: Record<string, TahapanCukup1xDecision>;
  loggedInStaff: { id: string; name: string; roles: { masterAdmin: boolean } } | null;
  todayIso?: string;
}): TahapanClientNotifCard[] {
  const { clients, tahapanRows, decisionsMap, loggedInStaff } = params;
  if (!loggedInStaff) return [];
  const todayIso = params.todayIso || getTodayIsoLocal();
  const isAdmin = Boolean(loggedInStaff.roles.masterAdmin);

  const cards: TahapanClientNotifCard[] = [];

  clients.forEach((client) => {
    if (isClientDischarged(client)) return;
    const rm = String(client['NO REKAM MEDIS'] || '').trim();
    const rmKey = normalizeTahapanRm(rm);
    if (!rmKey) return;

    const assignedRole = getStaffAssignmentRoleForClient(client, loggedInStaff);
    if (!isAdmin && !assignedRole) return;

    const effectiveRole: 'KONSELOR' | 'ASISTEN' | 'ADMIN' = isAdmin
      ? 'ADMIN'
      : (assignedRole as 'KONSELOR' | 'ASISTEN');

    const row = findTahapanRowForClient(client, tahapanRows);
    const decision = decisionsMap[rmKey] || null;
    const evaluatedSteps = evaluateTahapanSteps(client, row, decision, todayIso);

    const clientName =
      getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || 'Klien');
    const konselorName = String(client['NAMA KONSELOR'] || '').trim();
    const asstName = String(client['ASST. KONSELOR'] || '').trim();

    let lateCount = 0;
    let soonCount = 0;
    let doneCount = 0;
    let minDaysDiff = 9999;

    const stepItems: TahapanClientNotifStepItem[] = evaluatedSteps.map((step) => {
      const { signal, signalTitle } = getTahapanSignalForStep(step);
      if (signal === 'terlambat') lateCount += 1;
      if (signal === 'mendekati') soonCount += 1;
      if (signal === 'selesai_tepat' || signal === 'selesai_telat' || signal === 'cukup_1x') {
        doneCount += 1;
      }
      if (
        signal !== 'selesai_tepat' &&
        signal !== 'selesai_telat' &&
        signal !== 'cukup_1x' &&
        step.daysDiff !== null &&
        step.daysDiff < minDaysDiff
      ) {
        minDaysDiff = step.daysDiff;
      }
      return { step, signal, signalTitle };
    });

    const urica2 = evaluatedSteps.find((s) => s.def.key === 'urica2');
    const canMarkCukup1x = Boolean(
      (effectiveRole === 'KONSELOR' || effectiveRole === 'ADMIN') &&
        urica2 &&
        urica2.status !== 'selesai' &&
        urica2.status !== 'cukup_1x'
    );

    const priority: 1 | 2 | 4 =
      lateCount > 0 ? 1 : soonCount > 0 ? 2 : 4;

    cards.push({
      id: `thp-client-${rmKey}`,
      priority,
      client,
      clientName,
      noRekamMedis: rm,
      konselorName,
      asstName,
      staffRoleForClient: effectiveRole,
      steps: stepItems,
      minDaysDiff,
      lateCount,
      soonCount,
      doneCount,
      canMarkCukup1x,
    });
  });

  return cards.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.minDaysDiff - b.minDaysDiff;
  });
}

// ============================================================
// HELPER BARU: 28 HARI, PERINGATAN ASESMEN, KEPUTUSAN KLIEN BARU & ROLE TAHAP KE-2
// ============================================================

export function getClientHandlingKey(client: ClientRecord): string {
  const rmKey = normalizeTahapanRm(client['NO REKAM MEDIS']);
  if (rmKey) return `rm:${rmKey}`;
  if (typeof client._rowNumber === 'number' && client._rowNumber >= 2) {
    return `row:${client._rowNumber}`;
  }
  const nameKey = normalizeTahapanRm(getClientDisplayName(client));
  return nameKey ? `name:${nameKey}` : '';
}

export function getStoredHandlingDecisions(): Record<string, ClientHandlingDecision> {
  try {
    const raw = localStorage.getItem(HANDLING_DECISIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, ClientHandlingDecision>)
      : {};
  } catch {
    return {};
  }
}

export function saveStoredHandlingDecisions(
  map: Record<string, ClientHandlingDecision>
): void {
  try {
    localStorage.setItem(HANDLING_DECISIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan kuota penuh
  }
}

export function upsertLocalHandlingDecision(
  entry: ClientHandlingDecision
): Record<string, ClientHandlingDecision> {
  const map = getStoredHandlingDecisions();
  const next = { ...map, [entry.clientKey]: entry };
  if (entry.rm) {
    next[`rm:${normalizeTahapanRm(entry.rm)}`] = entry;
  }
  saveStoredHandlingDecisions(next);
  return next;
}

export function mergeHandlingDecisions(
  localMap: Record<string, ClientHandlingDecision>,
  serverMap: Record<string, ClientHandlingDecision>
): Record<string, ClientHandlingDecision> {
  const merged: Record<string, ClientHandlingDecision> = { ...localMap };
  const statusRank = (s?: string) => {
    if (s === 'diterima_asisten') return 3;
    if (s === 'tangani_sendiri' || s === 'diserahkan_asisten') return 2;
    return 1;
  };
  Object.keys(serverMap || {}).forEach((k) => {
    const srv = serverMap[k];
    if (!srv) return;
    const loc = merged[k];
    if (!loc) {
      merged[k] = srv;
      return;
    }
    const locTime = Date.parse(loc.decidedAt || loc.acceptedAt || loc.sharedAt || '') || 0;
    const srvTime = Date.parse(srv.decidedAt || srv.acceptedAt || srv.sharedAt || '') || 0;
    // Jangan timpa keputusan lokal yang sudah dipilih jika server masih belum_ditangani atau lebih lama
    if (statusRank(loc.status) > statusRank(srv.status) && srvTime <= locTime) {
      return;
    }
    if (statusRank(loc.status) > statusRank(srv.status) && srv.status === 'belum_ditangani') {
      return;
    }
    if (locTime > srvTime) {
      return;
    }
    merged[k] = srv;
  });
  return merged;
}

export function getHandlingDecisionForClient(
  client: ClientRecord,
  decisionsMap: Record<string, ClientHandlingDecision>
): ClientHandlingDecision | null {
  const rmKey = normalizeTahapanRm(client['NO REKAM MEDIS']);
  if (rmKey && decisionsMap[`rm:${rmKey}`]) {
    return decisionsMap[`rm:${rmKey}`];
  }
  const key = getClientHandlingKey(client);
  if (key && decisionsMap[key]) {
    return decisionsMap[key];
  }
  if (typeof client._rowNumber === 'number' && client._rowNumber >= 2) {
    const rowKey = `row:${client._rowNumber}`;
    if (decisionsMap[rowKey]) return decisionsMap[rowKey];
  }
  const nameKey = normalizeTahapanRm(getClientDisplayName(client));
  if (nameKey && decisionsMap[`name:${nameKey}`]) {
    return decisionsMap[`name:${nameKey}`];
  }
  return null;
}

export function hasClientAssignedAssistant(client: ClientRecord): boolean {
  return Boolean(String(client['ASST. KONSELOR'] || '').trim());
}

/**
 * Menentukan apakah sebuah klien masih menunggu jawaban/keputusan akun login
 * di menu Notifikasi (belum dipilih "Tangani Sendiri", "Serahkan ke Asisten", atau "Terima").
 * Klien yang masih pending TIDAK boleh muncul di menu Klien untuk akun terkait.
 */
export function isClientPendingUserDecision(
  client: ClientRecord,
  loggedInStaff:
    | { id: string; name: string; roles: { masterAdmin: boolean; konselor?: boolean; asst?: boolean } }
    | null
    | undefined,
  handlingDecisions: Record<string, ClientHandlingDecision>
): boolean {
  if (!loggedInStaff || loggedInStaff.roles.masterAdmin) return false;
  if (isClientDischarged(client)) return false;

  const myNameLower = loggedInStaff.name.trim().toLowerCase();
  const role = getStaffAssignmentRoleForClient(client, loggedInStaff);
  const decision = getHandlingDecisionForClient(client, handlingDecisions);

  // Konselor utama: belum memutuskan "Tangani Sendiri" atau "Serahkan ke Asisten"
  if (role === 'KONSELOR') {
    if (hasClientAssignedAssistant(client)) return false;
    return !decision || decision.status === 'belum_ditangani';
  }

  // Asisten konselor: sudah diserahkan/dioper ke asisten ini tetapi belum menekan "Terima"
  if (role === 'ASISTEN') {
    if (!decision) return false;
    if (
      decision.status === 'diserahkan_asisten' &&
      !decision.acceptedAt &&
      (!decision.assignedAssistant ||
        decision.assignedAssistant.trim().toLowerCase() === myNameLower)
    ) {
      return true;
    }
    if (
      decision.status === 'diterima_asisten' &&
      decision.acceptedByAssistant &&
      decision.acceptedByAssistant.trim().toLowerCase() !== myNameLower
    ) {
      return true;
    }
    return false;
  }

  return false;
}

/**
 * Aturan visibilitas Tahap Ke-2 & Cukup 1x:
 * - Jika klien diserahkan ke Asisten (ada ASST. KONSELOR): hanya Asisten & Admin yang melihat tombol/status Cukup 1x;
 *   Konselor TIDAK melihat tombol/status Cukup 1x dan Tahap Ke-2 tidak dihitung di label status Konselor.
 * - Jika ditangani sendiri oleh Konselor: Konselor & Admin yang melihat tombol/status Cukup 1x.
 */
export function isDelegatedToAssistantForCounselor(
  client: ClientRecord,
  loggedInStaff: { id: string; name: string; roles: { masterAdmin: boolean } } | null | undefined
): boolean {
  if (!loggedInStaff || loggedInStaff.roles.masterAdmin) return false;
  const role = getStaffAssignmentRoleForClient(client, loggedInStaff);
  return role === 'KONSELOR' && hasClientAssignedAssistant(client);
}

export function canUserToggleCukup1x(
  client: ClientRecord,
  loggedInStaff: { id: string; name: string; roles: { masterAdmin: boolean } } | null | undefined
): boolean {
  if (!loggedInStaff) return false;
  if (loggedInStaff.roles.masterAdmin) return true;
  const role = getStaffAssignmentRoleForClient(client, loggedInStaff);
  const hasAsst = hasClientAssignedAssistant(client);
  if (hasAsst) {
    return role === 'ASISTEN';
  }
  return role === 'KONSELOR';
}

export function canUserSeeCukup1xStatus(
  client: ClientRecord,
  loggedInStaff: { id: string; name: string; roles: { masterAdmin: boolean } } | null | undefined
): boolean {
  if (!loggedInStaff) return false;
  if (loggedInStaff.roles.masterAdmin) return true;
  const role = getStaffAssignmentRoleForClient(client, loggedInStaff);
  const hasAsst = hasClientAssignedAssistant(client);
  if (hasAsst) {
    // Saat ditangani Asisten, status Cukup 1x TIDAK ditampilkan ke Konselor sama sekali
    return role === 'ASISTEN';
  }
  return role === 'KONSELOR';
}

export function getRunningCareDayInfo(
  arrivalIsoRaw: string,
  todayIso = getTodayIsoLocal()
): { dayNumber: number; label: string; isOverMin: boolean } | null {
  const arrivalIso = toDateInputValue(arrivalIsoRaw);
  if (!arrivalIso) return null;
  const diff = diffDaysSigned(arrivalIso, todayIso);
  if (diff === null) return null;
  const dayNumber = Math.max(1, diff + 1); // Hari kedatangan dihitung hari ke-1
  if (dayNumber > MIN_CARE_DAYS) {
    return {
      dayNumber,
      label: `Hari ke-${dayNumber} perawatan, sudah melewati minimal 28 hari`,
      isOverMin: true,
    };
  }
  return {
    dayNumber,
    label: `Hari ke-${dayNumber} dari minimal 28 hari`,
    isOverMin: false,
  };
}

export function getDischargeDurationDays(
  arrivalIsoRaw: string,
  dischargeIsoRaw: string
): number | null {
  const a = toDateInputValue(arrivalIsoRaw);
  const d = toDateInputValue(dischargeIsoRaw);
  if (!a || !d) return null;
  const diff = diffDaysSigned(a, d);
  if (diff === null || diff < 0) return null;
  return diff;
}

export function getAsesmenDeadlineWarning(
  arrivalIsoRaw: string,
  todayIso = getTodayIsoLocal()
): {
  text: string;
  tone: 'kuning' | 'merah' | 'netral';
  deadlineIso: string;
  deadlineDisplay: string;
  daysDiff: number;
} | null {
  const arrivalIso = toDateInputValue(arrivalIsoRaw);
  if (!arrivalIso) return null;
  const deadlineIso = addDaysToIso(arrivalIso, 3);
  const deadlineDisplay = formatIsoToDdMmYyyy(deadlineIso);
  const daysDiff = diffDaysSigned(todayIso, deadlineIso);
  if (daysDiff === null) return null;

  if (daysDiff < 0) {
    const lateDays = Math.abs(daysDiff);
    return {
      text: `Asesmen sudah lewat batas, terlambat ${lateDays} hari`,
      tone: 'merah',
      deadlineIso,
      deadlineDisplay,
      daysDiff,
    };
  }
  if (daysDiff === 0) {
    return {
      text: 'Batas akhir Asesmen hari ini',
      tone: 'kuning',
      deadlineIso,
      deadlineDisplay,
      daysDiff,
    };
  }
  return {
    text: `Batas akhir Asesmen ${deadlineDisplay}, ${daysDiff} hari lagi`,
    tone: 'kuning',
    deadlineIso,
    deadlineDisplay,
    daysDiff,
  };
}

export function formatSharedDateTime(raw: string | undefined | null): string {
  const val = String(raw || '').trim();
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export interface ClientCardTahapanInfo {
  steps: TahapanEvaluatedStep[];
  visibleSteps: TahapanEvaluatedStep[];
  doneCount: number;
  totalCount: number;
  lateMandatoryCount: number;
  incompleteMandatoryCount: number;
  statusLabel: string;
  statusTone: 'merah' | 'kuning' | 'hijau' | 'netral';
  urgencyRank: 1 | 2 | 3 | 4; // 1 terlambat, 2 kuning, 3 berjalan, 4 selesai
  minDaysDiff: number;
  hideTahap2ForUser: boolean;
  canToggleCukup1x: boolean;
  canSeeCukup1xStatus: boolean;
  isCukup1xActive: boolean;
}

export function getClientCardTahapanInfo(params: {
  client: ClientRecord;
  tahapanRows: TahapanClientRow[];
  decisionsMap: Record<string, TahapanCukup1xDecision>;
  loggedInStaff: { id: string; name: string; roles: { masterAdmin: boolean } } | null;
  todayIso?: string;
}): ClientCardTahapanInfo {
  const { client, tahapanRows, decisionsMap, loggedInStaff } = params;
  const todayIso = params.todayIso || getTodayIsoLocal();
  const rmKey = normalizeTahapanRm(client['NO REKAM MEDIS']);
  const row = findTahapanRowForClient(client, tahapanRows);
  const hideTahap2ForUser = isDelegatedToAssistantForCounselor(client, loggedInStaff);
  const canToggleCukup = canUserToggleCukup1x(client, loggedInStaff);
  const canSeeCukup = canUserSeeCukup1xStatus(client, loggedInStaff);
  const decision = rmKey ? decisionsMap[rmKey] || null : null;
  const effectiveDecision = hideTahap2ForUser ? null : decision;

  const steps = evaluateTahapanSteps(client, row, effectiveDecision, todayIso);
  const hasTahap2Checked = steps.some((s) => s.def.isTahap2 && s.checked);
  const isTahap2Unlocked = !hideTahap2ForUser && (Boolean(decision) || hasTahap2Checked);
  const visibleSteps = isTahap2Unlocked
    ? steps
    : steps.filter((s) => !s.def.isTahap2);

  const doneCount = visibleSteps.filter((s) => s.status === 'selesai').length;
  const totalCount = visibleSteps.length;

  const mandatorySteps = steps.filter((s) => s.def.wajib);
  const lateMandatorySteps = mandatorySteps.filter((s) => s.status === 'terlambat');
  const incompleteMandatorySteps = mandatorySteps.filter((s) => s.status !== 'selesai');
  const lateMandatoryCount = lateMandatorySteps.length;
  const incompleteMandatoryCount = incompleteMandatorySteps.length;

  // Tentukan label status & urutan urgensi
  let statusLabel = 'Semua tahapan wajib selesai';
  let statusTone: 'merah' | 'kuning' | 'hijau' | 'netral' = 'hijau';
  let urgencyRank: 1 | 2 | 3 | 4 = 4;
  let minDaysDiff = 9999;

  visibleSteps.forEach((s) => {
    if (
      s.status !== 'selesai' &&
      s.status !== 'cukup_1x' &&
      s.daysDiff !== null &&
      s.daysDiff < minDaysDiff
    ) {
      minDaysDiff = s.daysDiff;
    }
  });

  if (lateMandatoryCount > 0) {
    statusLabel = `${lateMandatoryCount} tahapan terlambat`;
    statusTone = 'merah';
    urgencyRank = 1;
  } else {
    const dueSoonMandatory = mandatorySteps
      .filter((s) => s.status === 'mendekati_batas')
      .sort((a, b) => (a.daysDiff ?? 99) - (b.daysDiff ?? 99))[0];

    if (dueSoonMandatory) {
      const d = dueSoonMandatory.daysDiff ?? 0;
      const dayText =
        d === 0 ? 'batas hari ini' : d === 1 ? 'batas besok' : `batas ${d} hari lagi`;
      statusLabel = `${dueSoonMandatory.def.shortLabel} ${dayText}`;
      statusTone = 'kuning';
      urgencyRank = 2;
    } else if (incompleteMandatoryCount > 0) {
      const nextMandatory = incompleteMandatorySteps.sort(
        (a, b) => (a.daysDiff ?? 999) - (b.daysDiff ?? 999)
      )[0];
      statusLabel = nextMandatory
        ? `${nextMandatory.def.shortLabel} batas ${nextMandatory.deadlineDisplay || '-'}`
        : `${incompleteMandatoryCount} tahapan wajib berjalan`;
      statusTone = 'netral';
      urgencyRank = 3;
    } else {
      statusLabel = 'Semua tahapan wajib selesai';
      statusTone = 'hijau';
      urgencyRank = 4;
    }
  }

  return {
    steps,
    visibleSteps,
    doneCount,
    totalCount,
    lateMandatoryCount,
    incompleteMandatoryCount,
    statusLabel,
    statusTone,
    urgencyRank,
    minDaysDiff,
    hideTahap2ForUser,
    canToggleCukup1x: canToggleCukup,
    canSeeCukup1xStatus: canSeeCukup,
    isCukup1xActive: Boolean(decision) && canSeeCukup,
  };
}

export function getClientData10FieldsCompleteness(
  client: ClientRecord,
  options?: { roleView?: 'admin' | 'konselor' | 'asisten' }
): {
  filledCount: number;
  totalCount: number;
  isComplete: boolean;
  missingKeys: string[];
} {
  const roleView = options?.roleView || 'admin';
  const fields: Array<{ key: string; value: string }> = [
    { key: 'NAMA LENGKAP', value: String(client['NAMA LENGKAP'] || client['NAMA SEMENTARA'] || '').trim() },
    { key: 'NO REKAM MEDIS', value: String(client['NO REKAM MEDIS'] || '').trim() },
    { key: 'L/P', value: String(client['L/P'] || '').trim() },
    { key: 'TANGGAL KEDATANGAN', value: toDateInputValue(getTanggalKedatanganRaw(client)) },
    { key: 'SUMBER PASIEN', value: String(client['SUMBER PASIEN'] || '').trim() },
    { key: 'TAT / TAT MEDIS', value: String(client['TAT / TAT MEDIS'] || '').trim() },
    { key: 'SUMBER BIAYA', value: String(client['SUMBER BIAYA'] || '').trim() },
    ...(roleView !== 'asisten'
      ? [{ key: 'NAMA KONSELOR', value: String(client['NAMA KONSELOR'] || '').trim() }]
      : []),
    ...(roleView !== 'konselor'
      ? [{ key: 'ASST. KONSELOR', value: String(client['ASST. KONSELOR'] || '').trim() }]
      : []),
    { key: 'PENJELASAN DARI GRUP', value: String(client['PENJELASAN DARI GRUP'] || '').trim() },
  ];
  const missingKeys = fields.filter((f) => !f.value).map((f) => f.key);
  const filledCount = fields.length - missingKeys.length;
  return {
    filledCount,
    totalCount: fields.length,
    isComplete: filledCount === fields.length,
    missingKeys,
  };
}

export function isStepDoneLate(step: TahapanEvaluatedStep): boolean {
  if (!step.checked || !step.actualDateIso || !step.deadlineIso) return false;
  return step.actualDateIso > step.deadlineIso;
}

export function countActiveClientsHandledByAssistant(
  assistantName: string,
  clients: ClientRecord[]
): number {
  const target = assistantName.trim().toLowerCase();
  if (!target) return 0;
  return clients.filter((c) => {
    if (isClientDischarged(c)) return false;
    const asst = String(c['ASST. KONSELOR'] || '').trim().toLowerCase();
    return asst === target || asst.split(/[,;/]+/).some((p) => p.trim() === target);
  }).length;
}

