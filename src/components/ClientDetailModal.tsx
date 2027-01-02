import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_55_COLUMNS,
  ClientPostPayload,
  ClientRecord,
  DOCUMENT_PHOTO_OPTIONS,
  PHOTO_CATEGORY_OPTIONS,
  SECTION_METADATA,
} from '../types/client';
import {
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanStepKey,
} from '../types/tahapan';
import { TahapanClientSection } from './TahapanClientSection';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { saveClient } from '../services/api';
import {
  calculate23HariStatus,
  calculateDaysBetween,
  formatCellValue,
  getClient23HariDisplay,
  getClientColumnValue,
  getClientDisplayName,
  getClientNoRaw,
  getStaffAssignmentRoleForClient,
  getTanggalKedatanganRaw,
  isClientDischarged,
  isClientUnder28Days,
  toDateInputValue,
} from '../utils/helpers';

const ALASAN_PULANG_OPTIONS = [
  'Selesai Program',
  'Minta Pulang',
  'Melanggar',
  'Lainnya',
] as const;

function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

interface ClientDetailModalProps {
  client: ClientRecord | null;
  loggedInStaff?: {
    id: string;
    name: string;
    roles: { masterAdmin: boolean; konselor: boolean };
  } | null;
  onEditClient?: (client: ClientRecord) => void;
  onDeleteClient?: (client: ClientRecord) => void;
  onDischargedSuccess?: (info: {
    client: ClientRecord;
    clientName: string;
    noRekamMedis: string;
    tanggalKedatangan: string;
    tanggalKepulangan: string;
    lamaPerawatan: string;
    actualDays: number | null;
    status23Hari: string;
    dischargedById?: string;
    dischargedByName: string;
  }) => void;
  tahapanRows?: TahapanClientRow[];
  tahapanDecisions?: Record<string, TahapanCukup1xDecision>;
  onSaveTahapanStep?: (params: {
    client: ClientRecord;
    stepKey: TahapanStepKey;
    date: string;
    checked: boolean;
  }) => Promise<void>;
  onToggleCukup1x?: (params: {
    client: ClientRecord;
    enabled: boolean;
  }) => Promise<void>;
  onRequestDischarge?: (client: ClientRecord) => void;
  onClose: () => void;
}

