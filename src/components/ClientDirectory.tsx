import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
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
  isStepDoneLate,
  MIN_CARE_DAYS,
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
  onSaveTahapanStep,
  onToggleCukup1x,
  onOpenTahapanClient,
  onRequestDischarge,
  onUndoDischarge,
  onManageAssistant,
}) => {
  const [staffScope, setStaffScope] = useState<'MINE' | 'ASISTEN_SAYA' | 'ALL'>('MINE');
  const [statusTab, setStatusTab] = useState<StatusTab>(
    initialCardFilter === 'PULANG_CEPAT' ? 'PULANG' : 'AKTIF'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [savingStepKey, setSavingStepKey] = useState<string | null>(null);
  const [savingCukupKey, setSavingCukupKey] = useState<string | null>(null);
  const [undoingDischargeKey, setUndoingDischargeKey] = useState<string | null>(null);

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

  const isDirectMineClient = useMemo(() => {
    return (client: ClientRecord): boolean => {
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
      const role = getStaffRoleForClient
        ? getStaffRoleForClient(client)
        : effectiveStaff
          ? getStaffAssignmentRoleForClient(client, effectiveStaff)
          : null;
      return role === 'KONSELOR' && hasClientAssignedAssistant(client);
    };
  }, [isKonselorAccount, getStaffRoleForClient, effectiveStaff]);

  const mineClientsCount = useMemo(() => {
    if (isSuperAdmin) return clients.length;
    return clients.filter(isDirectMineClient).length;
  }, [clients, isSuperAdmin, isDirectMineClient]);

  const myAssistantClientsCount = useMemo(() => {
    if (!isKonselorAccount) return 0;
    return clients.filter(isMyAssistantClient).length;
  }, [clients, isKonselorAccount, isMyAssistantClient]);

  const scopedClients = useMemo(() => {
    if (isSuperAdmin || staffScope === 'ALL') return clients;
    if (staffScope === 'ASISTEN_SAYA') {
      return clients.filter(isMyAssistantClient);
    }
    return clients.filter(isDirectMineClient);
  }, [clients, isSuperAdmin, staffScope, isDirectMineClient, isMyAssistantClient]);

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

  const handleStepCircleClick = async (params: {
    client: ClientRecord;
    cardKey: string;
    stepKey: TahapanStepKey;
    currentlyChecked: boolean;
  }) => {
    if (!onSaveTahapanStep) return;
    const lockId = `${params.cardKey}:${params.stepKey}`;
    setSavingStepKey(lockId);
    try {
      await onSaveTahapanStep({
        client: params.client,
        stepKey: params.stepKey,
        date: params.currentlyChecked ? '' : todayIso,
        checked: !params.currentlyChecked,
      });
      if (params.currentlyChecked) {
        setEditingDateKey((prev) => (prev === lockId ? null : prev));
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Gagal memperbarui tahapan.');
    } finally {
      setSavingStepKey(null);
    }
  };

  const handleStepDateChange = async (params: {
    client: ClientRecord;
    cardKey: string;
    stepKey: TahapanStepKey;
    newDate: string;
  }) => {
    if (!onSaveTahapanStep || !params.newDate) return;
    const lockId = `${params.cardKey}:${params.stepKey}`;
    setSavingStepKey(lockId);
    try {
      await onSaveTahapanStep({
        client: params.client,
        stepKey: params.stepKey,
        date: params.newDate,
        checked: true,
      });
      setEditingDateKey(null);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Gagal mengganti tanggal tahapan.');
    } finally {
      setSavingStepKey(null);
    }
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
    <div className="space-y-4">
      {/* Header & tombol Admin */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Klien</h2>
          <p className="text-xs text-slate-500">
            {statusTab === 'AKTIF'
              ? 'Diurutkan dari yang paling mendesak di atas.'
              : 'Daftar klien yang sudah dipulangkan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 justify-end">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={onOpenForm}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Klien</span>
            </button>
          )}
          {isSuperAdmin && onOpenUpload && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Upload Data</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={enrichedClients.length === 0 || isLoading}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-[#F7F9F2] border border-slate-300 rounded-xl transition whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#5E217A]" />
            <span>Export</span>
          </button>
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
                  : 'bg-[#6AAE1F] text-white font-bold shadow-xs'
                : 'text-slate-600 hover:bg-[#F7F9F2] font-semibold'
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
            <span>Semua ({clients.length})</span>
          </button>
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
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, RM, asal, konselor..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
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
            const canCheckSteps = Boolean(
              onSaveTahapanStep &&
                (isSuperAdmin || assignedRole === 'KONSELOR' || assignedRole === 'ASISTEN')
            );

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
                ? 'border-rose-300'
                : !discharged && tahapanInfo.statusTone === 'kuning'
                  ? 'border-amber-300'
                  : 'border-slate-200';

            return (
              <article
                key={cardKey}
                className={`bg-white rounded-2xl border ${borderClass} shadow-xs overflow-hidden flex flex-col justify-between`}
              >
                <div className="p-4 sm:p-5 space-y-3">
                  {/* Baris Nama + No RM + Kemajuan Tahapan */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 leading-snug break-words">
                        {nama}
                      </h3>
                      <p className="text-xs font-mono font-semibold text-[#5E217A] tabular-nums mt-0.5">
                        {rm}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold font-mono tabular-nums text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                      {tahapanInfo.doneCount}/{tahapanInfo.totalCount} selesai
                    </span>
                  </div>

                  {/* Info ringkas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <div>
                      <span className="text-slate-400">Kedatangan:</span>{' '}
                      <strong className="font-mono text-slate-800 tabular-nums">
                        {arrivalDisplay}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Status:</span>{' '}
                      <strong className="text-slate-800">{statusTat}</strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Asal:</span>{' '}
                      <strong className="text-slate-800">{asal}</strong>
                    </div>
                    {assignedRole === 'ASISTEN' && !isSuperAdmin ? (
                      <div className="sm:col-span-2">
                        <span className="text-slate-400">Asisten Konselor:</span>{' '}
                        <strong className="text-[#5E217A]">
                          {asisten || effectiveStaff?.name || '-'}
                        </strong>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="text-slate-400">Konselor:</span>{' '}
                          <strong className="text-slate-800">{konselor}</strong>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 truncate">
                            {asisten ? (
                              <>
                                <span className="text-slate-400">Asisten:</span>{' '}
                                <strong className="text-[#5E217A]">{asisten}</strong>
                              </>
                            ) : (
                              <span className="text-slate-400">Tanpa asisten</span>
                            )}
                          </div>
                          {!discharged &&
                            onManageAssistant &&
                            (isSuperAdmin || assignedRole === 'KONSELOR') && (
                              <button
                                type="button"
                                onClick={() => onManageAssistant(client)}
                                className="shrink-0 text-[11px] font-bold text-[#5E217A] hover:underline"
                              >
                                {asisten ? 'Ganti / Lepas' : 'Pilih Asisten'}
                              </button>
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
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold rounded-xl border transition ${
                        isExpanded
                          ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                          : 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700 shadow-xs'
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
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold text-slate-800 bg-white border border-slate-300 hover:bg-[#F7F9F2] rounded-xl transition"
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
                        <ul className="divide-y divide-slate-200/80 bg-white rounded-xl border border-slate-200 overflow-hidden">
                          {tahapanInfo.visibleSteps.map((step) => {
                            const stepLockId = `${cardKey}:${step.def.key}`;
                            const isSavingThis = savingStepKey === stepLockId;
                            const isAutoAssist =
                              step.def.key === 'assist' && Boolean(step.actualDateIso);
                            const doneLate = !isAutoAssist && isStepDoneLate(step);
                            const isEditingDate = editingDateKey === stepLockId;
                            const daysDiff = step.daysDiff;
                            const showSoonLabel =
                              !step.checked &&
                              step.status !== 'cukup_1x' &&
                              daysDiff !== null &&
                              daysDiff >= 0 &&
                              daysDiff <= 3;
                            const showLateLabel =
                              !step.checked &&
                              step.status !== 'cukup_1x' &&
                              daysDiff !== null &&
                              daysDiff < 0;

                            return (
                              <li
                                key={step.def.key}
                                className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    disabled={!canCheckSteps || isSavingThis || isAutoAssist}
                                    onClick={() => {
                                      if (isAutoAssist) return;
                                      void handleStepCircleClick({
                                        client,
                                        cardKey,
                                        stepKey: step.def.key,
                                        currentlyChecked: step.checked,
                                      });
                                    }}
                                    aria-label={
                                      isAutoAssist
                                        ? `${step.def.label} otomatis tercentang`
                                        : step.checked
                                          ? `Batalkan ${step.def.label}`
                                          : `Tandai selesai ${step.def.label}`
                                    }
                                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition border-2 ${
                                      step.checked
                                        ? doneLate
                                          ? 'bg-rose-500 border-rose-600 text-white'
                                          : 'bg-emerald-500 border-emerald-600 text-white'
                                        : step.status === 'cukup_1x'
                                          ? 'bg-[#5E217A]/15 border-[#5E217A]/50 text-[#5E217A]'
                                          : 'bg-white border-slate-300 hover:border-[#6AAE1F]'
                                    } ${isAutoAssist ? 'cursor-default' : 'disabled:opacity-60 disabled:cursor-not-allowed'}`}
                                  >
                                    {isSavingThis ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : step.checked || step.status === 'cukup_1x' ? (
                                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                                    ) : null}
                                  </button>

                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                                      {step.def.label}
                                    </p>
                                    {isAutoAssist && (
                                      <p className="text-[11px] font-semibold text-emerald-700">
                                        Otomatis sama dgn Tgl Kedatangan
                                      </p>
                                    )}
                                    {!isAutoAssist && step.status === 'cukup_1x' && (
                                      <p className="text-[11px] font-semibold text-[#5E217A]">
                                        Cukup 1x
                                      </p>
                                    )}
                                    {!isAutoAssist && !step.checked && showLateLabel && (
                                      <p className="text-[11px] font-bold text-rose-600">
                                        {step.def.wajib ? 'Terlambat' : 'Opsional lewat batas'}
                                      </p>
                                    )}
                                    {!isAutoAssist && !step.checked && showSoonLabel && (
                                      <p className="text-[11px] font-bold text-amber-700">
                                        {daysDiff === 0
                                          ? 'Batas hari ini'
                                          : `Sisa ${daysDiff} hari`}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="shrink-0 text-right">
                                  {step.checked ? (
                                    !isAutoAssist && isEditingDate && canCheckSteps ? (
                                      <input
                                        type="date"
                                        autoFocus
                                        defaultValue={step.actualDateIso || todayIso}
                                        onBlur={(e) => {
                                          const val = e.target.value;
                                          if (val && val !== step.actualDateIso) {
                                            void handleStepDateChange({
                                              client,
                                              cardKey,
                                              stepKey: step.def.key,
                                              newDate: val,
                                            });
                                          } else {
                                            setEditingDateKey(null);
                                          }
                                        }}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          if (val) {
                                            void handleStepDateChange({
                                              client,
                                              cardKey,
                                              stepKey: step.def.key,
                                              newDate: val,
                                            });
                                          }
                                        }}
                                        className="px-2 py-1 text-xs font-mono border border-[#5E217A] rounded-lg bg-white"
                                      />
                                    ) : isAutoAssist ? (
                                      <span className="text-xs font-mono font-bold tabular-nums px-2 py-1 text-emerald-700">
                                        {step.actualDateDisplay || '-'}
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={!canCheckSteps}
                                        onClick={() => setEditingDateKey(stepLockId)}
                                        title="Tekan untuk mengganti tanggal pelaksanaan"
                                        className={`text-xs font-mono font-bold tabular-nums px-2 py-1 rounded-lg transition ${
                                          doneLate
                                            ? 'text-rose-700 hover:bg-rose-50'
                                            : 'text-emerald-700 hover:bg-emerald-50'
                                        } disabled:cursor-default`}
                                      >
                                        {step.actualDateDisplay || '-'}
                                      </button>
                                    )
                                  ) : (
                                    <span className="text-xs font-mono text-slate-600 tabular-nums px-2 py-1">
                                      {step.deadlineDisplay || '-'}
                                    </span>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>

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
