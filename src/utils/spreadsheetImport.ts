import * as XLSX from 'xlsx';
import {
  ALL_55_COLUMNS,
  BULAN_OPTIONS,
  ClientRecord,
  createEmptyClientForm,
  SUBSTANCE_KEYS,
  TREATMENT_HISTORY_BOOL_KEYS,
} from '../types/client';
import {
  calculate23HariStatus,
  calculateAgeFromBirthDate,
  calculateDaysBetween,
  extractPhonesFromFamilyContacts,
  formatFamilyContactsNamesOnly,
  getMonthNameFromDate,
  isAffirmative,
  parseFamilyContactsString,
} from './helpers';

export interface ParsedWorkbookData {
  fileName: string;
  sheetNames: string[];
  selectedSheet: string;
  rawRows: unknown[][];
}

export interface ImportedRowCandidate {
  sourceRowIndex: number; // 1-based row number in source spreadsheet
  record: ClientRecord;
  hasNameOrRm: boolean;
  lookupName: string;
  lookupRm: string;
  matchedExistingClient: ClientRecord | null;
}

export type ImportGroupKey =
  | 'data_diri'
  | 'identitas'
  | 'alamat'
  | 'riwayat'
  | 'konselor';

export const IMPORT_GROUP_OPTIONS: ReadonlyArray<{
  id: ImportGroupKey;
  label: string;
  description: string;
}> = [
  { id: 'data_diri', label: 'Data Diri', description: 'Nama, No. RM, tgl masuk, kontak keluarga' },
  { id: 'identitas', label: 'Identitas', description: 'NIK, TAT, orang tua, lahir, pekerjaan' },
  { id: 'alamat', label: 'Alamat', description: 'Jl/RT/RW, desa, kecamatan, kab/provinsi' },
  { id: 'riwayat', label: 'Riwayat', description: 'Zat, penyakit, riwayat perawatan' },
  { id: 'konselor', label: 'Konselor', description: 'Konselor, asisten, PJ, tanggal pulang' },
];

export const IMPORT_GROUP_COLUMNS: Record<ImportGroupKey, Set<string>> = {
  data_diri: new Set([
    'NO',
    'NO.',
    'NO. 2',
    'NO REKAM MEDIS',
    'L/P',
    'TANGGAL KEDATANGAN',
    'TANGGAL',
    'BULAN',
    'SUMBER PASIEN',
    'SUMBER BIAYA',
    'NAMA SEMENTARA',
    'PENJELASAN DARI GRUP',
    'NAMA LENGKAP',
    'NO TELEPON/ HP',
    'NAMA KELUARGA (BS DIHUB)',
  ]),
  identitas: new Set([
    'TAT / TAT MEDIS',
    'NOMOR REKOM',
    'JENIS PERAWATAN',
    'NIK',
    'NAMA IBU',
    'NAMA AYAH',
    'TEMPAT LAHIR',
    'TANGGAL LAHIR',
    'UMUR',
    'GOL. DARAH',
    'AGAMA',
    'SUKU',
    'STATUS MENIKAH',
    'PENDIDIKAN TERAKHIR',
    'PEKERJAAN',
  ]),
  alamat: new Set([
    'ALAMAT RUMAH',
    'JL/DESA - RT/RW',
    'DESA/KELURAHAN',
    'KECAMATAN',
    'KABUPATEN',
    'PROVINSI',
  ]),
  riwayat: new Set([
    'USIA PERTAMA KALI MENGGUNAKAN',
    'RIWAYAT KESEHATAN PENYAKIT',
    'SHABU',
    'EKSTASI',
    'GANJA',
    'HEROIN',
    'KOKAIN',
    'LAIN-LAIN',
    'KETERANGAN ZAT LAIN-LAIN',
    'RAWAT INAP',
    'TEMPAT REHABILITASI (INAP)',
    'RAWAT JALAN',
    'TEMPAT REHABILITASI (JALAN)',
    'BARU',
    'RAWAT ULANG',
    'KETERANGAN PERAWATAN',
    'LAMA PERAWATAN SEBELUMNYA',
    'NAMA TEMPAT PERAWATAN SEBELUMNYA',
    'FOTO KEDATANGAN',
    'FOTO KONSELING',
    'FOTO KEPULANGAN',
    'FOTO',
    'FOTO KTP / SIM / PASPOR',
    'FOTO KK',
  ]),
  konselor: new Set([
    'PJ PENJEMPUTAN',
    'NAMA KONSELOR',
    'ASST. KONSELOR',
    'KONEKSI DENGAN PJ',
    'TANGGAL KEPULANGAN',
    '23 HARI',
    'LAMA PERAWATAN',
    'JML PULANG',
    'STATUS KEPULANGAN',
    'TANGGAL SEHARUSNYA PULANG',
    'JUMLAH HARI SEHARUSNYA',
    'ALASAN PULANG',
    'CATATAN KEPULANGAN',
  ]),
};

