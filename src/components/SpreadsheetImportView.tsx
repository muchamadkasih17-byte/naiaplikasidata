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
  X,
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
  recordAdminUploadedClient,
} from '../utils/helpers';
import {
  buildImportedClients,
  detectHeaderRowIndex,
  downloadSpreadsheetTemplateXlsx,
  IMPORT_GROUP_OPTIONS,
  ImportedRowCandidate,
  ImportGroupKey,
  isTargetKeyAllowedByGroups,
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
  onCancel?: () => void;
}

export const SpreadsheetImportView: React.FC<SpreadsheetImportViewProps> = ({
  existingClients,
  onImportComplete,
  onNotify,
  onCancel,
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

  const [selectedGroups, setSelectedGroups] = useState<Set<ImportGroupKey>>(
    () => new Set<ImportGroupKey>(['data_diri', 'identitas', 'alamat', 'riwayat', 'konselor'])
  );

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
      existingClients,
      selectedGroups
    );
  }, [workbookData, headerRowIndex, columnMapping, existingClients, selectedGroups]);

  const mappedColumnCount = useMemo(
    () =>
      Object.values(columnMapping).filter(
        (key) => Boolean(key) && isTargetKeyAllowedByGroups(key, selectedGroups)
      ).length,
    [columnMapping, selectedGroups]
  );

  const toggleGroup = (group: ImportGroupKey) => {
    setSelectedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) {
        if (next.size === 1) return prev; // Minimal 1 kelompok aktif
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
  };

  const applyParsedWorkbook = (parsed: ParsedWorkbookData) => {
    const detectedHeaderIdx = detectHeaderRowIndex(parsed.rawRows);
    const headerRow = parsed.rawRows[detectedHeaderIdx] || [];
    const suggestedMap = suggestColumnMapping(headerRow);
    const initialCandidates = buildImportedClients(
      parsed.rawRows,
      detectedHeaderIdx,
      suggestedMap,
      existingClients,
      selectedGroups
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
      existingClients,
      selectedGroups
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
    const hasTempNameMapping = Object.values(columnMapping).includes('NAMA SEMENTARA');
    const hasRmMapping = Object.values(columnMapping).includes('NO REKAM MEDIS');
    if (!hasNameMapping && !hasTempNameMapping && !hasRmMapping) {
      setParseError(
        'Minimal kolom "NAMA LENGKAP", "NAMA SEMENTARA", atau "NO REKAM MEDIS" harus dipetakan sebelum menyimpan data.'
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
        String(
          item.record['NAMA LENGKAP'] ||
            item.record['NAMA SEMENTARA'] ||
            item.record['NO REKAM MEDIS'] ||
            ''
        ).trim() || `Baris ${item.sourceRowIndex}`;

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

        const importedRm = String(item.record['NO REKAM MEDIS'] || '').trim();
        const isManualImportRm = Boolean(importedRm);
        const payload: ClientPostPayload = {
          ...item.record,
          action: useUpdate ? 'update' : 'create',
          'NO': resolvedNo,
          'NO.': resolvedNo,
          'NO. 2': resolvedNo2,
          'MODE NO RM': isManualImportRm
            ? 'MANUAL'
            : useUpdate && item.matchedExistingClient?.['MODE NO RM']
              ? String(item.matchedExistingClient['MODE NO RM'])
              : 'AUTO',
          'NAMA KELUARGA (BS DIHUB)': resolvedFamily,
          'NO TELEPON/ HP': resolvedPhone,
          'TANGGAL': item.record['TANGGAL KEDATANGAN'],
          'TANGGAL KEDATANGAN': item.record['TANGGAL KEDATANGAN'],
          folderId: DEFAULT_DRIVE_FOLDER_ID,
          driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
          skipResequence: true,
          isRmManual: isManualImportRm,
          rmMode: isManualImportRm ? 'MANUAL' : 'AUTO',
          createdByAdmin: !useUpdate,
          uploadSource: !useUpdate ? 'import' : undefined,
        };

      // Bila update dan suatu kelompok tidak dicentang, pertahankan data lama untuk kelompok tersebut
      if (useUpdate && item.matchedExistingClient) {
        const existing = item.matchedExistingClient;
        ALL_55_COLUMNS.forEach((col) => {
          if (!isTargetKeyAllowedByGroups(col.key, selectedGroups)) {
            const oldVal = existing[col.key];
            if (oldVal !== undefined) {
              payload[col.key] = oldVal;
            }
          }
        });
        payload.rowNumber = existing._rowNumber;
        payload.originalNoRekamMedis = String(existing['NO REKAM MEDIS'] || '').trim();
        payload.originalNamaLengkap = String(existing['NAMA LENGKAP'] || '').trim();
      }

      try {
        const saveRes = await saveClient(payload);
        if (!useUpdate) {
          runningClients.push(payload);
          recordAdminUploadedClient({
            noRekamMedis: String(payload['NO REKAM MEDIS'] || '').trim(),
            namaLengkap: String(payload['NAMA LENGKAP'] || '').trim(),
            namaSementara: String(payload['NAMA SEMENTARA'] || '').trim(),
            tanggalKedatangan: String(payload['TANGGAL KEDATANGAN'] || '').trim(),
            rowNumber: typeof saveRes.rowNumber === 'number' ? saveRes.rowNumber : null,
            source: 'import',
          });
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
    const hasAnyManualImportRm = selectedCandidates.some((c) =>
      Boolean(String(c.record['NO REKAM MEDIS'] || '').trim())
    );
    if ((created > 0 || updated > 0) && !hasAnyManualImportRm) {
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
      onImportComplete(`Upload data selesai: ${parts.join(', ')}.${reseqNote}`);
    } else if (skipped > 0 && failed.length === 0) {
      onNotify(`${skipped} baris dilewati karena sudah ada di Spreadsheet.`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#5E217A] text-white flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Upload Data Dari Luar / Tarik Data
            </h2>
            <p className="text-xs text-slate-500">
              Pilih file Excel atau CSV, tentukan kelompok data yang ditarik, lalu periksa tabel pratinjau sebelum menyimpan.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={downloadSpreadsheetTemplateXlsx}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#5E217A] bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Template Excel</span>
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={isImporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap disabled:opacity-50"
            >
              <X className="w-4 h-4" />
              <span>Batal</span>
            </button>
          )}
        </div>
      </div>

      {/* Pilihan Sumber File & Kelompok Data */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Kiri: Sumber File Excel / CSV atau Tautan */}
        <div className="xl:col-span-7 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => {
                  setSourceMode('file');
                  setParseError(null);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
                  sourceMode === 'file'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>File Excel / CSV</span>
              </button>
              <button
                type="button"
                disabled={isImporting}
                onClick={() => {
                  setSourceMode('url');
                  setParseError(null);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
                  sourceMode === 'url'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Tautan Google Sheets</span>
              </button>
            </div>

            {workbookData && (
              <button
                type="button"
                disabled={isImporting}
                onClick={handleResetImport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ganti File</span>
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
                className={`rounded-2xl border-2 border-dashed px-6 py-7 text-center cursor-pointer transition ${
                  isDragging
                    ? 'border-[#6AAE1F] bg-[#8CC63F]/15'
                    : 'border-slate-300 bg-[#F7F9F2]/60 hover:border-[#8CC63F] hover:bg-[#8CC63F]/10'
                }`}
              >
                {isParsing ? (
                  <div className="flex flex-col items-center gap-2 text-slate-600">
                    <Loader2 className="w-7 h-7 text-[#5E217A] animate-spin" />
                    <p className="text-sm font-semibold text-slate-800">
                      Membaca file spreadsheet...
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-11 h-11 rounded-xl bg-[#8CC63F]/20 text-[#3E1252] flex items-center justify-center">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {workbookData
                        ? `File dimuat: ${workbookData.fileName}`
                        : 'Pilih atau seret file Excel / CSV ke sini'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Format didukung: <strong className="text-slate-700">.xlsx, .xls, .csv, .ods</strong>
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
                  className="flex-1 px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
                />
                <button
                  type="submit"
                  disabled={isParsing || isImporting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl transition whitespace-nowrap disabled:opacity-60"
                >
                  {isParsing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memuat...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Muat Data</span>
                    </>
                  )}
                </button>
              </div>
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

        {/* Kanan: 5 Checkbox Kelompok Data */}
        <div className="xl:col-span-5 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Pilih Kelompok Data Yang Ditarik
              </h3>
              <p className="text-[11px] text-slate-500">
                Centang kelompok kolom yang ingin dimasukkan dari file.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-[#5E217A] bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg tabular-nums">
              {selectedGroups.size}/5
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
            {IMPORT_GROUP_OPTIONS.map((group) => {
              const checked = selectedGroups.has(group.id);
              return (
                <label
                  key={group.id}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition select-none ${
                    checked
                      ? 'bg-[#8CC63F]/10 border-[#8CC63F]/50 text-slate-900'
                      : 'bg-slate-50/60 border-slate-200 text-slate-500 hover:bg-slate-100/60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isImporting}
                    onChange={() => toggleGroup(group.id)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#6AAE1F] focus:ring-[#8CC63F] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">{group.label}</div>
                    <div className="text-[11px] text-slate-500 leading-snug">{group.description}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Preview Tabel & Aksi Batal / Simpan */}
      {workbookData && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              {workbookData.sheetNames.length > 1 && uploadedFile && (
                <div>
                  <label
                    htmlFor="import-sheet-select"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Sheet
                  </label>
                  <select
                    id="import-sheet-select"
                    value={workbookData.selectedSheet}
                    disabled={isParsing || isImporting}
                    onChange={(e) => void handleSheetTabChange(e.target.value)}
                    className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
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
                  Baris Header
                </label>
                <input
                  id="import-header-row"
                  type="number"
                  min={1}
                  max={Math.max(1, workbookData.rawRows.length)}
                  value={headerRowIndex + 1}
                  disabled={isImporting}
                  onChange={(e) => handleHeaderRowChange(Number(e.target.value) || 1)}
                  className="w-20 px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
                />
              </div>

              <div>
                <label
                  htmlFor="import-duplicate-mode"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Jika Data Sudah Ada
                </label>
                <select
                  id="import-duplicate-mode"
                  value={duplicateMode}
                  disabled={isImporting}
                  onChange={(e) => setDuplicateMode(e.target.value as DuplicateMode)}
                  className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
                >
                  <option value="skip">Lewati Duplikat</option>
                  <option value="update">Perbarui Data Lama</option>
                  <option value="create">Tambah Baris Baru</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMappingPanel((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  Pemetaan Kolom ({mappedColumnCount}/{headerRowCells.length})
                </span>
              </button>
            </div>
          </div>

          {showMappingPanel && (
            <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900">
                  Pemetaan Kolom File ke Kolom Aplikasi
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMappingPanel(false)}
                  className="text-xs font-semibold text-[#5E217A] hover:underline"
                >
                  Tutup Pemetaan
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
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
                        className="w-1/2 px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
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

          {importProgress && (
            <div className="px-4 py-3.5 bg-purple-50 border-b border-purple-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#3E1252]">
                  <Loader2 className="w-4 h-4 text-[#5E217A] animate-spin shrink-0" />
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
              <div className="w-full h-2 rounded-full bg-purple-100 overflow-hidden">
                <div
                  className="h-full bg-[#5E217A] transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      (importProgress.current / Math.max(1, importProgress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {importResult && (
            <div className="px-4 py-3.5 bg-[#8CC63F]/15 border-b border-[#8CC63F]/40 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-[#3E1252]">
                <CheckCircle2 className="w-4 h-4 text-[#6AAE1F] shrink-0" />
                <span className="tabular-nums">
                  Hasil Simpan: {importResult.created} ditambahkan · {importResult.updated} diperbarui ·{' '}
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
                </div>
              )}
            </div>
          )}

          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="tabular-nums">
              Preview: <strong className="text-slate-900">{candidates.length}</strong> baris terbaca ·{' '}
              <strong className="text-[#5E217A]">{selectedCandidates.length}</strong> dipilih
            </span>
          </div>

          <div className="overflow-x-auto max-h-[52vh]">
            <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-10 border-r border-slate-200">
                    <input
                      type="checkbox"
                      checked={allCandidatesSelected}
                      disabled={isImporting || candidates.length === 0}
                      onChange={toggleSelectAll}
                      aria-label="Pilih semua baris"
                      className="w-4 h-4 rounded border-slate-300 text-[#6AAE1F] focus:ring-[#8CC63F] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3 border-r border-slate-200">Baris</th>
                  <th className="py-3 px-3 border-r border-slate-200">Status</th>
                  <th className="py-3 px-3 border-r border-slate-200">No. RM</th>
                  <th className="py-3 px-3 border-r border-slate-200">Nama</th>
                  <th className="py-3 px-3 border-r border-slate-200">Tgl Datang</th>
                  {selectedGroups.has('identitas') && (
                    <th className="py-3 px-3 border-r border-slate-200">NIK / Perawatan</th>
                  )}
                  {selectedGroups.has('alamat') && (
                    <th className="py-3 px-3 border-r border-slate-200">Kabupaten</th>
                  )}
                  {selectedGroups.has('konselor') && (
                    <>
                      <th className="py-3 px-3 border-r border-slate-200">Konselor</th>
                      <th className="py-3 px-3">Tgl Pulang</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 px-4 text-center text-slate-500">
                      Tidak ada baris terbaca. Periksa Baris Header atau Pemetaan Kolom.
                    </td>
                  </tr>
                ) : (
                  candidates.map((item) => {
                    const isChecked = selectedRows.has(item.sourceRowIndex);
                    const rec = item.record;
                    const displayNama =
                      String(rec['NAMA LENGKAP'] || rec['NAMA SEMENTARA'] || '') || '-';
                    const statusLabel = item.matchedExistingClient
                      ? duplicateMode === 'skip'
                        ? 'Sudah ada (Lewati)'
                        : duplicateMode === 'update'
                          ? 'Sudah ada (Update)'
                          : 'Tambah Baru'
                      : 'Data Baru';

                    return (
                      <tr
                        key={item.sourceRowIndex}
                        className={isChecked ? 'bg-[#8CC63F]/10 hover:bg-[#8CC63F]/15' : 'hover:bg-slate-50'}
                      >
                        <td className="py-2.5 px-3 text-center border-r border-slate-100">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isImporting}
                            onChange={() => toggleSelectRow(item.sourceRowIndex)}
                            aria-label={`Pilih baris ${item.sourceRowIndex}`}
                            className="w-4 h-4 rounded border-slate-300 text-[#6AAE1F] focus:ring-[#8CC63F] cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 border-r border-slate-100">
                          #{item.sourceRowIndex}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-semibold border-r border-slate-100 ${
                            item.matchedExistingClient ? 'text-amber-700' : 'text-[#6AAE1F]'
                          }`}
                        >
                          {statusLabel}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#5E217A] border-r border-slate-100">
                          {String(rec['NO REKAM MEDIS'] || '') || '-'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 border-r border-slate-100">
                          {displayNama}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 border-r border-slate-100">
                          {String(rec['TANGGAL KEDATANGAN'] || '') || '-'}
                        </td>
                        {selectedGroups.has('identitas') && (
                          <td className="py-2.5 px-3 text-slate-700 border-r border-slate-100">
                            {String(rec['NIK'] || rec['JENIS PERAWATAN'] || '') || '-'}
                          </td>
                        )}
                        {selectedGroups.has('alamat') && (
                          <td className="py-2.5 px-3 text-slate-700 border-r border-slate-100">
                            {String(rec['KABUPATEN'] || '') || '-'}
                          </td>
                        )}
                        {selectedGroups.has('konselor') && (
                          <>
                            <td className="py-2.5 px-3 text-slate-700 border-r border-slate-100">
                              {String(rec['NAMA KONSELOR'] || '') || '-'}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                              {String(rec['TANGGAL KEPULANGAN'] || '') || '-'}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Tombol Batal & Simpan */}
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                if (onCancel) onCancel();
                else handleResetImport();
              }}
              className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={selectedCandidates.length === 0 || isImporting}
              onClick={() => void handleStartImport()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-sm transition disabled:opacity-50"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan ({selectedCandidates.length})</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
