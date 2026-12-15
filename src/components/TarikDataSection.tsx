import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  Loader2,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ALL_55_COLUMNS,
  BULAN_OPTIONS,
  ClientRecord,
  SUMBER_PASIEN_OPTIONS,
  TAT_OPTIONS,
  TEMPLATE_SINGKAT_HEADERS,
} from '../types/client';
import { generateMonthlyReport, MonthlyReportResponse } from '../services/api';
import {
  calculateAgeFromBirthDate,
  formatCellValue,
  getClientColumnValue,
  getMonthNameFromDate,
  getTanggalKedatanganRaw,
  isAffirmative,
  toDateInputValue,
} from '../utils/helpers';

type GroupByOption =
  | 'NONE'
  | 'BULAN'
  | 'SUMBER PASIEN'
  | 'TAT / TAT MEDIS'
  | 'USIA'
  | 'JENIS PERAWATAN'
  | 'NAMA KONSELOR'
  | 'BARU / RAWAT ULANG'
  | 'KABUPATEN';

const GROUP_BY_OPTIONS: ReadonlyArray<{ value: GroupByOption; label: string }> = [
  { value: 'NONE', label: 'Tidak Dikelompokkan' },
  { value: 'BULAN', label: 'Bulan' },
  { value: 'SUMBER PASIEN', label: 'Asal Kedatangan' },
  { value: 'TAT / TAT MEDIS', label: 'TAT / TAT MEDIS' },
  { value: 'USIA', label: 'Usia (Dewasa / Dibawah Umur)' },
  { value: 'JENIS PERAWATAN', label: 'Jenis Perawatan' },
  { value: 'NAMA KONSELOR', label: 'Nama Konselor' },
  { value: 'BARU / RAWAT ULANG', label: 'Baru / Rawat Ulang' },
  { value: 'KABUPATEN', label: 'Kabupaten' },
];

type UsiaFilterOption = '' | 'DEWASA' | 'DIBAWAH_UMUR';

interface TarikDataSectionProps {
  clients: ClientRecord[];
  isLoading: boolean;
  onNotify: (message: string) => void;
}

function sanitizeFileSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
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

function getClientUsiaGroup(client: ClientRecord): 'Dewasa' | 'Dibawah Umur' | 'Belum Diisi' {
  const age = getClientNumericAge(client);
  if (age === null) return 'Belum Diisi';
  return age < 18 ? 'Dibawah Umur' : 'Dewasa';
}

function getClientResolvedBulan(client: ClientRecord): string {
  const direct = String(client['BULAN'] ?? '').trim();
  if (direct) return direct;
  const iso = toDateInputValue(getTanggalKedatanganRaw(client));
  return iso ? getMonthNameFromDate(iso) : '';
}

function getGroupLabel(client: ClientRecord, groupBy: GroupByOption): string {
  if (groupBy === 'NONE') return '';
  if (groupBy === 'USIA') {
    return getClientUsiaGroup(client);
  }
  if (groupBy === 'BULAN') {
    return getClientResolvedBulan(client) || 'Belum Diisi';
  }
  if (groupBy === 'BARU / RAWAT ULANG') {
    const isBaru = isAffirmative(client['BARU']);
    const isUlang = isAffirmative(client['RAWAT ULANG']);
    if (isBaru && isUlang) return 'Baru & Rawat Ulang';
    if (isBaru) return 'Baru';
    if (isUlang) return 'Rawat Ulang';
    return 'Belum Diisi';
  }
  const val = getClientColumnValue(client, groupBy);
  return val || 'Belum Diisi';
}

