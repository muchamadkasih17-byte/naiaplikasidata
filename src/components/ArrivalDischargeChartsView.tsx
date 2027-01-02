import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Filter,
  HeartPulse,
  PieChart,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ClientRecord, TAT_OPTIONS } from '../types/client';
import {
  calculateAgeFromBirthDate,
  calculateDaysBetween,
  formatCellValue,
  getClient23HariDisplay,
  getClientDisplayName,
  getMonthNameFromDate,
  getTanggalKedatanganRaw,
  isClientDischarged,
  isClientUnder28Days,
  toDateInputValue,
} from '../utils/helpers';

interface ArrivalDischargeChartsViewProps {
  clients: ClientRecord[];
  isLoading: boolean;
  isSuperAdmin: boolean;
  canEditClient: (client: ClientRecord) => boolean;
  onSelectClient: (client: ClientRecord) => void;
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

function parseDaysInt(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const match = String(val ?? '').match(/-?\d+/);
  return match ? parseInt(match[0], 10) : null;
}

function getClientNumericAge(client: ClientRecord): number | null {
  const rawUmur = String(client['UMUR'] ?? '').trim();
  if (rawUmur) {
    const numMatch = rawUmur.match(/\d{1,3}/);
    if (numMatch) {
      const parsed = parseInt(numMatch[0], 10);
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 130) {
        return parsed;
      }
    }
  }
  const birthIso = toDateInputValue(client['TANGGAL LAHIR']);
  if (birthIso) {
    const calc = calculateAgeFromBirthDate(birthIso);
    if (calc) {
      const parsed = parseInt(calc, 10);
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 130) {
        return parsed;
      }
    }
  }
  return null;
}

