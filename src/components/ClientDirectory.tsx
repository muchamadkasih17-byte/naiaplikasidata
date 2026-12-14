import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckSquare,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  Home,
  LayoutGrid,
  List,
  Pencil,
  RefreshCw,
  Search,
  Square,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BULAN_OPTIONS,
  ClientRecord,
  JENIS_PERAWATAN_OPTIONS,
  SUMBER_PASIEN_OPTIONS,
} from '../types/client';
import {
  exportClientsToCsv,
  formatCellValue,
  getClient23HariDisplay,
  getClientNoRaw,
  getClientPhotoByCategory,
  getClientPhotoRaw,
  getTanggalKedatanganRaw,
} from '../utils/helpers';
import { ClientAvatar } from './ClientAvatar';

type StatusFilter = 'ALL' | 'DIRAWAT' | 'PULANG';

interface ClientDirectoryProps {
  clients: ClientRecord[];
  isLoading: boolean;
  error: string | null;
  isSuperAdmin: boolean;
  loggedInStaffName?: string;
  canEditClient: (client: ClientRecord) => boolean;
  isClientInCardsView?: (client: ClientRecord) => boolean;
  onRetry: () => void;
  onSelectClient: (client: ClientRecord) => void;
  onEditClient: (client: ClientRecord) => void;
  onDeleteClient: (client: ClientRecord) => void;
  onBulkDeleteClients: (clients: ClientRecord[]) => void;
  onNotify?: (message: string) => void;
  onOpenForm: () => void;
}

