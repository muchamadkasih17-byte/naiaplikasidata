import React, { useMemo, useState } from 'react';
import { Eye, Search, Users } from 'lucide-react';
import { ClientRecord, SUMBER_PASIEN_OPTIONS } from '../types/client';
import { formatCellValue, getTanggalKedatanganRaw } from '../utils/helpers';

interface AsalKedatanganViewProps {
  clients: ClientRecord[];
  isLoading: boolean;
  onSelectClient: (client: ClientRecord) => void;
}

export const AsalKedatanganView: React.FC<AsalKedatanganViewProps> = ({
  clients,
  isLoading,
  onSelectClient,
}) => {
  const [searchAsal, setSearchAsal] = useState('');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedAsalDetail, setSelectedAsalDetail] = useState<string>('');

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      const raw = getTanggalKedatanganRaw(c);
      const match = raw.match(/^(\d{4})-/);
      if (match) set.add(match[1]);
    });
    return Array.from(set).sort().reverse();
  }, [clients]);

  const filteredByYear = useMemo(() => {
    if (selectedYear === 'ALL') return clients;
    return clients.filter((c) => getTanggalKedatanganRaw(c).startsWith(selectedYear));
  }, [clients, selectedYear]);

  const rowsData = useMemo(() => {
    const grouped = new Map<string, ClientRecord[]>();
    SUMBER_PASIEN_OPTIONS.forEach((opt) => grouped.set(opt, []));

    filteredByYear.forEach((c) => {
      const raw = formatCellValue(c['SUMBER PASIEN']) || 'Tidak Diketahui';
      const matched = SUMBER_PASIEN_OPTIONS.find(
        (opt) => opt.toLowerCase() === raw.toLowerCase()
      );
      const key = matched || raw;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(c);
    });

    const q = searchAsal.trim().toLowerCase();
    return Array.from(grouped.entries())
      .map(([asalName, list]) => {
        const total = list.length;
        const pulang = list.filter((c) => Boolean(formatCellValue(c['TANGGAL KEPULANGAN']))).length;
        const dirawat = total - pulang;
        const rawatInap = list.filter(
          (c) => formatCellValue(c['JENIS PERAWATAN']).toLowerCase() === 'rawat inap'
        ).length;
        const rawatJalan = list.filter(
          (c) => formatCellValue(c['JENIS PERAWATAN']).toLowerCase() === 'rawat jalan'
        ).length;
        const tatCount = list.filter((c) => {
          const tat = formatCellValue(c['TAT / TAT MEDIS']).toUpperCase();
          return tat === 'TAT' || tat === 'TAT MEDIS' || tat === 'MEDIS';
        }).length;
        const nonTatCount = total - tatCount;
        return {
          asalName,
          list,
          total,
          dirawat,
          pulang,
          rawatInap,
          rawatJalan,
          tatCount,
          nonTatCount,
        };
      })
      .filter((row) => (!q ? true : row.asalName.toLowerCase().includes(q)))
      .sort((a, b) => b.total - a.total || a.asalName.localeCompare(b.asalName));
  }, [filteredByYear, searchAsal]);

  const summaryCards = useMemo(() => {
    const bnnTotal = filteredByYear.filter((c) =>
      /^bnn/i.test(formatCellValue(c['SUMBER PASIEN']))
    ).length;
    const mandiriTotal = filteredByYear.filter((c) =>
      /^mandiri/i.test(formatCellValue(c['SUMBER PASIEN']))
    ).length;
    const lainnyaTotal = filteredByYear.length - bnnTotal - mandiriTotal;
    const top = rowsData[0] && rowsData[0].total > 0 ? `${rowsData[0].asalName} (${rowsData[0].total})` : '-';
    return { bnnTotal, mandiriTotal, lainnyaTotal, top };
  }, [filteredByYear, rowsData]);

  const activeSourcesCount = rowsData.filter((r) => r.total > 0).length;

  const selectedDetailRow = useMemo(() => {
    if (!selectedAsalDetail) return null;
    return rowsData.find((r) => r.asalName === selectedAsalDetail) || null;
  }, [rowsData, selectedAsalDetail]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Memuat rekapitulasi asal kedatangan...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Filter */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Rekapitulasi Asal Kedatangan Klien
          </h2>
          <p className="text-xs text-slate-500">
            Distribusi jumlah klien berdasarkan instansi pengirim (BNNK/BNNP) maupun jalur Mandiri/Volountry
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchAsal}
              onChange={(e) => setSearchAsal(e.target.value)}
              placeholder="Cari sumber pasien..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-nawasena-500"
            />
          </div>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Filter tahun asal kedatangan"
            className="text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
          >
            <option value="ALL">Semua Tahun</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 Kartu Ringkasan Cepat */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Rujukan BNNK / BNNP</p>
          <p className="text-2xl font-bold text-teal-700 mt-1 font-mono tabular-nums">
            {summaryCards.bnnTotal}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            BNNK Malang, Batu, Pasuruan, BNNP Jatim
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Jalur Mandiri / Volountry</p>
          <p className="text-2xl font-bold text-sky-700 mt-1 font-mono tabular-nums">
            {summaryCards.mandiriTotal}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Mandiri Malang, Batu, Pasuruan, Surabaya
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Asal Kedatangan Lainnya</p>
          <p className="text-2xl font-bold text-amber-600 mt-1 font-mono tabular-nums">
            {summaryCards.lainnyaTotal}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Lain-lain atau sumber belum diisi
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Asal Kedatangan Terbanyak</p>
          <p className="text-base font-bold text-slate-900 mt-1.5 truncate">
            {summaryCards.top}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Berdasarkan filter tahun aktif</p>
        </div>
      </div>

      {/* Tabel Rekapitulasi per Sumber Pasien */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap justify-between items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Rincian Jumlah Klien Berdasarkan Asal Kedatangan
          </h3>
          <span className="text-xs font-medium text-nawasena-700 tabular-nums">
            {activeSourcesCount} Sumber Aktif dari {rowsData.length} Kategori
          </span>
        </div>

        <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
          <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
              <tr>
                <th className="py-3 px-4 text-center w-12">No</th>
                <th className="py-3 px-4">Sumber Pasien / Asal Kedatangan</th>
                <th className="py-3 px-4 text-center">Total Klien</th>
                <th className="py-3 px-4 text-center text-amber-700 bg-amber-50/60">
                  Sedang Dirawat
                </th>
                <th className="py-3 px-4 text-center text-emerald-700 bg-emerald-50/60">
                  Sudah Pulang
                </th>
                <th className="py-3 px-4 text-center">Rawat Inap</th>
                <th className="py-3 px-4 text-center">Rawat Jalan</th>
                <th className="py-3 px-4 text-center">TAT / Medis</th>
                <th className="py-3 px-4 text-center">Non TAT</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rowsData.map((r, idx) => (
                <tr
                  key={r.asalName}
                  className={`hover:bg-slate-50 transition ${
                    selectedAsalDetail === r.asalName ? 'bg-nawasena-50/60' : ''
                  }`}
                >
                  <td className="py-3 px-4 text-center font-medium text-slate-500 font-mono tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{r.asalName}</td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums font-bold text-slate-900">
                    {r.total}
                  </td>
                  <td className="py-3 px-4 text-center font-semibold font-mono tabular-nums text-amber-700 bg-amber-50/40">
                    {r.dirawat}
                  </td>
                  <td className="py-3 px-4 text-center font-semibold font-mono tabular-nums text-emerald-700 bg-emerald-50/40">
                    {r.pulang}
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700">
                    {r.rawatInap}
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700">
                    {r.rawatJalan}
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700">
                    {r.tatCount}
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700">
                    {r.nonTatCount}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      disabled={r.total === 0}
                      onClick={() => setSelectedAsalDetail(r.asalName)}
                      className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg transition ${
                        r.total > 0
                          ? 'text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-100'
                          : 'text-slate-300 bg-slate-50 cursor-not-allowed'
                      }`}
                    >
                      Lihat Klien ({r.total})
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold text-slate-800">
              <tr>
                <td colSpan={2} className="py-3 px-4 bg-slate-100 font-bold text-slate-900">
                  TOTAL KESELURUHAN
                </td>
                <td className="py-3 px-4 text-center bg-slate-100 font-mono tabular-nums">
                  {rowsData.reduce((s, r) => s + r.total, 0)}
                </td>
                <td className="py-3 px-4 text-center bg-amber-100 text-amber-900 font-mono tabular-nums">
                  {rowsData.reduce((s, r) => s + r.dirawat, 0)}
                </td>
                <td className="py-3 px-4 text-center bg-emerald-100 text-emerald-900 font-mono tabular-nums">
                  {rowsData.reduce((s, r) => s + r.pulang, 0)}
                </td>
                <td className="py-3 px-4 text-center bg-slate-100 font-mono tabular-nums">
                  {rowsData.reduce((s, r) => s + r.rawatInap, 0)}
                </td>
                <td className="py-3 px-4 text-center bg-slate-100 font-mono tabular-nums">
                  {rowsData.reduce((s, r) => s + r.rawatJalan, 0)}
                </td>
                <td className="py-3 px-4 text-center bg-slate-100 font-mono tabular-nums">
                  {rowsData.reduce((s, r) => s + r.tatCount, 0)}
                </td>
                <td className="py-3 px-4 text-center bg-slate-100 font-mono tabular-nums">
                  {rowsData.reduce((s, r) => s + r.nonTatCount, 0)}
                </td>
                <td className="py-3 px-4 bg-slate-100" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Panel Daftar Klien untuk Sumber Pasien Terpilih */}
      {selectedDetailRow && (
        <div className="bg-white rounded-2xl border border-nawasena-600/30 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-nawasena-50 border-b border-nawasena-100 flex justify-between items-center gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-nawasena-700" />
              <h4 className="text-sm font-bold text-nawasena-900">
                Daftar Klien: {selectedDetailRow.asalName} ({selectedDetailRow.total} Klien)
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAsalDetail('')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg hover:bg-white/70 transition"
            >
              Tutup Daftar
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-2.5 px-4 text-center w-10">No</th>
                  <th className="py-2.5 px-4">No. RM</th>
                  <th className="py-2.5 px-4">Nama Lengkap</th>
                  <th className="py-2.5 px-4">Tgl Kedatangan</th>
                  <th className="py-2.5 px-4">TAT / Medis</th>
                  <th className="py-2.5 px-4">Jenis Perawatan</th>
                  <th className="py-2.5 px-4">Konselor</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedDetailRow.list.map((c, idx) => {
                  const tglPulang = formatCellValue(c['TANGGAL KEPULANGAN'], true);
                  return (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 text-center text-slate-500 font-mono tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-nawasena-700 tabular-nums">
                        {formatCellValue(c['NO REKAM MEDIS']) || '-'}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {formatCellValue(c['NAMA LENGKAP']) || '-'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 tabular-nums">
                        {formatCellValue(getTanggalKedatanganRaw(c), true) || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {formatCellValue(c['TAT / TAT MEDIS']) || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {formatCellValue(c['JENIS PERAWATAN']) || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {formatCellValue(c['NAMA KONSELOR']) || '-'}
                      </td>
                      <td className="py-2.5 px-4">
                        {tglPulang ? (
                          <span className="text-emerald-700 font-medium">
                            Pulang ({tglPulang})
                          </span>
                        ) : (
                          <span className="text-amber-700 font-medium">Sedang Dirawat</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectClient(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-100 rounded-lg transition"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
