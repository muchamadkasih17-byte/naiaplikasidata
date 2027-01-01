import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FolderOpen,
  HeartPulse,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { ClientRecord } from '../types/client';
import { TahapanClientRow, TahapanCukup1xDecision } from '../types/tahapan';
import { getClientTahapanSummaryText } from '../utils/tahapan';
import {
  calculateDaysBetween,
  exportClientsToCsv,
  formatCellValue,
  getClient23HariDisplay,
  getClientDisplayName,
  getTanggalKedatanganRaw,
  isClientDischarged,
  isClientPendingStaffCompletion,
  isNewClient,
  toDateInputValue,
} from '../utils/helpers';
import { useOfflineSync } from '../hooks/useOfflineSync';

type CardFilter = 'ALL' | 'AKTIF' | 'PULANG_CEPAT' | 'KLIEN_BARU';
type ClientLifecycleStatus = 'AKTIF' | 'OBSERVASI' | 'PULANG_CEPAT' | 'SUDAH_PULANG';

interface ClientDirectoryProps {
  clients: ClientRecord[];
  isLoading: boolean;
  error: string | null;
  isSuperAdmin: boolean;
  loggedInStaffName?: string;
  initialCardFilter?: CardFilter;
  canEditClient: (client: ClientRecord) => boolean;
  canViewDetailClient?: (client: ClientRecord) => boolean;
  isClientInCardsView?: (client: ClientRecord) => boolean;
  getStaffRoleForClient?: (client: ClientRecord) => 'KONSELOR' | 'ASISTEN' | null;
  onRetry: () => void;
  onSelectClient: (client: ClientRecord) => void;
  onEditClient: (client: ClientRecord) => void;
  onDeleteClient: (client: ClientRecord) => void;
  onBulkDeleteClients: (clients: ClientRecord[]) => void;
  onNotify?: (message: string) => void;
  onOpenForm: () => void;
  onOpenUpload?: () => void;
  tahapanRows?: TahapanClientRow[];
  tahapanDecisions?: Record<string, TahapanCukup1xDecision>;
}

