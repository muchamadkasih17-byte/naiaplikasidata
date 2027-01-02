import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { ClientRecord } from '../types/client';
import {
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanStepKey,
} from '../types/tahapan';
import { TahapanClientSection } from './TahapanClientSection';
import { formatCellValue, getClientDisplayName } from '../utils/helpers';

interface TahapanKlienModalProps {
  client: ClientRecord | null;
  tahapanRows: TahapanClientRow[];
  tahapanDecisions: Record<string, TahapanCukup1xDecision>;
  loggedInStaff?: {
    id: string;
    name: string;
    roles: { masterAdmin: boolean; konselor: boolean };
  } | null;
  onSaveStep?: (params: {
    client: ClientRecord;
    stepKey: TahapanStepKey;
    date: string;
    checked: boolean;
  }) => Promise<void>;
  onToggleCukup1x?: (params: {
    client: ClientRecord;
    enabled: boolean;
  }) => Promise<void>;
  onClose: () => void;
}

export const TahapanKlienModal: React.FC<TahapanKlienModalProps> = ({
  client,
  tahapanRows,
  tahapanDecisions,
  loggedInStaff = null,
  onSaveStep,
  onToggleCukup1x,
  onClose,
}) => {
  useEffect(() => {
    if (!client) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [client, onClose]);

  if (!client) return null;

  const clientName =
    getClientDisplayName(client) ||
    formatCellValue(client['NAMA SEMENTARA']) ||
    'Klien';
  const rmNumber = formatCellValue(client['NO REKAM MEDIS']) || 'Belum ada No. RM';

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#F7F9F2] w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 bg-[#5E217A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold truncate">{clientName}</h3>
            <p className="text-xs text-purple-100 font-mono tabular-nums truncate">
              RM: {rmNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 rounded-xl hover:bg-white/15 shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          <TahapanClientSection
            client={client}
            tahapanRows={tahapanRows}
            tahapanDecisions={tahapanDecisions}
            loggedInStaff={loggedInStaff}
            onSaveStep={onSaveStep}
            onToggleCukup1x={onToggleCukup1x}
          />
        </div>

        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