export function isTargetKeyAllowedByGroups(
  targetKey: string,
  selectedGroups?: Set<ImportGroupKey>
): boolean {
  if (!selectedGroups) return true;
  for (const group of selectedGroups) {
    if (IMPORT_GROUP_COLUMNS[group]?.has(targetKey)) {
      return true;
    }
  }
  return false;
}

const INDONESIAN_MONTH_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

const HEADER_ALIASES: Record<string, string> = {
  'NO': 'NO.',
  'NO.': 'NO.',
  'NOMOR': 'NO.',
  'NO 2': 'NO. 2',
  'NO2': 'NO. 2',
  'NO.2': 'NO. 2',
  'NO RM': 'NO REKAM MEDIS',
  'NO. RM': 'NO REKAM MEDIS',
  'NORM': 'NO REKAM MEDIS',
  'REKAM MEDIS': 'NO REKAM MEDIS',
  'NOMOR REKAM MEDIS': 'NO REKAM MEDIS',
  'TANGGAL': 'TANGGAL KEDATANGAN',
  'TGL KEDATANGAN': 'TANGGAL KEDATANGAN',
  'TANGGAL MASUK': 'TANGGAL KEDATANGAN',
  'TGL MASUK': 'TANGGAL KEDATANGAN',
  'TANGGAL DATANG': 'TANGGAL KEDATANGAN',
  'BLN': 'BULAN',
  'ASAL PASIEN': 'SUMBER PASIEN',
  'SUMBER': 'SUMBER PASIEN',
  'BIAYA': 'SUMBER BIAYA',
  'TAT': 'TAT / TAT MEDIS',
  'TAT MEDIS': 'TAT / TAT MEDIS',
  'NO REKOM': 'NOMOR REKOM',
  'NO. REKOM': 'NOMOR REKOM',
  'PERAWATAN': 'JENIS PERAWATAN',
  'LAYANAN': 'JENIS PERAWATAN',
  'NAMA': 'NAMA LENGKAP',
  'NAMA KLIEN': 'NAMA LENGKAP',
  'NAMA PASIEN': 'NAMA LENGKAP',
  'NAMA SESUAI KTP': 'NAMA LENGKAP',
  'NAMA RESMI': 'NAMA LENGKAP',
  'NAMA AWAL': 'NAMA SEMENTARA',
  'NAMA GRUP': 'NAMA SEMENTARA',
  'NO KTP': 'NIK',
  'KTP': 'NIK',
  'IBU': 'NAMA IBU',
  'AYAH': 'NAMA AYAH',
  'TGL LAHIR': 'TANGGAL LAHIR',
  'USIA': 'UMUR',
  'STATUS': 'STATUS MENIKAH',
  'STATUS PERKAWINAN': 'STATUS MENIKAH',
  'PENDIDIKAN': 'PENDIDIKAN TERAKHIR',
  'NO HP': 'NO TELEPON/ HP',
  'NO TELEPON': 'NO TELEPON/ HP',
  'NO TELP': 'NO TELEPON/ HP',
  'TELEPON': 'NO TELEPON/ HP',
  'HP': 'NO TELEPON/ HP',
  'NO WA': 'NO TELEPON/ HP',
  'KELUARGA': 'NAMA KELUARGA (BS DIHUB)',
  'NAMA KELUARGA': 'NAMA KELUARGA (BS DIHUB)',
  'KONTAK KELUARGA': 'NAMA KELUARGA (BS DIHUB)',
  'ALAMAT': 'JL/DESA - RT/RW',
  'JALAN': 'JL/DESA - RT/RW',
  'JL/DESA': 'JL/DESA - RT/RW',
  'DESA': 'DESA/KELURAHAN',
  'KELURAHAN': 'DESA/KELURAHAN',
  'KAB': 'KABUPATEN',
  'KABUPATEN/KOTA': 'KABUPATEN',
  'KOTA': 'KABUPATEN',
  'PJ': 'PJ PENJEMPUTAN',
  'KONSELOR': 'NAMA KONSELOR',
  'ASST KONSELOR': 'ASST. KONSELOR',
  'ASISTEN KONSELOR': 'ASST. KONSELOR',
  'KONEKSI PJ': 'KONEKSI DENGAN PJ',
  'TGL PULANG': 'TANGGAL KEPULANGAN',
  'TGL KEPULANGAN': 'TANGGAL KEPULANGAN',
  'TANGGAL PULANG': 'TANGGAL KEPULANGAN',
  'JUMLAH PULANG': 'JML PULANG',
  'USIA PERTAMA': 'USIA PERTAMA KALI MENGGUNAKAN',
  'RIWAYAT PENYAKIT': 'RIWAYAT KESEHATAN PENYAKIT',
  'PENYAKIT': 'RIWAYAT KESEHATAN PENYAKIT',
  'ZAT LAIN': 'KETERANGAN ZAT LAIN-LAIN',
  'ZAT LAIN-LAIN': 'KETERANGAN ZAT LAIN-LAIN',
  'TEMPAT REHAB INAP': 'TEMPAT REHABILITASI (INAP)',
  'TEMPAT REHAB JALAN': 'TEMPAT REHABILITASI (JALAN)',
  'LINK FOTO': 'FOTO',
  'URL FOTO': 'FOTO',
  'FOTO KLIEN': 'FOTO',
};

