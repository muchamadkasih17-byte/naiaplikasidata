import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Download,
  FileSpreadsheet,
  HeartPulse,
  PieChart,
  RefreshCw,
  UserPlus,
  Users,
} from 'lucide-react';
import { ClientRecord, TAT_OPTIONS } from '../types/client';
import {
  calculateDaysBetween,
  exportClientsToCsv,
  formatCellValue,
  getClient23HariDisplay,
  getTanggalKedatanganRaw,
  isAffirmative,
  isClientDischarged,
  isClientPendingStaffCompletion,
  toDateInputValue,
} from '../utils/helpers';

interface DashboardViewProps {
  clients: ClientRecord[];
  isLoading: boolean;
  error: string | null;
  isSuperAdmin: boolean;
  loggedInStaffName?: string;
  onRetry: () => void;
  onOpenForm: () => void;
  onOpenUpload?: () => void;
  onOpenKlien?: () => void;
  onNotify?: (message: string) => void;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const FULL_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isNewClient(client: ClientRecord, todayIso: string): boolean {
  const hasPulang =
    Boolean(toDateInputValue(client['TANGGAL KEPULANGAN'])) || isClientDischarged(client);
  if (hasPulang) return false;
  if (isAffirmative(client['BARU']) || isClientPendingStaffCompletion(client)) return true;
  const arrivalIso = toDateInputValue(getTanggalKedatanganRaw(client));
  const daysActive = arrivalIso ? calculateDaysBetween(arrivalIso, todayIso) : null;
  return daysActive !== null && daysActive <= 7;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  clients,
  isLoading,
  error,
  isSuperAdmin,
  loggedInStaffName,
  onRetry,
  onOpenForm,
  onOpenUpload,
  onOpenKlien,
  onNotify,
}) => {
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedTat, setSelectedTat] = useState<string>('ALL');
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const todayIso = useMemo(() => getTodayIso(), []);

  const stats = useMemo(() => {
    let aktif = 0;
    let pulangCepat = 0;
    let klienBaru = 0;

    clients.forEach((c) => {
      const hasPulang =
        Boolean(toDateInputValue(c['TANGGAL KEPULANGAN'])) || isClientDischarged(c);
      const isUnder23 = getClient23HariDisplay(c).includes('/23');

      if (hasPulang) {
        if (isUnder23) pulangCepat++;
      } else {
        aktif++;
      }
      if (isNewClient(c, todayIso)) {
        klienBaru++;
      }
    });

    return {
      total: clients.length,
      aktif,
      pulangCepat,
      klienBaru,
    };
  }, [clients, todayIso]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
      if (inIso && /^\d{4}/.test(inIso)) set.add(inIso.slice(0, 4));
    });
    return Array.from(set).sort().reverse();
  }, [clients]);

  const tatOptions = useMemo(() => {
    const set = new Set<string>(TAT_OPTIONS);
    clients.forEach((c) => {
      const val = String(c['TAT / TAT MEDIS'] || '').trim();
      if (val) set.add(val);
    });
    return Array.from(set);
  }, [clients]);

  const scopedClients = useMemo(() => {
    return clients.filter((c) => {
      if (selectedTat !== 'ALL') {
        const tat = String(c['TAT / TAT MEDIS'] || '').trim().toUpperCase();
        if (tat !== selectedTat.toUpperCase()) return false;
      }
      if (selectedYear !== 'ALL') {
        const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
        if (!inIso || !inIso.startsWith(selectedYear)) return false;
      }
      return true;
    });
  }, [clients, selectedTat, selectedYear]);

  const monthlyArrivals = useMemo(() => {
    const rows = SHORT_MONTHS.map((shortName, idx) => ({
      idx,
      shortName,
      fullName: FULL_MONTHS[idx],
      datang: 0,
      pulang: 0,
      pulangCepat: 0,
    }));

    clients.forEach((c) => {
      if (selectedTat !== 'ALL') {
        const tat = String(c['TAT / TAT MEDIS'] || '').trim().toUpperCase();
        if (tat !== selectedTat.toUpperCase()) return;
      }

      const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
      if (inIso && /^\d{4}-\d{2}/.test(inIso)) {
        const yIn = inIso.slice(0, 4);
        const mIn = parseInt(inIso.slice(5, 7), 10) - 1;
        if ((selectedYear === 'ALL' || yIn === selectedYear) && mIn >= 0 && mIn < 12) {
          rows[mIn].datang++;
        }
      }

      const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
      if (outIso && /^\d{4}-\d{2}/.test(outIso)) {
        const yOut = outIso.slice(0, 4);
        const mOut = parseInt(outIso.slice(5, 7), 10) - 1;
        if ((selectedYear === 'ALL' || yOut === selectedYear) && mOut >= 0 && mOut < 12) {
          rows[mOut].pulang++;
          if (getClient23HariDisplay(c).includes('/23')) {
            rows[mOut].pulangCepat++;
          }
        }
      }
    });

    return rows;
  }, [clients, selectedYear, selectedTat]);

  const maxMonthlyVal = useMemo(
    () => Math.max(1, ...monthlyArrivals.map((r) => Math.max(r.datang, r.pulang))),
    [monthlyArrivals]
  );

  const chartSummary = useMemo(() => {
    let aktif = 0;
    let pulangNormal = 0;
    let pulangCepat = 0;
    const asalMap = new Map<string, number>();
    const tatMap = new Map<string, number>();

    scopedClients.forEach((c) => {
      const hasPulang =
        Boolean(formatCellValue(c['TANGGAL KEPULANGAN'])) || isClientDischarged(c);
      const isUnder23 = getClient23HariDisplay(c).includes('/23');

      if (!hasPulang) {
        aktif++;
      } else if (isUnder23) {
        pulangCepat++;
      } else {
        pulangNormal++;
      }

      const asal = formatCellValue(c['SUMBER PASIEN']) || 'Belum Diisi';
      asalMap.set(asal, (asalMap.get(asal) || 0) + 1);

      const tat = formatCellValue(c['TAT / TAT MEDIS']) || 'Belum Diisi';
      tatMap.set(tat, (tatMap.get(tat) || 0) + 1);
    });

    const totalDatangPeriod = monthlyArrivals.reduce((s, r) => s + r.datang, 0);

    return {
      aktif,
      pulangNormal,
      pulangCepat,
      totalDatangPeriod,
      topAsal: Array.from(asalMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
      tatBreakdown: Array.from(tatMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
    };
  }, [scopedClients, monthlyArrivals]);

  const donutTotal = Math.max(
    1,
    chartSummary.aktif + chartSummary.pulangNormal + chartSummary.pulangCepat
  );
  const circumference = 2 * Math.PI * 44;
  const segAktif = (chartSummary.aktif / donutTotal) * circumference;
  const segNormal = (chartSummary.pulangNormal / donutTotal) * circumference;
  const segCepat = (chartSummary.pulangCepat / donutTotal) * circumference;

  const activeMonth = hoveredMonthIdx !== null ? monthlyArrivals[hoveredMonthIdx] : null;

  const handleExport = () => {
    if (clients.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    exportClientsToCsv(clients, `rekap-klien-nai-${today}.csv`);
    onNotify?.(`${clients.length} data klien berhasil diexport ke Excel (CSV).`);
  };

  return (
    <div className="space-y-5">
      {/* Baris Header & Tombol Atas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Dashboard Data Klien
          </h2>
          <p className="text-xs text-slate-500">
            {isSuperAdmin
              ? 'Ringkasan statistik dan diagram kedatangan klien Yayasan Rehabilitasi Nawasena Arsa Indonesia.'
              : `Ringkasan statistik dan diagram kedatangan klien (${loggedInStaffName || 'Konselor'}).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={onOpenForm}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Tambah Klien</span>
            </button>
          )}

          {isSuperAdmin && onOpenUpload && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-teal-800" />
              <span>Upload Data Dari Luar</span>
            </button>
          )}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleExport}
              disabled={clients.length === 0 || isLoading}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>Export</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-rose-800 font-medium">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* 4 Kartu Statistik Atas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpenKlien}
          className="text-left p-4 sm:p-5 rounded-2xl bg-teal-900 text-white shadow-sm hover:opacity-95 transition flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-teal-100">Total Klien</p>
            <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums mt-1">
              {isLoading ? '—' : stats.total}
            </p>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenKlien}
          className="text-left p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 shadow-xs transition flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-600">Klien Aktif</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
              {isLoading ? '—' : stats.aktif}
            </p>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenKlien}
          className="text-left p-4 sm:p-5 rounded-2xl bg-white border border-rose-200 hover:border-rose-300 shadow-xs transition flex items-center justify-between gap-3"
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
          onClick={onOpenKlien}
          className="text-left p-4 sm:p-5 rounded-2xl bg-white border border-blue-200 hover:border-blue-300 shadow-xs transition flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-700">Klien Baru</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-blue-600 font-mono tabular-nums mt-1">
              {isLoading ? '—' : stats.klienBaru}
            </p>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Diagram Kedatangan Klien */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 shadow-xs">
          Memuat diagram kedatangan klien...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Grafik Kedatangan per Bulan */}
            <div className="lg:col-span-2 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-teal-900 text-white flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Diagram Kedatangan Klien per Bulan
                    </h3>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Total {chartSummary.totalDatangPeriod} kedatangan (
                      {selectedYear === 'ALL' ? 'Semua Tahun' : `Tahun ${selectedYear}`})
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    aria-label="Filter Tahun Diagram Kedatangan"
                    className="text-xs border border-slate-300 rounded-xl px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 tabular-nums"
                  >
                    <option value="ALL">Semua Tahun</option>
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        Tahun {y}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedTat}
                    onChange={(e) => setSelectedTat(e.target.value)}
                    aria-label="Filter TAT Diagram Kedatangan"
                    className="text-xs border border-slate-300 rounded-xl px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="ALL">Semua TAT</option>
                    {tatOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                    Kedatangan
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sky-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
                    Kepulangan
                  </span>
                </div>
                {activeMonth && (
                  <div className="flex items-center gap-3 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-mono tabular-nums">
                    <span className="font-sans font-bold text-slate-800">
                      {activeMonth.fullName}:
                    </span>
                    <span className="text-emerald-700">Datang {activeMonth.datang}</span>
                    <span className="text-sky-700">Pulang {activeMonth.pulang}</span>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[540px] pt-3">
                  <div className="relative h-56 flex items-end gap-2 border-b border-l border-slate-200 pl-8 pb-1 pr-2">
                    {[1, 0.75, 0.5, 0.25, 0].map((ratio) => {
                      const tickVal = Math.round(maxMonthlyVal * ratio);
                      return (
                        <div
                          key={ratio}
                          style={{ bottom: `${ratio * 100}%` }}
                          className="absolute left-0 right-0 border-t border-dashed border-slate-100 pointer-events-none flex items-center"
                        >
                          <span className="text-[10px] font-mono text-slate-400 -translate-y-1/2 bg-white pr-1 w-7 text-right tabular-nums">
                            {tickVal}
                          </span>
                        </div>
                      );
                    })}

                    {monthlyArrivals.map((m) => {
                      const hDatang =
                        m.datang > 0 ? Math.max(6, Math.round((m.datang / maxMonthlyVal) * 100)) : 0;
                      const hPulang =
                        m.pulang > 0 ? Math.max(6, Math.round((m.pulang / maxMonthlyVal) * 100)) : 0;
                      const isHovered = hoveredMonthIdx === m.idx;

                      return (
                        <button
                          key={m.shortName}
                          type="button"
                          onMouseEnter={() => setHoveredMonthIdx(m.idx)}
                          onFocus={() => setHoveredMonthIdx(m.idx)}
                          onClick={() => setHoveredMonthIdx(isHovered ? null : m.idx)}
                          className={`flex-1 h-full flex items-end justify-center gap-1 px-0.5 rounded-t-lg transition ${
                            isHovered ? 'bg-slate-100/80' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <div className="flex flex-col items-center justify-end h-full w-4">
                            {m.datang > 0 && (
                              <span className="text-[9px] font-bold text-emerald-700 font-mono mb-0.5 tabular-nums">
                                {m.datang}
                              </span>
                            )}
                            <div
                              style={{ height: `${hDatang || 2}%` }}
                              className={`w-full rounded-t-sm transition-all ${
                                m.datang > 0 ? 'bg-emerald-500' : 'bg-slate-200/70'
                              }`}
                            />
                          </div>
                          <div className="flex flex-col items-center justify-end h-full w-3.5">
                            {m.pulang > 0 && (
                              <span className="text-[9px] font-bold text-sky-700 font-mono mb-0.5 tabular-nums">
                                {m.pulang}
                              </span>
                            )}
                            <div
                              style={{ height: `${hPulang || 2}%` }}
                              className={`w-full rounded-t-sm transition-all ${
                                m.pulang > 0 ? 'bg-sky-500' : 'bg-slate-200/70'
                              }`}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2 pl-8 pr-2 pt-2">
                    {monthlyArrivals.map((m) => (
                      <div
                        key={m.shortName}
                        className={`flex-1 text-center text-[11px] font-semibold ${
                          hoveredMonthIdx === m.idx ? 'text-teal-800 font-bold' : 'text-slate-600'
                        }`}
                      >
                        {m.shortName}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Donut Chart Proporsi Status Klien */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
                  <PieChart className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Proporsi Status Klien
                  </h3>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {scopedClients.length} klien pada filter aktif
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-center py-2">
                <div className="relative w-40 h-40">
                  <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                    <circle
                      cx="60"
                      cy="60"
                      r="44"
                      fill="none"
                      stroke="#f1f5f9"
                      strokeWidth="16"
                    />
                    {scopedClients.length > 0 && (
                      <>
                        <circle
                          cx="60"
                          cy="60"
                          r="44"
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="16"
                          strokeDasharray={`${segAktif} ${circumference}`}
                          strokeDashoffset={0}
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="44"
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth="16"
                          strokeDasharray={`${segNormal} ${circumference}`}
                          strokeDashoffset={-segAktif}
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="44"
                          fill="none"
                          stroke="#e11d48"
                          strokeWidth="16"
                          strokeDasharray={`${segCepat} ${circumference}`}
                          strokeDashoffset={-(segAktif + segNormal)}
                        />
                      </>
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                      {scopedClients.length}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Klien
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2 rounded-xl bg-emerald-50/70">
                  <span className="inline-flex items-center gap-2 font-medium text-emerald-900">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    Aktif Dirawat
                  </span>
                  <span className="font-mono font-bold text-emerald-900 tabular-nums">
                    {chartSummary.aktif} ({Math.round((chartSummary.aktif / donutTotal) * 100)}%)
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-xl bg-sky-50/70">
                  <span className="inline-flex items-center gap-2 font-medium text-sky-900">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                    Pulang ≥ 23 Hari
                  </span>
                  <span className="font-mono font-bold text-sky-900 tabular-nums">
                    {chartSummary.pulangNormal} (
                    {Math.round((chartSummary.pulangNormal / donutTotal) * 100)}%)
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-xl bg-rose-50/70">
                  <span className="inline-flex items-center gap-2 font-medium text-rose-900">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                    Pulang Cepat (&lt; 23 Hr)
                  </span>
                  <span className="font-mono font-bold text-rose-900 tabular-nums">
                    {chartSummary.pulangCepat} (
                    {Math.round((chartSummary.pulangCepat / donutTotal) * 100)}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Distribusi Asal Kedatangan & Jenis TAT */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Asal Kedatangan Klien
                </h3>
              </div>
              {chartSummary.topAsal.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Belum ada data asal kedatangan.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {chartSummary.topAsal.map((item) => {
                    const maxC = Math.max(1, chartSummary.topAsal[0].count);
                    const pct = Math.round(
                      (item.count / Math.max(1, scopedClients.length)) * 100
                    );
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-700 truncate">
                            {item.label}
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            style={{
                              width: `${Math.max(4, Math.round((item.count / maxC) * 100))}%`,
                            }}
                            className="h-full rounded-full bg-teal-700"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Distribusi Jenis TAT
                </h3>
              </div>
              {chartSummary.tatBreakdown.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Belum ada data TAT.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {chartSummary.tatBreakdown.map((item) => {
                    const maxT = Math.max(1, chartSummary.tatBreakdown[0].count);
                    const pct = Math.round(
                      (item.count / Math.max(1, scopedClients.length)) * 100
                    );
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-700 truncate">
                            {item.label}
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            style={{
                              width: `${Math.max(4, Math.round((item.count / maxT) * 100))}%`,
                            }}
                            className="h-full rounded-full bg-blue-600"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
