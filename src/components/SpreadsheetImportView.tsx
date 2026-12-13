import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { ALL_55_COLUMNS, ClientPostPayload, ClientRecord } from '../types/client';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  resequenceClientRecords,
  saveClient,
} from '../services/api';
import {
  extractPhonesFromFamilyContacts,
  formatFamilyContactsNamesOnly,
  generateNextClientNumbers,
  parseFamilyContactsString,
} from '../utils/helpers';
import {
  buildImportedClients,
  detectHeaderRowIndex,
  downloadSpreadsheetTemplateXlsx,
  ImportedRowCandidate,
  ParsedWorkbookData,
  parseGoogleSheetUrl,
  parseSpreadsheetFile,
  readSpreadsheetSheetFromFile,
  suggestColumnMapping,
} from '../utils/spreadsheetImport';

type SourceMode = 'file' | 'url';
type DuplicateMode = 'skip' | 'update' | 'create';

interface SpreadsheetImportViewProps {
  existingClients: ClientRecord[];
  onImportComplete: (summaryText: string) => void;
  onNotify: (message: string) => void;
}

export const SpreadsheetImportView: React.FC<SpreadsheetImportViewProps> = ({
  existingClients,
  onImportComplete,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelImportRef = useRef(false);

  const [sourceMode, setSourceMode] = useState<SourceMode>('file');
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [workbookData, setWorkbookData] = useState<ParsedWorkbookData | null>(null);
  const [headerRowIndex, setHeaderRowIndex] = useState<number>(0);
  const [columnMapping, setColumnMapping] = useState<Record<number, string>>({});
  const [showMappingPanel, setShowMappingPanel] = useState(false);

  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [selectedRows, setSelectedRows] = useState<Set<number>>(() => new Set());
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [importResult, setImportResult] = useState<{
    created: number;
    updated: number;
    skipped: number;
    failed: Array<{ row: number; name: string; reason: string }>;
  } | null>(null);

  const headerRowCells = useMemo(() => {
    if (!workbookData) return [];
    return workbookData.rawRows[headerRowIndex] || [];
  }, [workbookData, headerRowIndex]);

  const candidates: ImportedRowCandidate[] = useMemo(() => {
    if (!workbookData) return [];
    return buildImportedClients(
      workbookData.rawRows,
      headerRowIndex,
      columnMapping,
      existingClients
    );
  }, [workbookData, headerRowIndex, columnMapping, existingClients]);

  const mappedColumnCount = useMemo(
    () => Object.values(columnMapping).filter(Boolean).length,
    [columnMapping]
  );

  const applyParsedWorkbook = (parsed: ParsedWorkbookData) => {
    const detectedHeaderIdx = detectHeaderRowIndex(parsed.rawRows);
    const headerRow = parsed.rawRows[detectedHeaderIdx] || [];
    const suggestedMap = suggestColumnMapping(headerRow);
    const initialCandidates = buildImportedClients(
      parsed.rawRows,
      detectedHeaderIdx,
      suggestedMap,
      existingClients
    );

    setWorkbookData(parsed);
    setHeaderRowIndex(detectedHeaderIdx);
    setColumnMapping(suggestedMap);
    setSelectedRows(new Set(initialCandidates.map((c) => c.sourceRowIndex)));
    setImportResult(null);
    setParseError(null);
    setShowMappingPanel(Object.values(suggestedMap).filter(Boolean).length === 0);
  };

  const handleFilePicked = async (file: File) => {
    setParseError(null);
    setImportResult(null);
    setIsParsing(true);
    try {
      const parsed = await parseSpreadsheetFile(file);
      setUploadedFile(file);
      applyParsedWorkbook(parsed);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal membaca file spreadsheet yang dipilih.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleFilePicked(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFilePicked(file);
    }
  };

  const handleFetchGoogleSheetUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetUrlInput.trim()) {
      setParseError('Masukkan tautan Google Spreadsheet terlebih dahulu.');
      return;
    }
    setParseError(null);
    setImportResult(null);
    setIsParsing(true);
    try {
      const parsed = await parseGoogleSheetUrl(sheetUrlInput);
      setUploadedFile(null);
      applyParsedWorkbook(parsed);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal mengambil data dari Google Spreadsheet.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleSheetTabChange = async (sheetName: string) => {
    if (!workbookData || !uploadedFile) return;
    setIsParsing(true);
    setParseError(null);
    try {
      const rawRows = await readSpreadsheetSheetFromFile(uploadedFile, sheetName);
      applyParsedWorkbook({
        ...workbookData,
        selectedSheet: sheetName,
        rawRows,
      });
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal membaca lembar kerja yang dipilih.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleHeaderRowChange = (nextRowOneBased: number) => {
    if (!workbookData) return;
    const idx = Math.max(0, Math.min(workbookData.rawRows.length - 1, nextRowOneBased - 1));
    const headerRow = workbookData.rawRows[idx] || [];
    const suggestedMap = suggestColumnMapping(headerRow);
    const nextCandidates = buildImportedClients(
      workbookData.rawRows,
      idx,
      suggestedMap,
      existingClients
    );
    setHeaderRowIndex(idx);
    setColumnMapping(suggestedMap);
    setSelectedRows(new Set(nextCandidates.map((c) => c.sourceRowIndex)));
  };

  const handleColumnMappingChange = (colIdx: number, targetKey: string) => {
    setColumnMapping((prev) => {
      const next = { ...prev };
      if (!targetKey) {
        delete next[colIdx];
      } else {
        // Pastikan 1 kolom sistem hanya dipetakan dari 1 kolom sumber
        Object.keys(next).forEach((k) => {
          if (next[Number(k)] === targetKey) {
            delete next[Number(k)];
          }
        });
        next[colIdx] = targetKey;
      }
      return next;
    });
  };

  const toggleSelectRow = (rowIdx: number) => {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowIdx)) next.delete(rowIdx);
      else next.add(rowIdx);
      return next;
    });
  };

  const allCandidatesSelected =
    candidates.length > 0 && candidates.every((c) => selectedRows.has(c.sourceRowIndex));

  const toggleSelectAll = () => {
    if (allCandidatesSelected) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(candidates.map((c) => c.sourceRowIndex)));
    }
  };

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => selectedRows.has(c.sourceRowIndex)),
    [candidates, selectedRows]
  );

  const handleResetImport = () => {
    setWorkbookData(null);
    setUploadedFile(null);
    setColumnMapping({});
    setSelectedRows(new Set());
    setParseError(null);
    setImportResult(null);
    setImportProgress(null);
    setShowMappingPanel(false);
  };

  const handleStartImport = async () => {
    if (selectedCandidates.length === 0 || isImporting) return;

    const hasNameMapping = Object.values(columnMapping).includes('NAMA LENGKAP');
    const hasRmMapping = Object.values(columnMapping).includes('NO REKAM MEDIS');
    if (!hasNameMapping && !hasRmMapping) {
      setParseError(
        'Minimal kolom "NAMA LENGKAP" atau "NO REKAM MEDIS" harus dipetakan sebelum mengimpor data.'
      );
      setShowMappingPanel(true);
      return;
    }

    cancelImportRef.current = false;
    setIsImporting(true);
    setParseError(null);
    setImportResult(null);

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const failed: Array<{ row: number; name: string; reason: string }> = [];

    const runningClients = [...existingClients];

    for (let i = 0; i < selectedCandidates.length; i++) {
      if (cancelImportRef.current) break;

      const item = selectedCandidates[i];
      const displayName =
        String(item.record['NAMA LENGKAP'] || item.record['NO REKAM MEDIS'] || '').trim() ||
        `Baris ${item.sourceRowIndex}`;

      setImportProgress({
        current: i + 1,
        total: selectedCandidates.length,
        currentName: displayName,
      });

      if (item.matchedExistingClient && duplicateMode === 'skip') {
        skipped++;
        continue;
      }

      const useUpdate = Boolean(item.matchedExistingClient && duplicateMode === 'update');
      const autoNums = generateNextClientNumbers(
        item.record['TANGGAL KEDATANGAN'],
        item.record['BULAN'],
        runningClients,
        useUpdate ? item.matchedExistingClient : null
      );
      const resolvedNo = String(item.record['NO.'] || item.record['NO'] || '').trim() || autoNums.no;
      const resolvedNo2 = String(item.record['NO. 2'] || '').trim() || autoNums.no2;
      const parsedFamily = parseFamilyContactsString(item.record['NAMA KELUARGA (BS DIHUB)']);
      const parsedPhone = extractPhonesFromFamilyContacts(parsedFamily);
      const resolvedPhone = String(item.record['NO TELEPON/ HP'] || '').trim() || parsedPhone;
      const resolvedFamily = parsedPhone
        ? formatFamilyContactsNamesOnly(parsedFamily)
        : String(item.record['NAMA KELUARGA (BS DIHUB)'] || '').trim();

      const payload: ClientPostPayload = {
        ...item.record,
        action: useUpdate ? 'update' : 'create',
        'NO': resolvedNo,
        'NO.': resolvedNo,
        'NO. 2': resolvedNo2,
        'NAMA KELUARGA (BS DIHUB)': resolvedFamily,
        'NO TELEPON/ HP': resolvedPhone,
        'TANGGAL': item.record['TANGGAL KEDATANGAN'],
        'TANGGAL KEDATANGAN': item.record['TANGGAL KEDATANGAN'],
        folderId: DEFAULT_DRIVE_FOLDER_ID,
        driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
        skipResequence: true,
      };

      if (useUpdate && item.matchedExistingClient) {
        payload.rowNumber = item.matchedExistingClient._rowNumber;
        payload.originalNoRekamMedis = String(
          item.matchedExistingClient['NO REKAM MEDIS'] || ''
        ).trim();
        payload.originalNamaLengkap = String(
          item.matchedExistingClient['NAMA LENGKAP'] || ''
        ).trim();
      }

      try {
        await saveClient(payload);
        if (!useUpdate) {
          runningClients.push(payload);
        }
        if (useUpdate) updated++;
        else created++;
      } catch (err) {
        failed.push({
          row: item.sourceRowIndex,
          name: displayName,
          reason: err instanceof Error ? err.message : 'Gagal menyimpan baris ke server.',
        });
      }
    }

    let reseqNote = '';
    if (created > 0 || updated > 0) {
      try {
        const reseqRes = await resequenceClientRecords();
        if (reseqRes.supported) {
          reseqNote = ` (${reseqRes.updatedRows} baris dirapikan, ${reseqRes.renamedPhotos} foto Drive disesuaikan)`;
        }
      } catch {
        // Jangan gagalkan status impor jika resequence gagal
      }
    }

    setIsImporting(false);
    setImportProgress(null);
    setImportResult({ created, updated, skipped, failed });

    if (created > 0 || updated > 0) {
      const parts: string[] = [];
      if (created > 0) parts.push(`${created} data baru ditambahkan`);
      if (updated > 0) parts.push(`${updated} data diperbarui`);
      if (skipped > 0) parts.push(`${skipped} duplikat dilewati`);
      onImportComplete(`Impor selesai: ${parts.join(', ')}.${reseqNote}`);
    } else if (skipped > 0 && failed.length === 0) {
      onNotify(`${skipped} baris dilewati karena sudah ada di Spreadsheet.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Template Download */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-nawasena-50 text-nawasena-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">
              Impor Data dari File Spreadsheet yang Sudah Ada
            </h2>
            <p className="text-xs text-slate-500">
              Unggah file Excel (.xlsx / .xls), CSV, atau ambil langsung dari tautan Google Spreadsheet untuk digabungkan ke database klien.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={downloadSpreadsheetTemplateXlsx}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-100 border border-teal-200 rounded-xl transition whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Unduh Template Excel (.xlsx)</span>
        </button>
      </div>

      {/* Pilihan Sumber Input (File Lokal vs Tautan Google Sheets) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                setSourceMode('file');
                setParseError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
                sourceMode === 'file'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Unggah File Excel / CSV</span>
            </button>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                setSourceMode('url');
                setParseError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
                sourceMode === 'url'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Dari Tautan Google Sheets</span>
            </button>
          </div>

          {workbookData && (
            <button
              type="button"
              disabled={isImporting}
              onClick={handleResetImport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ganti File / Reset</span>
            </button>
          )}
        </div>

        {sourceMode === 'file' ? (
          <div>
            <input
              ref={fileInputRef}
              id="spreadsheet-file-input"
              type="file"
              accept=".xlsx,.xls,.csv,.ods"
              onChange={handleFileInputChange}
              className="sr-only"
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !isParsing && !isImporting && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isParsing && !isImporting) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-2xl border-2 border-dashed px-6 py-8 text-center cursor-pointer transition ${
                isDragging
                  ? 'border-nawasena-600 bg-nawasena-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-nawasena-500 hover:bg-nawasena-50/30'
              }`}
            >
              {isParsing ? (
                <div className="flex flex-col items-center gap-2 text-slate-600">
                  <Loader2 className="w-8 h-8 text-nawasena-600 animate-spin" />
                  <p className="text-sm font-semibold text-slate-800">
                    Membaca isi spreadsheet...
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-nawasena-100 text-nawasena-700 flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {workbookData
                      ? `File dimuat: ${workbookData.fileName}`
                      : 'Pilih atau seret file spreadsheet ke sini'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-xl">
                    Mendukung file <strong className="text-slate-700">.xlsx, .xls, .csv,</strong> dan{' '}
                    <strong className="text-slate-700">.ods</strong> hasil unduhan dari Google Sheets maupun Microsoft Excel.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleFetchGoogleSheetUrl(e)} className="space-y-3">
            <label
              htmlFor="gsheet-url-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Tempel Tautan Google Spreadsheet
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="gsheet-url-input"
                type="url"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit#gid=0"
                className="flex-1 px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500"
              />
              <button
                type="submit"
                disabled={isParsing || isImporting}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengambil Data...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Muat Spreadsheet</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Agar dapat dibaca langsung dari tautan, pastikan izin berbagi Google Sheets disetel ke{' '}
              <strong>Siapa saja yang memiliki tautan (Lihat)</strong>. Jika bersifat privat, unduh dulu sebagai <strong>Excel (.xlsx)</strong> lalu unggah di tab sebelah.
            </p>
          </form>
        )}

        {parseError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}
      </div>

      {/* Konfigurasi Sheet, Pemetaan Kolom & Pratinjau Data */}
      {workbookData && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Toolbar Pengaturan Impor */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              {workbookData.sheetNames.length > 1 && uploadedFile && (
                <div>
                  <label
                    htmlFor="import-sheet-select"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Lembar Kerja (Sheet)
                  </label>
                  <select
                    id="import-sheet-select"
                    value={workbookData.selectedSheet}
                    disabled={isParsing || isImporting}
                    onChange={(e) => void handleSheetTabChange(e.target.value)}
                    className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                  >
                    {workbookData.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="import-header-row"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Baris Judul Kolom
                </label>
                <input
                  id="import-header-row"
                  type="number"
                  min={1}
                  max={Math.max(1, workbookData.rawRows.length)}
                  value={headerRowIndex + 1}
                  disabled={isImporting}
                  onChange={(e) => handleHeaderRowChange(Number(e.target.value) || 1)}
                  className="w-24 px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                />
              </div>

              <div>
                <label
                  htmlFor="import-duplicate-mode"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Jika Nama / No. RM Sudah Ada
                </label>
                <select
                  id="import-duplicate-mode"
                  value={duplicateMode}
                  disabled={isImporting}
                  onChange={(e) => setDuplicateMode(e.target.value as DuplicateMode)}
                  className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                >
                  <option value="skip">Lewati (Jangan duplikasi)</option>
                  <option value="update">Perbarui data yang sudah ada</option>
                  <option value="create">Tetap tambah sebagai baris baru</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMappingPanel((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  Pemetaan Kolom ({mappedColumnCount}/{headerRowCells.length})
                </span>
              </button>

              <button
                type="button"
                disabled={selectedCandidates.length === 0 || isImporting}
                onClick={() => void handleStartImport()}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengimpor...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Impor {selectedCandidates.length} Data ke Spreadsheet</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Panel Pemetaan Kolom Manual (Opsional) */}
          {showMappingPanel && (
            <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Sesuaikan Pemetaan Kolom File ke Kolom Aplikasi
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Kolom yang namanya sama atau mirip sudah dipetakan otomatis. Ubah dropdown jika ada kolom yang belum cocok.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMappingPanel(false)}
                  className="text-xs font-semibold text-nawasena-700 hover:underline"
                >
                  Tutup Pemetaan
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {headerRowCells.map((rawHeader, colIdx) => {
                  const headerLabel = String(rawHeader ?? '').trim() || `Kolom ${colIdx + 1}`;
                  return (
                    <div
                      key={colIdx}
                      className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    >
                      <span
                        className="w-1/2 truncate font-medium text-slate-700"
                        title={headerLabel}
                      >
                        {headerLabel}
                      </span>
                      <select
                        value={columnMapping[colIdx] || ''}
                        disabled={isImporting}
                        onChange={(e) => handleColumnMappingChange(colIdx, e.target.value)}
                        aria-label={`Pemetaan kolom ${headerLabel}`}
                        className="w-1/2 px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                      >
                        <option value="">-- Abaikan --</option>
                        {ALL_55_COLUMNS.map((col) => (
                          <option key={col.key} value={col.key}>
                            {col.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Progress Bar Saat Impor Berjalan */}
          {importProgress && (
            <div className="px-4 py-3.5 bg-nawasena-50 border-b border-teal-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-nawasena-900">
                  <Loader2 className="w-4 h-4 text-nawasena-600 animate-spin shrink-0" />
                  <span className="tabular-nums">
                    Menyimpan {importProgress.current} dari {importProgress.total}:{' '}
                    {importProgress.currentName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    cancelImportRef.current = true;
                  }}
                  className="text-xs font-semibold text-rose-700 hover:underline"
                >
                  Hentikan
                </button>
              </div>
              <div className="w-full h-2 rounded-full bg-teal-100 overflow-hidden">
                <div
                  className="h-full bg-nawasena-600 transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      (importProgress.current / Math.max(1, importProgress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Ringkasan Hasil Impor */}
          {importResult && (
            <div className="px-4 py-3.5 bg-emerald-50 border-b border-emerald-200 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="tabular-nums">
                  Hasil Impor: {importResult.created} ditambahkan · {importResult.updated} diperbarui ·{' '}
                  {importResult.skipped} dilewati · {importResult.failed.length} gagal
                </span>
              </div>
              {importResult.failed.length > 0 && (
                <div className="text-rose-800 space-y-1 pl-6">
                  {importResult.failed.slice(0, 5).map((f) => (
                    <div key={f.row}>
                      Baris {f.row} ({f.name}): {f.reason}
                    </div>
                  ))}
                  {importResult.failed.length > 5 && (
                    <div>...dan {importResult.failed.length - 5} baris gagal lainnya.</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Info Ringkas Baris Terbaca */}
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="tabular-nums">
              Ditemukan <strong className="text-slate-900">{candidates.length}</strong> baris data ·{' '}
              <strong className="text-nawasena-700">{selectedCandidates.length}</strong> dipilih untuk impor ·{' '}
              <strong className="text-amber-700">
                {candidates.filter((c) => c.matchedExistingClient).length}
              </strong>{' '}
              cocok dengan data yang sudah ada
            </span>
          </div>

          {/* Tabel Pratinjau Data */}
          <div className="overflow-x-auto max-h-[58vh]">
            <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-10 border-r border-slate-200">
                    <input
                      type="checkbox"
                      checked={allCandidatesSelected}
                      disabled={isImporting || candidates.length === 0}
                      onChange={toggleSelectAll}
                      aria-label="Pilih semua baris impor"
                      className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3 border-r border-slate-200">Baris File</th>
                  <th className="py-3 px-3 border-r border-slate-200">Status</th>
                  <th className="py-3 px-3 border-r border-slate-200">NO REKAM MEDIS</th>
                  <th className="py-3 px-3 border-r border-slate-200">NAMA LENGKAP</th>
                  <th className="py-3 px-3 border-r border-slate-200">TGL KEDATANGAN</th>
                  <th className="py-3 px-3 border-r border-slate-200">JENIS PERAWATAN</th>
                  <th className="py-3 px-3 border-r border-slate-200">KABUPATEN</th>
                  <th className="py-3 px-3 border-r border-slate-200">NAMA KONSELOR</th>
                  <th className="py-3 px-3 border-r border-slate-200">TGL KEPULANGAN</th>
                  <th className="py-3 px-3 border-r border-slate-200">23 HARI</th>
                  <th className="py-3 px-3">LAMA PERAWATAN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-10 px-4 text-center text-slate-500">
                      Tidak ada baris data klien yang terbaca. Coba ubah nomor{' '}
                      <strong>Baris Judul Kolom</strong> atau periksa{' '}
                      <strong>Pemetaan Kolom</strong>.
                    </td>
                  </tr>
                ) : (
                  candidates.map((item) => {
                    const isChecked = selectedRows.has(item.sourceRowIndex);
                    const rec = item.record;
                    const statusLabel = item.matchedExistingClient
                      ? duplicateMode === 'skip'
                        ? 'Sudah ada (Lewati)'
                        : duplicateMode === 'update'
                          ? 'Sudah ada (Perbarui)'
                          : 'Sudah ada (Tambah Baru)'
                      : 'Data Baru';

                    return (
                      <tr
                        key={item.sourceRowIndex}
                        className={isChecked ? 'bg-nawasena-50/40 hover:bg-nawasena-50/70' : 'hover:bg-slate-50'}
                      >
                        <td className="py-2 px-3 text-center border-r border-slate-100">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isImporting}
                            onChange={() => toggleSelectRow(item.sourceRowIndex)}
                            aria-label={`Pilih baris ${item.sourceRowIndex}`}
                            className="w-4 h-4 rounded border-slate-300 text-nawasena-600 focus:ring-nawasena-500 cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-500 border-r border-slate-100">
                          #{item.sourceRowIndex}
                        </td>
                        <td
                          className={`py-2 px-3 font-semibold border-r border-slate-100 ${
                            item.matchedExistingClient ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {statusLabel}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums font-semibold text-nawasena-700 border-r border-slate-100">
                          {String(rec['NO REKAM MEDIS'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-100">
                          {String(rec['NAMA LENGKAP'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-700 border-r border-slate-100">
                          {String(rec['TANGGAL KEDATANGAN'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-100">
                          {String(rec['JENIS PERAWATAN'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-100">
                          {String(rec['KABUPATEN'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-100">
                          {String(rec['NAMA KONSELOR'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-700 border-r border-slate-100">
                          {String(rec['TANGGAL KEPULANGAN'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-100">
                          {String(rec['23 HARI'] || '') || '-'}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {String(rec['LAMA PERAWATAN'] || '') || '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