const DATE_FIELD_KEYS = new Set<string>([
  'TANGGAL KEDATANGAN',
  'TANGGAL LAHIR',
  'TANGGAL KEPULANGAN',
]);

const BOOLEAN_FIELD_KEYS = new Set<string>([
  ...SUBSTANCE_KEYS,
  ...TREATMENT_HISTORY_BOOL_KEYS,
]);

export function normalizeSpreadsheetHeader(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function normalizeSpreadsheetDate(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';

  // Excel serial number (umumnya > 10000 untuk tahun >= 1927)
  if (typeof val === 'number' && Number.isFinite(val) && val > 1000 && val < 100000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${val.getFullYear()}-${pad2(val.getMonth() + 1)}-${pad2(val.getDate())}`;
  }

  const raw = String(val).trim();
  if (!raw) return '';

  // Jika string angka serial Excel
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    if (num > 10000 && num < 80000) {
      const parsed = XLSX.SSF.parse_date_code(num);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
      }
    }
  }

  // ISO YYYY-MM-DD atau YYYY/MM/DD
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // Format Indonesia DD/MM/YYYY atau DD-MM-YYYY
  const idMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (idMatch) {
    const first = parseInt(idMatch[1], 10);
    const second = parseInt(idMatch[2], 10);
    const y = parseInt(idMatch[3], 10);
    // Jika second > 12, berarti MM/DD/YYYY (US); selain itu DD/MM/YYYY
    const d = second > 12 ? second : first;
    const m = second > 12 ? first : second;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // Format teks seperti "12 Desember 2026" atau "12 Des 2026"
  const textMatch = raw.match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/);
  if (textMatch) {
    const d = parseInt(textMatch[1], 10);
    const monthKey = textMatch[2].toLowerCase();
    const y = parseInt(textMatch[3], 10);
    const m = INDONESIAN_MONTH_MAP[monthKey];
    if (m && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  return raw;
}

/**
 * Membaca file Excel (.xlsx, .xls, .ods) atau CSV dari input file pengguna.
 */
export async function parseSpreadsheetFile(file: File): Promise<ParsedWorkbookData> {
  const lowerName = file.name.toLowerCase();
  let workbook: XLSX.WorkBook;

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
    const text = await file.text();
    const firstLine = text.split(/\r?\n/)[0] || '';
    const semicolonCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const fs = semicolonCount > commaCount ? ';' : ',';
    workbook = XLSX.read(text, {
      type: 'string',
      raw: true,
      FS: fs,
    });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, {
      type: 'array',
      raw: false,
      cellDates: false,
      cellNF: true,
      cellText: true,
    });
  }

  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error('File spreadsheet tidak memiliki lembar kerja (sheet) yang dapat dibaca.');
  }

  const selectedSheet = sheetNames[0];
  const rawRows = readSheetAsMatrix(workbook, selectedSheet);
  return {
    fileName: file.name,
    sheetNames,
    selectedSheet,
    rawRows,
  };
}

/**
 * Membaca sheet tertentu dari file yang sudah dipilih pengguna.
 */
export async function readSpreadsheetSheetFromFile(
  file: File,
  sheetName: string
): Promise<unknown[][]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    raw: false,
    cellDates: false,
    cellNF: true,
    cellText: true,
  });
  return readSheetAsMatrix(workbook, sheetName);
}

function readSheetAsMatrix(workbook: XLSX.WorkBook, sheetName: string): unknown[][] {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
    blankrows: false,
  });
  return Array.isArray(rows) ? rows : [];
}

/**
 * Mengekstrak Spreadsheet ID & GID dari tautan Google Sheets lalu mengunduhnya sebagai CSV.
 */
export async function parseGoogleSheetUrl(urlInput: string): Promise<ParsedWorkbookData> {
  const trimmed = urlInput.trim();
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch || !idMatch[1]) {
    throw new Error(
      'Tautan Google Sheets tidak valid. Contoh tautan yang benar: https://docs.google.com/spreadsheets/d/.../edit'
    );
  }

  const sheetId = idMatch[1];
  const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
  const gid = gidMatch?.[1] || '0';
  const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;

  let response: Response;
  try {
    response = await fetch(exportUrl, { method: 'GET', redirect: 'follow' });
  } catch {
    throw new Error(
      'Gagal mengambil data dari tautan Google Sheets. Pastikan koneksi internet stabil atau unduh file sebagai Excel (.xlsx) / CSV lalu unggah di sini.'
    );
  }

  if (!response.ok) {
    throw new Error(
      `Tidak dapat mengakses Google Spreadsheet (HTTP ${response.status}). Pastikan akses berbagi disetel ke "Siapa saja yang memiliki tautan (Lihat)", atau unduh sebagai file Excel/CSV.`
    );
  }

  const text = await response.text();
  if (text.trim().startsWith('<')) {
    throw new Error(
      'Google Spreadsheet bersifat privat dan meminta login. Ubah akses berbagi menjadi "Siapa saja yang memiliki tautan (Lihat)" atau klik File → Download → Microsoft Excel (.xlsx) lalu unggah filenya.'
    );
  }

  const workbook = XLSX.read(text, { type: 'string', raw: true });
  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error('Google Spreadsheet tidak berisi data yang dapat dibaca.');
  }

  const rawRows = readSheetAsMatrix(workbook, sheetNames[0]);
  return {
    fileName: `Google_Spreadsheet_${sheetId.slice(0, 8)}.csv`,
    sheetNames,
    selectedSheet: sheetNames[0],
    rawRows,
  };
}

/**
 * Mendeteksi baris yang kemungkinan besar merupakan baris header kolom (scan 10 baris pertama).
 */
export function detectHeaderRowIndex(rawRows: unknown[][]): number {
  const knownTargets = new Set<string>([
    ...ALL_55_COLUMNS.map((c) => normalizeSpreadsheetHeader(c.key)),
    ...Object.keys(HEADER_ALIASES),
  ]);

  let bestRowIdx = 0;
  let bestScore = -1;
  const maxCheck = Math.min(rawRows.length, 10);

  for (let r = 0; r < maxCheck; r++) {
    const row = rawRows[r] || [];
    let score = 0;
    for (let c = 0; c < row.length; c++) {
      const norm = normalizeSpreadsheetHeader(row[c]);
      if (!norm) continue;
      if (knownTargets.has(norm)) {
        score += norm === 'NAMA LENGKAP' || norm === 'NO REKAM MEDIS' ? 4 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRowIdx = r;
    }
  }

  return bestRowIdx;
}

/**
 * Memetakan indeks kolom sumber -> nama kolom sistem secara otomatis.
 */
export function suggestColumnMapping(headerRow: unknown[]): Record<number, string> {
  const systemKeysByNorm = new Map<string, string>();
  ALL_55_COLUMNS.forEach((col) => {
    systemKeysByNorm.set(normalizeSpreadsheetHeader(col.key), col.key);
  });

  const mapping: Record<number, string> = {};
  const usedTargets = new Set<string>();

  headerRow.forEach((cell, colIdx) => {
    const norm = normalizeSpreadsheetHeader(cell);
    if (!norm) return;

    const exact = systemKeysByNorm.get(norm);
    const aliased = HEADER_ALIASES[norm];
    const target = exact || aliased || '';

    if (target && !usedTargets.has(target)) {
      mapping[colIdx] = target;
      usedTargets.add(target);
    }
  });

  return mapping;
}

/**
 * Mengonversi baris-baris mentah spreadsheet menjadi daftar ClientRecord tervalidasi beserta deteksi duplikat.
 */
export function buildImportedClients(
  rawRows: unknown[][],
  headerRowIndex: number,
  columnMapping: Record<number, string>,
  existingClients: ClientRecord[],
  selectedGroups?: Set<ImportGroupKey>,
  selectedColumns?: Set<string>
): ImportedRowCandidate[] {
  const byRm = new Map<string, ClientRecord>();
  const byNama = new Map<string, ClientRecord>();
  const byNamaSementara = new Map<string, ClientRecord>();

  existingClients.forEach((c) => {
    const rm = String(c['NO REKAM MEDIS'] || '').trim().toUpperCase();
    const nama = String(c['NAMA LENGKAP'] || '').trim().toUpperCase();
    const namaSem = String(c['NAMA SEMENTARA'] || '').trim().toUpperCase();
    if (rm) byRm.set(rm, c);
    if (nama) byNama.set(nama, c);
    if (namaSem) byNamaSementara.set(namaSem, c);
  });

  const isColumnAllowed = (targetKey: string): boolean => {
    if (selectedColumns) return selectedColumns.has(targetKey);
    return isTargetKeyAllowedByGroups(targetKey, selectedGroups);
  };

  const candidates: ImportedRowCandidate[] = [];

  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const row = rawRows[r] || [];
    const record = createEmptyClientForm();
    let hasAnyRawValue = false;
    let rawLookupRm = '';
    let rawLookupNama = '';
    let rawLookupNamaSementara = '';

    Object.entries(columnMapping).forEach(([colIdxStr, targetKey]) => {
      if (!targetKey) return;
      const colIdx = Number(colIdxStr);
      const rawCell = row[colIdx];
      if (rawCell === undefined || rawCell === null || String(rawCell).trim() === '') return;

      const trimmedVal = String(rawCell).trim();
      if (targetKey === 'NO REKAM MEDIS') rawLookupRm = trimmedVal;
      if (targetKey === 'NAMA LENGKAP') rawLookupNama = trimmedVal;
      if (targetKey === 'NAMA SEMENTARA') rawLookupNamaSementara = trimmedVal;

      if (!isColumnAllowed(targetKey)) return;

      hasAnyRawValue = true;

      if (DATE_FIELD_KEYS.has(targetKey)) {
        record[targetKey] = normalizeSpreadsheetDate(rawCell);
      } else if (BOOLEAN_FIELD_KEYS.has(targetKey)) {
        record[targetKey] = isAffirmative(rawCell) ? 'Ya' : 'Tidak';
      } else {
        record[targetKey] = trimmedVal;
      }
    });

    const hasIdentifier = Boolean(rawLookupRm || rawLookupNama || rawLookupNamaSementara);
    if (!hasAnyRawValue && !hasIdentifier) continue;

    // Auto-lengkapi field turunan hanya jika kolom targetnya ikut dipilih
    if (isColumnAllowed('BULAN')) {
      if (!record['BULAN'] && record['TANGGAL KEDATANGAN']) {
        const m = getMonthNameFromDate(record['TANGGAL KEDATANGAN']);
        if (m) record['BULAN'] = m;
      } else if (record['BULAN']) {
        const matchedBulan = BULAN_OPTIONS.find(
          (b) => b.toLowerCase() === String(record['BULAN']).trim().toLowerCase()
        );
        if (matchedBulan) record['BULAN'] = matchedBulan;
      }
    }

    if (isColumnAllowed('UMUR') && !record['UMUR'] && record['TANGGAL LAHIR']) {
      const age = calculateAgeFromBirthDate(record['TANGGAL LAHIR']);
      if (age) record['UMUR'] = age;
    }

    if (record['TANGGAL KEDATANGAN'] && record['TANGGAL KEPULANGAN']) {
      const days = calculateDaysBetween(
        record['TANGGAL KEDATANGAN'],
        record['TANGGAL KEPULANGAN']
      );
      if (days !== null) {
        if (isColumnAllowed('LAMA PERAWATAN') && !record['LAMA PERAWATAN']) {
          record['LAMA PERAWATAN'] = `${days} Hari`;
        }
        if (isColumnAllowed('JML PULANG') && !record['JML PULANG']) {
          record['JML PULANG'] = record['LAMA PERAWATAN'] || `${days} Hari`;
        }
        if (isColumnAllowed('23 HARI') && !record['23 HARI']) {
          record['23 HARI'] = calculate23HariStatus(
            record['TANGGAL KEDATANGAN'],
            record['TANGGAL KEPULANGAN']
          );
        }
      }
    } else if (isColumnAllowed('JML PULANG') && record['LAMA PERAWATAN'] && !record['JML PULANG']) {
      record['JML PULANG'] = record['LAMA PERAWATAN'];
    }

    if (isColumnAllowed('NAMA KELUARGA (BS DIHUB)') && record['NAMA KELUARGA (BS DIHUB)']) {
      const parsedFamily = parseFamilyContactsString(record['NAMA KELUARGA (BS DIHUB)']);
      const extractedPhones = extractPhonesFromFamilyContacts(parsedFamily);
      if (extractedPhones) {
        record['NAMA KELUARGA (BS DIHUB)'] = formatFamilyContactsNamesOnly(parsedFamily);
        if (
          isColumnAllowed('NO TELEPON/ HP') &&
          !String(record['NO TELEPON/ HP'] || '').trim()
        ) {
          record['NO TELEPON/ HP'] = extractedPhones;
        }
      }
    }

    const rmKey = rawLookupRm.toUpperCase();
    const namaKey = rawLookupNama.toUpperCase();
    const namaSementaraKey = rawLookupNamaSementara.toUpperCase();
    const hasNameOrRm = Boolean(rmKey || namaKey || namaSementaraKey);

    // Abaikan baris template/sampah yang tidak punya nama maupun rekam medis maupun data terpilih
    if (!hasNameOrRm && !record['NIK'] && !record['TANGGAL KEDATANGAN'] && !hasAnyRawValue) {
      continue;
    }

    const matchedExistingClient =
      (rmKey && byRm.get(rmKey)) ||
      (namaKey && byNama.get(namaKey)) ||
      (namaSementaraKey && byNamaSementara.get(namaSementaraKey)) ||
      null;

    candidates.push({
      sourceRowIndex: r + 1,
      record,
      hasNameOrRm,
      lookupName: rawLookupNama || rawLookupNamaSementara,
      lookupRm: rawLookupRm,
      matchedExistingClient,
    });
  }

  return candidates;
}

/**
 * Mengunduh template Excel (.xlsx) kosong dengan header resmi seluruh kolom sistem.
 */
export function downloadSpreadsheetTemplateXlsx(): void {
  const headers = ALL_55_COLUMNS.map((c) => c.key);
  const exampleRow = headers.map((key) => {
    switch (key) {
      case 'NO.':
        return 1;
      case 'NO. 2':
        return 1;
      case 'NO REKAM MEDIS':
        return 'NAI/L/1226/01';
      case 'TANGGAL KEDATANGAN':
        return '2026-12-12';
      case 'BULAN':
        return 'Desember';
      case 'SUMBER PASIEN':
        return 'BNNK Malang';
      case 'SUMBER BIAYA':
        return 'MANDIRI';
      case 'TAT / TAT MEDIS':
        return 'TAT';
      case 'JENIS PERAWATAN':
        return 'Rawat Inap';
      case 'NAMA LENGKAP':
        return 'Contoh Nama Klien';
      case 'NIK':
        return '3507010101990001';
      case 'TANGGAL LAHIR':
        return '1999-01-01';
      case 'UMUR':
        return 27;
      case 'NO TELEPON/ HP':
        return '081234567890';
      case 'KABUPATEN':
        return 'Malang';
      case 'PROVINSI':
        return 'Jawa Timur';
      case 'NAMA KONSELOR':
        return 'Ach. Zamrony';
      case 'SHABU':
        return 'Ya';
      case 'BARU':
        return 'Ya';
      default:
        return '';
    }
  });

  const ws = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DATA KLIEN');
  XLSX.writeFile(wb, 'template-impor-klien-nawasena.xlsx');
}
