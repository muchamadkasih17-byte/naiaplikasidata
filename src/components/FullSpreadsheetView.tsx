import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  ExternalLink,
  Eye,
  FolderSync,
  ListOrdered,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ALL_55_COLUMNS, ClientRecord } from '../types/client';
import { resequenceClientRecords, syncDrivePhotosToSheet } from '../services/api';
import {
  exportClientsToCsv,
  formatCellValue,
  getClientColumnValue,
  parseClientPhotos,
} from '../utils/helpers';
import { ClientAvatar } from './ClientAvatar';

interface FullSpreadsheetViewProps {
  clients: ClientRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  onSelectClient: (client: ClientRecord) => void;
  onEditClient: (client: ClientRecord) => void;
  onDeleteClient: (client: ClientRecord) => void;
  onBulkDeleteClients: (clients: ClientRecord[]) => void;
  onNotify?: (message: string) => void;
}

export const FullSpreadsheetView: React.FC<FullSpreadsheetViewProps> = ({
  clients,
  isLoading,
  onRefresh,
  onSelectClient,
  onEditClient,
  onDeleteClient,
  onBulkDeleteClients,
  onNotify,
}) => {
  const [selectedSet, setSelectedSet] = useState<Set<ClientRecord>>(() => new Set());
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [isResequencing, setIsResequencing] = useState(false);

  const handleSyncDrivePhotos = async () => {
    setIsSyncingDrive(true);
    try {
      const res = await syncDrivePhotosToSheet();
      onNotify?.(res.message);
      if (res.synced) {
        onRefresh();
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : 'Gagal menyinkronkan link foto dari Google Drive.'
      );
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleResequenceRecords = async () => {
    setIsResequencing(true);
    try {
      const res = await resequenceClientRecords();
      onNotify?.(res.message);
      if (res.supported) {
        onRefresh();
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : 'Gagal mengurutkan ulang No. Rekam Medis & nama file foto.'
      );
    } finally {
      setIsResequencing(false);
    }
  };

  useEffect(() => {
    setSelectedSet((prev) => {
      if (prev.size === 0) return prev;
      const clientSet = new Set(clients);
      const next = new Set<ClientRecord>();
      prev.forEach((c) => {
        if (clientSet.has(c)) next.add(c);
      });
      return next.size === prev.size ? prev : next;
    });
  }, [clients]);

  const selectedClients = useMemo(
    () => clients.filter((c) => selectedSet.has(c)),
    [clients, selectedSet]
  );

  const allSelected = clients.length > 0 && clients.every((c) => selectedSet.has(c));

  const toggleSelectOne = (client: ClientRecord) => {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(client)) next.delete(client);
      else next.add(client);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedSet(allSelected ? new Set() : new Set(clients));
  };

  const handleExportSelectedCsv = () => {
    if (selectedClients.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    exportClientsToCsv(selectedClients, `rekap-spreadsheet-terpilih-${today}.csv`);
    onNotify?.(`${selectedClients.length} data klien terpilih berhasil diunduh ke Excel (CSV).`);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Tampilan Lengkap Sesuai Kolom Google Spreadsheet ({ALL_55_COLUMNS.length} Kolom)
          </h2>
          <p className="text-xs text-slate-500">
            Menampilkan seluruh {ALL_55_COLUMNS.length} kolom administrasi, identitas kependudukan, riwayat zat, perawatan, dan foto dalam satu tabel horizontal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleResequenceRecords()}
            disabled={isLoading || isResequencing || isSyncingDrive}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition disabled:opacity-50 whitespace-nowrap"
          >
            <ListOrdered className={`w-3.5 h-3.5 ${isResequencing ? 'animate-pulse' : ''}`} />
            <span>{isResequencing ? 'Merapikan...' : 'Rapikan No. RM & Foto'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSyncDrivePhotos()}
            disabled={isLoading || isSyncingDrive || isResequencing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-100 border border-nawasena-200 rounded-xl transition disabled:opacity-50 whitespace-nowrap"
          >
            <FolderSync className={`w-3.5 h-3.5 ${isSyncingDrive ? 'animate-spin' : ''}`} />
            <span>{isSyncingDrive ? 'Menyinkronkan...' : 'Sinkron Link Foto Drive'}</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang dari Sheet</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {selectedClients.length > 0 && (
          <div className="px-4 py-3 bg-nawasena-50/90 border-b border-nawasena-200 flex flex-wrap items-center justify-between gap-3">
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

        <div className="overflow-x-auto max-h-[70vh]">
          <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-[11px] font-bold text-slate-700 uppercase">
              <tr>
                <th className="py-3 px-3 border-r border-slate-200 text-center w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label="Pilih semua baris spreadsheet"
                    className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer"
                  />
                </th>
                {ALL_55_COLUMNS.map((col) => (
                  <th key={col.key} className="py-3 px-3 border-r border-slate-200">
                    {col.label}
                  </th>
                ))}
                <th className="py-3 px-3 text-right sticky right-0 z-20 bg-slate-100 shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.03)]">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {clients.length === 0 ? (
                <tr>
                  <td
                    colSpan={ALL_55_COLUMNS.length + 2}
                    className="py-8 px-4 text-center text-slate-500"
                  >
                    {isLoading ? 'Memuat data...' : 'Belum ada data klien untuk ditampilkan.'}
                  </td>
                </tr>
              ) : (
                clients.map((client, rowIdx) => {
                  const isSelected = selectedSet.has(client);
                  const rowName = formatCellValue(client['NAMA LENGKAP']) || `Baris ${rowIdx + 1}`;
                  return (
                  <tr
                    key={rowIdx}
                    className={isSelected ? 'bg-nawasena-50/45 hover:bg-nawasena-50/75' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2 px-3 border-r border-slate-200 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(client)}
                        aria-label={`Pilih ${rowName}`}
                        className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer"
                      />
                    </td>
                    {ALL_55_COLUMNS.map((col) => {
                      const raw = getClientColumnValue(client, col.key);
                      if (col.isPhoto) {
                        const photos = parseClientPhotos(raw);
                        return (
                          <td key={col.key} className="py-2 px-3 border-r border-slate-200 max-w-[260px]">
                            {photos.length > 0 ? (
                              <div className="flex flex-col gap-1.5">
                                {photos.map((p, pIdx) => (
                                  <div key={pIdx} className="flex items-center gap-2 min-w-0">
                                    <ClientAvatar foto={p.url} name={col.label} size="sm" />
                                    <a
                                      href={p.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={p.url}
                                      className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-700 font-semibold hover:underline min-w-0"
                                    >
                                      <span className="truncate max-w-[175px]">{p.url}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        );
                      }

                      const formatted = formatCellValue(raw, col.isDate);
                      return (
                        <td
                          key={col.key}
                          className={`py-2 px-3 border-r border-slate-200 ${
                            col.key === 'NAMA SEMENTARA'
                              ? 'font-semibold text-teal-800 bg-teal-50/40'
                              : col.key === 'NAMA LENGKAP'
                                ? 'font-semibold text-slate-900 bg-sky-50/35'
                                : 'text-slate-700'
                          } ${
                            col.isDate || col.key.includes('NO') || col.key === 'NIK'
                              ? 'font-mono tabular-nums'
                              : ''
                          }`}
                        >
                          {formatted || '-'}
                        </td>
                      );
                    })}
                    <td className="py-2 px-3 text-right sticky right-0 bg-white shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.03)]">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditClient(client)}
                          title="Edit Data Klien"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-600 hover:text-white rounded-lg transition"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectClient(client)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-600 hover:text-white rounded-lg transition"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteClient(client)}
                          title="Hapus Data Klien"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white rounded-lg transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
