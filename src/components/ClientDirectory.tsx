import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { ClientRecord } from '../types/client';
import {
  ClientHandlingDecision,
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanStepKey,
} from '../types/tahapan';
import {
  formatIsoToDdMmYyyy,
  getClientCardTahapanInfo,
  getClientHandlingKey,
  getDischargeDurationDays,
  getHandlingDecisionForClient,
  getRunningCareDayInfo,
  getTodayIsoLocal,
  hasClientAssignedAssistant,
  isClientPendingUserDecision,
  isStepDoneLate,
  MIN_CARE_DAYS,
  normalizeTahapanRm,
} from '../utils/tahapan';
import {
  exportClientsToCsv,
  formatCellValue,
  getClientDisplayName,
  getStaffAssignmentRoleForClient,
  getTanggalKedatanganRaw,
  isClientDischarged,
  toDateInputValue,
} from '../utils/helpers';

type CardFilter = 'ALL' | 'AKTIF' | 'PULANG_CEPAT' | 'KLIEN_BARU';
type StatusTab = 'AKTIF' | 'PULANG';

interface ClientDirectoryProps {
  clients: ClientRecord[];
  isLoading: boolean;
  error: string | null;
  isSuperAdmin: boolean;
  loggedInStaff?: {
    id: string;
    name: string;
    roles: { masterAdmin: boolean; konselor: boolean; asst?: boolean };
  } | null;
  loggedInStaffName?: string;
  initialCardFilter?: CardFilter;
  canEditClient: (client: ClientRecord) => boolean;
  canViewDetailClient?: (client: ClientRecord) => boolean;
  isClientInCardsView?: (client: ClientRecord) => boolean;
  getStaffRoleForClient?: (client: ClientRecord) => 'KONSELOR' | 'ASISTEN' | null;
  onRetry: () => void;
  onSelectClient: (client: ClientRecord) => void;
  onEditClient: (client: ClientRecord) => void;
  onOpenDataKlien?: (client: ClientRecord) => void;
  onDeleteClient: (client: ClientRecord) => void;
  onBulkDeleteClients: (clients: ClientRecord[]) => void;
  onNotify?: (message: string) => void;
  onOpenForm: () => void;
  onOpenUpload?: () => void;
  tahapanRows?: TahapanClientRow[];
  tahapanDecisions?: Record<string, TahapanCukup1xDecision>;
  handlingDecisions?: Record<string, ClientHandlingDecision>;
  onSaveTahapanStep?: (params: {
    client: ClientRecord;
    stepKey: TahapanStepKey;
    date: string;
    checked: boolean;
  }) => Promise<void>;
  onToggleCukup1x?: (params: {
    client: ClientRecord;
    enabled: boolean;
  }) => Promise<void>;
  onOpenTahapanClient?: (client: ClientRecord) => void;
  onRequestDischarge?: (client: ClientRecord) => void;
  onUndoDischarge?: (client: ClientRecord) => Promise<void>;
  onManageAssistant?: (client: ClientRecord) => void;
  onTakeOverClient?: (client: ClientRecord) => Promise<void> | void;
  pendingNotifClientKeys?: Set<string>;
}

