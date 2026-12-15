import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CheckSquare,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  HeartPulse,
  LayoutGrid,
  List,
  Pencil,
  RefreshCw,
  Search,
  Square,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BULAN_OPTIONS,
  ClientRecord,
  SUMBER_PASIEN_OPTIONS,
  TAT_OPTIONS,
} from '../types/client';
import {
  composeAlamatRumah,
  exportClientsToCsv,
  formatCellValue,
  getClient23HariDisplay,
  getClientDisplayName,
  getClientNoRaw,
  getClientPhotoByCategory,
  getClientPhotoRaw,
  getTanggalKedatanganRaw,
  isClientDischarged,
  toDateInputValue,
} from '../utils/helpers';
import { ClientAvatar } from './ClientAvatar';

type StatusFilter = 'ALL' | 'DIRAWAT' | 'PULANG' | 'UNDER23';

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
  onOpenCharts?: () => void;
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
  onOpenCharts,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBulan, setSelectedBulan] = useState('');
  const [selectedSumber, setSelectedSumber] = useState('');
  const [selectedTat, setSelectedTat] = useState('');
  const [selectedTglKedatangan, setSelectedTglKedatangan] = useState('');
  const [selectedTglKepulangan, setSelectedTglKepulangan] = useState('');
  const [searchAlamat, setSearchAlamat] = useState('');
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

  // Hitung statistik keseluruhan & ringkasan diagram bulanan dari data aktual
  const overallStats = useMemo(() => {
    const total = clients.length;
    let pulang = 0;
    let under23 = 0;
    clients.forEach((c) => {
      const hasPulang =
        Boolean(formatCellValue(c['TANGGAL KEPULANGAN'])) || isClientDischarged(c);
      if (hasPulang) pulang++;
      if (getClient23HariDisplay(c).includes('/23')) under23++;
    });
    const dirawat = Math.max(0, total - pulang);
    const pulangNormal = Math.max(0, pulang - under23);
    return { total, dirawat, pulang, under23, pulangNormal };
  }, [clients]);

  const monthlyFlowSeries = useMemo(() => {
    const monthNamesShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const map = new Map<string, { key: string; label: string; datang: number; pulang: number }>();

    clients.forEach((c) => {
      const dIn = toDateInputValue(getTanggalKedatanganRaw(c));
      if (dIn && /^\d{4}-\d{2}/.test(dIn)) {
        const ym = dIn.slice(0, 7);
        const [y, m] = ym.split('-');
        const label = `${monthNamesShort[Math.max(0, Number(m) - 1)] || m} '${y.slice(-2)}`;
        const cur = map.get(ym) || { key: ym, label, datang: 0, pulang: 0 };
        cur.datang++;
        map.set(ym, cur);
      }
      const dOut = toDateInputValue(c['TANGGAL KEPULANGAN']);
      if (dOut && /^\d{4}-\d{2}/.test(dOut)) {
        const ymOut = dOut.slice(0, 7);
        const [y, m] = ymOut.split('-');
        const label = `${monthNamesShort[Math.max(0, Number(m) - 1)] || m} '${y.slice(-2)}`;
        const cur = map.get(ymOut) || { key: ymOut, label, datang: 0, pulang: 0 };
        cur.pulang++;
        map.set(ymOut, cur);
      }
    });

    const sorted = Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    return sorted.slice(-6);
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
    const alamatQ = searchAlamat.trim().toLowerCase();
    return clients.filter((client) => {
      const hasPulang =
        Boolean(formatCellValue(client['TANGGAL KEPULANGAN'])) || isClientDischarged(client);
      const isUnder23 = getClient23HariDisplay(client).includes('/23');
      if (statusFilter === 'DIRAWAT' && hasPulang) return false;
      if (statusFilter === 'PULANG' && !hasPulang) return false;
      if (statusFilter === 'UNDER23' && !isUnder23) return false;

      if (selectedBulan) {
        const clientBulan = String(client['BULAN'] || '').trim().toLowerCase();
        if (clientBulan !== selectedBulan.toLowerCase()) return false;
      }

      if (selectedSumber) {
        const clientSumber = String(client['SUMBER PASIEN'] || '').trim().toLowerCase();
        if (clientSumber !== selectedSumber.toLowerCase()) return false;
      }

      if (selectedTat) {
        const clientTat = String(client['TAT / TAT MEDIS'] || '').trim().toUpperCase();
        if (clientTat !== selectedTat.toUpperCase()) return false;
      }

      const tglDatangIso = toDateInputValue(getTanggalKedatanganRaw(client));
      const tglPulangIso = toDateInputValue(client['TANGGAL KEPULANGAN']);

      if (selectedTglKedatangan && tglDatangIso !== selectedTglKedatangan) {
        return false;
      }

      if (selectedTglKepulangan && tglPulangIso !== selectedTglKepulangan) {
        return false;
      }

      const fullAlamat = [
        String(client['ALAMAT RUMAH'] || ''),
        composeAlamatRumah(client),
        String(client['JL/DESA - RT/RW'] || ''),
        String(client['DESA/KELURAHAN'] || ''),
        String(client['KECAMATAN'] || ''),
        String(client['KABUPATEN'] || ''),
        String(client['PROVINSI'] || ''),
      ]
        .join(' ')
        .toLowerCase();

      if (alamatQ && !fullAlamat.includes(alamatQ)) {
        return false;
      }

      if (q) {
        const rm = String(client['NO REKAM MEDIS'] || '').toLowerCase();
        const tat = String(client['TAT / TAT MEDIS'] || '').toLowerCase();
        const perawatan = String(client['JENIS PERAWATAN'] || '').toLowerCase();
        const nama = String(client['NAMA LENGKAP'] || '').toLowerCase();
        const namaSementara = String(client['NAMA SEMENTARA'] || '').toLowerCase();
        const sumber = String(client['SUMBER PASIEN'] || '').toLowerCase();
        const pj = String(client['PJ PENJEMPUTAN'] || '').toLowerCase();
        const konselor = String(client['NAMA KONSELOR'] || '').toLowerCase();
        const asst = String(client['ASST. KONSELOR'] || '').toLowerCase();
        const nik = String(client['NIK'] || '').toLowerCase();
        const tglDatangText = `${tglDatangIso} ${formatCellValue(getTanggalKedatanganRaw(client), true)}`.toLowerCase();
        const tglPulangText = `${tglPulangIso} ${formatCellValue(client['TANGGAL KEPULANGAN'], true)}`.toLowerCase();
        if (
          !rm.includes(q) &&
          !tat.includes(q) &&
          !perawatan.includes(q) &&
          !nama.includes(q) &&
          !namaSementara.includes(q) &&
          !sumber.includes(q) &&
          !pj.includes(q) &&
          !konselor.includes(q) &&
          !asst.includes(q) &&
          !nik.includes(q) &&
          !fullAlamat.includes(q) &&
          !tglDatangText.includes(q) &&
          !tglPulangText.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    clients,
    statusFilter,
    searchQuery,
    selectedBulan,
    selectedSumber,
    selectedTat,
    selectedTglKedatangan,
    selectedTglKepulangan,
    searchAlamat,
  ]);

  const displayedClients = useMemo(
    () =>
      viewMode === 'cards' && isClientInCardsView
        ? filteredClients.filter(isClientInCardsView)
        : filteredClients,
    [viewMode, filteredClients, isClientInCardsView]
  );

  const selectableFilteredClients = useMemo(
    () => (isSuperAdmin ? displayedClients : []),
    [displayedClients, isSuperAdmin]
  );

  const hasActiveFilter = Boolean(
    statusFilter !== 'ALL' ||
      searchQuery ||
      selectedBulan ||
      selectedSumber ||
      selectedTat ||
      selectedTglKedatangan ||
      selectedTglKepulangan ||
      searchAlamat
  );

  const clearFilters = () => {
    setStatusFilter('ALL');
    setSearchQuery('');
    setSelectedBulan('');
    setSelectedSumber('');
    setSelectedTat('');
    setSelectedTglKedatangan('');
    setSelectedTglKepulangan('');
    setSearchAlamat('');
  };

  const statusLabelMap: Record<StatusFilter, string> = {
    ALL: 'Semua Klien',
    DIRAWAT: 'Sedang Dirawat',
    PULANG: 'Klien Pulang',
    UNDER23: 'Pulang < 23 Hari',
  };

  const selectedClients = useMemo(
    () => clients.filter((c) => selectedSet.has(c)),
    [clients, selectedSet]
  );

  const allFilteredSelected =
    selectableFilteredClients.length > 0 &&
    selectableFilteredClients.every((c) => selectedSet.has(c));

  const toggleSelectOne = (client: ClientRecord) => {
    if (!isSuperAdmin) return;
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
      {/* Dashboard Stat Cards (Warna & Ikon Berbeda) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Klien Keseluruhan */}
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left p-5 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-between group bg-gradient-to-br from-teal-600 to-emerald-700 text-white ${
            statusFilter === 'ALL'
              ? 'ring-2 ring-offset-2 ring-teal-600'
              : 'opacity-95 hover:opacity-100'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
              Total Semua Klien
            </p>
            <p className="text-3xl font-extrabold mt-1 font-mono tabular-nums">
              {isLoading ? '—' : overallStats.total}
            </p>
            <p className="mt-2 text-xs font-medium text-teal-100">
              Seluruh catatan terdaftar
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-white/20 text-white flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </button>

        {/* Card 2: Sedang Dirawat */}
        <button
          type="button"
          onClick={() => setStatusFilter('DIRAWAT')}
          className={`text-left p-5 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-between group bg-gradient-to-br from-amber-50 via-white to-orange-50/80 ${
            statusFilter === 'DIRAWAT'
              ? 'border-2 border-amber-500 ring-2 ring-amber-500/15'
              : 'border border-amber-200'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Aktif Dirawat
            </p>
            <p className="text-3xl font-extrabold text-amber-700 mt-1 font-mono tabular-nums">
              {isLoading ? '—' : overallStats.dirawat}
            </p>
            <p className="mt-2 text-xs font-medium text-amber-700">
              {overallStats.total > 0
                ? `${Math.round((overallStats.dirawat / overallStats.total) * 100)}% masih rehabilitasi`
                : 'Aktif dalam rehabilitasi'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white shadow-sm flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <HeartPulse className="w-6 h-6" />
          </div>
        </button>

        {/* Card 3: Klien Pulang */}
        <button
          type="button"
          onClick={() => setStatusFilter('PULANG')}
          className={`text-left p-5 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-between group bg-gradient-to-br from-sky-50 via-white to-blue-50/80 ${
            statusFilter === 'PULANG'
              ? 'border-2 border-sky-600 ring-2 ring-sky-600/15'
              : 'border border-sky-200'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">
              Sudah Pulang
            </p>
            <p className="text-3xl font-extrabold text-sky-700 mt-1 font-mono tabular-nums">
              {isLoading ? '—' : overallStats.pulang}
            </p>
            <p className="mt-2 text-xs font-medium text-sky-700">
              {overallStats.total > 0
                ? `${Math.round((overallStats.pulang / overallStats.total) * 100)}% selesai / pulang`
                : 'Selesai / telah pulang'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white shadow-sm flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </button>

        {/* Card 4: Pulang < 23 Hari */}
        <button
          type="button"
          onClick={() => setStatusFilter('UNDER23')}
          className={`text-left p-5 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center justify-between group bg-gradient-to-br from-rose-50 via-white to-pink-50/80 ${
            statusFilter === 'UNDER23'
              ? 'border-2 border-rose-500 ring-2 ring-rose-500/15'
              : 'border border-rose-200'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-800">
              Pulang &lt; 23 Hari
            </p>
            <p className="text-3xl font-extrabold text-rose-700 mt-1 font-mono tabular-nums">
              {isLoading ? '—' : overallStats.under23}
            </p>
            <p className="mt-2 text-xs font-medium text-rose-700">
              {overallStats.pulang > 0
                ? `${Math.round((overallStats.under23 / overallStats.pulang) * 100)}% dari klien pulang`
                : 'Indikator pulang cepat'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white shadow-sm flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* Ringkasan Diagram Kedatangan & Kepulangan */}
      {!isLoading && clients.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Diagram Kedatangan &amp; Kepulangan Klien (6 Bulan Terakhir)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Perbandingan jumlah klien masuk dan pulang setiap bulan
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                  Kedatangan
                </span>
                <span className="inline-flex items-center gap-1.5 text-sky-700">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-600" />
                  Kepulangan
                </span>
                {onOpenCharts && (
                  <button
                    type="button"
                    onClick={onOpenCharts}
                    className="ml-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-nawasena-50 text-nawasena-700 transition"
                  >
                    Diagram Lengkap →
                  </button>
                )}
              </div>
            </div>

            {monthlyFlowSeries.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Belum ada tanggal kedatangan/kepulangan yang dapat digrafikkan.
              </p>
            ) : (
              (() => {
                const maxVal = Math.max(
                  1,
                  ...monthlyFlowSeries.map((m) => Math.max(m.datang, m.pulang))
                );
                return (
                  <div className="grid grid-cols-6 gap-3 pt-2 items-end h-40">
                    {monthlyFlowSeries.map((item) => {
                      const hDatang = Math.max(6, Math.round((item.datang / maxVal) * 100));
                      const hPulang = Math.max(6, Math.round((item.pulang / maxVal) * 100));
                      return (
                        <div key={item.key} className="flex flex-col items-center gap-1.5 h-full justify-end">
                          <div className="flex items-end justify-center gap-1.5 w-full flex-1 pt-4">
                            <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[22px]">
                              <span className="text-[10px] font-bold text-emerald-700 font-mono tabular-nums mb-0.5">
                                {item.datang}
                              </span>
                              <div
                                title={`Datang ${item.label}: ${item.datang}`}
                                style={{ height: `${item.datang === 0 ? 3 : hDatang}%` }}
                                className="w-full rounded-t-md bg-emerald-500 transition-all"
                              />
                            </div>
                            <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[22px]">
                              <span className="text-[10px] font-bold text-sky-700 font-mono tabular-nums mb-0.5">
                                {item.pulang}
                              </span>
                              <div
                                title={`Pulang ${item.label}: ${item.pulang}`}
                                style={{ height: `${item.pulang === 0 ? 3 : hPulang}%` }}
                                className="w-full rounded-t-md bg-sky-500 transition-all"
                              />
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-600 truncate">
                            {item.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()
            )}
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Proporsi Status Perawatan
              </h3>
              <p className="text-[11px] text-slate-500">
                Aktif vs Pulang &ge; 23 Hari vs Pulang &lt; 23 Hari
              </p>
            </div>

            {(() => {
              const total = Math.max(1, overallStats.total);
              const pctDirawat = Math.round((overallStats.dirawat / total) * 100);
              const pctNormal = Math.round((overallStats.pulangNormal / total) * 100);
              const pctUnder23 = Math.max(0, 100 - pctDirawat - pctNormal);
              return (
                <div className="space-y-3">
                  <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                    <div
                      style={{ width: `${(overallStats.dirawat / total) * 100}%` }}
                      className="bg-amber-500 h-full"
                      title={`Aktif Dirawat: ${overallStats.dirawat}`}
                    />
                    <div
                      style={{ width: `${(overallStats.pulangNormal / total) * 100}%` }}
                      className="bg-sky-600 h-full"
                      title={`Pulang >= 23 Hari: ${overallStats.pulangNormal}`}
                    />
                    <div
                      style={{ width: `${(overallStats.under23 / total) * 100}%` }}
                      className="bg-rose-500 h-full"
                      title={`Pulang < 23 Hari: ${overallStats.under23}`}
                    />
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        Aktif Dirawat
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {overallStats.dirawat} ({pctDirawat}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                        Pulang &ge; 23 Hari
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {overallStats.pulangNormal} ({pctNormal}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                        Pulang &lt; 23 Hari
                      </span>
                      <span className="font-mono font-bold text-rose-700 tabular-nums">
                        {overallStats.under23} ({pctUnder23}%)
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 justify-between items-stretch lg:items-center">
          <div className="relative w-full lg:flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari Nama Awal Admin, Nama Lengkap, Alamat Rumah, No. RM, Tgl Datang/Pulang, TAT, Sumber, Konselor..."
              aria-label="Cari berdasarkan Nama Awal dari Admin, Nama Lengkap Klien, Alamat Rumah, No. Rekam Medis, Tanggal Kedatangan/Kepulangan, TAT, Sumber Klien, PJ, Konselor, atau Asisten"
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
              value={selectedTat}
              onChange={(e) => setSelectedTat(e.target.value)}
              aria-label="Filter Jenis TAT"
              className="text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500 flex-1 sm:flex-initial"
            >
              <option value="">Semua Jenis TAT</option>
              {TAT_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
          <div>
            <label
              htmlFor="dir-filter-tgl-datang"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Tanggal Kedatangan
            </label>
            <input
              id="dir-filter-tgl-datang"
              type="date"
              value={selectedTglKedatangan}
              onChange={(e) => setSelectedTglKedatangan(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
            />
          </div>

          <div>
            <label
              htmlFor="dir-filter-tgl-pulang"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Tanggal Kepulangan
            </label>
            <input
              id="dir-filter-tgl-pulang"
              type="date"
              value={selectedTglKepulangan}
              onChange={(e) => setSelectedTglKepulangan(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
            />
          </div>

          <div>
            <label
              htmlFor="dir-filter-alamat"
              className="block text-[11px] font-semibold text-slate-600 mb-1"
            >
              Alamat Rumah
            </label>
            <input
              id="dir-filter-alamat"
              type="search"
              value={searchAlamat}
              onChange={(e) => setSearchAlamat(e.target.value)}
              placeholder="Cari alamat, desa, kec., kab..."
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
            />
          </div>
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
            {isSuperAdmin && displayedClients.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                disabled={selectableFilteredClients.length === 0}
                title="Pilih semua data yang ditampilkan"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {allFilteredSelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-nawasena-600" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{allFilteredSelected ? 'Batal Pilih' : 'Pilih Beberapa / Semua'}</span>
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

        {/* Selection Action Bar (Hanya Master Admin) */}
        {isSuperAdmin && selectedClients.length > 0 && (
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
              <button
                type="button"
                onClick={handleExportSelectedCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-xl shadow-xs transition whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Unduh Excel (CSV) Terpilih</span>
              </button>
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
                  : isSuperAdmin
                    ? 'Silakan tambahkan catatan kedatangan klien baru melalui tombol di pojok kanan atas.'
                    : 'Belum ada data klien yang dibagikan oleh Master Admin untuk Anda.'}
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
              ) : isSuperAdmin ? (
                <button
                  type="button"
                  onClick={onOpenForm}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Catatan Kedatangan Baru</span>
                </button>
              ) : null}
            </div>
          </div>
        )}

        {/* Info strip for Kartu view */}
        {!isLoading && !error && displayedClients.length > 0 && viewMode === 'cards' && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Tampilan Kartu menampilkan klien yang Anda isi atau tangani
                {loggedInStaffName ? ` (${loggedInStaffName})` : ''}.
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
                <UserCheck className="w-3 h-3" />
                Konselor Utama
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                <Users className="w-3 h-3" />
                Asisten Konselor
              </span>
            </div>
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
              const nama = getClientDisplayName(client);
              const namaSementara = formatCellValue(client['NAMA SEMENTARA']);
              const jenis = formatCellValue(client['JENIS PERAWATAN']) || 'Belum ditentukan';
              const sumber = formatCellValue(client['SUMBER PASIEN']) || 'Belum diisi';
              const bulan = formatCellValue(client['BULAN']);
              const tglPulang = formatCellValue(client['TANGGAL KEPULANGAN'], true);
              const discharged = isClientDischarged(client);
              const photoRaw = getClientPhotoRaw(client);
              const isSelected = selectedSet.has(client);
              const canManage = isSuperAdmin || canEditClient(client);

              const staffLower = (loggedInStaffName || '').trim().toLowerCase();
              const konselorName = formatCellValue(client['NAMA KONSELOR']);
              const asstName = formatCellValue(client['ASST. KONSELOR']);
              const isPrimaryKonselor = Boolean(
                staffLower && konselorName.toLowerCase() === staffLower
              );
              const isAsstKonselor = Boolean(
                staffLower && asstName.toLowerCase() === staffLower && !isPrimaryKonselor
              );

              return (
                <article
                  key={`${rm}-${nama}-${idx}`}
                  className={`rounded-2xl p-4 transition-all flex flex-col justify-between gap-4 border ${
                    isSelected
                      ? 'bg-nawasena-50/35 border-nawasena-600 ring-1 ring-nawasena-600/20 shadow-sm'
                      : isAsstKonselor
                        ? 'bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/80 border-2 border-indigo-300 hover:border-indigo-500 shadow-sm'
                        : isPrimaryKonselor
                          ? 'bg-gradient-to-br from-teal-50/45 via-white to-emerald-50/35 border border-teal-200 hover:border-teal-500 hover:shadow-sm'
                          : 'bg-white border-slate-200 hover:border-nawasena-600/50 hover:shadow-sm'
                  }`}
                >
                  <div className="space-y-2.5">
                    {(isAsstKonselor || isPrimaryKonselor) && (
                      <div className="flex items-center justify-between gap-2">
                        {isAsstKonselor ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white text-[10px] font-bold tracking-wide uppercase">
                            <Users className="w-3 h-3" />
                            <span>Asisten Konselor</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-teal-100 text-teal-800 text-[10px] font-bold tracking-wide uppercase">
                            <UserCheck className="w-3 h-3" />
                            <span>Konselor Utama</span>
                          </span>
                        )}
                        {isAsstKonselor && konselorName && (
                          <span className="text-[11px] font-medium text-indigo-800 truncate">
                            Konselor: {konselorName}
                          </span>
                        )}
                      </div>
                    )}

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
                          {isSuperAdmin && (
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

                        {namaSementara &&
                          namaSementara.toLowerCase() !== nama.toLowerCase() && (
                            <p className="text-[11px] text-slate-500 truncate">
                              Nama awal admin: {namaSementara}
                            </p>
                          )}

                        <p
                          className={`text-xs font-mono font-semibold tabular-nums truncate mt-0.5 ${
                            isAsstKonselor ? 'text-indigo-700' : 'text-nawasena-700'
                          }`}
                        >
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
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 truncate flex items-center gap-1.5">
                      <span>{tglPulang ? `Pulang: ${tglPulang}` : 'Aktif dalam perawatan'}</span>
                      {discharged && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          DIPULANGKAN
                        </span>
                      )}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canManage ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditClient(client)}
                            title="Edit Data Klien"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-600 hover:text-white rounded-xl transition whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectClient(client)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-600 hover:text-white rounded-xl transition whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail</span>
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400">
                          Hanya tampil nama
                        </span>
                      )}
                      {isSuperAdmin && (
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
                  {isSuperAdmin && (
                    <th className="py-2.5 px-3 bg-slate-50 border-r border-slate-200/70 text-center w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        disabled={selectableFilteredClients.length === 0}
                        onChange={toggleSelectAllFiltered}
                        aria-label="Pilih semua klien"
                        className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </th>
                  )}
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
                  const nama = getClientDisplayName(client);
                  const namaSementara = formatCellValue(client['NAMA SEMENTARA']);
                  const pj = formatCellValue(client['PJ PENJEMPUTAN']) || '-';
                  const konselor = formatCellValue(client['NAMA KONSELOR']) || '-';
                  const koneksi = formatCellValue(client['KONEKSI DENGAN PJ']) || '-';
                  const tglPulang = formatCellValue(client['TANGGAL KEPULANGAN'], true);
                  const discharged = isClientDischarged(client);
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
                      {isSuperAdmin && (
                        <td className="py-2.5 px-3 text-center border-r border-slate-100">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(client)}
                            aria-label={`Pilih klien ${nama}`}
                            className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer"
                          />
                        </td>
                      )}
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
                          <div>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={() => onSelectClient(client)}
                                className="font-semibold text-slate-900 hover:text-nawasena-700 text-left"
                              >
                                {nama}
                              </button>
                            ) : (
                              <span className="font-semibold text-slate-900">{nama}</span>
                            )}
                            {namaSementara &&
                              namaSementara.toLowerCase() !== nama.toLowerCase() && (
                                <div className="text-[10px] text-slate-500">
                                  Nama awal: {namaSementara}
                                </div>
                              )}
                          </div>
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
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium font-mono tabular-nums">
                            <span>{tglPulang}</span>
                            {discharged && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-sans text-[10px] font-bold">
                                DIPULANGKAN
                              </span>
                            )}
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
                        {!canManage ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          (() => {
                            const links = [
                              { label: 'Datang', url: getClientPhotoByCategory(client, 'datang') },
                              { label: 'Konseling', url: getClientPhotoByCategory(client, 'konseling') },
                              { label: 'Pulang', url: getClientPhotoByCategory(client, 'pulang') },
                              { label: 'KTP', url: getClientPhotoByCategory(client, 'ktp') },
                              { label: 'KK', url: getClientPhotoByCategory(client, 'kk') },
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
                          })()
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right sticky right-0 bg-white shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.03)]">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditClient(client)}
                                title="Edit Data Klien"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-600 hover:text-white rounded-lg transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectClient(client)}
                                title="Lihat Detail Lengkap Klien"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-600 hover:text-white rounded-lg transition"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Detail</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400 px-1">
                              Nama saja
                            </span>
                          )}
                          {isSuperAdmin && (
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