export const ArrivalDischargeChartsView: React.FC<ArrivalDischargeChartsViewProps> = ({
  clients,
  isLoading,
  isSuperAdmin,
  canEditClient,
  onSelectClient,
}) => {
  const [filterRm, setFilterRm] = useState<string>('');
  const [filterNama, setFilterNama] = useState<string>('');
  const [filterKonselor, setFilterKonselor] = useState<string>('ALL');
  const [filterTglDatang, setFilterTglDatang] = useState<string>('');
  const [filterTglPulang, setFilterTglPulang] = useState<string>('');
  const [selectedTat, setSelectedTat] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [filterAsal, setFilterAsal] = useState<string>('ALL');
  const [filterBiaya, setFilterBiaya] = useState<string>('ALL');
  const [filterNik, setFilterNik] = useState<string>('');
  const [filterOrtu, setFilterOrtu] = useState<string>('');
  const [filterUmurKategori, setFilterUmurKategori] = useState<'ALL' | 'DEWASA' | 'ANAK'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<
    'ALL' | 'DATANG' | 'PULANG' | 'AKTIF' | 'UNDER28'
  >('ALL');
  const [showFilters, setShowFilters] = useState<boolean>(true);
  const [showCharts, setShowCharts] = useState<boolean>(true);
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
      const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
      if (inIso && /^\d{4}/.test(inIso)) set.add(inIso.slice(0, 4));
      if (outIso && /^\d{4}/.test(outIso)) set.add(outIso.slice(0, 4));
    });
    return Array.from(set).sort().reverse();
  }, [clients]);

  const konselorOptions = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      const k = String(c['NAMA KONSELOR'] || '').trim();
      if (k) set.add(k);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [clients]);

  const tatOptions = useMemo(() => {
    const set = new Set<string>(TAT_OPTIONS);
    clients.forEach((c) => {
      const val = String(c['TAT / TAT MEDIS'] || '').trim();
      if (val) set.add(val);
    });
    return Array.from(set);
  }, [clients]);

  const asalOptions = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      const val = String(c['SUMBER PASIEN'] || '').trim();
      if (val) set.add(val);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [clients]);

  const biayaOptions = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      const val = String(c['SUMBER BIAYA'] || '').trim();
      if (val) set.add(val);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [clients]);

  const baseFilteredClients = useMemo(() => {
    const rmQ = filterRm.trim().toLowerCase();
    const namaQ = filterNama.trim().toLowerCase();
    const nikQ = filterNik.trim().toLowerCase();
    const ortuQ = filterOrtu.trim().toLowerCase();
    const konselorQ = filterKonselor === 'ALL' ? '' : filterKonselor.trim().toLowerCase();
    const asalQ = filterAsal === 'ALL' ? '' : filterAsal.trim().toLowerCase();
    const biayaQ = filterBiaya === 'ALL' ? '' : filterBiaya.trim().toLowerCase();

    return clients.filter((c) => {
      if (rmQ) {
        const rm = String(c['NO REKAM MEDIS'] || '').toLowerCase();
        if (!rm.includes(rmQ)) return false;
      }

      if (namaQ) {
        const namaSementara = String(c['NAMA SEMENTARA'] || '').toLowerCase();
        const namaLengkap = String(c['NAMA LENGKAP'] || '').toLowerCase();
        const display = getClientDisplayName(c).toLowerCase();
        if (
          !namaSementara.includes(namaQ) &&
          !namaLengkap.includes(namaQ) &&
          !display.includes(namaQ)
        ) {
          return false;
        }
      }

      if (konselorQ) {
        const k = String(c['NAMA KONSELOR'] || '').trim().toLowerCase();
        const asst = String(c['ASST. KONSELOR'] || '').trim().toLowerCase();
        if (k !== konselorQ && !asst.includes(konselorQ)) return false;
      }

      if (filterTglDatang) {
        const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
        if (inIso !== filterTglDatang) return false;
      }

      if (filterTglPulang) {
        const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
        if (outIso !== filterTglPulang) return false;
      }

      if (selectedTat !== 'ALL') {
        const tat = String(c['TAT / TAT MEDIS'] || '').trim().toUpperCase();
        if (tat !== selectedTat.toUpperCase()) return false;
      }

      if (asalQ) {
        const asal = String(c['SUMBER PASIEN'] || '').trim().toLowerCase();
        if (asal !== asalQ) return false;
      }

      if (biayaQ) {
        const biaya = String(c['SUMBER BIAYA'] || '').trim().toLowerCase();
        if (biaya !== biayaQ) return false;
      }

      if (nikQ) {
        const nik = String(c['NIK'] || '').trim().toLowerCase();
        if (!nik.includes(nikQ)) return false;
      }

      if (ortuQ) {
        const ayah = String(c['NAMA AYAH'] || '').toLowerCase();
        const ibu = String(c['NAMA IBU'] || '').toLowerCase();
        if (!ayah.includes(ortuQ) && !ibu.includes(ortuQ)) return false;
      }

      if (filterUmurKategori !== 'ALL') {
        const age = getClientNumericAge(c);
        if (age === null) return false;
        if (filterUmurKategori === 'DEWASA' && age < 18) return false;
        if (filterUmurKategori === 'ANAK' && age >= 18) return false;
      }

      return true;
    });
  }, [
    clients,
    filterRm,
    filterNama,
    filterKonselor,
    filterTglDatang,
    filterTglPulang,
    selectedTat,
    filterAsal,
    filterBiaya,
    filterNik,
    filterOrtu,
    filterUmurKategori,
  ]);

  const selectedMonthIdx = selectedMonth === 'ALL' ? null : parseInt(selectedMonth, 10) - 1;
  const selectedMonthName =
    selectedMonthIdx !== null && selectedMonthIdx >= 0 && selectedMonthIdx < 12
      ? FULL_MONTHS[selectedMonthIdx]
      : '';

  // Untuk diagram bulanan (Jan - Des): kedatangan dihitung dari Tgl Kedatangan pada tahun/bulan terpilih,
  // kepulangan dihitung dari Tgl Kepulangan pada tahun/bulan terpilih.
  const monthlyStats = useMemo(() => {
    const rows = SHORT_MONTHS.map((shortName, idx) => ({
      idx,
      shortName,
      fullName: FULL_MONTHS[idx],
      datang: 0,
      pulang: 0,
      under23: 0,
    }));

    baseFilteredClients.forEach((c) => {
      const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
      if (inIso && /^\d{4}-\d{2}/.test(inIso)) {
        const yIn = inIso.slice(0, 4);
        const mIn = parseInt(inIso.slice(5, 7), 10) - 1;
        if (
          (selectedYear === 'ALL' || yIn === selectedYear) &&
          (selectedMonthIdx === null || mIn === selectedMonthIdx) &&
          mIn >= 0 &&
          mIn < 12
        ) {
          rows[mIn].datang++;
        }
      }

      const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
      if (outIso && /^\d{4}-\d{2}/.test(outIso)) {
        const yOut = outIso.slice(0, 4);
        const mOut = parseInt(outIso.slice(5, 7), 10) - 1;
        if (
          (selectedYear === 'ALL' || yOut === selectedYear) &&
          (selectedMonthIdx === null || mOut === selectedMonthIdx) &&
          mOut >= 0 &&
          mOut < 12
        ) {
          rows[mOut].pulang++;
          if (isClientUnder28Days(c)) {
            rows[mOut].under23++;
          }
        }
      }
    });

    return rows;
  }, [baseFilteredClients, selectedYear, selectedMonthIdx]);

  // Daftar klien yang cocok dengan tahun, bulan, dan seluruh filter pencarian untuk KPI, Donut & Tabel Durasi
  const scopedClients = useMemo(() => {
    return baseFilteredClients.filter((c) => {
      const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
      const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);

      if (selectedYear !== 'ALL') {
        const matchYear =
          (inIso && inIso.startsWith(selectedYear)) ||
          (outIso && outIso.startsWith(selectedYear));
        if (!matchYear) return false;
      }

      if (selectedMonth !== 'ALL') {
        const inMonth = inIso && /^\d{4}-\d{2}/.test(inIso) ? inIso.slice(5, 7) : '';
        const outMonth = outIso && /^\d{4}-\d{2}/.test(outIso) ? outIso.slice(5, 7) : '';
        const resolvedInMonthName = inIso ? getMonthNameFromDate(inIso) : '';
        const bulanCol = String(c['BULAN'] || '').trim().toLowerCase();
        const targetMonthLower = selectedMonthName.toLowerCase();
        const matchMonth =
          inMonth === selectedMonth ||
          outMonth === selectedMonth ||
          (targetMonthLower &&
            (bulanCol === targetMonthLower ||
              resolvedInMonthName.toLowerCase() === targetMonthLower));
        if (!matchMonth) return false;
      }

      return true;
    });
  }, [baseFilteredClients, selectedYear, selectedMonth, selectedMonthName]);

  const kpi = useMemo(() => {
    const totalDatang = monthlyStats.reduce((sum, r) => sum + r.datang, 0);
    const totalPulang = monthlyStats.reduce((sum, r) => sum + r.pulang, 0);

    let aktif = 0;
    let pulangCount = 0;
    let under23Count = 0;
    let sumEfektif = 0;
    let countEfektif = 0;
    let sumRekom = 0;
    let countRekom = 0;

    const asalMap = new Map<string, number>();
    const tatMap = new Map<string, number>();

    scopedClients.forEach((c) => {
      const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
      const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
      const rekomIso = toDateInputValue(c['TANGGAL SEHARUSNYA PULANG']);
      const discharged = Boolean(outIso) || isClientDischarged(c);
      const isUnder28 = discharged && isClientUnder28Days(c);

      if (discharged) {
        pulangCount++;
        if (isUnder28) under23Count++;
      } else {
        aktif++;
      }

      const effDays =
        inIso && outIso
          ? calculateDaysBetween(inIso, outIso)
          : parseDaysInt(c['LAMA PERAWATAN']);
      if (effDays !== null && discharged) {
        sumEfektif += effDays;
        countEfektif++;
      }

      const rekomDays =
        inIso && rekomIso
          ? calculateDaysBetween(inIso, rekomIso)
          : parseDaysInt(c['JUMLAH HARI SEHARUSNYA']);
      if (rekomDays !== null) {
        sumRekom += rekomDays;
        countRekom++;
      }

      const asal = formatCellValue(c['SUMBER PASIEN']) || 'Belum Diisi';
      asalMap.set(asal, (asalMap.get(asal) || 0) + 1);

      const tat = formatCellValue(c['TAT / TAT MEDIS']) || 'Belum Diisi';
      tatMap.set(tat, (tatMap.get(tat) || 0) + 1);
    });

    const pulangNormal = Math.max(0, pulangCount - under23Count);
    const avgEfektif = countEfektif > 0 ? Math.round(sumEfektif / countEfektif) : null;
    const avgRekom = countRekom > 0 ? Math.round(sumRekom / countRekom) : null;

    const topAsal = Array.from(asalMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const tatBreakdown = Array.from(tatMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);

    return {
      totalDatang,
      totalPulang,
      aktif,
      pulangCount,
      pulangNormal,
      under23Count,
      avgEfektif,
      avgRekom,
      topAsal,
      tatBreakdown,
    };
  }, [monthlyStats, scopedClients]);

  const tableClients = useMemo(() => {
    if (selectedStatus === 'ALL') return scopedClients;
    if (selectedStatus === 'DATANG') {
      return baseFilteredClients.filter((c) => {
        const inIso = toDateInputValue(getTanggalKedatanganRaw(c));
        if (!inIso || !/^\d{4}-\d{2}/.test(inIso)) return false;
        const yIn = inIso.slice(0, 4);
        const mIn = parseInt(inIso.slice(5, 7), 10) - 1;
        return (
          (selectedYear === 'ALL' || yIn === selectedYear) &&
          (selectedMonthIdx === null || mIn === selectedMonthIdx) &&
          mIn >= 0 &&
          mIn < 12
        );
      });
    }
    if (selectedStatus === 'PULANG') {
      return baseFilteredClients.filter((c) => {
        const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
        if (!outIso || !/^\d{4}-\d{2}/.test(outIso)) return false;
        const yOut = outIso.slice(0, 4);
        const mOut = parseInt(outIso.slice(5, 7), 10) - 1;
        return (
          (selectedYear === 'ALL' || yOut === selectedYear) &&
          (selectedMonthIdx === null || mOut === selectedMonthIdx) &&
          mOut >= 0 &&
          mOut < 12
        );
      });
    }
    if (selectedStatus === 'AKTIF') {
      return scopedClients.filter((c) => {
        const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
        return !(Boolean(outIso) || isClientDischarged(c));
      });
    }
    // UNDER28
    return scopedClients.filter((c) => {
      const outIso = toDateInputValue(c['TANGGAL KEPULANGAN']);
      const discharged = Boolean(outIso) || isClientDischarged(c);
      return discharged && isClientUnder28Days(c);
    });
  }, [baseFilteredClients, scopedClients, selectedStatus, selectedYear, selectedMonthIdx]);

  const durationRows = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return tableClients.map((client) => {
      const inIso = toDateInputValue(getTanggalKedatanganRaw(client));
      const outIso = toDateInputValue(client['TANGGAL KEPULANGAN']);
      const rekomIso = toDateInputValue(client['TANGGAL SEHARUSNYA PULANG']);
      const discharged = Boolean(outIso) || isClientDischarged(client);

      const rekomDays =
        inIso && rekomIso
          ? calculateDaysBetween(inIso, rekomIso)
          : parseDaysInt(client['JUMLAH HARI SEHARUSNYA']);

      const effDays =
        inIso && outIso
          ? calculateDaysBetween(inIso, outIso)
          : parseDaysInt(client['LAMA PERAWATAN']);

      const runningDays =
        !discharged && inIso ? calculateDaysBetween(inIso, todayIso) : null;

      const val28 = getClient23HariDisplay(client);
      const isUnder23 = discharged && isClientUnder28Days(client);

      let statusText = discharged ? 'DIPULANGKAN' : 'AKTIF DIRAWAT';
      let statusTone: 'green' | 'red' | 'amber' | 'purple' = discharged ? 'green' : 'purple';

      if (isUnder23) {
        statusTone = 'red';
      }

      if (discharged && rekomDays !== null && effDays !== null) {
        const diff = effDays - rekomDays;
        if (diff === 0) statusText = 'DIPULANGKAN · Tepat Rekomendasi';
        else if (diff < 0)
          statusText = `DIPULANGKAN · Lebih Cepat ${Math.abs(diff)} Hari`;
        else statusText = `DIPULANGKAN · Lewat ${diff} Hari`;
      } else if (!discharged && rekomIso) {
        if (todayIso > rekomIso) {
          const late = calculateDaysBetween(rekomIso, todayIso);
          statusText = `AKTIF · Lewat Rekomendasi ${late !== null ? `${late} Hari` : ''}`;
          statusTone = 'amber';
        } else {
          const rem = calculateDaysBetween(todayIso, rekomIso);
          statusText = `AKTIF · Sisa ${rem !== null ? `${rem} Hari` : '0 Hari'}`;
        }
      }

      return {
        client,
        rm: formatCellValue(client['NO REKAM MEDIS']) || '-',
        nama: getClientDisplayName(client) || '-',
        namaSementara: formatCellValue(client['NAMA SEMENTARA']),
        konselor: formatCellValue(client['NAMA KONSELOR']) || '-',
        tat: formatCellValue(client['TAT / TAT MEDIS']) || '-',
        asal: formatCellValue(client['SUMBER PASIEN']) || '-',
        biaya: formatCellValue(client['SUMBER BIAYA']) || '-',
        umurNum: getClientNumericAge(client),
        tglDatang: formatCellValue(getTanggalKedatanganRaw(client), true) || '-',
        tglRekom: formatCellValue(client['TANGGAL SEHARUSNYA PULANG'], true) || '-',
        jmlRekom: rekomDays !== null ? `${rekomDays} Hari` : '-',
        tglPulang: formatCellValue(client['TANGGAL KEPULANGAN'], true) || '-',
        jmlEfektif:
          effDays !== null
            ? `${effDays} Hari`
            : runningDays !== null
              ? `${runningDays} Hari (berjalan)`
              : '-',
        hari23: val28 || (discharged && effDays !== null && effDays >= 28 ? 'Aman (≥28 Hr)' : '-'),
        isUnder23,
        statusText,
        statusTone,
      };
    });
  }, [tableClients]);

  const maxMonthlyVal = useMemo(
    () =>
      Math.max(
        1,
        ...monthlyStats.map((r) => Math.max(r.datang, r.pulang, r.under23))
      ),
    [monthlyStats]
  );

  const activeFilterCount = [
    filterRm.trim(),
    filterNama.trim(),
    filterKonselor !== 'ALL' ? filterKonselor : '',
    filterTglDatang,
    filterTglPulang,
    selectedTat !== 'ALL' ? selectedTat : '',
    selectedYear !== 'ALL' ? selectedYear : '',
    selectedMonth !== 'ALL' ? selectedMonth : '',
    filterAsal !== 'ALL' ? filterAsal : '',
    filterBiaya !== 'ALL' ? filterBiaya : '',
    filterNik.trim(),
    filterOrtu.trim(),
    filterUmurKategori !== 'ALL' ? filterUmurKategori : '',
    selectedStatus !== 'ALL' ? selectedStatus : '',
  ].filter(Boolean).length;

  const hasFilter = activeFilterCount > 0;

  const resetAllFilters = () => {
    setFilterRm('');
    setFilterNama('');
    setFilterKonselor('ALL');
    setFilterTglDatang('');
    setFilterTglPulang('');
    setSelectedTat('ALL');
    setSelectedYear('ALL');
    setSelectedMonth('ALL');
    setFilterAsal('ALL');
    setFilterBiaya('ALL');
    setFilterNik('');
    setFilterOrtu('');
    setFilterUmurKategori('ALL');
    setSelectedStatus('ALL');
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Memuat laporan kedatangan &amp; kepulangan klien...
      </div>
    );
  }

  // Donut Chart geometry
  const donutTotal = Math.max(1, kpi.aktif + kpi.pulangNormal + kpi.under23Count);
  const circumference = 2 * Math.PI * 44;
  const segAktif = (kpi.aktif / donutTotal) * circumference;
  const segNormal = (kpi.pulangNormal / donutTotal) * circumference;
  const segUnder23 = (kpi.under23Count / donutTotal) * circumference;

  const activeMonth =
    hoveredMonthIdx !== null ? monthlyStats[hoveredMonthIdx] : null;

  return (
    <div className="space-y-6">
      {/* Header & Filter Pencarian Lengkap Laporan */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#5E217A] text-white flex items-center justify-center shadow-sm shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Laporan Kedatangan, Kepulangan &amp; Durasi Klien
              </h2>
              <p className="text-xs text-slate-500">
                Filter data laporan lengkap untuk menampilkan diagram dan daftar ringkasan sesuai kriteria pencarian.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold tabular-nums">
              <Filter className="w-3.5 h-3.5 text-[#5E217A]" />
              <span>{durationRows.length} Klien Tampil</span>
            </span>
            {hasFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition min-h-[36px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset ({activeFilterCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition min-h-[36px]"
            >
              <span>{showFilters ? 'Sembunyikan Filter' : 'Tampilkan Filter'}</span>
              {showFilters ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Grid Filter Pencarian Lengkap */}
        {showFilters && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 pt-3 border-t border-slate-100">
          {/* 1. No. RM */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              No. RM
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterRm}
                onChange={(e) => setFilterRm(e.target.value)}
                placeholder="Cari No. RM..."
                aria-label="Filter No. RM"
                className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl pl-8 pr-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A] font-mono"
              />
            </div>
          </div>

          {/* 2. Nama Klien */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Nama Klien
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterNama}
                onChange={(e) => setFilterNama(e.target.value)}
                placeholder="Nama KTP / Sementara..."
                aria-label="Filter Nama Klien"
                className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl pl-8 pr-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
              />
            </div>
          </div>

          {/* 3. Konselor */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Konselor
            </label>
            <select
              value={filterKonselor}
              onChange={(e) => setFilterKonselor(e.target.value)}
              aria-label="Filter Konselor Laporan"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            >
              <option value="ALL">Semua Konselor</option>
              {konselorOptions.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Tanggal Kedatangan */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tanggal Kedatangan
            </label>
            <input
              type="date"
              value={filterTglDatang}
              onChange={(e) => setFilterTglDatang(e.target.value)}
              aria-label="Filter Tanggal Kedatangan"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A] font-mono tabular-nums"
            />
          </div>

          {/* 5. Tanggal Kepulangan */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tanggal Kepulangan
            </label>
            <input
              type="date"
              value={filterTglPulang}
              onChange={(e) => setFilterTglPulang(e.target.value)}
              aria-label="Filter Tanggal Kepulangan"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A] font-mono tabular-nums"
            />
          </div>

          {/* 6. Jenis TAT */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Jenis TAT
            </label>
            <select
              value={selectedTat}
              onChange={(e) => setSelectedTat(e.target.value)}
              aria-label="Filter Jenis TAT"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            >
              <option value="ALL">Semua Jenis TAT</option>
              {tatOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {/* 7. Tahun */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tahun
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Filter Tahun Laporan"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A] tabular-nums"
            >
              <option value="ALL">Semua Tahun</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Tahun {y}
                </option>
              ))}
            </select>
          </div>

          {/* 8. Bulan */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Bulan
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Filter Bulan Laporan"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            >
              <option value="ALL">Semua Bulan</option>
              {FULL_MONTHS.map((mName, idx) => {
                const mCode = String(idx + 1).padStart(2, '0');
                return (
                  <option key={mCode} value={mCode}>
                    {mName}
                  </option>
                );
              })}
            </select>
          </div>

          {/* 9. Asal Kedatangan */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Asal Kedatangan
            </label>
            <select
              value={filterAsal}
              onChange={(e) => setFilterAsal(e.target.value)}
              aria-label="Filter Asal Kedatangan"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            >
              <option value="ALL">Semua Asal Kedatangan</option>
              {asalOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          {/* 10. Sumber Biaya */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Sumber Biaya
            </label>
            <select
              value={filterBiaya}
              onChange={(e) => setFilterBiaya(e.target.value)}
              aria-label="Filter Sumber Biaya"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            >
              <option value="ALL">Semua Sumber Biaya</option>
              {biayaOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* 11. NIK */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              NIK
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={filterNik}
              onChange={(e) => setFilterNik(e.target.value)}
              placeholder="Cari 16 digit NIK..."
              aria-label="Filter NIK"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A] font-mono tabular-nums"
            />
          </div>

          {/* 12. Nama Ayah / Ibu */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Nama Ayah / Ibu
            </label>
            <input
              type="text"
              value={filterOrtu}
              onChange={(e) => setFilterOrtu(e.target.value)}
              placeholder="Cari nama ayah atau ibu..."
              aria-label="Filter Nama Ayah atau Ibu"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            />
          </div>

          {/* 13. Umur (Dewasa atau Anak) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Kategori Umur
            </label>
            <select
              value={filterUmurKategori}
              onChange={(e) =>
                setFilterUmurKategori(e.target.value as 'ALL' | 'DEWASA' | 'ANAK')
              }
              aria-label="Filter Kategori Umur Dewasa atau Anak"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            >
              <option value="ALL">Semua Umur</option>
              <option value="DEWASA">Dewasa (≥ 18 Thn)</option>
              <option value="ANAK">Anak (&lt; 18 Thn)</option>
            </select>
          </div>

          {/* Status Perawatan */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Status Perawatan
            </label>
            <select
              value={selectedStatus}
              onChange={(e) =>
                setSelectedStatus(
                  e.target.value as 'ALL' | 'DATANG' | 'PULANG' | 'AKTIF' | 'UNDER28'
                )
              }
              aria-label="Filter Status Klien"
              className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
            >
              <option value="ALL">Semua Status</option>
              <option value="DATANG">Total Kedatangan</option>
              <option value="PULANG">Total Kepulangan</option>
              <option value="AKTIF">Aktif Dirawat</option>
              <option value="UNDER28">Pulang &lt; 28 Hari</option>
            </select>
          </div>
        </div>
        )}
      </div>

      {/* 4 Kartu Ringkasan KPI (Bisa diklik untuk memfilter tabel di bawah) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setSelectedStatus((prev) => (prev === 'DATANG' ? 'ALL' : 'DATANG'))}
          aria-pressed={selectedStatus === 'DATANG'}
          className={`text-left p-5 rounded-2xl bg-gradient-to-br from-[#8CC63F] to-[#6AAE1F] text-white shadow-sm flex items-center justify-between transition hover:opacity-95 ${
            selectedStatus === 'DATANG' ? 'ring-4 ring-[#5E217A]/60 scale-[1.01]' : ''
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white/90">
              Total Kedatangan
            </p>
            <p className="text-3xl font-extrabold mt-1 font-mono tabular-nums">
              {kpi.totalDatang}
            </p>
            <p className="mt-1.5 text-xs text-white/90">
              {selectedStatus === 'DATANG'
                ? 'Sedang ditampilkan · Klik untuk semua'
                : selectedYear === 'ALL'
                  ? 'Klik untuk tampilkan data'
                  : `Tahun ${selectedYear} · Klik lihat data`}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatus((prev) => (prev === 'PULANG' ? 'ALL' : 'PULANG'))}
          aria-pressed={selectedStatus === 'PULANG'}
          className={`text-left p-5 rounded-2xl bg-gradient-to-br from-purple-50 via-white to-purple-50/70 border shadow-sm flex items-center justify-between transition hover:border-[#5E217A] ${
            selectedStatus === 'PULANG'
              ? 'border-[#5E217A] ring-4 ring-[#5E217A]/25 scale-[1.01]'
              : 'border-purple-200'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#3E1252]">
              Total Kepulangan
            </p>
            <p className="text-3xl font-extrabold text-[#5E217A] mt-1 font-mono tabular-nums">
              {kpi.totalPulang}
            </p>
            <p className="mt-1.5 text-xs font-medium text-[#5E217A]">
              {selectedStatus === 'PULANG' ? (
                <span className="font-bold">Sedang ditampilkan · Klik untuk semua</span>
              ) : (
                <>
                  Rata-rata efektif:{' '}
                  <span className="font-bold">
                    {kpi.avgEfektif !== null ? `${kpi.avgEfektif} Hari` : '-'}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#5E217A] text-white flex items-center justify-center shadow-sm shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatus((prev) => (prev === 'AKTIF' ? 'ALL' : 'AKTIF'))}
          aria-pressed={selectedStatus === 'AKTIF'}
          className={`text-left p-5 rounded-2xl bg-gradient-to-br from-amber-50 via-white to-orange-50 border shadow-sm flex items-center justify-between transition hover:border-amber-400 ${
            selectedStatus === 'AKTIF'
              ? 'border-amber-500 ring-4 ring-amber-400/30 scale-[1.01]'
              : 'border-amber-200'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Aktif Dirawat
            </p>
            <p className="text-3xl font-extrabold text-amber-700 mt-1 font-mono tabular-nums">
              {kpi.aktif}
            </p>
            <p className="mt-1.5 text-xs font-medium text-amber-700">
              {selectedStatus === 'AKTIF' ? (
                <span className="font-bold">Sedang ditampilkan · Klik untuk semua</span>
              ) : (
                <>
                  Rata-rata rekom:{' '}
                  <span className="font-bold">
                    {kpi.avgRekom !== null ? `${kpi.avgRekom} Hari` : '-'}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
            <HeartPulse className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatus((prev) => (prev === 'UNDER28' ? 'ALL' : 'UNDER28'))}
          aria-pressed={selectedStatus === 'UNDER28'}
          className={`text-left p-5 rounded-2xl bg-gradient-to-br from-rose-50 via-white to-pink-50 border shadow-sm flex items-center justify-between transition hover:border-rose-400 ${
            selectedStatus === 'UNDER28'
              ? 'border-rose-600 ring-4 ring-rose-500/25 scale-[1.01]'
              : 'border-rose-200'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-800">
              Pulang &lt; 28 Hari
            </p>
            <p className="text-3xl font-extrabold text-rose-700 mt-1 font-mono tabular-nums">
              {kpi.under23Count}
            </p>
            <p className="mt-1.5 text-xs font-medium text-rose-700">
              {selectedStatus === 'UNDER28' ? (
                <span className="font-bold">Sedang ditampilkan · Klik untuk semua</span>
              ) : kpi.pulangCount > 0 ? (
                `${Math.round((kpi.under23Count / kpi.pulangCount) * 100)}% dari klien pulang`
              ) : (
                'Belum ada data pulang'
              )}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* Tabel Ringkasan Durasi Kedatangan, Rekomendasi & Kepulangan (Tepat di bawah 4 kotak KPI) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Ringkasan Durasi Kedatangan, Rekomendasi &amp; Kepulangan
              </h3>
              {selectedStatus !== 'ALL' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#5E217A] text-white text-[11px] font-bold">
                  {selectedStatus === 'DATANG'
                    ? 'Total Kedatangan'
                    : selectedStatus === 'PULANG'
                      ? 'Total Kepulangan'
                      : selectedStatus === 'AKTIF'
                        ? 'Aktif Dirawat'
                        : 'Pulang < 28 Hari'}
                  <button
                    type="button"
                    onClick={() => setSelectedStatus('ALL')}
                    className="ml-0.5 underline font-normal hover:text-purple-200"
                  >
                    Tampilkan semua
                  </button>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Data ini disinkronkan langsung dengan tab &ldquo;Ringkasan Durasi &amp; Pulang&rdquo; pada Google Spreadsheet.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {durationRows.length} klien
          </span>
        </div>

        <div className="overflow-x-auto max-h-[55vh] overflow-y-auto">
          <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
            <thead className="sticky top-0 z-10 bg-slate-800 text-white">
              <tr>
                <th className="py-3 px-3 text-center">No</th>
                <th className="py-3 px-3">No. RM</th>
                <th className="py-3 px-3">Nama Klien</th>
                <th className="py-3 px-3">Umur</th>
                <th className="py-3 px-3">Konselor</th>
                <th className="py-3 px-3">TAT</th>
                <th className="py-3 px-3">Asal &amp; Biaya</th>
                <th className="py-3 px-3 text-center bg-[#6AAE1F]">Tgl Kedatangan</th>
                <th className="py-3 px-3 text-center bg-[#5E217A]">Tgl Rekomendasi</th>
                <th className="py-3 px-3 text-center bg-[#5E217A]">Jml Rekomendasi</th>
                <th className="py-3 px-3 text-center bg-[#3E1252]">Tgl Kepulangan</th>
                <th className="py-3 px-3 text-center bg-[#6AAE1F]">Jml Hari Efektif</th>
                <th className="py-3 px-3 text-center bg-amber-700">28 Hari</th>
                <th className="py-3 px-3">Status Durasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {durationRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-8 text-center text-slate-400">
                    Tidak ada data klien pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                durationRows.map((r, idx) => {
                  const canViewDetail = isSuperAdmin || canEditClient(r.client);
                  const badgeTone =
                    r.statusTone === 'red'
                      ? 'bg-rose-100 text-rose-800'
                      : r.statusTone === 'amber'
                        ? 'bg-amber-100 text-amber-900'
                        : r.statusTone === 'green'
                          ? 'bg-[#8CC63F]/20 text-[#3E1252]'
                          : 'bg-purple-100 text-[#5E217A]';
                  return (
                    <tr
                      key={`${r.rm}-${r.nama}-${idx}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                        {r.rm}
                      </td>
                      <td className="py-2.5 px-3">
                        {canViewDetail ? (
                          <button
                            type="button"
                            onClick={() => onSelectClient(r.client)}
                            className="font-semibold text-nawasena-700 hover:underline text-left"
                          >
                            {r.nama}
                          </button>
                        ) : (
                          <span className="font-semibold text-slate-700">{r.nama}</span>
                        )}
                        {r.namaSementara && r.namaSementara !== r.nama && (
                          <span className="block text-[10px] text-slate-400">
                            Awal: {r.namaSementara}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 tabular-nums">
                        {r.umurNum !== null ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="font-mono font-semibold">{r.umurNum} Thn</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                r.umurNum < 18
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {r.umurNum < 18 ? 'Anak' : 'Dewasa'}
                            </span>
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{r.konselor}</td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium">{r.tat}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        <span className="block text-slate-700 font-medium">{r.asal}</span>
                        <span className="block text-[10px] text-slate-500">{r.biaya}</span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-semibold text-[#6AAE1F] bg-[#8CC63F]/10 tabular-nums">
                        {r.tglDatang}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-[#5E217A] bg-purple-50/50 tabular-nums">
                        {r.tglRekom}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-[#5E217A] bg-purple-50/50 tabular-nums">
                        {r.jmlRekom}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-semibold text-[#3E1252] bg-purple-100/40 tabular-nums">
                        {r.tglPulang}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-[#6AAE1F] bg-[#8CC63F]/10 tabular-nums">
                        {r.jmlEfektif}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-mono font-bold tabular-nums ${
                          r.isUnder23
                            ? 'bg-rose-100 text-rose-800'
                            : 'text-slate-600'
                        }`}
                      >
                        {r.hari23}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold ${badgeTone}`}
                        >
                          {r.statusText}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Header Grafik & Diagram (Bisa disembunyikan / ditampilkan) */}
      <section className="space-y-4">
        <div className="bg-white px-4 sm:px-5 py-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#8CC63F]/15 text-[#6AAE1F] flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Grafik &amp; Diagram Laporan
              </h3>
              <p className="text-[11px] text-slate-500">
                Grafik bulanan kedatangan vs kepulangan, status 28 hari, top asal, dan jenis TAT.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCharts((v) => !v)}
            aria-expanded={showCharts}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition min-h-[36px]"
          >
            <span>{showCharts ? 'Sembunyikan Grafik' : 'Tampilkan Grafik'}</span>
            {showCharts ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {showCharts && (
        <div className="space-y-6">
      {/* Bar Chart Kedatangan vs Kepulangan + Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Grouped Bar Chart 12 Bulan */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#8CC63F]/15 text-[#6AAE1F] flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Grafik Bulanan Kedatangan vs Kepulangan ({selectedYear === 'ALL' ? 'Semua Tahun' : selectedYear})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Arahkan kursor atau ketuk kolom bulan untuk melihat detail angka per bulan
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[#6AAE1F]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#8CC63F]" />
                Kedatangan
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#5E217A]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#5E217A]" />
                Kepulangan
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                Pulang &lt; 28 Hr
              </span>
            </div>
          </div>

          {activeMonth && (
            <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">{activeMonth.fullName}</span>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-[#6AAE1F] font-bold">
                  Datang: {activeMonth.datang}
                </span>
                <span className="text-[#5E217A] font-bold">
                  Pulang: {activeMonth.pulang}
                </span>
                <span className="text-rose-700 font-bold">
                  &lt; 28 Hr: {activeMonth.under23}
                </span>
                <span className="text-slate-600 font-semibold">
                  Selisih: {activeMonth.datang - activeMonth.pulang >= 0 ? '+' : ''}
                  {activeMonth.datang - activeMonth.pulang}
                </span>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <div className="min-w-[600px] pt-4">
              <div className="relative h-56 flex items-end gap-2 border-b border-l border-slate-200 pl-8 pb-1 pr-2">
                {/* Y-Axis gridlines */}
                {[1, 0.75, 0.5, 0.25, 0].map((ratio) => {
                  const tickVal = Math.round(maxMonthlyVal * ratio);
                  return (
                    <div
                      key={ratio}
                      style={{ bottom: `${ratio * 100}%` }}
                      className="absolute left-0 right-0 border-t border-dashed border-slate-100 pointer-events-none flex items-center"
                    >
                      <span className="text-[10px] font-mono text-slate-400 -translate-y-1/2 bg-white pr-1 w-7 text-right">
                        {tickVal}
                      </span>
                    </div>
                  );
                })}

                {monthlyStats.map((m) => {
                  const hDatang = m.datang > 0 ? Math.max(6, Math.round((m.datang / maxMonthlyVal) * 100)) : 0;
                  const hPulang = m.pulang > 0 ? Math.max(6, Math.round((m.pulang / maxMonthlyVal) * 100)) : 0;
                  const hUnder23 = m.under23 > 0 ? Math.max(6, Math.round((m.under23 / maxMonthlyVal) * 100)) : 0;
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
                      <div className="flex flex-col items-center justify-end h-full w-3.5">
                        {m.datang > 0 && (
                          <span className="text-[9px] font-bold text-[#6AAE1F] font-mono mb-0.5">
                            {m.datang}
                          </span>
                        )}
                        <div
                          style={{ height: `${hDatang || 2}%` }}
                          className={`w-full rounded-t-sm transition-all ${
                            m.datang > 0 ? 'bg-[#8CC63F]' : 'bg-slate-200/70'
                          }`}
                        />
                      </div>
                      <div className="flex flex-col items-center justify-end h-full w-3.5">
                        {m.pulang > 0 && (
                          <span className="text-[9px] font-bold text-[#5E217A] font-mono mb-0.5">
                            {m.pulang}
                          </span>
                        )}
                        <div
                          style={{ height: `${hPulang || 2}%` }}
                          className={`w-full rounded-t-sm transition-all ${
                            m.pulang > 0 ? 'bg-[#5E217A]' : 'bg-slate-200/70'
                          }`}
                        />
                      </div>
                      <div className="flex flex-col items-center justify-end h-full w-2.5">
                        {m.under23 > 0 && (
                          <span className="text-[9px] font-bold text-rose-700 font-mono mb-0.5">
                            {m.under23}
                          </span>
                        )}
                        <div
                          style={{ height: `${hUnder23 || 2}%` }}
                          className={`w-full rounded-t-sm transition-all ${
                            m.under23 > 0 ? 'bg-rose-500' : 'bg-transparent'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2 pl-8 pr-2 pt-2">
                {monthlyStats.map((m) => (
                  <div
                    key={m.shortName}
                    className={`flex-1 text-center text-[11px] font-semibold ${
                      hoveredMonthIdx === m.idx ? 'text-nawasena-700 font-bold' : 'text-slate-600'
                    }`}
                  >
                    {m.shortName}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Donut Chart Status Kepulangan & 28 Hari */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-[#5E217A] flex items-center justify-center">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Diagram Status &amp; Indikator 28 Hari
              </h3>
              <p className="text-[11px] text-slate-500">
                Total {scopedClients.length} klien pada filter saat ini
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
                      stroke="#8CC63F"
                      strokeWidth="16"
                      strokeDasharray={`${segAktif} ${circumference}`}
                      strokeDashoffset={0}
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="44"
                      fill="none"
                      stroke="#5E217A"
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
                      strokeDasharray={`${segUnder23} ${circumference}`}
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
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#8CC63F]/10">
              <span className="inline-flex items-center gap-2 font-medium text-[#3E1252]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#8CC63F]" />
                Aktif Dirawat
              </span>
              <span className="font-mono font-bold text-[#3E1252] tabular-nums">
                {kpi.aktif} ({Math.round((kpi.aktif / donutTotal) * 100)}%)
              </span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-purple-50/70">
              <span className="inline-flex items-center gap-2 font-medium text-[#3E1252]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5E217A]" />
                Pulang &ge; 28 Hari
              </span>
              <span className="font-mono font-bold text-[#3E1252] tabular-nums">
                {kpi.pulangNormal} ({Math.round((kpi.pulangNormal / donutTotal) * 100)}%)
              </span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-rose-50/70">
              <span className="inline-flex items-center gap-2 font-medium text-rose-900">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                Pulang &lt; 28 Hari
              </span>
              <span className="font-mono font-bold text-rose-900 tabular-nums">
                {kpi.under23Count} ({Math.round((kpi.under23Count / donutTotal) * 100)}%)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Distribusi Asal Kedatangan & Jenis TAT */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#6AAE1F]" />
            <h3 className="text-sm font-bold text-slate-900">
              Top Asal Kedatangan Klien
            </h3>
          </div>
          {kpi.topAsal.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">Belum ada data asal kedatangan.</p>
          ) : (
            <div className="space-y-2.5">
              {kpi.topAsal.map((item) => {
                const maxC = Math.max(1, kpi.topAsal[0].count);
                const pct = Math.round((item.count / Math.max(1, scopedClients.length)) * 100);
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700 truncate">{item.label}</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(4, Math.round((item.count / maxC) * 100))}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#8CC63F] to-[#6AAE1F]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#5E217A]" />
            <h3 className="text-sm font-bold text-slate-900">
              Distribusi Jenis TAT &amp; Durasi Rata-Rata
            </h3>
          </div>
          {kpi.tatBreakdown.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">Belum ada data TAT.</p>
          ) : (
            <div className="space-y-2.5">
              {kpi.tatBreakdown.map((item) => {
                const maxT = Math.max(1, kpi.tatBreakdown[0].count);
                const pct = Math.round((item.count / Math.max(1, scopedClients.length)) * 100);
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700 truncate">{item.label}</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(4, Math.round((item.count / maxT) * 100))}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#5E217A] to-[#3E1252]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
        </div>
        )}
      </section>
    </div>
  );
};