export const ClientDirectory: React.FC<ClientDirectoryProps> = ({
  clients,
  isLoading,
  error,
  isSuperAdmin,
  loggedInStaffName,
  canEditClient,
  isClientInCardsView,
  onRetry,
  onSelectClient,
  onEditClient,
  onDeleteClient,
  onBulkDeleteClients,
  onNotify,
  onOpenForm,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBulan, setSelectedBulan] = useState('');
  const [selectedSumber, setSelectedSumber] = useState('');
  const [selectedPerawatan, setSelectedPerawatan] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [selectedSet, setSelectedSet] = useState<Set<ClientRecord>>(() => new Set());


  // Bersihkan pilihan yang sudah tidak ada atau tidak dapat dikelola saat data/peran berubah
  useEffect(() => {
    setSelectedSet((prev) => {
      if (prev.size === 0) return prev;
      const clientSet = new Set(clients);
      const next = new Set<ClientRecord>();
      prev.forEach((c) => {
        if (clientSet.has(c) && (isSuperAdmin || canEditClient(c))) {
          next.add(c);
        }
      });
      return next.size === prev.size ? prev : next;
    });
  }, [clients, isSuperAdmin, canEditClient]);

  // Hitung statistik keseluruhan dari data aktual API
  const overallStats = useMemo(() => {
    const total = clients.length;
    const pulang = clients.filter((c) => Boolean(formatCellValue(c['TANGGAL KEPULANGAN']))).length;
    const dirawat = total - pulang;
    return { total, dirawat, pulang };
  }, [clients]);

  const sumberOptions = useMemo(() => {
    const set = new Set<string>(SUMBER_PASIEN_OPTIONS);
    clients.forEach((c) => {
      const val = String(c['SUMBER PASIEN'] || '').trim();
      if (val) set.add(val);
    });
    return Array.from(set);
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((client) => {
      const hasPulang = Boolean(formatCellValue(client['TANGGAL KEPULANGAN']));
      if (statusFilter === 'DIRAWAT' && hasPulang) return false;
      if (statusFilter === 'PULANG' && !hasPulang) return false;

      if (selectedBulan) {
        const clientBulan = String(client['BULAN'] || '').trim().toLowerCase();
        if (clientBulan !== selectedBulan.toLowerCase()) return false;
      }

      if (selectedSumber) {
        const clientSumber = String(client['SUMBER PASIEN'] || '').trim().toLowerCase();
        if (clientSumber !== selectedSumber.toLowerCase()) return false;
      }

      if (selectedPerawatan) {
        const clientPerawatan = String(client['JENIS PERAWATAN'] || '').trim().toLowerCase();
        if (clientPerawatan !== selectedPerawatan.toLowerCase()) return false;
      }

      if (q) {
        const rm = String(client['NO REKAM MEDIS'] || '').toLowerCase();
        const tat = String(client['TAT / TAT MEDIS'] || '').toLowerCase();
        const perawatan = String(client['JENIS PERAWATAN'] || '').toLowerCase();
        const nama = String(client['NAMA LENGKAP'] || '').toLowerCase();
        const sumber = String(client['SUMBER PASIEN'] || '').toLowerCase();
        const pj = String(client['PJ PENJEMPUTAN'] || '').toLowerCase();
        const konselor = String(client['NAMA KONSELOR'] || '').toLowerCase();
        const asst = String(client['ASST. KONSELOR'] || '').toLowerCase();
        const nik = String(client['NIK'] || '').toLowerCase();
        if (
          !rm.includes(q) &&
          !tat.includes(q) &&
          !perawatan.includes(q) &&
          !nama.includes(q) &&
          !sumber.includes(q) &&
          !pj.includes(q) &&
          !konselor.includes(q) &&
          !asst.includes(q) &&
          !nik.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [clients, statusFilter, searchQuery, selectedBulan, selectedSumber, selectedPerawatan]);

  const displayedClients = useMemo(
    () =>
      viewMode === 'cards' && isClientInCardsView
        ? filteredClients.filter(isClientInCardsView)
        : filteredClients,
    [viewMode, filteredClients, isClientInCardsView]
  );

  const selectableFilteredClients = useMemo(
    () => (isSuperAdmin ? displayedClients : displayedClients.filter((c) => canEditClient(c))),
    [displayedClients, isSuperAdmin, canEditClient]
  );

  const hasActiveFilter = Boolean(
    statusFilter !== 'ALL' || searchQuery || selectedBulan || selectedSumber || selectedPerawatan
  );

  const clearFilters = () => {
    setStatusFilter('ALL');
    setSearchQuery('');
    setSelectedBulan('');
    setSelectedSumber('');
    setSelectedPerawatan('');
  };

  const statusLabelMap: Record<StatusFilter, string> = {
    ALL: 'Semua Klien',
    DIRAWAT: 'Sedang Dirawat',
    PULANG: 'Klien Pulang',
  };

  const selectedClients = useMemo(
    () => clients.filter((c) => selectedSet.has(c)),
    [clients, selectedSet]
  );

  const allFilteredSelected =
    selectableFilteredClients.length > 0 &&
    selectableFilteredClients.every((c) => selectedSet.has(c));

  const toggleSelectOne = (client: ClientRecord) => {
    if (!isSuperAdmin && !canEditClient(client)) return;
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(client)) {
        next.delete(client);
      } else {
        next.add(client);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (selectableFilteredClients.length === 0) return;
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        selectableFilteredClients.forEach((c) => next.delete(c));
      } else {
        selectableFilteredClients.forEach((c) => next.add(c));
      }
      return next;
    });
  };

  const handleExportSelectedCsv = () => {
    if (selectedClients.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    exportClientsToCsv(selectedClients, `rekap-klien-terpilih-${today}.csv`);
    onNotify?.(`${selectedClients.length} data klien terpilih berhasil diunduh ke Excel (CSV).`);
  };

  return (
    <div className="space-y-6">
      {/* Dashboard Stat Cards (Clickable Filters) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Keseluruhan */}
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left bg-white p-5 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-between group ${
            statusFilter === 'ALL'
              ? 'border-2 border-nawasena-600'
              : 'border border-slate-200'
          }`}
        >
          <div>
            <p className="text-sm font-medium text-slate-500">Jumlah Klien Keseluruhan</p>
            <p className="text-3xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
              {isLoading ? '—' : overallStats.total}
            </p>
            <p className="mt-2 text-xs font-medium text-nawasena-700">
              Klik untuk semua data
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-nawasena-50 text-nawasena-600 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Users className="w-6 h-6" />
          </div>
        </button>

        {/* Card 2: Sedang Dirawat */}
        <button
          type="button"
          onClick={() => setStatusFilter('DIRAWAT')}
          className={`text-left bg-white p-5 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-between group ${
            statusFilter === 'DIRAWAT'
              ? 'border-2 border-nawasena-600'
              : 'border border-slate-200'
          }`}
        >
          <div>
            <p className="text-sm font-medium text-slate-500">Jumlah Klien Dirawat</p>
            <p className="text-3xl font-bold text-amber-600 mt-1 font-mono tabular-nums">
              {isLoading ? '—' : overallStats.dirawat}
            </p>
            <p className="mt-2 text-xs font-medium text-amber-700">
              Aktif dalam rehabilitasi
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Activity className="w-6 h-6" />
          </div>
        </button>

        {/* Card 3: Klien Pulang */}
        <button
          type="button"
          onClick={() => setStatusFilter('PULANG')}
          className={`text-left bg-white p-5 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-between group ${
            statusFilter === 'PULANG'
              ? 'border-2 border-nawasena-600'
              : 'border border-slate-200'
          }`}
        >
          <div>
            <p className="text-sm font-medium text-slate-500">Jumlah Klien Pulang</p>
            <p className="text-3xl font-bold text-emerald-600 mt-1 font-mono tabular-nums">
              {isLoading ? '—' : overallStats.pulang}
            </p>
            <p className="mt-2 text-xs font-medium text-emerald-700">
              Selesai / telah pulang
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Home className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row gap-3 justify-between items-stretch lg:items-center">
        <div className="relative w-full lg:w-[26rem]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari No. RM, TAT, Perawatan, Nama Klien, Sumber Klien, PJ, Konselor, Asst..."
            aria-label="Cari berdasarkan No. Rekam Medis, TAT / TAT Medis, Jenis Perawatan, Nama Lengkap Klien, Sumber Klien, PJ Penjemputan, Konselor, atau Asisten Konselor"
            className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <select
            value={selectedBulan}
            onChange={(e) => setSelectedBulan(e.target.value)}
            aria-label="Filter Bulan"
            className="text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500 flex-1 sm:flex-initial"
          >
            <option value="">Semua Bulan</option>
            {BULAN_OPTIONS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={selectedSumber}
            onChange={(e) => setSelectedSumber(e.target.value)}
            aria-label="Filter Sumber Klien"
            className="text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500 flex-1 sm:flex-initial"
          >
            <option value="">Semua Sumber Klien</option>
            {sumberOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={selectedPerawatan}
            onChange={(e) => setSelectedPerawatan(e.target.value)}
            aria-label="Filter Jenis Perawatan"
            className="text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500 flex-1 sm:flex-initial"
          >
            <option value="">Semua Jenis Perawatan</option>
            {JENIS_PERAWATAN_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Directory Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <h2 className="font-semibold text-slate-800 text-base">
              Daftar Catatan Kedatangan Klien
            </h2>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-medium text-slate-600">
              {statusLabelMap[statusFilter]}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {displayedClients.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                disabled={selectableFilteredClients.length === 0}
                title={
                  selectableFilteredClients.length === 0
                    ? 'Belum ada data klien milik Anda pada tampilan ini'
                    : isSuperAdmin
                      ? 'Pilih semua data yang ditampilkan'
                      : 'Pilih beberapa / semua data klien yang Anda isi atau tangani'
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {allFilteredSelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-nawasena-600" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>
                  {allFilteredSelected
                    ? 'Batal Pilih'
                    : isSuperAdmin
                      ? 'Pilih Beberapa / Semua'
                      : 'Pilih Beberapa (Data Saya)'}
                </span>
              </button>
            )}

            <span className="text-xs text-slate-500 font-medium tabular-nums">
              Menampilkan {displayedClients.length} dari {clients.length} data
            </span>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition whitespace-nowrap shrink-0 ${
                  viewMode === 'cards'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Kartu</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition whitespace-nowrap shrink-0 ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Tabel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Selection Action Bar */}
        {selectedClients.length > 0 && (
          <div className="px-5 py-3 bg-nawasena-50/90 border-b border-nawasena-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <CheckSquare className="w-4 h-4 text-nawasena-700 shrink-0" />
              <span className="font-bold text-nawasena-900 tabular-nums">
                {selectedClients.length} data klien dipilih
              </span>
              <button
                type="button"
                onClick={() => setSelectedSet(new Set())}
                className="text-slate-600 hover:text-slate-900 underline ml-1"
              >
                Batal pilih
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleExportSelectedCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-xl shadow-xs transition whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Unduh Excel (CSV) Terpilih</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onBulkDeleteClients(selectedClients)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedClients.length})</span>
              </button>
            </div>
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="border border-slate-200 rounded-2xl p-4 animate-pulse space-y-3"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-16 h-16 rounded-xl bg-slate-200 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-slate-200 rounded w-1/3" />
                    <div className="h-4 bg-slate-200 rounded w-3/4" />
                    <div className="h-3 bg-slate-100 rounded w-1/2" />
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100 flex justify-between">
                  <div className="h-3 bg-slate-100 rounded w-1/3" />
                  <div className="h-3 bg-slate-100 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!isLoading && error && (
          <div className="py-12 px-4 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h3 className="text-base font-semibold text-slate-800">
              Gagal Memuat Data dari Server
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Muat Ulang Data</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && displayedClients.length === 0 && (
          <div className="py-12 px-4 text-center">
            <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <FolderOpen className="w-8 h-8" />
            </div>
            <h3 className="text-base font-semibold text-slate-800">
              {viewMode === 'cards' && filteredClients.length > 0
                ? 'Belum ada klien yang diisi oleh akun Anda di tampilan Kartu'
                : hasActiveFilter
                  ? 'Tidak ada data yang cocok'
                  : 'Belum ada data klien'}
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              {viewMode === 'cards' && filteredClients.length > 0
                ? `Tampilan Kartu hanya menampilkan klien yang diisi atau ditangani oleh ${loggedInStaffName || 'akun Anda'}. Terdapat ${filteredClients.length} data masuk yang dapat dilihat di mode Tabel.`
                : hasActiveFilter
                  ? 'Ubah kata kunci pencarian atau reset filter untuk menampilkan seluruh klien.'
                  : 'Silakan tambahkan catatan kedatangan klien baru melalui tombol di pojok kanan atas.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {viewMode === 'cards' && filteredClients.length > 0 && (
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition"
                >
                  <List className="w-4 h-4" />
                  <span>Lihat Semua di Mode Tabel ({filteredClients.length})</span>
                </button>
              )}
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                >
                  Reset Filter
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenForm}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Catatan Kedatangan Baru</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Info strip for Kartu view */}
        {!isLoading && !error && displayedClients.length > 0 && viewMode === 'cards' && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Tampilan Kartu menampilkan klien yang Anda isi atau tangani
              {loggedInStaffName ? ` (${loggedInStaffName})` : ''}.
            </span>
            {filteredClients.length > displayedClients.length && (
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className="font-semibold text-nawasena-700 hover:underline"
              >
                Lihat seluruh data masuk ({filteredClients.length}) di mode Tabel
              </button>
            )}
          </div>
        )}

        {/* Kartu Klien View */}
        {!isLoading && !error && displayedClients.length > 0 && viewMode === 'cards' && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-slate-50/40">
            {displayedClients.map((client, idx) => {
              const no = formatCellValue(getClientNoRaw(client)) || '-';
              const no2 = formatCellValue(client['NO. 2']) || '-';
              const rm = formatCellValue(client['NO REKAM MEDIS']) || 'Belum ada No. RM';
              const nama = formatCellValue(client['NAMA LENGKAP']) || 'Tanpa Nama';
              const jenis = formatCellValue(client['JENIS PERAWATAN']) || 'Belum ditentukan';
              const sumber = formatCellValue(client['SUMBER PASIEN']) || 'Belum diisi';
              const bulan = formatCellValue(client['BULAN']);
              const tglPulang = formatCellValue(client['TANGGAL KEPULANGAN'], true);
              const photoRaw = getClientPhotoRaw(client);
              const isSelected = selectedSet.has(client);
              const canManage = isSuperAdmin || canEditClient(client);

              return (
                <article
                  key={`${rm}-${nama}-${idx}`}
                  className={`rounded-2xl p-4 transition-all flex flex-col justify-between gap-4 border ${
                    isSelected
                      ? 'bg-nawasena-50/35 border-nawasena-600 ring-1 ring-nawasena-600/20 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-nawasena-600/50 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <ClientAvatar foto={photoRaw} name={nama} size="lg" />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500 tabular-nums truncate">
                          <span>No. {no}</span>
                          <span aria-hidden="true">·</span>
                          <span>No.2 {no2}</span>
                          {bulan && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">{bulan}</span>
                            </>
                          )}
                        </div>
                        {canManage && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(client)}
                            aria-label={`Pilih klien ${nama}`}
                            className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer shrink-0"
                          />
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-900 truncate mt-1">
                        {nama}
                      </h3>

                      <p className="text-xs font-mono font-semibold text-nawasena-700 tabular-nums truncate mt-0.5">
                        {rm}
                      </p>

                      <div className="mt-1.5 text-xs text-slate-600 truncate">
                        <span
                          className={`font-semibold ${
                            jenis.toLowerCase().includes('inap')
                              ? 'text-nawasena-700'
                              : 'text-sky-700'
                          }`}
                        >
                          {jenis}
                        </span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>{sumber}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 truncate">
                      {tglPulang ? `Pulang: ${tglPulang}` : 'Aktif dalam perawatan'}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onEditClient(client)}
                          title="Edit Data Klien"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-600 hover:text-white rounded-xl transition whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectClient(client)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-600 hover:text-white rounded-xl transition whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Detail</span>
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onDeleteClient(client)}
                          title="Hapus Data Klien"
                          aria-label={`Hapus ${nama}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white rounded-xl transition whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Tabel View (Sesuai Referensi) */}
        {!isLoading && !error && filteredClients.length > 0 && viewMode === 'table' && (
          <div className="overflow-x-auto max-h-[68vh] overflow-y-auto">
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead className="sticky top-0 z-20 bg-slate-50 shadow-sm">
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-tight">
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70 text-center w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      disabled={selectableFilteredClients.length === 0}
                      onChange={toggleSelectAllFiltered}
                      aria-label="Pilih semua klien yang dapat dikelola"
                      className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    />
                  </th>
                  <th className="py-2.5 px-2.5 bg-slate-50 border-r border-slate-200/70 text-center">
                    No.
                  </th>
                  <th className="py-2.5 px-2.5 bg-slate-50 border-r border-slate-200/70 text-center">
                    No. 2
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    No. Rekam Medis
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    TAT / TAT Medis
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Jenis Perawatan
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Tanggal Kedatangan
                  </th>
                  <th className="py-2.5 px-2.5 bg-slate-50 border-r border-slate-200/70">
                    Bulan
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Sumber Klien
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Nama Lengkap
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    PJ Penjemputan
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Nama Konselor
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Koneksi dengan PJ
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Tgl Kepulangan
                  </th>
                  <th className="py-2.5 px-2.5 text-center bg-slate-50 border-r border-slate-200/70">
                    23 Hari
                  </th>
                  <th className="py-2.5 px-3 text-center bg-slate-50 border-r border-slate-200/70">
                    Lama Perawatan
                  </th>
                  <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70">
                    Link Foto Drive
                  </th>
                  <th className="py-2.5 px-3 text-right sticky right-0 z-30 bg-slate-50 shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.03)]">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredClients.map((client, idx) => {
                  const no = formatCellValue(getClientNoRaw(client)) || String(idx + 1);
                  const no2 = formatCellValue(client['NO. 2']) || '-';
                  const rm = formatCellValue(client['NO REKAM MEDIS']) || '-';
                  const tat = formatCellValue(client['TAT / TAT MEDIS']) || '-';
                  const jenis = formatCellValue(client['JENIS PERAWATAN']) || '-';
                  const tgl = formatCellValue(getTanggalKedatanganRaw(client), true) || '-';
                  const bulan = formatCellValue(client['BULAN']) || '-';
                  const sumber = formatCellValue(client['SUMBER PASIEN']) || '-';
                  const nama = formatCellValue(client['NAMA LENGKAP']) || '-';
                  const pj = formatCellValue(client['PJ PENJEMPUTAN']) || '-';
                  const konselor = formatCellValue(client['NAMA KONSELOR']) || '-';
                  const koneksi = formatCellValue(client['KONEKSI DENGAN PJ']) || '-';
                  const tglPulang = formatCellValue(client['TANGGAL KEPULANGAN'], true);
                  const h23 = formatCellValue(getClient23HariDisplay(client)) || '-';
                  const lama = formatCellValue(client['LAMA PERAWATAN']) || '-';
                  const photoRaw = getClientPhotoRaw(client);
                  const isSelected = selectedSet.has(client);
                  const canManage = isSuperAdmin || canEditClient(client);

                  return (
                    <tr
                      key={`${rm}-${nama}-${idx}`}
                      className={`transition ${
                        isSelected ? 'bg-nawasena-50/50 hover:bg-nawasena-50/80' : 'hover:bg-slate-50/90'
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center border-r border-slate-100">
                        {canManage ? (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(client)}
                            aria-label={`Pilih klien ${nama}`}
                            className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer"
                          />
                        ) : (
                          <span
                            className="text-slate-300 select-none"
                            title="Hanya dapat dipilih/dihapus oleh staf pembuat atau Super Admin"
                          >
                            —
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono text-slate-600 tabular-nums border-r border-slate-100">
                        {no}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono text-slate-600 tabular-nums border-r border-slate-100">
                        {no2}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-nawasena-700 tabular-nums border-r border-slate-100">
                        {rm}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 border-r border-slate-100">
                        {tat}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 border-r border-slate-100">
                        {jenis}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 tabular-nums border-r border-slate-100">
                        {tgl}
                      </td>
                      <td className="py-2.5 px-2.5 text-slate-600 border-r border-slate-100">
                        {bulan}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 border-r border-slate-100">
                        {sumber}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-100">
                        <div className="flex items-center gap-2">
                          <ClientAvatar foto={photoRaw} name={nama} size="sm" />
                          <button
                            type="button"
                            onClick={() => onSelectClient(client)}
                            className="font-semibold text-slate-900 hover:text-nawasena-700 text-left"
                          >
                            {nama}
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 border-r border-slate-100">
                        {pj}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 border-r border-slate-100">
                        {konselor}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 border-r border-slate-100">
                        {koneksi}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-100">
                        {tglPulang ? (
                          <span className="text-emerald-700 font-medium font-mono tabular-nums">
                            {tglPulang}
                          </span>
                        ) : (
                          <span className="text-amber-700 font-medium">Masih Dirawat</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-center text-slate-700 border-r border-slate-100">
                        {h23}
                      </td>
                      <td className="py-2.5 px-3 text-center font-medium text-slate-700 border-r border-slate-100">
                        {lama}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-100">
                        {(() => {
                          const links = [
                            { label: 'Datang', url: getClientPhotoByCategory(client, 'datang') },
                            { label: 'Konseling', url: getClientPhotoByCategory(client, 'konseling') },
                            { label: 'Pulang', url: getClientPhotoByCategory(client, 'pulang') },
                          ].filter((l) => l.url.startsWith('http'));
                          if (links.length === 0) {
                            return <span className="text-slate-400">-</span>;
                          }
                          return (
                            <div className="inline-flex items-center gap-2">
                              {links.map((item) => (
                                <a
                                  key={item.label}
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={item.url}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline"
                                >
                                  <span>{item.label}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ))}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-3 text-right sticky right-0 bg-white shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.03)]">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => onEditClient(client)}
                              title="Edit Data Klien"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-600 hover:text-white rounded-lg transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectClient(client)}
                            title="Lihat Detail Lengkap Klien"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-600 hover:text-white rounded-lg transition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail</span>
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => onDeleteClient(client)}
                              title="Hapus Data Klien"
                              aria-label={`Hapus ${nama}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white rounded-lg transition"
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