function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getClientStatusInfo(
  client: ClientRecord,
  todayIso: string
): {
  key: ClientLifecycleStatus;
  label: string;
  badgeClass: string;
} {
  const hasPulang =
    Boolean(toDateInputValue(client['TANGGAL KEPULANGAN'])) || isClientDischarged(client);
  const h23 = getClient23HariDisplay(client);
  const isUnder23 = h23.includes('/23');

  if (hasPulang) {
    if (isUnder23) {
      return {
        key: 'PULANG_CEPAT',
        label: 'Pulang Cepat',
        badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
      };
    }
    return {
      key: 'SUDAH_PULANG',
      label: 'Sudah Pulang',
      badgeClass: 'bg-purple-50 text-[#5E217A] border border-purple-200',
    };
  }

  const arrivalIso = toDateInputValue(getTanggalKedatanganRaw(client));
  const daysActive = arrivalIso ? calculateDaysBetween(arrivalIso, todayIso) : null;
  if (
    isClientPendingStaffCompletion(client) ||
    (daysActive !== null && daysActive < 23)
  ) {
    return {
      key: 'OBSERVASI',
      label: 'Dalam Observasi',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }

  return {
    key: 'AKTIF',
    label: 'Aktif',
    badgeClass: 'bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40',
  };
}

export const ClientDirectory: React.FC<ClientDirectoryProps> = ({
  clients,
  isLoading,
  error,
  isSuperAdmin,
  loggedInStaffName,
  initialCardFilter,
  canEditClient,
  canViewDetailClient,
  isClientInCardsView,
  getStaffRoleForClient,
  onRetry,
  onSelectClient,
  onEditClient,
  onDeleteClient,
  onBulkDeleteClients,
  onNotify,
  onOpenForm,
  onOpenUpload,
  tahapanRows = [],
  tahapanDecisions = {},
}) => {
  const [staffScope, setStaffScope] = useState<'MINE' | 'ALL'>('MINE');
  const { getClientStatus } = useOfflineSync(false);
  const [cardFilter, setCardFilter] = useState<CardFilter>(initialCardFilter || 'ALL');
  const [filterNama, setFilterNama] = useState('');
  const [filterRm, setFilterRm] = useState('');
  const [filterKonselor, setFilterKonselor] = useState('');
  const [filterStatus, setFilterStatus] = useState<'' | ClientLifecycleStatus>('');
  const [filterTanggal, setFilterTanggal] = useState('');
  const [selectedSet, setSelectedSet] = useState<Set<ClientRecord>>(() => new Set());

  const todayIso = useMemo(() => getTodayIso(), []);

  useEffect(() => {
    if (initialCardFilter) {
      setCardFilter(initialCardFilter);
    }
  }, [initialCardFilter]);

  const isOwnedByStaff = useMemo(() => {
    return (client: ClientRecord): boolean => {
      if (getStaffRoleForClient) return getStaffRoleForClient(client) !== null;
      if (isClientInCardsView) return isClientInCardsView(client);
      return canEditClient(client);
    };
  }, [getStaffRoleForClient, isClientInCardsView, canEditClient]);

  const mineClientsCount = useMemo(() => {
    if (isSuperAdmin) return clients.length;
    return clients.filter(isOwnedByStaff).length;
  }, [clients, isSuperAdmin, isOwnedByStaff]);

  const scopedClients = useMemo(() => {
    if (isSuperAdmin || staffScope === 'ALL') return clients;
    return clients.filter(isOwnedByStaff);
  }, [clients, isSuperAdmin, staffScope, isOwnedByStaff]);

  useEffect(() => {
    setSelectedSet((prev) => {
      if (prev.size === 0) return prev;
      const clientSet = new Set(clients);
      const next = new Set<ClientRecord>();
      prev.forEach((c) => {
        if (clientSet.has(c) && isSuperAdmin) {
          next.add(c);
        }
      });
      return next.size === prev.size ? prev : next;
    });
  }, [clients, isSuperAdmin]);

  const stats = useMemo(() => {
    let aktif = 0;
    let pulangCepat = 0;
    let klienBaru = 0;

    scopedClients.forEach((c) => {
      const info = getClientStatusInfo(c, todayIso);
      if (info.key === 'AKTIF' || info.key === 'OBSERVASI') aktif++;
      if (info.key === 'PULANG_CEPAT') pulangCepat++;
      if (isNewClient(c, todayIso)) klienBaru++;
    });

    return {
      total: scopedClients.length,
      aktif,
      pulangCepat,
      klienBaru,
    };
  }, [scopedClients, todayIso]);

  const konselorOptions = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      const k = String(c['NAMA KONSELOR'] || '').trim();
      if (k) set.add(k);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [clients]);

  const filteredClients = useMemo(() => {
    const namaQ = filterNama.trim().toLowerCase();
    const rmQ = filterRm.trim().toLowerCase();
    const konselorQ = filterKonselor.trim().toLowerCase();

    return scopedClients.filter((client) => {
      const statusInfo = getClientStatusInfo(client, todayIso);

      if (cardFilter === 'AKTIF' && statusInfo.key !== 'AKTIF' && statusInfo.key !== 'OBSERVASI') {
        return false;
      }
      if (cardFilter === 'PULANG_CEPAT' && statusInfo.key !== 'PULANG_CEPAT') {
        return false;
      }
      if (cardFilter === 'KLIEN_BARU' && !isNewClient(client, todayIso)) {
        return false;
      }

      if (filterStatus && statusInfo.key !== filterStatus) {
        return false;
      }

      if (namaQ) {
        const namaSementara = String(client['NAMA SEMENTARA'] || '').toLowerCase();
        const namaLengkap = String(client['NAMA LENGKAP'] || '').toLowerCase();
        if (!namaSementara.includes(namaQ) && !namaLengkap.includes(namaQ)) {
          return false;
        }
      }

      if (rmQ) {
        const rm = String(client['NO REKAM MEDIS'] || '').toLowerCase();
        if (!rm.includes(rmQ)) return false;
      }

      if (konselorQ) {
        const k = String(client['NAMA KONSELOR'] || '').trim().toLowerCase();
        if (k !== konselorQ) return false;
      }

      if (filterTanggal) {
        const arrivalIso = toDateInputValue(getTanggalKedatanganRaw(client));
        if (arrivalIso !== filterTanggal) return false;
      }

      return true;
    });
  }, [
    scopedClients,
    todayIso,
    cardFilter,
    filterStatus,
    filterNama,
    filterRm,
    filterKonselor,
    filterTanggal,
  ]);

  const mobileCardClients = filteredClients;

  const hasActiveFilter = Boolean(
    cardFilter !== 'ALL' ||
      filterNama ||
      filterRm ||
      filterKonselor ||
      filterStatus ||
      filterTanggal
  );

  const clearFilters = () => {
    setCardFilter('ALL');
    setFilterNama('');
    setFilterRm('');
    setFilterKonselor('');
    setFilterStatus('');
    setFilterTanggal('');
  };

  const selectedClients = useMemo(
    () => clients.filter((c) => selectedSet.has(c)),
    [clients, selectedSet]
  );

  const allFilteredSelected =
    isSuperAdmin &&
    filteredClients.length > 0 &&
    filteredClients.every((c) => selectedSet.has(c));

  const toggleSelectOne = (client: ClientRecord) => {
    if (!isSuperAdmin) return;
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(client)) next.delete(client);
      else next.add(client);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (!isSuperAdmin || filteredClients.length === 0) return;
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredClients.forEach((c) => next.delete(c));
      } else {
        filteredClients.forEach((c) => next.add(c));
      }
      return next;
    });
  };

  const handleExport = () => {
    const target = selectedClients.length > 0 ? selectedClients : filteredClients;
    if (target.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    exportClientsToCsv(target, `rekap-klien-nai-${today}.csv`);
    onNotify?.(`${target.length} data klien berhasil diexport ke Excel (CSV).`);
  };

  return (
    <div className="space-y-5">
      {/* Baris Tombol Atas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Data Klien
          </h2>
          <p className="text-xs text-slate-500">
            {isSuperAdmin
              ? 'Kelola registrasi, pembagian konselor, dan pemantauan status klien.'
              : `Daftar klien untuk akun ${loggedInStaffName || 'Konselor'} (Konselor & Asisten Konselor tetap bisa mengedit).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={onOpenForm}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Tambah Klien</span>
            </button>
          )}

          {isSuperAdmin && onOpenUpload && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Upload Data Dari Luar</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={filteredClients.length === 0 || isLoading}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-[#F7F9F2] border border-slate-300 rounded-xl transition whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#5E217A]" />
            <span>
              Export{selectedClients.length > 0 ? ` (${selectedClients.length})` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Pilihan Tampilan Khusus Staf: Milik Akun Saya vs Keseluruhan + Keterangan Warna Peran */}
      {!isSuperAdmin && (
        <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-[#F7F9F2] p-1 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setStaffScope('MINE')}
              className={`flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm rounded-lg transition tabular-nums ${
                staffScope === 'MINE'
                  ? 'bg-[#6AAE1F] text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 font-semibold'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Milik Akun Saya ({mineClientsCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setStaffScope('ALL')}
              className={`flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm rounded-lg transition tabular-nums ${
                staffScope === 'ALL'
                  ? 'bg-[#5E217A] text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 font-semibold'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Keseluruhan ({clients.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#8CC63F]/15 text-[#3E1252] border border-[#8CC63F]/50">
              <span className="w-2.5 h-2.5 rounded-full bg-[#6AAE1F]" />
              Konselor
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 text-[#5E217A] border border-purple-200">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5E217A]" />
              Asisten Konselor
            </span>
          </div>
        </div>
      )}

      {/* 4 Kartu Statistik Atas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setCardFilter('ALL')}
          className={`text-left p-4 sm:p-5 rounded-2xl transition flex items-center justify-between gap-3 bg-[#6AAE1F] text-white ${
            cardFilter === 'ALL'
              ? 'ring-2 ring-offset-2 ring-[#6AAE1F] shadow-md'
              : 'opacity-95 hover:opacity-100 shadow-xs'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-lime-50">Total Klien</p>
            <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums mt-1">
              {isLoading ? '—' : stats.total}
            </p>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCardFilter('AKTIF')}
          className={`text-left p-4 sm:p-5 rounded-2xl bg-white transition flex items-center justify-between gap-3 ${
            cardFilter === 'AKTIF'
              ? 'border-2 border-[#6AAE1F] ring-2 ring-[#8CC63F]/20 shadow-sm'
              : 'border border-slate-200 hover:border-[#8CC63F] shadow-xs'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-600">Klien Aktif</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-[#6AAE1F] font-mono tabular-nums mt-1">
              {isLoading ? '—' : stats.aktif}
            </p>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#8CC63F]/15 text-[#6AAE1F] flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCardFilter('PULANG_CEPAT')}
          className={`text-left p-4 sm:p-5 rounded-2xl bg-white transition flex items-center justify-between gap-3 ${
            cardFilter === 'PULANG_CEPAT'
              ? 'border-2 border-rose-600 ring-2 ring-rose-500/15 shadow-sm'
              : 'border border-rose-200 hover:border-rose-400 shadow-xs'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-rose-700">Pulang Cepat</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 font-mono tabular-nums mt-1">
              {isLoading ? '—' : stats.pulangCepat}
            </p>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCardFilter('KLIEN_BARU')}
          className={`text-left p-4 sm:p-5 rounded-2xl bg-white transition flex items-center justify-between gap-3 ${
            cardFilter === 'KLIEN_BARU'
              ? 'border-2 border-[#5E217A] ring-2 ring-[#5E217A]/15 shadow-sm'
              : 'border border-[#5E217A]/30 hover:border-[#5E217A] shadow-xs'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#5E217A]">Klien Baru</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-[#5E217A] font-mono tabular-nums mt-1">
              {isLoading ? '—' : stats.klienBaru}
            </p>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-purple-50 text-[#5E217A] flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Filter Bar Rapi */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
          <div>
            <label
              htmlFor="dash-filter-nama"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Nama
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dash-filter-nama"
                type="search"
                value={filterNama}
                onChange={(e) => setFilterNama(e.target.value)}
                placeholder="Nama klien..."
                className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="dash-filter-rm"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              No. RM
            </label>
            <input
              id="dash-filter-rm"
              type="search"
              value={filterRm}
              onChange={(e) => setFilterRm(e.target.value)}
              placeholder="NAI/L/..."
              className="w-full px-3 py-2 text-xs sm:text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
            />
          </div>

          <div>
            <label
              htmlFor="dash-filter-konselor"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Konselor
            </label>
            <select
              id="dash-filter-konselor"
              value={filterKonselor}
              onChange={(e) => setFilterKonselor(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
            >
              <option value="">Semua Konselor</option>
              {konselorOptions.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-filter-status"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Status
            </label>
            <select
              id="dash-filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as '' | ClientLifecycleStatus)}
              className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
            >
              <option value="">Semua Status</option>
              <option value="AKTIF">Aktif</option>
              <option value="OBSERVASI">Dalam Observasi</option>
              <option value="PULANG_CEPAT">Pulang Cepat</option>
              <option value="SUDAH_PULANG">Sudah Pulang</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-filter-tanggal"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Tanggal
            </label>
            <input
              id="dash-filter-tanggal"
              type="date"
              value={filterTanggal}
              onChange={(e) => setFilterTanggal(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm font-mono tabular-nums border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#8CC63F]"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasActiveFilter}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition disabled:opacity-45"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Kontainer Daftar Klien (HP Kartu / Laptop Tabel) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Daftar Klien
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              ({filteredClients.length})
            </span>
          </div>

          {isSuperAdmin && selectedClients.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#5E217A] tabular-nums">
                {selectedClients.length} dipilih
              </span>
              <button
                type="button"
                onClick={() => onBulkDeleteClients(selectedClients)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih</span>
              </button>
            </div>
          )}
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="border border-slate-200 rounded-xl p-4 animate-pulse space-y-2.5"
              >
                <div className="h-4 bg-slate-200 rounded w-2/3" />
                <div className="h-3 bg-slate-100 rounded w-1/2" />
                <div className="h-3 bg-slate-100 rounded w-1/3" />
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {!isLoading && error && (
          <div className="py-12 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">Gagal memuat data klien</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Lagi</span>
            </button>
          </div>
        )}

        {/* Empty */}
        {!isLoading && !error && filteredClients.length === 0 && (
          <div className="py-12 px-4 text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FolderOpen className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {hasActiveFilter ? 'Tidak ada klien yang cocok dengan filter' : 'Belum ada data klien'}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-2 px-4 py-2 text-xs font-semibold text-[#5E217A] bg-purple-50 hover:bg-purple-100 rounded-xl"
              >
                Reset Filter
              </button>
            )}
          </div>
        )}

        {/* HP PORTRAIT: Daftar Kartu (TANPA FOTO) */}
        {!isLoading && !error && filteredClients.length > 0 && (
          <div className="md:hidden p-3.5 space-y-3 bg-[#F7F9F2]/60">
            {mobileCardClients.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-6">
                Belum ada klien yang ditugaskan untuk akun Anda.
              </p>
            ) : (
              mobileCardClients.map((client, idx) => {
                const namaSementara =
                  formatCellValue(client['NAMA SEMENTARA']) ||
                  getClientDisplayName(client) ||
                  'Tanpa Nama';
                const rm = formatCellValue(client['NO REKAM MEDIS']) || 'Belum ada No. RM';
                const konselor = formatCellValue(client['NAMA KONSELOR']) || 'Belum ditentukan';
                const asstKonselor = formatCellValue(client['ASST. KONSELOR']);
                const statusInfo = getClientStatusInfo(client, todayIso);
                const discharged = isClientDischarged(client);
                const staffRole =
                  !isSuperAdmin && getStaffRoleForClient
                    ? getStaffRoleForClient(client)
                    : null;
                const canView =
                  isSuperAdmin ||
                  (canViewDetailClient ? canViewDetailClient(client) : canEditClient(client));
                const canEdit = !discharged && canEditClient(client);

                const cardSurfaceClass =
                  staffRole === 'ASISTEN'
                    ? 'bg-purple-50/80 border-[#5E217A]/35'
                    : staffRole === 'KONSELOR'
                      ? 'bg-[#8CC63F]/10 border-[#6AAE1F]/40'
                      : 'bg-white border-slate-200';

                return (
                  <article
                    key={`${rm}-${namaSementara}-${idx}`}
                    className={`rounded-2xl border p-4 shadow-xs space-y-3 ${cardSurfaceClass}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="text-sm font-bold text-slate-900 truncate">
                            {namaSementara}
                          </h4>
                          {staffRole === 'KONSELOR' && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40">
                              Konselor
                            </span>
                          )}
                          {staffRole === 'ASISTEN' && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-purple-100 text-[#5E217A] border border-purple-200">
                              Asisten Konselor
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono font-semibold text-[#5E217A] tabular-nums mt-0.5">
                          {rm}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`px-2.5 py-0.5 text-[11px] font-bold rounded-lg whitespace-nowrap ${statusInfo.badgeClass}`}
                        >
                          {statusInfo.label}
                        </span>
                        {(() => {
                          const syncStat = getClientStatus(client['NO REKAM MEDIS']);
                          if (syncStat.status === 'pending') {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">
                                <Clock className="w-3 h-3" />
                                Pending ({syncStat.pendingCount})
                              </span>
                            );
                          }
                          if (syncStat.status === 'sent') {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40 whitespace-nowrap">
                                <CheckCircle2 className="w-3 h-3 text-[#6AAE1F]" />
                                Terkirim
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>

                    <div className="flex flex-col gap-0.5 text-xs text-slate-600 pt-2 border-t border-slate-200/70">
                      <span className="truncate">
                        Konselor: <strong className="text-slate-800">{konselor}</strong>
                      </span>
                      {asstKonselor && (
                        <span className="truncate text-[11px] text-[#5E217A] font-medium">
                          Asisten: <strong>{asstKonselor}</strong>
                        </span>
                      )}
                      {(() => {
                        const summary = getClientTahapanSummaryText(
                          client,
                          tahapanRows,
                          tahapanDecisions,
                          todayIso
                        );
                        if (!summary) return null;
                        const toneCls =
                          summary.tone === 'merah'
                            ? 'text-rose-700 bg-rose-50 border-rose-200'
                            : summary.tone === 'kuning'
                              ? 'text-amber-800 bg-amber-50 border-amber-200'
                              : summary.tone === 'hijau'
                                ? 'text-[#3E1252] bg-[#8CC63F]/15 border-[#6AAE1F]/40'
                                : summary.tone === 'abu'
                                  ? 'text-slate-600 bg-slate-100 border-slate-200'
                                  : 'text-slate-700 bg-slate-50 border-slate-200';
                        return (
                          <span
                            className={`mt-1 inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${toneCls}`}
                          >
                            {summary.text}
                          </span>
                        );
                      })()}
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      {canView ? (
                        <button
                          type="button"
                          onClick={() => onSelectClient(client)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#5E217A] bg-white border border-[#5E217A]/30 hover:bg-purple-50 rounded-xl transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 px-2 py-1">Nama saja</span>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onEditClient(client)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => onDeleteClient(client)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* LAPTOP WIDE: Tabel Besar (TANPA FOTO) */}
        {!isLoading && !error && filteredClients.length > 0 && (
          <div className="hidden md:block overflow-x-auto max-h-[65vh] overflow-y-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-[#F7F9F2] border-b border-slate-200 text-xs font-bold text-slate-600 uppercase tracking-wider">
                <tr>
                  {isSuperAdmin && (
                    <th className="py-3.5 px-4 w-10 text-center">
                      <button
                        type="button"
                        onClick={toggleSelectAllFiltered}
                        aria-label="Pilih semua baris"
                        className="inline-flex items-center justify-center text-slate-500 hover:text-[#5E217A]"
                      >
                        {allFilteredSelected ? (
                          <CheckSquare className="w-4 h-4 text-[#6AAE1F]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="py-3.5 px-4">Nama Sementara</th>
                  <th className="py-3.5 px-4">No. RM</th>
                  <th className="py-3.5 px-4">Konselor &amp; Asisten</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Tanggal Kedatangan</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.map((client, idx) => {
                  const namaSementara =
                    formatCellValue(client['NAMA SEMENTARA']) ||
                    getClientDisplayName(client) ||
                    'Tanpa Nama';
                  const rm = formatCellValue(client['NO REKAM MEDIS']) || '-';
                  const konselor = formatCellValue(client['NAMA KONSELOR']) || '-';
                  const asstKonselor = formatCellValue(client['ASST. KONSELOR']);
                  const tglDatang = formatCellValue(getTanggalKedatanganRaw(client), true) || '-';
                  const statusInfo = getClientStatusInfo(client, todayIso);
                  const discharged = isClientDischarged(client);
                  const staffRole =
                    !isSuperAdmin && getStaffRoleForClient
                      ? getStaffRoleForClient(client)
                      : null;
                  const canView =
                    isSuperAdmin ||
                    (canViewDetailClient ? canViewDetailClient(client) : canEditClient(client));
                  const canEdit = !discharged && canEditClient(client);
                  const isSelected = selectedSet.has(client);

                  const rowClass = isSelected
                    ? 'bg-[#8CC63F]/15 hover:bg-[#8CC63F]/20'
                    : staffRole === 'ASISTEN'
                      ? 'bg-purple-50/75 hover:bg-purple-100/60 transition-colors'
                      : staffRole === 'KONSELOR'
                        ? 'bg-[#8CC63F]/10 hover:bg-[#8CC63F]/15 transition-colors'
                        : 'hover:bg-[#F7F9F2]/80 transition-colors';

                  return (
                    <tr key={`${rm}-${namaSementara}-${idx}`} className={rowClass}>
                      {isSuperAdmin && (
                        <td className="py-3 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(client)}
                            aria-label={`Pilih ${namaSementara}`}
                            className="w-4 h-4 rounded border-slate-300 text-[#6AAE1F] focus:ring-[#8CC63F] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {canView ? (
                          <button
                            type="button"
                            onClick={() => onSelectClient(client)}
                            className="hover:text-[#5E217A] text-left"
                          >
                            {namaSementara}
                          </button>
                        ) : (
                          <span>{namaSementara}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#5E217A] tabular-nums">
                        {rm}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-800">{konselor}</span>
                          {staffRole === 'KONSELOR' && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40">
                              Konselor
                            </span>
                          )}
                          {staffRole === 'ASISTEN' && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-purple-100 text-[#5E217A] border border-purple-200">
                              Asisten Konselor
                            </span>
                          )}
                        </div>
                        {asstKonselor && (
                          <span className="block text-[11px] text-[#5E217A] font-medium mt-0.5">
                            Asst: {asstKonselor}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex px-2.5 py-0.5 text-xs font-bold rounded-lg whitespace-nowrap ${statusInfo.badgeClass}`}
                            >
                              {statusInfo.label}
                            </span>
                            {(() => {
                              const syncStat = getClientStatus(client['NO REKAM MEDIS']);
                              if (syncStat.status === 'pending') {
                                return (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">
                                    <Clock className="w-3 h-3" />
                                    Pending ({syncStat.pendingCount})
                                  </span>
                                );
                              }
                              if (syncStat.status === 'sent') {
                                return (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40 whitespace-nowrap">
                                    <CheckCircle2 className="w-3 h-3 text-[#6AAE1F]" />
                                    Terkirim
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                          {(() => {
                            const summary = getClientTahapanSummaryText(
                              client,
                              tahapanRows,
                              tahapanDecisions,
                              todayIso
                            );
                            if (!summary) return null;
                            const toneCls =
                              summary.tone === 'merah'
                                ? 'text-rose-700 bg-rose-50 border-rose-200'
                                : summary.tone === 'kuning'
                                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                                  : summary.tone === 'hijau'
                                    ? 'text-[#3E1252] bg-[#8CC63F]/15 border-[#6AAE1F]/40'
                                    : summary.tone === 'abu'
                                      ? 'text-slate-600 bg-slate-100 border-slate-200'
                                      : 'text-slate-700 bg-slate-50 border-slate-200';
                            return (
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${toneCls}`}
                              >
                                {summary.text}
                              </span>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                        {tglDatang}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canView ? (
                            <button
                              type="button"
                              onClick={() => onSelectClient(client)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#5E217A] bg-white border border-[#5E217A]/30 hover:bg-[#5E217A] hover:text-white rounded-lg transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 px-1.5">Nama saja</span>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onEditClient(client)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-600 hover:text-white rounded-lg transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => onDeleteClient(client)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white rounded-lg transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