export const ClientDetailModal: React.FC<ClientDetailModalProps> = ({
  client,
  loggedInStaff = null,
  onEditClient,
  onDeleteClient,
  onDischargedSuccess,
  tahapanRows = [],
  tahapanDecisions = {},
  onSaveTahapanStep,
  onToggleCukup1x,
  onRequestDischarge,
  onClose,
}) => {
  const [activeFilterSection, setActiveFilterSection] = useState<'all' | 1 | 2 | 3 | 4 | 5>('all');
  const [pdfSavedToast, setPdfSavedToast] = useState(false);
  const { getClientStatus } = useOfflineSync(false);

  const [isDischargeModalOpen, setIsDischargeModalOpen] = useState(false);
  const [dischargeDate, setDischargeDate] = useState<string>(() => getTodayIso());
  const [alasanPulang, setAlasanPulang] = useState<string>('Selesai Program');
  const [catatanPulang, setCatatanPulang] = useState<string>('');
  const [isSubmittingDischarge, setIsSubmittingDischarge] = useState(false);
  const [dischargeError, setDischargeError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    setActiveFilterSection('all');
    setPdfSavedToast(false);
    setIsDischargeModalOpen(false);
    setDischargeDate(getTodayIso());
    setAlasanPulang('Selesai Program');
    setCatatanPulang('');
    setDischargeError(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isDischargeModalOpen) setIsDischargeModalOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [client, onClose, isDischargeModalOpen]);

  if (!client) return null;

  const clientName = getClientDisplayName(client) || 'Nama Klien';
  const namaSementara = formatCellValue(client['NAMA SEMENTARA']) || clientName;
  const rmNumber = formatCellValue(client['NO REKAM MEDIS']) || '-';
  const no = formatCellValue(getClientNoRaw(client)) || '-';
  const no2 = formatCellValue(client['NO. 2']) || '-';
  const tat = formatCellValue(client['TAT / TAT MEDIS']) || '-';
  const jenisPerawatan = formatCellValue(client['JENIS PERAWATAN']) || '-';
  const konselorName = formatCellValue(client['NAMA KONSELOR']) || '-';
  const asistenName = formatCellValue(client['ASST. KONSELOR']) || '';
  const arrivalRaw = getTanggalKedatanganRaw(client);
  const arrivalIso = toDateInputValue(arrivalRaw);
  const arrivalDisplay = formatCellValue(arrivalRaw, true) || '-';

  const isDischarged = isClientDischarged(client);
  const h23Display = getClient23HariDisplay(client);
  const isPulangCepat = isDischarged && isClientUnder28Days(client);

  const statusBadge = isPulangCepat
    ? { label: 'Pulang Cepat', cls: 'bg-rose-600 text-white' }
    : isDischarged
      ? { label: 'Sudah Pulang', cls: 'bg-[#5E217A] text-white' }
      : { label: 'Aktif', cls: 'bg-white/25 text-white border border-white/40' };

  const assignedRole = loggedInStaff
    ? getStaffAssignmentRoleForClient(client, {
        id: loggedInStaff.id,
        name: loggedInStaff.name,
      })
    : null;
  const canDischargeThisClient = Boolean(
    !isDischarged &&
      loggedInStaff &&
      (loggedInStaff.roles.masterAdmin ||
        assignedRole === 'KONSELOR' ||
        assignedRole === 'ASISTEN')
  );

  const computedDays = arrivalIso && dischargeDate
    ? calculateDaysBetween(arrivalIso, dischargeDate)
    : null;

  const visibleSections =
    activeFilterSection === 'all'
      ? SECTION_METADATA
      : SECTION_METADATA.filter((s) => s.id === activeFilterSection);

  const handleDownloadPdf = () => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const marginX = 32;

    doc.setFillColor(106, 174, 31);
    doc.rect(marginX, 24, pageWidth - marginX * 2, 48, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('PROFIL DATA KLIEN REHABILITASI', marginX + 14, 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Yayasan Rehabilitasi Nawasena Arsa Indonesia', marginX + 14, 60);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(clientName, marginX, 92);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `No: ${no}  |  No.2: ${no2}  |  No. RM: ${rmNumber}  |  TAT: ${tat}  |  Perawatan: ${jenisPerawatan}`,
      marginX,
      106
    );

    let currentY = 120;

    SECTION_METADATA.forEach((section) => {
      const cols = ALL_55_COLUMNS.filter((col) => col.section === section.id && !col.isPhoto);
      const rows = cols.map((col) => {
        const rawVal = getClientColumnValue(client, col.key);
        const displayVal = formatCellValue(rawVal, col.isDate);
        return [col.label, displayVal || '-'];
      });

      const pageHeight = doc.internal.pageSize.getHeight();
      if (currentY > pageHeight - 85) {
        doc.addPage();
        currentY = 36;
      }

      autoTable(doc, {
        startY: currentY,
        head: [[`${section.id}. ${section.title}`, 'Data Klien']],
        body: rows,
        margin: { left: marginX, right: marginX, bottom: 36 },
        styles: {
          fontSize: 8.5,
          cellPadding: 4.5,
          overflow: 'linebreak',
          textColor: [15, 23, 42],
          lineColor: [226, 232, 240],
          lineWidth: 0.5,
        },
        headStyles: {
          fillColor: [106, 174, 31],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 9,
        },
        columnStyles: {
          0: { cellWidth: 195, fontStyle: 'bold', textColor: [51, 65, 85] },
          1: { cellWidth: 'auto' },
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
      });

      const lastTableY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY;
      currentY = (lastTableY ?? currentY + 40) + 14;
    });

    const safeName =
      clientName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Klien';
    doc.save(`Data_Klien_${safeName}.pdf`);
    setPdfSavedToast(true);
    window.setTimeout(() => setPdfSavedToast(false), 2500);
  };

  const handleConfirmDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canDischargeThisClient || isSubmittingDischarge) return;

    const cleanDate = toDateInputValue(dischargeDate) || getTodayIso();
    const days = arrivalIso ? calculateDaysBetween(arrivalIso, cleanDate) : null;
    const lamaStr = days !== null ? `${days} Hari` : '';
    const status23 =
      arrivalIso && cleanDate ? calculate23HariStatus(arrivalIso, cleanDate) : '';
    const actorName = loggedInStaff?.name || konselorName;

    setIsSubmittingDischarge(true);
    setDischargeError(null);

    try {
      const payload: ClientPostPayload = {
        ...client,
        action: 'update',
        rowNumber: client._rowNumber,
        _rowNumber: client._rowNumber,
        originalNoRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
        originalNamaLengkap: String(client['NAMA LENGKAP'] || clientName).trim(),
        'TANGGAL KEPULANGAN': cleanDate,
        'LAMA PERAWATAN': lamaStr,
        'JML PULANG': lamaStr,
        '23 HARI': status23,
        'STATUS KEPULANGAN': 'DIPULANGKAN',
        'ALASAN PULANG': alasanPulang,
        'CATATAN KEPULANGAN': catatanPulang.trim(),
        dischargedById: loggedInStaff?.id,
        dischargedByName: actorName,
      };

      await saveClient(payload);

      setIsDischargeModalOpen(false);
      onDischargedSuccess?.({
        client: { ...client, ...payload },
        clientName,
        noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
        tanggalKedatangan: arrivalIso,
        tanggalKepulangan: cleanDate,
        lamaPerawatan: lamaStr,
        actualDays: days,
        status23Hari: status23,
        dischargedById: loggedInStaff?.id,
        dischargedByName: actorName,
      });
    } catch (err) {
      setDischargeError(
        err instanceof Error ? err.message : 'Gagal memulangkan klien ke Google Spreadsheet.'
      );
    } finally {
      setIsSubmittingDischarge(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-client-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div className="min-h-screen px-3 sm:px-4 py-4 sm:py-6 flex items-center justify-center">
        <div
          className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Hijau NAI */}
          <div className="px-5 py-4 bg-[#6AAE1F] text-white flex flex-wrap justify-between items-center gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 id="modal-client-title" className="text-base sm:text-lg font-bold truncate">
                    {clientName}
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 text-[11px] font-bold rounded-lg shrink-0 ${statusBadge.cls}`}
                  >
                    {statusBadge.label}
                  </span>
                </div>
                <p className="text-xs text-lime-50 truncate mt-0.5">
                  Nama Sementara: <strong>{namaSementara}</strong> · Tgl Kedatangan:{' '}
                  <span className="font-mono">{arrivalDisplay}</span> ·{' '}
                  {assignedRole === 'ASISTEN' && !loggedInStaff?.roles.masterAdmin ? (
                    <>
                      Asisten Konselor: <strong>{asistenName || loggedInStaff?.name || '-'}</strong>
                    </>
                  ) : (
                    <>
                      Konselor: <strong>{konselorName}</strong>
                      {asistenName ? (
                        <>
                          {' '}
                          · Asisten: <strong>{asistenName}</strong>
                        </>
                      ) : null}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isDischarged && onEditClient && (
                <button
                  type="button"
                  onClick={() => onEditClient(client)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-xl transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              )}
              {onDeleteClient && (
                <button
                  type="button"
                  onClick={() => onDeleteClient(client)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/15 hover:bg-white/25 text-white rounded-xl transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{pdfSavedToast ? 'PDF Siap' : 'PDF'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal detail"
                className="p-2 text-white/80 hover:text-white rounded-xl hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Info Ringkas Utama */}
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs shrink-0">
            <div>
              <span className="text-slate-500 block">Nama Sementara</span>
              <span className="font-bold text-slate-900">{namaSementara}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Tanggal Kedatangan</span>
              <span className="font-bold font-mono tabular-nums text-slate-900">
                {arrivalDisplay}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">
                {assignedRole === 'ASISTEN' && !loggedInStaff?.roles.masterAdmin
                  ? 'Asisten Konselor'
                  : 'Konselor'}
              </span>
              <span className="font-bold text-slate-900">
                {assignedRole === 'ASISTEN' && !loggedInStaff?.roles.masterAdmin
                  ? asistenName || loggedInStaff?.name || '-'
                  : konselorName}
                {!(assignedRole === 'ASISTEN' && !loggedInStaff?.roles.masterAdmin) && asistenName ? (
                  <span className="block text-[11px] font-medium text-slate-500">
                    Asisten: {asistenName}
                  </span>
                ) : null}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Status</span>
              <span
                className={`font-bold ${
                  isPulangCepat
                    ? 'text-rose-600'
                    : isDischarged
                      ? 'text-[#5E217A]'
                      : 'text-[#6AAE1F]'
                }`}
              >
                {statusBadge.label}
                {h23Display ? ` (${h23Display})` : ''}
              </span>
            </div>
          </div>

          {/* Banner Read-Only Jika Sudah Pulang */}
          {isDischarged && (
            <div className="px-5 py-2.5 bg-purple-50 border-b border-purple-200 flex items-center gap-2 text-xs font-medium text-[#3E1252] shrink-0">
              <Lock className="w-4 h-4 text-[#5E217A] shrink-0" />
              <span>
                Klien berstatus <strong>Sudah Pulang</strong>. Data hanya dapat dilihat dan tidak dapat diedit lagi.
              </span>
            </div>
          )}

          {/* Tab Filter Bagian */}
          <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex items-center gap-1.5 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => setActiveFilterSection('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                activeFilterSection === 'all'
                  ? 'bg-[#5E217A] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Semua Data
            </button>
            {SECTION_METADATA.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveFilterSection(sec.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  activeFilterSection === sec.id
                    ? 'bg-[#5E217A] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {sec.id}. {sec.shortTitle}
              </button>
            ))}
          </div>

          {/* Konten Detail (Tanpa Foto Sama Sekali) */}
          <div className="p-5 overflow-y-auto space-y-4 text-sm flex-1">
            {(() => {
              const syncStat = getClientStatus(client['NO REKAM MEDIS']);
              const docItems = [...PHOTO_CATEGORY_OPTIONS, ...DOCUMENT_PHOTO_OPTIONS];
              const hasAnyDocStatus = docItems.some((d) => {
                const url = String(client[d.columnKey] || '').trim();
                return (
                  Boolean(url) ||
                  syncStat.pendingDocs.includes(d.id) ||
                  syncStat.sentDocs.includes(d.id)
                );
              });
              if (syncStat.status === 'none' && !hasAnyDocStatus) return null;
              return (
                <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#5E217A]">
                      Status Sinkronisasi Data &amp; Dokumen
                    </span>
                    {syncStat.status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                        <Clock className="w-3 h-3" />
                        Pending ({syncStat.pendingCount})
                      </span>
                    ) : syncStat.status === 'sent' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3 text-[#6AAE1F]" />
                        Terkirim
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {docItems.map((doc) => {
                      const isPending = syncStat.pendingDocs.includes(doc.id);
                      const hasServerUrl = Boolean(String(client[doc.columnKey] || '').trim());
                      const isSent = !isPending && (syncStat.sentDocs.includes(doc.id) || hasServerUrl);
                      if (!isPending && !isSent) return null;
                      return (
                        <span
                          key={doc.id}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                            isPending
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-[#F7F9F2] text-[#3E1252] border-[#6AAE1F]/40'
                          }`}
                        >
                          {isPending ? (
                            <Clock className="w-3 h-3 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3 text-[#6AAE1F] shrink-0" />
                          )}
                          <span>{doc.label}:</span>
                          <strong>{isPending ? 'Pending' : 'Terkirim'}</strong>
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            {activeFilterSection === 'all' && (
              <TahapanClientSection
                client={client}
                tahapanRows={tahapanRows}
                tahapanDecisions={tahapanDecisions}
                loggedInStaff={loggedInStaff}
                onSaveStep={onSaveTahapanStep}
                onToggleCukup1x={onToggleCukup1x}
              />
            )}
            {visibleSections.map((section) => {
              const cols = ALL_55_COLUMNS.filter(
                (col) => col.section === section.id && !col.isPhoto
              );
              return (
                <div
                  key={section.id}
                  className="p-4 bg-[#F7F9F2] rounded-xl border border-slate-200 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#5E217A]">
                      {section.id}. {section.title}
                    </h4>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3">
                    {cols.map((col) => {
                      const rawVal = getClientColumnValue(client, col.key);
                      const displayVal = formatCellValue(rawVal, col.isDate);

                      if (col.key === 'NAMA KELUARGA (BS DIHUB)' && displayVal.includes(';')) {
                        const contacts = displayVal
                          .split(';')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        return (
                          <div key={col.key} className="sm:col-span-2 lg:col-span-3 min-w-0">
                            <dt className="text-[11px] font-medium text-slate-500">
                              {col.label}
                            </dt>
                            <dd className="mt-1 space-y-1 text-sm text-slate-900 font-semibold">
                              {contacts.map((item, idx) => (
                                <div key={idx} className="flex items-baseline gap-2">
                                  <span className="text-xs font-mono text-[#6AAE1F] tabular-nums">
                                    {idx + 1}.
                                  </span>
                                  <span>{item}</span>
                                </div>
                              ))}
                            </dd>
                          </div>
                        );
                      }

                      return (
                        <div key={col.key} className="min-w-0">
                          <dt className="text-[11px] font-medium text-slate-500">
                            {col.label}
                          </dt>
                          <dd
                            className={`mt-0.5 text-sm break-words ${
                              displayVal ? 'text-slate-900 font-semibold' : 'text-slate-400'
                            } ${
                              col.isDate ||
                              col.key.includes('NO') ||
                              col.key === 'NIK' ||
                              col.key === 'UMUR'
                                ? 'font-mono tabular-nums'
                                : ''
                            }`}
                          >
                            {displayVal || '-'}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              );
            })}
          </div>

          {/* Sticky Bottom: Tombol Merah Besar Pulangkan Klien (Hanya Konselor Klien Ini) */}
          <div className="px-5 py-3.5 pb-20 sm:pb-4 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0 sticky bottom-0">
            {canDischargeThisClient ? (
              <button
                type="button"
                onClick={() => {
                  if (onRequestDischarge) {
                    onRequestDischarge(client);
                  } else {
                    setIsDischargeModalOpen(true);
                  }
                }}
                className="w-full sm:flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Pulangkan Klien</span>
              </button>
            ) : (
              <span className="text-xs text-slate-500">
                Yayasan Rehabilitasi Nawasena Arsa Indonesia · RM: {rmNumber}
              </span>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl transition shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>

      {/* Pop-up Pulangkan Klien */}
      {isDischargeModalOpen && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/65 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            if (!isSubmittingDischarge) setIsDischargeModalOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleConfirmDischarge(e)}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h4 className="text-base font-bold truncate">
                  Pulangkan Klien - {clientName}
                </h4>
              </div>
              <button
                type="button"
                disabled={isSubmittingDischarge}
                onClick={() => setIsDischargeModalOpen(false)}
                aria-label="Tutup pop-up pulang"
                className="p-1 rounded-lg hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label
                  htmlFor="discharge-date-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tanggal Kepulangan
                </label>
                <input
                  id="discharge-date-input"
                  type="date"
                  required
                  value={dischargeDate}
                  onChange={(e) => setDischargeDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#F7F9F2] border border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Lama Perawatan</span>
                <span
                  className={`text-sm font-extrabold font-mono tabular-nums ${
                    computedDays !== null && computedDays < 28
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {computedDays !== null ? `${computedDays} hari` : '-'}
                </span>
              </div>

              {computedDays !== null && computedDays < 28 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Belum mencapai minimal 28 hari, kurang {28 - computedDays} hari</strong>.
                  </span>
                </div>
              )}
              {computedDays !== null && computedDays >= 28 && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span className="font-semibold">Memenuhi minimal 28 hari</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="discharge-reason-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Alasan Pulang
                </label>
                <select
                  id="discharge-reason-select"
                  value={alasanPulang}
                  onChange={(e) => setAlasanPulang(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  {ALASAN_PULANG_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="discharge-notes-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Catatan
                </label>
                <textarea
                  id="discharge-notes-input"
                  rows={3}
                  value={catatanPulang}
                  onChange={(e) => setCatatanPulang(e.target.value)}
                  placeholder="Tambahkan catatan kepulangan klien..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {dischargeError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {dischargeError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isSubmittingDischarge}
                onClick={() => setIsDischargeModalOpen(false)}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmittingDischarge}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition disabled:opacity-50"
              >
                {isSubmittingDischarge ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Ya, Pulangkan</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
