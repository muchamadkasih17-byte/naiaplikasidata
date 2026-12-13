import React, { useMemo, useState } from 'react';
import { BULAN_OPTIONS, ClientRecord } from '../types/client';
import { formatCellValue, getTanggalKedatanganRaw } from '../utils/helpers';

interface MonthlySummaryViewProps {
  clients: ClientRecord[];
  staffKonselorNames: string[];
  isLoading: boolean;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const MonthlySummaryView: React.FC<MonthlySummaryViewProps> = ({
  clients,
  staffKonselorNames,
  isLoading,
}) => {
  const [selectedYear, setSelectedYear] = useState<string>('ALL');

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

  const konselorList = useMemo(() => {
    const set = new Set<string>(staffKonselorNames);
    filteredByYear.forEach((c) => {
      const name = formatCellValue(c['NAMA KONSELOR']);
      if (name) set.add(name);
    });
    if (filteredByYear.some((c) => !formatCellValue(c['NAMA KONSELOR']))) {
      set.add('Belum Ditentukan');
    }
    return Array.from(set);
  }, [staffKonselorNames, filteredByYear]);

  const summary = useMemo(() => {
    const monthlyTotals = Array<number>(12).fill(0);
    let totalActive = 0;

    const rows = konselorList.map((konselor) => {
      const counts = Array<number>(12).fill(0);
      let activeCount = 0;
      const asstSet = new Set<string>();

      const matched = filteredByYear.filter((c) => {
        const k = formatCellValue(c['NAMA KONSELOR']) || 'Belum Ditentukan';
        return k === konselor;
      });

      matched.forEach((c) => {
        const bulanStr = formatCellValue(c['BULAN']).toLowerCase();
        let mIdx = BULAN_OPTIONS.findIndex((b) => b.toLowerCase() === bulanStr);
        if (mIdx === -1) {
          const tgl = getTanggalKedatanganRaw(c);
          const m = tgl.match(/^\d{4}-(\d{2})-/);
          if (m) mIdx = parseInt(m[1], 10) - 1;
        }
        if (mIdx >= 0 && mIdx < 12) {
          counts[mIdx]++;
          monthlyTotals[mIdx]++;
        }

        if (!formatCellValue(c['TANGGAL KEPULANGAN'])) {
          activeCount++;
          totalActive++;
        }

        const asst = formatCellValue(c['ASST. KONSELOR']);
        if (asst) asstSet.add(asst);
      });

      return {
        konselor,
        counts,
        activeCount,
        asstList: Array.from(asstSet).join(', ') || '-',
      };
    });

    return { rows, monthlyTotals, totalActive };
  }, [konselorList, filteredByYear]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Memuat rekapitulasi jumlah klien per bulan...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Rekapitulasi Jumlah Klien per Bulan & Konselor
          </h2>
          <p className="text-xs text-slate-500">
            Distribusi kedatangan klien tiap bulan, klien aktif saat ini, dan pendamping (Asst. Konselor)
          </p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <label
            htmlFor="filter-tahun-bulanan"
            className="text-xs font-semibold text-slate-600 whitespace-nowrap"
          >
            Filter Tahun:
          </label>
          <select
            id="filter-tahun-bulanan"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500 flex-1 sm:flex-initial"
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

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto max-h-[68vh] overflow-y-auto">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead className="sticky top-0 z-20 bg-slate-50 shadow-sm">
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3.5 px-4 sticky left-0 bg-slate-50 z-30">No</th>
                <th className="py-3.5 px-4 sticky left-10 bg-slate-50 z-30 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.03)]">
                  Nama Konselor
                </th>
                {SHORT_MONTHS.map((m) => (
                  <th key={m} className="py-3.5 px-2.5 text-center bg-slate-50">
                    {m}
                  </th>
                ))}
                <th className="py-3.5 px-4 text-center bg-amber-50 text-amber-800">
                  Jumlah Klien Aktif
                </th>
                <th className="py-3.5 px-4 bg-slate-50">Asst. Konselor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {summary.rows.map((row, idx) => (
                <tr key={row.konselor} className="hover:bg-slate-50">
                  <td className="py-3 px-4 sticky left-0 bg-white font-medium text-slate-500 font-mono tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-4 sticky left-10 bg-white font-semibold text-slate-900 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.03)]">
                    {row.konselor}
                  </td>
                  {row.counts.map((n, mIdx) => (
                    <td
                      key={mIdx}
                      className={`py-3 px-2.5 text-center font-mono tabular-nums ${
                        n > 0
                          ? 'font-bold text-nawasena-700 bg-nawasena-50/40'
                          : 'text-slate-400'
                      }`}
                    >
                      {n}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-center font-bold font-mono tabular-nums bg-amber-50/70 text-amber-800">
                    {row.activeCount}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{row.asstList}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 border-t-2 border-slate-200 text-xs font-bold text-slate-800">
              <tr>
                <td colSpan={2} className="py-3 px-4 sticky left-0 bg-slate-100 font-bold text-slate-900">
                  TOTAL KESELURUHAN
                </td>
                {summary.monthlyTotals.map((t, idx) => (
                  <td key={idx} className="py-3 px-2.5 text-center bg-slate-100 font-mono tabular-nums">
                    {t}
                  </td>
                ))}
                <td className="py-3 px-4 text-center bg-amber-100 text-amber-900 font-mono tabular-nums">
                  {summary.totalActive}
                </td>
                <td className="py-3 px-4 bg-slate-100 font-mono tabular-nums">
                  Total Masuk: {filteredByYear.length}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
