import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, ExternalLink, FileText, Pencil, Trash2, X } from 'lucide-react';
import { ALL_55_COLUMNS, ClientRecord, SECTION_METADATA } from '../types/client';
import {
  formatCellValue,
  getClientColumnValue,
  getClientDisplayName,
  getClientNoRaw,
  isClientDischarged,
  parseClientPhotos,
} from '../utils/helpers';
import { ClientAvatar } from './ClientAvatar';

interface ClientDetailModalProps {
  client: ClientRecord | null;
  onEditClient?: (client: ClientRecord) => void;
  onDeleteClient?: (client: ClientRecord) => void;
  onClose: () => void;
}

export const ClientDetailModal: React.FC<ClientDetailModalProps> = ({
  client,
  onEditClient,
  onDeleteClient,
  onClose,
}) => {
  const [activeFilterSection, setActiveFilterSection] = useState<'all' | 1 | 2 | 3 | 4 | 5>('all');
  const [pdfSavedToast, setPdfSavedToast] = useState(false);

  useEffect(() => {
    if (!client) return;
    setActiveFilterSection('all');
    setPdfSavedToast(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [client, onClose]);

  if (!client) return null;

  const clientName = getClientDisplayName(client) || 'Nama Klien';
  const namaLengkap = formatCellValue(client['NAMA LENGKAP']);
  const namaSementara = formatCellValue(client['NAMA SEMENTARA']);
  const hasDistinctNamaSementara =
    Boolean(namaSementara) &&
    namaSementara.toLowerCase() !== namaLengkap.toLowerCase();
  const isDischarged = isClientDischarged(client);
  const rmNumber = formatCellValue(client['NO REKAM MEDIS']) || '-';
  const no = formatCellValue(getClientNoRaw(client)) || '-';
  const no2 = formatCellValue(client['NO. 2']) || '-';
  const tat = formatCellValue(client['TAT / TAT MEDIS']) || '-';
  const jenisPerawatan = formatCellValue(client['JENIS PERAWATAN']) || '-';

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

    doc.setFillColor(13, 148, 136);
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
      const cols = ALL_55_COLUMNS.filter((col) => col.section === section.id);
      const rows = cols.map((col) => {
        const rawVal = getClientColumnValue(client, col.key);
        let displayVal = formatCellValue(rawVal, col.isDate);
        if (col.isPhoto) {
          const photos = parseClientPhotos(rawVal);
          displayVal =
            photos.length > 0 ? photos.map((p) => p.url).join('\n') : 'Belum ada foto';
        }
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
          fillColor: [13, 148, 136],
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

    const totalPages = doc.getNumberOfPages();
    const todayStr = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Yayasan Rehabilitasi Nawasena Arsa Indonesia · Diunduh ${todayStr}`,
        marginX,
        pageHeight - 16
      );
      doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - marginX, pageHeight - 16, {
        align: 'right',
      });
    }

    const safeName =
      clientName
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'Klien';
    const safeRm = rmNumber
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const fileName =
      safeRm && safeRm !== '-' ? `Data_Klien_${safeName}_${safeRm}.pdf` : `Data_Klien_${safeName}.pdf`;

    doc.save(fileName);
    setPdfSavedToast(true);
    window.setTimeout(() => setPdfSavedToast(false), 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-client-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div className="min-h-screen px-4 py-6 flex items-center justify-center">
        <div
          className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Detail Header Nawasena */}
          <div className="px-6 py-4 bg-gradient-to-r from-nawasena-700 to-teal-800 text-white flex justify-between items-center gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 id="modal-client-title" className="text-lg font-bold truncate">
                    {clientName}
                  </h3>
                  {isDischarged && (
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-500 text-white rounded-md shrink-0">
                      DIPULANGKAN
                    </span>
                  )}
                </div>
                {hasDistinctNamaSementara && (
                  <p className="text-[11px] text-emerald-100 truncate">
                    Nama Sementara dari Admin: <strong>{namaSementara}</strong>
                  </p>
                )}
                <p className="text-xs text-nawasena-100 truncate">
                  No. {no} · No.2 {no2} · RM: {rmNumber} · {tat} · {jenisPerawatan}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onEditClient && (
                <button
                  type="button"
                  onClick={() => onEditClient(client)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-lg shadow-sm transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Data</span>
                </button>
              )}
              {onDeleteClient && (
                <button
                  type="button"
                  onClick={() => onDeleteClient(client)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-rose-500 hover:bg-rose-600 text-white rounded-lg shadow-sm transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 text-white rounded-lg transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{pdfSavedToast ? 'PDF Terunduh' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal detail"
                className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Filter Bagian */}
          <div className="px-6 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveFilterSection('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                activeFilterSection === 'all'
                  ? 'bg-nawasena-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Semua ({ALL_55_COLUMNS.length} Kolom)
            </button>
            {SECTION_METADATA.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveFilterSection(sec.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  activeFilterSection === sec.id
                    ? 'bg-nawasena-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {sec.id}. {sec.shortTitle}
              </button>
            ))}
          </div>

          {/* Detail Content */}
          <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5 text-sm">
            {visibleSections.map((section) => {
              const cols = ALL_55_COLUMNS.filter((col) => col.section === section.id);
              return (
                <div
                  key={section.id}
                  className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-nawasena-700">
                      {section.id}. {section.title}
                    </h4>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {cols.length} kolom
                    </span>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3">
                    {cols.map((col) => {
                      const rawVal = getClientColumnValue(client, col.key);
                      const displayVal = formatCellValue(rawVal, col.isDate);

                      if (col.isPhoto) {
                        const slotPhotos = parseClientPhotos(rawVal);
                        return (
                          <div key={col.key} className="min-w-0">
                            <dt className="text-[11px] font-medium text-slate-500 mb-1.5">
                              {col.label}
                            </dt>
                            <dd>
                              {slotPhotos.length === 0 ? (
                                <span className="text-xs text-slate-400">Belum ada foto</span>
                              ) : (
                                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200">
                                  <ClientAvatar
                                    foto={slotPhotos[0].url}
                                    name={col.label}
                                    size="md"
                                  />
                                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                                    {slotPhotos[0].url.startsWith('http') ? (
                                      <>
                                        <a
                                          href={slotPhotos[0].url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-nawasena-700 font-semibold hover:underline"
                                        >
                                          <span>Buka Foto di Drive</span>
                                          <ExternalLink className="w-3 h-3" />
                                        </a>
                                        <a
                                          href={slotPhotos[0].url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title={slotPhotos[0].url}
                                          className="block text-[11px] font-mono text-slate-500 hover:text-nawasena-700 hover:underline truncate"
                                        >
                                          {slotPhotos[0].url}
                                        </a>
                                      </>
                                    ) : (
                                      <span className="text-[11px] text-slate-600 break-all">
                                        {slotPhotos[0].url}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </dd>
                          </div>
                        );
                      }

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
                                  <span className="text-xs font-mono text-nawasena-700 tabular-nums">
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

          {/* Detail Footer */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
            <span className="text-xs text-slate-500">
              Yayasan Rehabilitasi Nawasena Arsa Indonesia · {ALL_55_COLUMNS.length} Kolom Data Klien
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl transition"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
