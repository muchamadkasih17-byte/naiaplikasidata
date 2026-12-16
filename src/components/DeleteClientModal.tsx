import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import { ClientRecord } from '../types/client';
import { deleteClient, deleteClientsBulk } from '../services/api';
import { formatCellValue, getTanggalKedatanganRaw } from '../utils/helpers';

interface DeleteClientModalProps {
  clients: ClientRecord[];
  onClose: () => void;
  onDeleted: (summaryText: string, deletedClients: ClientRecord[]) => void;
}

export const DeleteClientModal: React.FC<DeleteClientModalProps> = ({
  clients,
  onClose,
  onDeleted,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setIsDeleting(false);
    setProgress(null);
  }, [clients]);

  useEffect(() => {
    if (clients.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clients.length, isDeleting, onClose]);

  if (clients.length === 0) return null;

  const isBulk = clients.length > 1;
  const firstClient = clients[0];
  const clientName = formatCellValue(firstClient['NAMA LENGKAP']) || 'Tanpa Nama';
  const rmNumber = formatCellValue(firstClient['NO REKAM MEDIS']) || '-';
  const arrivalDate = formatCellValue(getTanggalKedatanganRaw(firstClient), true) || '-';

  const handleConfirmDelete = async () => {
    setErrorMsg(null);
    setIsDeleting(true);

    try {
      if (!isBulk) {
        const res = await deleteClient(firstClient);
        const trashWarn =
          Array.isArray(res.driveTrashErrors) && res.driveTrashErrors.length > 0
            ? ` (Catatan hapus file Drive: ${res.driveTrashErrors.join('; ')})`
            : '';
        onDeleted(
          res.message
            ? `${res.message}${trashWarn}`
            : `Data klien "${clientName}" berhasil dihapus dari daftar.${trashWarn}`,
          [firstClient]
        );
        return;
      }

      setProgress({ done: 0, total: clients.length });
      const { deletedClients, failedClients } = await deleteClientsBulk(clients, (done, total) => {
        setProgress({ done, total });
      });

      if (failedClients.length > 0 && deletedClients.length === 0) {
        setErrorMsg(failedClients[0].reason || 'Gagal menghapus data klien terpilih.');
        return;
      }

      if (failedClients.length > 0) {
        onDeleted(
          `${deletedClients.length} data berhasil dihapus, ${failedClients.length} data gagal dihapus.`,
          deletedClients
        );
        return;
      }

      onDeleted(
        `${deletedClients.length} data klien terpilih berhasil dihapus dari daftar dan Google Spreadsheet.`,
        deletedClients
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus data klien dari server.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-delete-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !isDeleting && onClose()}
    >
      <div
        className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 id="modal-delete-title" className="text-base font-bold truncate">
              {isBulk
                ? `Hapus ${clients.length} Data Klien Terpilih`
                : 'Konfirmasi Hapus Klien'}
            </h3>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label="Tutup dialog hapus"
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            {isBulk
              ? `Apakah Anda yakin ingin menghapus ${clients.length} data klien terpilih dari daftar dan Google Spreadsheet? Tindakan ini tidak dapat dibatalkan.`
              : 'Apakah Anda yakin ingin menghapus data klien berikut dari daftar dan Google Spreadsheet? Tindakan ini tidak dapat dibatalkan.'}
          </p>

          {!isBulk ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1 text-xs">
              <p className="font-bold text-slate-900 text-sm">{clientName}</p>
              <p className="text-slate-600 font-mono tabular-nums">No. RM: {rmNumber}</p>
              <p className="text-slate-600">Tgl Kedatangan: {arrivalDate}</p>
            </div>
          ) : (
            <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 max-h-48 overflow-y-auto divide-y divide-rose-100 text-xs">
              {clients.map((item, idx) => {
                const name = formatCellValue(item['NAMA LENGKAP']) || 'Tanpa Nama';
                const rm = formatCellValue(item['NO REKAM MEDIS']) || '-';
                return (
                  <div key={idx} className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 truncate">{name}</span>
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                      {rm}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition disabled:opacity-60"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {progress
                      ? `Menghapus ${progress.done}/${progress.total}...`
                      : 'Menghapus...'}
                  </span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>{isBulk ? `Ya, Hapus ${clients.length} Data` : 'Ya, Hapus Klien'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