export const ClientDirectory: React.FC<ClientDirectoryProps> = ({
  clients,
  isLoading,
  error,
  isSuperAdmin,
  loggedInStaff = null,
  loggedInStaffName,
  initialCardFilter,
  canEditClient,
  isClientInCardsView,
  getStaffRoleForClient,
  onRetry,
  onSelectClient,
  onEditClient,
  onOpenDataKlien,
  onNotify,
  onOpenForm,
  onOpenUpload,
  tahapanRows = [],
  tahapanDecisions = {},
  handlingDecisions = {},
  onToggleCukup1x,
  onOpenTahapanClient,
  onRequestDischarge,
  onUndoDischarge,
  onManageAssistant,
  onTakeOverClient,
  pendingNotifClientKeys,
}) => {
  const [staffScope, setStaffScope] = useState<'MINE' | 'ASISTEN_SAYA' | 'ALL'>('MINE');
  const [statusTab, setStatusTab] = useState<StatusTab>(
    initialCardFilter === 'PULANG_CEPAT' ? 'PULANG' : 'AKTIF'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [savingCukupKey, setSavingCukupKey] = useState<string | null>(null);
  const [undoingDischargeKey, setUndoingDischargeKey] = useState<string | null>(null);
  const [confirmTakeOverKey, setConfirmTakeOverKey] = useState<string | null>(null);
  const [takingOverKey, setTakingOverKey] = useState<string | null>(null);

  const todayIso = useMemo(() => getTodayIsoLocal(), []);

  useEffect(() => {
    if (initialCardFilter === 'PULANG_CEPAT') {
      setStatusTab('PULANG');
    } else if (initialCardFilter) {
      setStatusTab('AKTIF');
    }
  }, [initialCardFilter]);

  const effectiveStaff = useMemo(
    () =>
      loggedInStaff ||
      (loggedInStaffName
        ? {
            id: '',
            name: loggedInStaffName,
            roles: { masterAdmin: isSuperAdmin, konselor: !isSuperAdmin },
          }
        : null),
    [loggedInStaff, loggedInStaffName, isSuperAdmin]
  );

  const isKonselorAccount = !isSuperAdmin && Boolean(effectiveStaff?.roles.konselor);
  const isAsistenAccount = !isSuperAdmin && !isKonselorAccount;

  useEffect(() => {
    if (isAsistenAccount && staffScope === 'ASISTEN_SAYA') {
      setStaffScope('MINE');
    }
  }, [isAsistenAccount, staffScope]);

  const isClientPendingNotif = useMemo(() => {
    return (client: ClientRecord): boolean => {
      if (isSuperAdmin) return false;
      if (pendingNotifClientKeys && pendingNotifClientKeys.size > 0) {
        const key = getClientHandlingKey(client);
        const rmNorm = normalizeTahapanRm(client['NO REKAM MEDIS']);
        if (key && pendingNotifClientKeys.has(key)) return true;
        if (rmNorm && pendingNotifClientKeys.has(`rm:${rmNorm}`)) return true;
        if (typeof client._rowNumber === 'number' && pendingNotifClientKeys.has(`row:${client._rowNumber}`)) {
          return true;
        }
      }
      return isClientPendingUserDecision(client, effectiveStaff, handlingDecisions);
    };
  }, [isSuperAdmin, pendingNotifClientKeys, effectiveStaff, handlingDecisions]);

  // Klien yang belum dijawab di Notifikasi tidak pernah ditampilkan di menu Klien
  const availableClients = useMemo(() => {
    if (isSuperAdmin) return clients;
    return clients.filter((c) => !isClientPendingNotif(c));
  }, [clients, isSuperAdmin, isClientPendingNotif]);

  const isDirectMineClient = useMemo(() => {
    return (client: ClientRecord): boolean => {
      if (isClientPendingNotif(client)) return false;
      const role = getStaffRoleForClient
        ? getStaffRoleForClient(client)
        : effectiveStaff
          ? getStaffAssignmentRoleForClient(client, effectiveStaff)
          : null;
      if (isAsistenAccount) {
        return role === 'ASISTEN';
      }
      if (isKonselorAccount) {
        return role === 'KONSELOR' && !hasClientAssignedAssistant(client);
      }
      if (isClientInCardsView) return isClientInCardsView(client);
      return canEditClient(client);
    };
  }, [
    isClientPendingNotif,
    getStaffRoleForClient,
    effectiveStaff,
    isAsistenAccount,
    isKonselorAccount,
    isClientInCardsView,
    canEditClient,
  ]);

  const isMyAssistantClient = useMemo(() => {
    return (client: ClientRecord): boolean => {
      if (!isKonselorAccount) return false;
      if (isClientPendingNotif(client)) return false;
      const role = getStaffRoleForClient
        ? getStaffRoleForClient(client)
        : effectiveStaff
          ? getStaffAssignmentRoleForClient(client, effectiveStaff)
          : null;
      return role === 'KONSELOR' && hasClientAssignedAssistant(client);
    };
  }, [isKonselorAccount, isClientPendingNotif, getStaffRoleForClient, effectiveStaff]);

  const mineClientsCount = useMemo(() => {
    if (isSuperAdmin) return availableClients.length;
    return availableClients.filter(isDirectMineClient).length;
  }, [availableClients, isSuperAdmin, isDirectMineClient]);

  const myAssistantClientsCount = useMemo(() => {
    if (!isKonselorAccount) return 0;
    return availableClients.filter(isMyAssistantClient).length;
  }, [availableClients, isKonselorAccount, isMyAssistantClient]);

  const scopedClients = useMemo(() => {
    if (isSuperAdmin || staffScope === 'ALL') return availableClients;
    if (staffScope === 'ASISTEN_SAYA') {
      return availableClients.filter(isMyAssistantClient);
    }
    return availableClients.filter(isDirectMineClient);
  }, [availableClients, isSuperAdmin, staffScope, isDirectMineClient, isMyAssistantClient]);

  const activeCount = useMemo(
    () => scopedClients.filter((c) => !isClientDischarged(c)).length,
    [scopedClients]
  );
  const dischargedCount = useMemo(
    () => scopedClients.filter((c) => isClientDischarged(c)).length,
    [scopedClients]
  );

  const enrichedClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedClients
      .filter((client) => {
        const discharged = isClientDischarged(client);
        if (statusTab === 'AKTIF' && discharged) return false;
        if (statusTab === 'PULANG' && !discharged) return false;
        if (!q) return true;
        const nama = `${client['NAMA LENGKAP'] || ''} ${client['NAMA SEMENTARA'] || ''}`.toLowerCase();
        const rm = String(client['NO REKAM MEDIS'] || '').toLowerCase();
        const konselor = String(client['NAMA KONSELOR'] || '').toLowerCase();
        const asisten = String(client['ASST. KONSELOR'] || '').toLowerCase();
        const asal = String(client['SUMBER PASIEN'] || '').toLowerCase();
        return (
          nama.includes(q) ||
          rm.includes(q) ||
          konselor.includes(q) ||
          asisten.includes(q) ||
          asal.includes(q)
        );
      })
      .map((client, idx) => {
        const tahapanInfo = getClientCardTahapanInfo({
          client,
          tahapanRows,
          decisionsMap: tahapanDecisions,
          loggedInStaff: effectiveStaff,
          todayIso,
        });
        const cardKey = getClientHandlingKey(client) || `idx:${idx}`;
        const decision = getHandlingDecisionForClient(client, handlingDecisions);
        return { client, tahapanInfo, cardKey, decision, origIdx: idx };
      })
      .sort((a, b) => {
        const aRow = typeof a.client._rowNumber === 'number' ? a.client._rowNumber : -1;
        const bRow = typeof b.client._rowNumber === 'number' ? b.client._rowNumber : -1;
        const aNoNum = parseInt(String(a.client['NO'] || '').replace(/\D/g, ''), 10) || 0;
        const bNoNum = parseInt(String(b.client['NO'] || '').replace(/\D/g, ''), 10) || 0;
        if (statusTab === 'PULANG') {
          const aPulang = toDateInputValue(a.client['TANGGAL KEPULANGAN']) || '';
          const bPulang = toDateInputValue(b.client['TANGGAL KEPULANGAN']) || '';
          if (aPulang !== bPulang) return bPulang.localeCompare(aPulang);
        }
        // Urutkan dari yang terakhir / data terbaru di paling atas
        if (aRow !== bRow) return bRow - aRow;
        if (aNoNum !== bNoNum) return bNoNum - aNoNum;
        const aDate = toDateInputValue(getTanggalKedatanganRaw(a.client)) || '';
        const bDate = toDateInputValue(getTanggalKedatanganRaw(b.client)) || '';
        if (aDate !== bDate) return bDate.localeCompare(aDate);
        return b.origIdx - a.origIdx;
      });
  }, [
    scopedClients,
    statusTab,
    searchQuery,
    tahapanRows,
    tahapanDecisions,
    handlingDecisions,
    effectiveStaff,
    todayIso,
  ]);

  const handleExport = () => {
    const target = enrichedClients.map((e) => e.client);
    if (target.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    exportClientsToCsv(target, `rekap-klien-nai-${today}.csv`);
    onNotify?.(`${target.length} data klien berhasil diexport ke Excel (CSV).`);
  };

  const toggleExpand = (cardKey: string) => {
    setExpandedKeys((prev) => ({ ...prev, [cardKey]: !prev[cardKey] }));
  };

  const handleToggleCukup = async (params: {
    client: ClientRecord;
    cardKey: string;
    enabled: boolean;
  }) => {
    if (!onToggleCukup1x) return;
    setSavingCukupKey(params.cardKey);
    try {
      await onToggleCukup1x({ client: params.client, enabled: params.enabled });
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Gagal menyimpan keputusan Cukup 1x.');
    } finally {
      setSavingCukupKey(null);
    }
  };

  const openDataKlienModal = (client: ClientRecord) => {
    if (onOpenDataKlien) {
      onOpenDataKlien(client);
    } else {
      onEditClient(client);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & tombol Admin */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Klien</h2>
          <p className="text-[13px] text-slate-600 mt-0.5">
            {statusTab === 'AKTIF'
              ? 'Diurutkan dari data terbaru di paling atas.'
              : 'Daftar klien yang sudah dipulangkan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 justify-end">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={onOpenForm}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#5A9718] hover:bg-[#497B12] rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Klien</span>
            </button>
          )}
          {isSuperAdmin && onOpenUpload && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#5E217A] hover:bg-[#47165E] rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Upload Data</span>
            </button>
          )}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleExport}
              disabled={enrichedClients.length === 0 || isLoading}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#5E217A]" />
              <span>Export</span>
            </button>
          )}
        </div>
      </div>

      {/* Pilihan tampilan Staf: Milik Saya / Asisten Saya (khusus Konselor) / Semua */}
      {!isSuperAdmin && (
        <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xs inline-flex flex-wrap gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setStaffScope('MINE')}
            className={`flex-1 sm:flex-initial min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm rounded-xl transition tabular-nums ${
              staffScope === 'MINE'
                ? isAsistenAccount
                  ? 'bg-[#5E217A] text-white font-bold shadow-xs'
                  : 'bg-[#5A9718] text-white font-bold shadow-xs'
                : 'text-slate-700 hover:bg-slate-100 font-semibold'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Milik Saya ({mineClientsCount})</span>
          </button>

          {isKonselorAccount && (
            <button
              type="button"
              onClick={() => setStaffScope('ASISTEN_SAYA')}
              className={`flex-1 sm:flex-initial min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm rounded-xl transition tabular-nums ${
                staffScope === 'ASISTEN_SAYA'
                  ? 'bg-[#5E217A] text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-[#F7F9F2] font-semibold'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Asisten Saya ({myAssistantClientsCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setStaffScope('ALL')}
            className={`flex-1 sm:flex-initial min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm rounded-xl transition tabular-nums ${
              staffScope === 'ALL'
                ? 'bg-slate-800 text-white font-bold shadow-xs'
                : 'text-slate-600 hover:bg-[#F7F9F2] font-semibold'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Semua ({availableClients.length})</span>
          </button>
        </div>
      )}

      {/* Keterangan singkat tab Asisten Saya */}
      {!isSuperAdmin && isKonselorAccount && staffScope === 'ASISTEN_SAYA' && (
        <div className="bg-[#F7F2FA] border border-[#5E217A]/18 rounded-2xl px-4 py-3.5 text-[13px] text-slate-700 leading-relaxed">
          Klien di bawah sedang ditangani asisten Anda. Ketuk{' '}
          <strong className="text-[#497B12]">Ambil Alih</strong> untuk menangani sendiri atau{' '}
          <strong className="text-[#5E217A]">Ganti</strong> untuk memindahkan ke asisten lain
          — seluruh data yang sudah diisi tetap utuh.
        </div>
      )}

      {/* Saringan Aktif / Pulang + Pencarian */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex bg-[#F7F9F2] p-1 rounded-xl gap-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setStatusTab('AKTIF')}
            className={`flex-1 sm:flex-initial min-h-[40px] px-5 py-2 text-xs sm:text-sm rounded-lg font-bold transition tabular-nums ${
              statusTab === 'AKTIF'
                ? 'bg-[#5E217A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Aktif ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusTab('PULANG')}
            className={`flex-1 sm:flex-initial min-h-[40px] px-5 py-2 text-xs sm:text-sm rounded-lg font-bold transition tabular-nums ${
              statusTab === 'PULANG'
                ? 'bg-[#5E217A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pulang ({dischargedCount})
          </button>
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, RM, asal, konselor..."
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50/80 border border-slate-300/90 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]/30 focus:border-[#5E217A]"
          />
        </div>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-2xl p-5 animate-pulse space-y-3"
            >
              <div className="h-5 bg-slate-200 rounded w-1/2" />
              <div className="h-3.5 bg-slate-100 rounded w-2/3" />
              <div className="h-3.5 bg-slate-100 rounded w-1/3" />
              <div className="h-10 bg-slate-100 rounded-xl w-full mt-2" />
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {!isLoading && error && (
        <div className="bg-white rounded-2xl border border-rose-200 py-10 px-4 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-800">Gagal memuat data klien</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#6AAE1F] hover:bg-[#5B9819] rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Empty */}
      {!isLoading && !error && enrichedClients.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 py-12 px-4 text-center space-y-2">
          <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            {searchQuery
              ? 'Tidak ada klien yang cocok dengan pencarian'
              : statusTab === 'AKTIF'
                ? 'Tidak ada klien aktif'
                : 'Belum ada klien yang pulang'}
          </p>
        </div>
      )}

      {/* Daftar Kartu Klien (hanya 2 tombol: Pengingat & Data Klien) */}
      {!isLoading && !error && enrichedClients.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {enrichedClients.map(({ client, tahapanInfo, cardKey, decision }) => {
            const nama =
              getClientDisplayName(client) ||
              formatCellValue(client['NAMA SEMENTARA']) ||
              'Tanpa Nama';
            const rm = formatCellValue(client['NO REKAM MEDIS']) || 'Belum ada No. RM';
            const arrivalRaw = getTanggalKedatanganRaw(client);
            const arrivalIso = toDateInputValue(arrivalRaw);
            const arrivalDisplay = formatIsoToDdMmYyyy(arrivalIso) || '-';
            const asal = formatCellValue(client['SUMBER PASIEN']) || '-';
            const statusTat = formatCellValue(client['TAT / TAT MEDIS']) || '-';
            const konselor = formatCellValue(client['NAMA KONSELOR']) || 'Belum ditentukan';
            const asisten = formatCellValue(client['ASST. KONSELOR']);
            const discharged = isClientDischarged(client);
            const dischargeIso = toDateInputValue(client['TANGGAL KEPULANGAN']);
            const dischargeDisplay = formatIsoToDdMmYyyy(dischargeIso) || '-';
            const dischargeDays = discharged
              ? getDischargeDurationDays(arrivalIso, dischargeIso)
              : null;
            const careDayInfo = !discharged ? getRunningCareDayInfo(arrivalIso, todayIso) : null;

            const isExpanded = Boolean(expandedKeys[cardKey]);
            const assignedRole = effectiveStaff
              ? getStaffAssignmentRoleForClient(client, effectiveStaff)
              : null;

            const isBelumDitangani =
              !discharged &&
              !hasClientAssignedAssistant(client) &&
              Boolean(String(client['NAMA KONSELOR'] || '').trim()) &&
              (!decision || decision.status === 'belum_ditangani');

            const statusToneClass =
              tahapanInfo.statusTone === 'merah'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : tahapanInfo.statusTone === 'kuning'
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : tahapanInfo.statusTone === 'hijau'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-50 text-slate-700 border-slate-200';

            const borderClass =
              !discharged && tahapanInfo.statusTone === 'merah'
                ? 'border-rose-300/90'
                : !discharged && tahapanInfo.statusTone === 'kuning'
                  ? 'border-amber-300/90'
                  : 'border-slate-200/90';

            return (
              <article
                key={cardKey}
                className={`bg-white rounded-2xl border ${borderClass} shadow-xs overflow-hidden flex flex-col justify-between`}
              >
                {/* Keterangan ringkas penanggung jawab ala Xiaomi HyperOS / Redmi di atas nama klien */}
                {!discharged &&
                  Boolean(asisten) &&
                  (onManageAssistant || onTakeOverClient) &&
                  (isSuperAdmin || assignedRole === 'KONSELOR') && (
                    <div className="bg-[#F5EEF8]/90 border-b border-[#5E217A]/18 px-4 sm:px-5 py-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[#5E217A]/12 text-[#5E217A] flex items-center justify-center shrink-0">
                            <Users className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 leading-tight">
                            <span className="text-[11px] font-semibold text-[#5E217A]/80 block">
                              Ditangani
                            </span>
                            <strong className="text-xs sm:text-sm font-semibold text-slate-900 truncate block">
                              {asisten}
                            </strong>
                          </div>
                        </div>

                        {confirmTakeOverKey !== cardKey && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {onTakeOverClient && (
                              <button
                                type="button"
                                onClick={() => setConfirmTakeOverKey(cardKey)}
                                className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#3F6B0E] bg-[#6AAE1F]/12 hover:bg-[#6AAE1F]/20 rounded-full transition"
                              >
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>Ambil Alih</span>
                              </button>
                            )}
                            {onManageAssistant && (
                              <button
                                type="button"
                                onClick={() => onManageAssistant(client)}
                                className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#5E217A] bg-white hover:bg-[#5E217A]/8 border border-slate-200/90 rounded-full transition"
                              >
                                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                                <span>Ganti</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {confirmTakeOverKey === cardKey && (
                        <div className="rounded-2xl border border-slate-200 bg-white p-2.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-medium text-slate-700 leading-snug">
                            Ambil alih dari <strong className="text-slate-900">{asisten}</strong>? Data tetap utuh.
                          </p>
                          <div className="flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              disabled={takingOverKey === cardKey}
                              onClick={() => setConfirmTakeOverKey(null)}
                              className="min-h-[32px] px-3 py-1 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full transition disabled:opacity-60"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={takingOverKey === cardKey}
                              onClick={async () => {
                                if (!onTakeOverClient) return;
                                setTakingOverKey(cardKey);
                                try {
                                  await onTakeOverClient(client);
                                  setConfirmTakeOverKey(null);
                                } finally {
                                  setTakingOverKey(null);
                                }
                              }}
                              className="min-h-[32px] inline-flex items-center justify-center gap-1 px-3 py-1 text-[11px] font-semibold text-white bg-[#6AAE1F] hover:bg-[#5B9819] rounded-full transition disabled:opacity-60"
                            >
                              {takingOverKey === cardKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>Ya</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                <div className="p-5 space-y-3.5 flex-1">
                  {/* Baris Nama + No RM + Kemajuan Tahapan */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[17px] font-bold text-slate-900 leading-snug break-words">
                        {nama}
                      </h3>
                      <p className="text-[13px] font-mono font-semibold text-[#5E217A] tabular-nums mt-0.5">
                        {rm}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold font-mono tabular-nums text-slate-700 bg-slate-100 border border-slate-200/90 px-2.5 py-1 rounded-lg">
                      {tahapanInfo.doneCount}/{tahapanInfo.totalCount} selesai
                    </span>
                  </div>

                  {/* Info ringkas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[13px] text-slate-700 pt-3 border-t border-slate-100 leading-relaxed">
                    <div>
                      <span className="text-slate-500">Kedatangan:</span>{' '}
                      <strong className="font-mono font-semibold text-slate-900 tabular-nums">
                        {arrivalDisplay}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Status:</span>{' '}
                      <strong className="font-semibold text-slate-900">{statusTat}</strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-500">Asal:</span>{' '}
                      <strong className="font-semibold text-slate-900">{asal}</strong>
                    </div>
                    {assignedRole === 'ASISTEN' && !isSuperAdmin ? (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500">Asisten Konselor:</span>{' '}
                        <strong className="font-semibold text-[#5E217A]">
                          {asisten || effectiveStaff?.name || '-'}
                        </strong>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="text-slate-500">Konselor:</span>{' '}
                          <strong className="font-semibold text-slate-900">{konselor}</strong>
                        </div>
                        <div className="min-w-0 truncate">
                          {asisten ? (
                            <>
                              <span className="text-slate-500">Asisten:</span>{' '}
                              <strong className="font-semibold text-[#5E217A]">{asisten}</strong>
                            </>
                          ) : (
                            <span className="text-slate-500">Tanpa asisten</span>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Lama perawatan berjalan (Aktif) atau informasi kepulangan (Pulang) */}
                  {!discharged && careDayInfo && (
                    <p
                      className={`text-xs font-semibold ${
                        careDayInfo.isOverMin ? 'text-[#5E217A]' : 'text-slate-700'
                      }`}
                    >
                      {careDayInfo.label}
                    </p>
                  )}

                  {discharged && (
                    <div className="rounded-xl bg-[#F7F9F2] border border-slate-200 px-3 py-2 space-y-1">
                      <p className="text-xs font-bold text-slate-900">
                        Pulang {dischargeDisplay}
                        {dischargeDays !== null ? `, lama perawatan ${dischargeDays} hari` : ''}
                      </p>
                      {dischargeDays !== null && (
                        <p
                          className={`text-xs font-semibold ${
                            dischargeDays >= MIN_CARE_DAYS
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {dischargeDays >= MIN_CARE_DAYS
                            ? 'Memenuhi minimal 28 hari'
                            : `Di bawah minimal 28 hari (kurang ${MIN_CARE_DAYS - dischargeDays} hari)`}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Label status tahapan (hanya untuk klien aktif) */}
                  {!discharged && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-bold ${statusToneClass}`}
                      >
                        {tahapanInfo.statusLabel}
                      </span>
                      {isSuperAdmin && isBelumDitangani && (
                        <span className="inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                          Belum Ditangani
                        </span>
                      )}
                    </div>
                  )}

                  {/* Dua tombol saja: Pengingat & Data Klien */}
                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(cardKey)}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[13px] sm:text-sm font-semibold rounded-xl border transition ${
                        isExpanded
                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                          : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                      }`}
                    >
                      <Bell className="w-4 h-4 shrink-0" />
                      <span>Pengingat</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openDataKlienModal(client)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[13px] sm:text-sm font-semibold text-white bg-[#5E217A] hover:bg-[#491860] border border-[#5E217A] rounded-xl shadow-xs transition"
                    >
                      <span>Data Klien</span>
                    </button>
                  </div>
                </div>

                {/* Panel Pengingat (memanjang di dalam kartu) */}
                {isExpanded && (
                  <div className="border-t border-slate-200 bg-[#F7F9F2]/70 px-4 sm:px-5 py-3.5 space-y-3">
                    {!String(client['NO REKAM MEDIS'] || '').trim() ? (
                      <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                        Lengkapi Nomor RM di menu Data Klien terlebih dahulu agar centang tahapan dapat disimpan.
                      </p>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-600 px-1">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-300 inline-block" />
                            Masih lama
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-amber-500 inline-block" />
                            2–3 hari
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-3.5 h-3.5 rounded-full bg-orange-500 border-2 border-orange-600 inline-block" />
                            0–1 hari
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-3.5 h-3.5 rounded-full bg-rose-500 border-2 border-rose-600 inline-block" />
                            Terlambat
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-emerald-600 text-white inline-flex items-center justify-center">
                              <Check className="w-2 h-2" strokeWidth={3.5} />
                            </span>
                            Tepat waktu
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-rose-700 text-white inline-flex items-center justify-center">
                              <Check className="w-2 h-2" strokeWidth={3.5} />
                            </span>
                            Selesai telat
                          </span>
                        </div>

                        <ul className="divide-y divide-slate-200/80 bg-white rounded-xl border border-slate-200 overflow-hidden">
                          {tahapanInfo.visibleSteps.map((step) => {
                            const isAutoAssist =
                              step.def.key === 'assist' && Boolean(step.actualDateIso);
                            const doneLate = !isAutoAssist && isStepDoneLate(step);
                            const daysDiff = step.daysDiff;
                            const isCukup1x = step.status === 'cukup_1x';
                            const isOverdue =
                              !step.checked &&
                              !isCukup1x &&
                              daysDiff !== null &&
                              daysDiff < 0;
                            const isCritical =
                              !step.checked &&
                              !isCukup1x &&
                              daysDiff !== null &&
                              daysDiff >= 0 &&
                              daysDiff <= 1;
                            const isSoon =
                              !step.checked &&
                              !isCukup1x &&
                              daysDiff !== null &&
                              daysDiff >= 2 &&
                              daysDiff <= 3;

                            const circleClass = step.checked
                              ? doneLate
                                ? 'bg-rose-600 border-rose-700 text-white'
                                : 'bg-emerald-500 border-emerald-600 text-white'
                              : isCukup1x
                                ? 'bg-[#5E217A]/15 border-[#5E217A]/50 text-[#5E217A]'
                                : isOverdue
                                  ? step.def.wajib
                                    ? 'bg-rose-500 border-rose-600'
                                    : 'bg-slate-400 border-slate-500'
                                  : isCritical
                                    ? 'bg-orange-500 border-orange-600'
                                    : isSoon
                                      ? 'bg-amber-400 border-amber-500'
                                      : 'bg-white border-slate-300';

                            const dateColorClass = step.checked
                              ? doneLate
                                ? 'font-bold text-rose-700'
                                : 'font-bold text-emerald-700'
                              : isCukup1x
                                ? 'font-semibold text-[#5E217A]'
                                : isOverdue
                                  ? step.def.wajib
                                    ? 'font-bold text-rose-600'
                                    : 'font-semibold text-slate-500'
                                  : isCritical
                                    ? 'font-bold text-orange-700'
                                    : isSoon
                                      ? 'font-bold text-amber-700'
                                      : 'text-slate-600';

                            const circleTitle = isAutoAssist
                              ? `${step.def.label} — otomatis selesai sama dengan Tgl Kedatangan`
                              : step.checked
                                ? doneLate
                                  ? `${step.def.label} — selesai terlambat (${step.actualDateDisplay || '-'})`
                                  : `${step.def.label} — selesai tepat waktu (${step.actualDateDisplay || '-'})`
                                : isCukup1x
                                  ? `${step.def.label} — cukup 1x`
                                  : isOverdue
                                    ? step.def.wajib
                                      ? `${step.def.label} — terlambat ${Math.abs(daysDiff ?? 0)} hari`
                                      : `${step.def.label} — opsional lewat batas ${Math.abs(daysDiff ?? 0)} hari`
                                    : isCritical
                                      ? daysDiff === 0
                                        ? `${step.def.label} — batas hari ini`
                                        : `${step.def.label} — sisa 1 hari`
                                      : isSoon
                                        ? `${step.def.label} — sisa ${daysDiff} hari`
                                        : `${step.def.label} — belum jatuh tempo`;

                            return (
                              <li
                                key={step.def.key}
                                className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <span
                                    role="img"
                                    aria-label={circleTitle}
                                    title={circleTitle}
                                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 select-none ${circleClass}`}
                                  >
                                    {step.checked || isCukup1x ? (
                                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                                    ) : null}
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                                      {step.def.label}
                                    </p>
                                    {isAutoAssist && (
                                      <p className="text-[11px] font-semibold text-emerald-700">
                                        Otomatis sama dgn Tgl Kedatangan
                                      </p>
                                    )}
                                    {!isAutoAssist && isCukup1x && (
                                      <p className="text-[11px] font-semibold text-[#5E217A]">
                                        Cukup 1x
                                      </p>
                                    )}
                                    {!isAutoAssist && isOverdue && (
                                      <p className={`text-[11px] font-bold ${step.def.wajib ? 'text-rose-600' : 'text-slate-500'}`}>
                                        {step.def.wajib
                                          ? `Terlambat ${Math.abs(daysDiff ?? 0)} hari`
                                          : `Opsional lewat ${Math.abs(daysDiff ?? 0)} hari`}
                                      </p>
                                    )}
                                    {!isAutoAssist && isCritical && (
                                      <p className="text-[11px] font-bold text-orange-700">
                                        {daysDiff === 0
                                          ? 'Batas hari ini'
                                          : 'Sisa 1 hari (mendesak)'}
                                      </p>
                                    )}
                                    {!isAutoAssist && isSoon && (
                                      <p className="text-[11px] font-bold text-amber-700">
                                        Sisa {daysDiff} hari
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="shrink-0 text-right">
                                  <span
                                    className={`text-xs font-mono tabular-nums px-2 py-1 ${dateColorClass}`}
                                  >
                                    {step.checked
                                      ? step.actualDateDisplay || '-'
                                      : step.deadlineDisplay || '-'}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>

                        <p className="text-[11px] font-medium text-slate-500 px-1">
                          Status dan warna lingkaran hanya dapat diubah melalui tombol{' '}
                          <span className="font-bold text-[#5E217A]">Lakukan Tindakan</span>.
                        </p>
                      </>
                    )}

                    {/* Tombol Lakukan Tindakan berada di bawah Tahapan Klien */}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTahapanClient
                          ? onOpenTahapanClient(client)
                          : onSelectClient(client)
                      }
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl shadow-xs transition"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>Lakukan Tindakan</span>
                    </button>

                    {/* Bagian paling bawah Pengingat: Tombol Pulangkan Klien / Batalkan Kepulangan */}
                    {(isSuperAdmin || assignedRole === 'KONSELOR' || assignedRole === 'ASISTEN') &&
                      (!discharged && onRequestDischarge ? (
                        <div className="pt-2 border-t border-slate-200/80">
                          <button
                            type="button"
                            onClick={() => onRequestDischarge(client)}
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition"
                          >
                            <LogOut className="w-4 h-4 shrink-0" />
                            <span>Pulangkan Klien</span>
                          </button>
                        </div>
                      ) : discharged && onUndoDischarge ? (
                        <div className="pt-2 border-t border-slate-200/80">
                          <button
                            type="button"
                            disabled={undoingDischargeKey === cardKey}
                            onClick={async () => {
                              setUndoingDischargeKey(cardKey);
                              try {
                                await onUndoDischarge(client);
                              } finally {
                                setUndoingDischargeKey(null);
                              }
                            }}
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-amber-800 bg-white border-2 border-amber-500 hover:bg-amber-50 rounded-xl transition disabled:opacity-60"
                          >
                            {undoingDischargeKey === cardKey ? (
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            ) : (
                              <RotateCcw className="w-4 h-4 shrink-0" />
                            )}
                            <span>Batalkan Kepulangan</span>
                          </button>
                        </div>
                      ) : null)}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