export const TarikDataSection: React.FC<TarikDataSectionProps> = ({
  clients,
  isLoading,
  onNotify,
}) => {
  const allHeaderKeys = useMemo(() => ALL_55_COLUMNS.map((c) => c.key), []);
  const dateHeaderSet = useMemo(
    () => new Set(ALL_55_COLUMNS.filter((c) => c.isDate).map((c) => c.key)),
    []
  );

  // Filter Cepat Terstruktur (Bulan, Asal Kedatangan, TAT, Usia) + Pencarian Kata Kunci
  const [filterBulan, setFilterBulan] = useState<string>('');
  const [filterAsal, setFilterAsal] = useState<string>('');
  const [filterTat, setFilterTat] = useState<string>('');
  const [filterUsia, setFilterUsia] = useState<UsiaFilterOption>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pilih Header yang Mau Di-download
  const [checkedHeaders, setCheckedHeaders] = useState<string[]>(() => [...allHeaderKeys]);
  const [showHeaderChecklist, setShowHeaderChecklist] = useState<boolean>(true);

  // Pengelompokan
  const [groupBy, setGroupBy] = useState<GroupByOption>('NONE');

  // Laporan Bulanan (Apps Script buatLaporan)
  const currentBulan = useMemo(() => {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    return getMonthNameFromDate(iso) || 'Januari';
  }, []);
  const [reportBulan, setReportBulan] = useState<string>(currentBulan);
  const [reportTahun, setReportTahun] = useState<string>(() => String(new Date().getFullYear()));
  const [isGeneratingReport, setIsGeneratingReport] = useState<'pdf' | 'excel' | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportResult, setReportResult] = useState<{
    key: string;
    data: MonthlyReportResponse;
  } | null>(null);

  const selectedHeaderCols = useMemo(
    () => allHeaderKeys.filter((key) => checkedHeaders.includes(key)),
    [allHeaderKeys, checkedHeaders]
  );

  const asalKedatanganOptions = useMemo(() => {
    const seen = new Map<string, string>();
    SUMBER_PASIEN_OPTIONS.forEach((opt) => {
      seen.set(opt.toLowerCase(), opt);
    });
    clients.forEach((client) => {
      const val = getClientColumnValue(client, 'SUMBER PASIEN');
      if (val && !seen.has(val.toLowerCase())) {
        seen.set(val.toLowerCase(), val);
      }
    });
    return Array.from(seen.values());
  }, [clients]);

  const hasActiveFilters = Boolean(
    filterBulan || filterAsal || filterTat || filterUsia || searchQuery.trim() || groupBy !== 'NONE'
  );

  const handleResetQuickFilters = () => {
    setFilterBulan('');
    setFilterAsal('');
    setFilterTat('');
    setFilterUsia('');
    setSearchQuery('');
    setGroupBy('NONE');
  };

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return clients.filter((client) => {
      if (filterBulan) {
        const clientBulan = getClientResolvedBulan(client).toLowerCase();
        if (clientBulan !== filterBulan.toLowerCase()) return false;
      }

      if (filterAsal) {
        const clientAsal = getClientColumnValue(client, 'SUMBER PASIEN').toLowerCase();
        if (clientAsal !== filterAsal.toLowerCase()) return false;
      }

      if (filterTat) {
        const clientTat = getClientColumnValue(client, 'TAT / TAT MEDIS').toUpperCase();
        if (clientTat !== filterTat.toUpperCase()) return false;
      }

      if (filterUsia) {
        const usiaGroup = getClientUsiaGroup(client);
        if (filterUsia === 'DEWASA' && usiaGroup !== 'Dewasa') return false;
        if (filterUsia === 'DIBAWAH_UMUR' && usiaGroup !== 'Dibawah Umur') return false;
      }

      if (q) {
        const haystack = [
          getClientColumnValue(client, 'NAMA LENGKAP'),
          getClientColumnValue(client, 'NAMA SEMENTARA'),
          getClientColumnValue(client, 'NO REKAM MEDIS'),
          getClientColumnValue(client, 'SUMBER PASIEN'),
          getClientColumnValue(client, 'TAT / TAT MEDIS'),
          getClientColumnValue(client, 'JENIS PERAWATAN'),
          getClientColumnValue(client, 'PJ PENJEMPUTAN'),
          getClientColumnValue(client, 'NAMA KONSELOR'),
          getClientColumnValue(client, 'ASST. KONSELOR'),
          getClientColumnValue(client, 'ALAMAT RUMAH'),
          getClientColumnValue(client, 'KABUPATEN'),
          toDateInputValue(getTanggalKedatanganRaw(client)),
          formatCellValue(getTanggalKedatanganRaw(client), true),
          toDateInputValue(client['TANGGAL KEPULANGAN']),
          formatCellValue(client['TANGGAL KEPULANGAN'], true),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [clients, filterBulan, filterAsal, filterTat, filterUsia, searchQuery]);

  const groupedSections = useMemo(() => {
    if (groupBy === 'NONE') {
      return [{ groupName: '', items: filteredClients }];
    }

    const map = new Map<string, ClientRecord[]>();
    filteredClients.forEach((client) => {
      const label = getGroupLabel(client, groupBy);
      const arr = map.get(label) || [];
      arr.push(client);
      map.set(label, arr);
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'id'))
      .map(([groupName, items]) => ({ groupName, items }));
  }, [filteredClients, groupBy]);

  const activeFilterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (filterBulan) parts.push(`Bulan: ${filterBulan}`);
    if (filterAsal) parts.push(`Asal: ${filterAsal}`);
    if (filterTat) parts.push(`TAT: ${filterTat}`);
    if (filterUsia) {
      parts.push(`Usia: ${filterUsia === 'DEWASA' ? 'Dewasa' : 'Dibawah Umur'}`);
    }
    if (searchQuery.trim()) parts.push(`Cari: ${searchQuery.trim()}`);
    return parts.length > 0 ? parts.join(' · ') : 'Semua Data';
  }, [filterBulan, filterAsal, filterTat, filterUsia, searchQuery]);

  const buildDownloadFileBase = () => {
    const segments: string[] = [];
    if (filterBulan) segments.push(sanitizeFileSegment(filterBulan));
    if (filterAsal) segments.push(sanitizeFileSegment(filterAsal));
    if (filterTat) segments.push(sanitizeFileSegment(filterTat));
    if (filterUsia) segments.push(filterUsia === 'DEWASA' ? 'Dewasa' : 'Dibawah_Umur');
    if (searchQuery.trim()) segments.push(sanitizeFileSegment(searchQuery.trim()));
    if (segments.length === 0) {
      segments.push(groupBy !== 'NONE' ? sanitizeFileSegment(groupBy) : 'Semua_Data');
    }
    const bulanPart = filterBulan
      ? sanitizeFileSegment(filterBulan)
      : sanitizeFileSegment(reportBulan || 'SemuaBulan');
    const tahunPart = sanitizeFileSegment(reportTahun || String(new Date().getFullYear()));
    return `TarikData_${segments.join('_')}_${bulanPart}_${tahunPart}`;
  };

  const handleToggleHeader = (headerKey: string) => {
    setCheckedHeaders((prev) =>
      prev.includes(headerKey) ? prev.filter((k) => k !== headerKey) : [...prev, headerKey]
    );
  };

  const handleDownloadExcel = () => {
    if (selectedHeaderCols.length === 0) {
      onNotify('Pilih minimal 1 header kolom sebelum mengunduh Excel.');
      return;
    }
    if (filteredClients.length === 0) {
      onNotify('Tidak ada data klien yang sesuai dengan filter untuk diunduh.');
      return;
    }

    const matrix: Array<Array<string | number>> = [selectedHeaderCols];

    groupedSections.forEach((sec) => {
      sec.items.forEach((client) => {
        matrix.push(
          selectedHeaderCols.map((colKey) => {
            const raw = getClientColumnValue(client, colKey);
            return dateHeaderSet.has(colKey) ? formatCellValue(raw, true) || raw : raw;
          })
        );
      });

      if (groupBy !== 'NONE') {
        const subtotalRow = selectedHeaderCols.map((_, idx) => {
          if (idx === 0) return `Subtotal ${sec.groupName}`;
          if (idx === 1 || selectedHeaderCols.length === 1) return `${sec.items.length} klien`;
          return '';
        });
        if (selectedHeaderCols.length === 1) {
          subtotalRow[0] = `Subtotal ${sec.groupName}: ${sec.items.length} klien`;
        }
        matrix.push(subtotalRow);
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(matrix);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Tarik Data');
    const fileName = `${buildDownloadFileBase()}.xlsx`;
    XLSX.writeFile(wb, fileName);
    onNotify(`File ${fileName} berhasil diunduh (${selectedHeaderCols.length} kolom, ${filteredClients.length} data).`);
  };

  const handleDownloadPdf = () => {
    if (selectedHeaderCols.length === 0) {
      onNotify('Pilih minimal 1 header kolom sebelum mengunduh PDF.');
      return;
    }
    if (filteredClients.length === 0) {
      onNotify('Tidak ada data klien yang sesuai dengan filter untuk diunduh.');
      return;
    }

    const useLandscape = selectedHeaderCols.length > 5;
    const doc = new jsPDF({
      orientation: useLandscape ? 'landscape' : 'portrait',
      unit: 'pt',
      format: selectedHeaderCols.length > 18 ? 'a3' : 'a4',
    });

    doc.setFontSize(12);
    doc.text('Yayasan Rehabilitasi Nawasena Arsa Indonesia — Tarik Data Klien', 32, 30);
    doc.setFontSize(8.5);
    const groupInfo = groupBy !== 'NONE' ? `Kelompok: ${groupBy}` : 'Tanpa Pengelompokan';
    doc.text(
      `${activeFilterSummaryText} · ${groupInfo} · Total: ${filteredClients.length} klien · ${selectedHeaderCols.length} kolom`,
      32,
      45
    );

    const bodyRows: Array<Array<string>> = [];
    const subtotalRowIndices = new Set<number>();

    groupedSections.forEach((sec) => {
      sec.items.forEach((client) => {
        bodyRows.push(
          selectedHeaderCols.map((colKey) => {
            const raw = getClientColumnValue(client, colKey);
            return (dateHeaderSet.has(colKey) ? formatCellValue(raw, true) || raw : raw) || '-';
          })
        );
      });

      if (groupBy !== 'NONE') {
        subtotalRowIndices.add(bodyRows.length);
        const subtotalRow = selectedHeaderCols.map((_, idx) => {
          if (selectedHeaderCols.length === 1) {
            return `Subtotal ${sec.groupName}: ${sec.items.length} klien`;
          }
          if (idx === 0) return `Subtotal ${sec.groupName}`;
          if (idx === 1) return `${sec.items.length} klien`;
          return '';
        });
        bodyRows.push(subtotalRow);
      }
    });

    autoTable(doc, {
      startY: 56,
      head: [selectedHeaderCols],
      body: bodyRows,
      margin: { left: 24, right: 24, bottom: 24 },
      styles: {
        fontSize: selectedHeaderCols.length > 15 ? 5.5 : 7.5,
        cellPadding: 3,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [13, 148, 136],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && subtotalRowIndices.has(hookData.row.index)) {
          hookData.cell.styles.fillColor = [240, 253, 250];
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.textColor = [17, 94, 89];
        }
      },
    });

    const fileName = `${buildDownloadFileBase()}.pdf`;
    doc.save(fileName);
    onNotify(`File ${fileName} berhasil diunduh (${selectedHeaderCols.length} kolom, ${filteredClients.length} data).`);
  };

  const triggerDownloadUrl = (url: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (fileName) a.setAttribute('download', fileName);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleMonthlyReportAction = async (targetType: 'pdf' | 'excel') => {
    const cacheKey = `${reportBulan}_${reportTahun.trim()}`;
    if (reportResult && reportResult.key === cacheKey) {
      const targetUrl =
        targetType === 'pdf' ? reportResult.data.pdfUrl : reportResult.data.excelUrl;
      const targetName =
        targetType === 'pdf'
          ? reportResult.data.pdfFileName || `Laporan_${reportBulan}_${reportTahun}.pdf`
          : reportResult.data.excelFileName || `Laporan_${reportBulan}_${reportTahun}.xlsx`;
      if (targetUrl) {
        triggerDownloadUrl(targetUrl, targetName);
        return;
      }
    }

    setReportError(null);
    setIsGeneratingReport(targetType);
    try {
      const res = await generateMonthlyReport(reportBulan, reportTahun.trim() || '2026');
      setReportResult({ key: cacheKey, data: res });
      const targetUrl = targetType === 'pdf' ? res.pdfUrl : res.excelUrl;
      const targetName =
        targetType === 'pdf'
          ? res.pdfFileName || `Laporan_${reportBulan}_${reportTahun}.pdf`
          : res.excelFileName || `Laporan_${reportBulan}_${reportTahun}.xlsx`;
      if (targetUrl) {
        triggerDownloadUrl(targetUrl, targetName);
      }
      onNotify(
        `Laporan ${reportBulan} ${reportTahun} (PDF & Excel) berhasil dibuat di Google Drive.`
      );
    } catch (err) {
      setReportError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat laporan bulanan PDF & Excel melalui Apps Script.'
      );
    } finally {
      setIsGeneratingReport(null);
    }
  };

  return (
    <section
      aria-labelledby="tarik-data-heading"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
    >
      {/* Header Section TARIK DATA */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-nawasena-600 text-white flex items-center justify-center shrink-0">
            <Filter className="w-5 h-5" />
          </div>
          <div>
            <h2 id="tarik-data-heading" className="text-base font-bold text-slate-900">
              TARIK DATA &amp; Laporan Bulanan
            </h2>
            <p className="text-xs text-slate-500">
              Filter cepat berdasarkan header, pilih kolom unduhan, kelompokkan data, lalu unduh Excel / PDF atau buat Laporan Bulanan ke Drive.
            </p>
          </div>
        </div>
        <span className="text-xs font-mono tabular-nums font-semibold text-nawasena-700">
          {filteredClients.length} / {clients.length} data cocok · {selectedHeaderCols.length} kolom dipilih
        </span>
      </div>

      <div className="p-5 space-y-5">
        {/* Baris 1: Pengelompokan & Filter Cepat (Bulan, Asal Kedatangan, TAT, Usia) + Pencarian */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              Filter Cepat &amp; Pengelompokan Data Klien
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetQuickFilters}
                className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition"
              >
                Reset Semua Filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="td-filter-bulan"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Bulan
              </label>
              <select
                id="td-filter-bulan"
                value={filterBulan}
                onChange={(e) => setFilterBulan(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
              >
                <option value="">-- Semua Bulan --</option>
                {BULAN_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="td-filter-asal"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Asal Kedatangan
              </label>
              <select
                id="td-filter-asal"
                value={filterAsal}
                onChange={(e) => setFilterAsal(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
              >
                <option value="">-- Semua Asal Kedatangan --</option>
                {asalKedatanganOptions.map((asal) => (
                  <option key={asal} value={asal}>
                    {asal}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="td-filter-tat"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                TAT / TAT Medis
              </label>
              <select
                id="td-filter-tat"
                value={filterTat}
                onChange={(e) => setFilterTat(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
              >
                <option value="">-- Semua TAT --</option>
                {TAT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="td-filter-usia"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Usia
              </label>
              <select
                id="td-filter-usia"
                value={filterUsia}
                onChange={(e) => setFilterUsia(e.target.value as UsiaFilterOption)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
              >
                <option value="">-- Semua Usia --</option>
                <option value="DEWASA">Dewasa (≥ 18 Tahun)</option>
                <option value="DIBAWAH_UMUR">Dibawah Umur (&lt; 18 Tahun)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-0.5">
            <div className="md:col-span-6">
              <label
                htmlFor="td-search-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Pencarian Kata Kunci (Opsional)
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="td-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari Nama Klien, No. RM, Jenis Perawatan, PJ, Konselor, Kabupaten..."
                  className="w-full pl-8 pr-3.5 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                />
              </div>
            </div>

            <div className="md:col-span-6">
              <label
                htmlFor="td-group-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kelompokkan &amp; Hitung Subtotal Berdasarkan
              </label>
              <div className="relative">
                <Layers className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="td-group-select"
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value as GroupByOption)}
                  className="w-full pl-8 pr-3.5 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                >
                  {GROUP_BY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Baris 2: Pilih Header yang Mau Di-download */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setShowHeaderChecklist((prev) => !prev)}
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 hover:text-nawasena-700"
            >
              <SlidersHorizontal className="w-4 h-4 text-nawasena-600" />
              <span>
                Pilih Header yang Di-download ({selectedHeaderCols.length}/{allHeaderKeys.length})
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCheckedHeaders([...allHeaderKeys])}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition whitespace-nowrap shrink-0"
              >
                Pilih Semua
              </button>
              <button
                type="button"
                onClick={() => setCheckedHeaders([])}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg transition whitespace-nowrap shrink-0"
              >
                Kosongkan
              </button>
              <button
                type="button"
                onClick={() => setCheckedHeaders([...allHeaderKeys])}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-nawasena-800 bg-nawasena-50 border border-teal-200 hover:bg-nawasena-100 rounded-lg transition whitespace-nowrap shrink-0"
              >
                Template Lengkap ({allHeaderKeys.length} kolom)
              </button>
              <button
                type="button"
                onClick={() => setCheckedHeaders([...TEMPLATE_SINGKAT_HEADERS])}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition whitespace-nowrap shrink-0"
              >
                Template Singkat (7 kolom)
              </button>
            </div>
          </div>

          {showHeaderChecklist && (
            <div className="p-3.5 max-h-52 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 bg-white">
              {allHeaderKeys.map((headerKey) => {
                const isChecked = checkedHeaders.includes(headerKey);
                return (
                  <label
                    key={headerKey}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer transition select-none ${
                      isChecked
                        ? 'border-nawasena-500 bg-nawasena-50/70 text-nawasena-900 font-semibold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleHeader(headerKey)}
                      className="w-3.5 h-3.5 text-nawasena-600 rounded border-slate-300 focus:ring-nawasena-500 shrink-0"
                    />
                    <span className="truncate" title={headerKey}>
                      {headerKey}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Baris 3: Download Tarik Data + Laporan Bulanan */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          {/* Panel Download Tarik Data */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                Download Hasil Tarik Data (Sesuai Filter &amp; Kolom Tercentang)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono truncate">
                Nama file: {buildDownloadFileBase()}.xlsx / .pdf
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isLoading || filteredClients.length === 0 || selectedHeaderCols.length === 0}
                onClick={handleDownloadExcel}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Excel</span>
              </button>
              <button
                type="button"
                disabled={isLoading || filteredClients.length === 0 || selectedHeaderCols.length === 0}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
            </div>
          </div>

          {/* Panel Laporan Bulanan (Apps Script buatLaporan) */}
          <div className="p-4 rounded-xl border border-teal-200 bg-nawasena-50/50 space-y-3">
            <div>
              <h3 className="text-xs font-bold text-nawasena-900">
                Laporan Bulanan Resmi (Simpan ke Drive &amp; Unduh 2 File)
              </h3>
              <p className="text-[11px] text-nawasena-800/80 mt-0.5">
                Menghasilkan <strong>Laporan_Bulan_Tahun.pdf</strong> &amp; <strong>.xlsx</strong> (seluruh kolom) di Google Drive.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Bulan Laporan"
                value={reportBulan}
                onChange={(e) => setReportBulan(e.target.value)}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
              >
                <option value="Semua">-- Semua Bulan --</option>
                {BULAN_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <input
                aria-label="Tahun Laporan"
                type="number"
                min={2020}
                max={2099}
                value={reportTahun}
                onChange={(e) => setReportTahun(e.target.value)}
                className="w-24 px-3 py-2 text-xs font-mono tabular-nums font-semibold border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
              />

              <button
                type="button"
                disabled={isGeneratingReport !== null}
                onClick={() => void handleMonthlyReportAction('pdf')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {isGeneratingReport === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Download PDF</span>
              </button>

              <button
                type="button"
                disabled={isGeneratingReport !== null}
                onClick={() => void handleMonthlyReportAction('excel')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {isGeneratingReport === 'excel' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Download Excel</span>
              </button>
            </div>

            {reportError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800"
              >
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                <span>{reportError}</span>
              </div>
            )}

            {reportResult && reportResult.key === `${reportBulan}_${reportTahun.trim()}` && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-[11px] text-emerald-900">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Tersimpan di Drive ({reportResult.data.totalRows ?? '-'} baris):
                </span>
                {reportResult.data.pdfUrl && (
                  <a
                    href={reportResult.data.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-rose-700 hover:underline"
                  >
                    <span>Link PDF</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {reportResult.data.excelUrl && (
                  <a
                    href={reportResult.data.excelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                  >
                    <span>Link Excel</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Tabel Pratinjau Tarik Data (Hanya Kolom Tercentang + Subtotal Kelompok) */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-center w-12">No</th>
                  {selectedHeaderCols.length === 0 ? (
                    <th className="py-2.5 px-3 text-slate-400">Belum ada header dipilih</th>
                  ) : (
                    selectedHeaderCols.map((colKey) => (
                      <th key={colKey} className="py-2.5 px-3 border-r border-slate-200">
                        {colKey}
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedHeaderCols.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-8 px-4 text-center text-slate-500">
                      Centang minimal 1 header di atas untuk menampilkan pratinjau &amp; mengunduh.
                    </td>
                  </tr>
                ) : filteredClients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={selectedHeaderCols.length + 1}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      {isLoading
                        ? 'Memuat data klien...'
                        : 'Tidak ada data klien yang sesuai dengan filter.'}
                    </td>
                  </tr>
                ) : (
                  (() => {
                    let runningNo = 0;
                    return groupedSections.map((sec, sIdx) => (
                      <React.Fragment key={sec.groupName || `group-${sIdx}`}>
                        {sec.items.map((client, itemIdx) => {
                          runningNo++;
                          return (
                            <tr key={`${sIdx}-${itemIdx}`} className="hover:bg-slate-50">
                              <td className="py-2 px-3 border-r border-slate-100 text-center font-mono tabular-nums text-slate-500">
                                {runningNo}
                              </td>
                              {selectedHeaderCols.map((colKey) => {
                                const raw = getClientColumnValue(client, colKey);
                                const val = dateHeaderSet.has(colKey)
                                  ? formatCellValue(raw, true) || raw
                                  : raw;
                                return (
                                  <td
                                    key={colKey}
                                    className={`py-2 px-3 border-r border-slate-100 ${
                                      colKey === 'NAMA LENGKAP'
                                        ? 'font-semibold text-slate-900'
                                        : 'text-slate-700'
                                    } ${
                                      dateHeaderSet.has(colKey) ||
                                      colKey.includes('NO') ||
                                      colKey === 'NIK'
                                        ? 'font-mono tabular-nums'
                                        : ''
                                    }`}
                                  >
                                    {val || '-'}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}

                        {groupBy !== 'NONE' && (
                          <tr className="bg-nawasena-50/80 font-bold text-nawasena-900">
                            <td
                              colSpan={selectedHeaderCols.length + 1}
                              className="py-2 px-3 border-t border-b border-teal-200 tabular-nums"
                            >
                              Subtotal {sec.groupName}: {sec.items.length} klien
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ));
                  })()
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
