/**
 * Google Apps Script (Code.gs) - Yayasan Rehabilitasi Nawasena Arsa Indonesia
 * Satu Spreadsheet untuk seluruh Data Klien, Data Karyawan, & Dashboard Ringkasan Durasi.
 *
 * Fitur lengkap:
 * 1. Kop Resmi Yayasan Nawasena Arsa Indonesia pada tab "Data Klien" & "Data Karyawan" (Baris 1-2)
 *    serta header tabel berwarna per kategori pada Baris 3 (migrasi otomatis tanpa menghapus data lama)
 * 2. Auto-seed Data Karyawan (12 staf default termasuk HAKI, IRMA, SAMSUL) bila tab Data Karyawan masih kosong
 *    + baca/tulis fleksibel untuk sinkronisasi akun, peran, password, & foto profil karyawan
 * 3. Logo Yayasan & Foto Profil Karyawan (Folder Drive: 19eVWiEwkHavcXaVfRyp0bK9EBRiZf4ID)
 * 4. Data Klien 61 kolom lama + 7 kolom baru (Nama Sementara, Penjelasan dari Grup,
 *    Foto KTP/SIM/Paspor, Foto KK, Status Kepulangan, Tgl Seharusnya Pulang,
 *    Jumlah Hari Seharusnya)
 * 5. Tab khusus "Ringkasan Durasi & Pulang" lengkap dengan Kartu KPI, 2 Diagram Otomatis
 *    (Diagram Batang Kedatangan vs Kepulangan per Bulan & Diagram Donat Status 28 Hari), serta
 *    tabel perbandingan Tanggal Kedatangan, Kepulangan, 28 Hari, Rekomendasi & Efektif
 * 6. Fitur Pulangkan & Batalkan Kepulangan (Undo bila salah pencet pulangkan)
 * 7. Folder Foto KTP/SIM/Paspor (1JZwYtfxTFCJymgf79Vg8Z54MK5USb9yK) & Foto KK (1SsrFewXusY6aFFXj0ZvDFjMAcnEz1gsB)
 * 8. Folder Foto Kedatangan (1EbYJRwwGjdD192zcR5VS8kCepIEL2BIZ), Konseling (1tmGIxSAMLViUnDaLFap1MKDNyFo23nq3),
 *    Kepulangan (11BehL1N8tXqYSu1sZHMUiP4E18yk4Q9K)
 * 9. Penomoran kronologis otomatis (NO, NO. 2, NO REKAM MEDIS) & rename foto Drive
 * 10. Laporan bulanan PDF & Excel ke Drive (1_5iGGZvpeX2oy5ej5JS8DGLCuL3n8rWg)
 */

// Opsional: kosongkan ('') jika Code.gs dibuat lewat Extensions -> Apps Script di dalam Google Spreadsheet.
// Jika membuat proyek Apps Script terpisah di script.google.com, isi ID Spreadsheet dari URL Google Sheets Anda.
var SPREADSHEET_ID = '';

var SHEET_CLIENTS = 'Data Klien';
var SHEET_STAFF = 'Data Karyawan';
var SHEET_SUMMARY = 'Ringkasan Durasi & Pulang';
var SHEET_PROBLEM_REPORTS = 'Laporan_Masalah';
var SHEET_TAHAPAN = 'Tahapan Klien';
var TAHAPAN_DECISIONS_PROP_KEY = 'NAWASENA_TAHAPAN_DECISIONS_V1';
var ASST_NOTIFS_PROP_KEY = 'NAWASENA_ASST_NOTIFS_V1';
var HANDLING_DECISIONS_PROP_KEY = 'NAWASENA_HANDLING_DECISIONS_V1';

var TAHAPAN_HEADERS = [
  'No',
  'Nama',
  'RM',
  'Konselor',
  'Asisten Konselor',
  'Tgl Kedatangan',
  'Tgl Kepulangan',
  'Total Hari',
  'Assist',
  '✓',
  'Asesmen (3 hari)',
  '✓',
  'Rencana Terapi Ke-1',
  '✓',
  'Konseling Ke-1',
  '✓',
  'URICA dan WHOQOL Ke-1 (7 hari)',
  '✓',
  'Rencana Terapi Ke-2',
  '✓',
  'Konseling Ke-2',
  '✓',
  'URICA dan WHOQOL Ke-2 (21 hari)',
  '✓',
];

var TAHAPAN_DATE_COLS = [6, 7, 9, 11, 13, 15, 17, 19, 21, 23]; // F, G, I, K, M, O, Q, S, U, W
var TAHAPAN_CHECK_COLS = [10, 12, 14, 16, 18, 20, 22, 24]; // J, L, N, P, R, T, V, X
var TAHAPAN_DEADLINE_HEADERS = [
  'Batas Asesmen (+3 hr)',
  'Batas URICA & WHOQOL Ke-1 (+7 hr)',
  'Batas URICA & WHOQOL Ke-2 (+21 hr)',
];
var TAHAPAN_TOTAL_COLS = 27; // A–X (utama) + Y–AA (batas maksimal)
var TAHAPAN_STAGE_RULES = [
  { dateCol: 9, checkCol: 10, offsetDays: 0, label: 'Assist' },
  { dateCol: 11, checkCol: 12, offsetDays: 3, label: 'Asesmen', showNote: true },
  { dateCol: 13, checkCol: 14, offsetDays: 7, label: 'Rencana Terapi Ke-1' },
  { dateCol: 15, checkCol: 16, offsetDays: 7, label: 'Konseling Ke-1' },
  { dateCol: 17, checkCol: 18, offsetDays: 7, label: 'URICA & WHOQOL Ke-1', showNote: true },
  { dateCol: 19, checkCol: 20, offsetDays: 21, label: 'Rencana Terapi Ke-2' },
  { dateCol: 21, checkCol: 22, offsetDays: 21, label: 'Konseling Ke-2' },
  { dateCol: 23, checkCol: 24, offsetDays: 21, label: 'URICA & WHOQOL Ke-2', showNote: true },
];

var TAHAPAN_STEP_COL_MAP = {
  assist: { dateCol: 9, checkCol: 10 },
  asesmen: { dateCol: 11, checkCol: 12 },
  rt1: { dateCol: 13, checkCol: 14 },
  konseling1: { dateCol: 15, checkCol: 16 },
  urica1: { dateCol: 17, checkCol: 18 },
  rt2: { dateCol: 19, checkCol: 20 },
  konseling2: { dateCol: 21, checkCol: 22 },
  urica2: { dateCol: 23, checkCol: 24 },
};

var PROBLEM_REPORT_HEADERS = [
  'Tanggal_Jam',
  'Nama',
  'Peran',
  'Layar',
  'Perangkat',
  'Masalah_Yang_Diketik',
  'Link_Screenshot',
  'Status',
  'Balasan_Admin',
];

var CLIENT_HEADER_ROW = 3;
var CLIENT_DATA_START_ROW = 4;
var STAFF_HEADER_ROW = 3;
var STAFF_DATA_START_ROW = 4;

var DRIVE_FOLDERS = {
  datang: '1EbYJRwwGjdD192zcR5VS8kCepIEL2BIZ',
  konseling: '1tmGIxSAMLViUnDaLFap1MKDNyFo23nq3',
  pulang: '11BehL1N8tXqYSu1sZHMUiP4E18yk4Q9K',
  ktp: '1JZwYtfxTFCJymgf79Vg8Z54MK5USb9yK',
  kk: '1SsrFewXusY6aFFXj0ZvDFjMAcnEz1gsB',
  staffProfile: '19eVWiEwkHavcXaVfRyp0bK9EBRiZf4ID',
  reports: '1_5iGGZvpeX2oy5ej5JS8DGLCuL3n8rWg',
};

var BRAND_LOGO_PROP_KEY = 'NAWASENA_BRAND_LOGO_URL';
var DISCHARGE_NOTIFS_PROP_KEY = 'NAWASENA_DISCHARGE_NOTIFS_V1';
var ADMIN_CLIENTS_PROP_KEY = 'NAWASENA_ADMIN_UPLOADED_CLIENTS_V1';

var STAFF_HEADERS = [
  'ID', 'NAMA', 'PASSWORD', 'KONSELOR', 'PJ', 'ASST', 'MASTER_ADMIN', 'FOTO_PROFIL'
];

var DEFAULT_STAFF_ROWS = [
  { id: 'stf-ma-1', name: 'HAKI', password: '123456', roles: { konselor: true, pj: true, asst: false, masterAdmin: true }, fotoProfil: '' },
  { id: 'stf-ma-2', name: 'IRMA', password: '123456', roles: { konselor: true, pj: false, asst: true, masterAdmin: true }, fotoProfil: '' },
  { id: 'stf-ma-3', name: 'SAMSUL', password: '123456', roles: { konselor: false, pj: true, asst: true, masterAdmin: true }, fotoProfil: '' },
  { id: 'stf-1', name: 'Ach. Zamrony', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-2', name: 'Al Fajrin', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-3', name: 'Jakfar Sodik', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-4', name: 'Mizi Hasibuan', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-5', name: 'Reihan', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-6', name: 'Fikri', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-7', name: 'Eko Prasetyo', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-8', name: 'Ricki Amos', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
  { id: 'stf-9', name: 'Liansyah', password: '123456', roles: { konselor: true, pj: true, asst: true, masterAdmin: false }, fotoProfil: '' },
];

var BASE_HEADERS = [
  'NO', 'NO.', 'NO. 2', 'NO REKAM MEDIS', 'NOMOR REKOM', 'TAT / TAT MEDIS',
  'JENIS PERAWATAN', 'TANGGAL', 'TANGGAL KEDATANGAN', 'BULAN', 'SUMBER PASIEN',
  'SUMBER BIAYA', 'NAMA SEMENTARA', 'NAMA LENGKAP', 'NIK', 'NAMA IBU', 'NAMA AYAH', 'TEMPAT LAHIR',
  'TANGGAL LAHIR', 'UMUR', 'STATUS MENIKAH', 'PENDIDIKAN TERAKHIR', 'PEKERJAAN',
  'GOL. DARAH', 'AGAMA', 'SUKU', 'ALAMAT RUMAH', 'JL/DESA - RT/RW',
  'DESA/KELURAHAN', 'KECAMATAN', 'KABUPATEN', 'PROVINSI', 'NO TELEPON/ HP',
  'NAMA KELUARGA (BS DIHUB)', 'PJ PENJEMPUTAN', 'NAMA KONSELOR', 'ASST. KONSELOR',
  'KONEKSI DENGAN PJ', 'TANGGAL KEPULANGAN', '28 HARI', 'LAMA PERAWATAN',
  'JML PULANG', 'USIA PERTAMA KALI MENGGUNAKAN', 'RIWAYAT KESEHATAN PENYAKIT',
  'SABU', 'GANJA', 'EXTASI', 'BENZO', 'TRAMADOL', 'TRIKHEX',
  'KETERANGAN ZAT LAIN-LAIN', 'RAWAT INAP', 'TEMPAT REHABILITASI (INAP)',
  'RAWAT JALAN', 'TEMPAT REHABILITASI (JALAN)', 'BARU', 'RAWAT ULANG',
  'LAMA PERAWATAN SEBELUMNYA', 'KETERANGAN PERAWATAN',
  'NAMA TEMPAT PERAWATAN SEBELUMNYA', 'FOTO KEDATANGAN', 'FOTO KONSELING',
  'FOTO KEPULANGAN', 'FOTO'
];

var EXTRA_HEADERS = [
  'PENJELASAN DARI GRUP',
  'FOTO KTP / SIM / PASPOR',
  'FOTO KK',
  'STATUS KEPULANGAN',
  'TANGGAL SEHARUSNYA PULANG',
  'JUMLAH HARI SEHARUSNYA',
  'ALASAN PULANG',
  'CATATAN KEPULANGAN',
  'MODE NO RM'
];

var BULAN_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function getTargetSpreadsheet() {
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {}
  if (!ss && SPREADSHEET_ID && String(SPREADSHEET_ID).trim()) {
    ss = SpreadsheetApp.openById(String(SPREADSHEET_ID).trim());
  }
  if (!ss) {
    throw new Error(
      'Spreadsheet tidak ditemukan. Pastikan Code.gs ditempel melalui menu Extensions -> Apps Script di dalam Google Spreadsheet Anda, atau isi variabel SPREADSHEET_ID di baris atas Code.gs.'
    );
  }
  return ss;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function findSheetByNameInsensitive(ss, targetName) {
  var exact = ss.getSheetByName(targetName);
  if (exact) return exact;
  var lower = String(targetName || '').trim().toLowerCase();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (String(sheets[i].getName() || '').trim().toLowerCase() === lower) {
      return sheets[i];
    }
  }
  return null;
}

/**
 * Mencari baris header tabel Data Klien (mendukung migrasi dari Baris 1/2 ke Baris 3).
 */
function findClientHeaderRow(sheet) {
  if (!sheet) return CLIENT_HEADER_ROW;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol === 0) return 0;
  var scanRows = Math.min(6, lastRow);
  var grid = sheet.getRange(1, 1, scanRows, lastCol).getValues();
  for (var r = 0; r < grid.length; r++) {
    var upper = grid[r].map(function (h) {
      return String(h || '').replace(/\s+/g, ' ').trim().toUpperCase();
    });
    if (
      upper.indexOf('NO REKAM MEDIS') !== -1 ||
      upper.indexOf('NAMA LENGKAP') !== -1 ||
      upper.indexOf('TANGGAL KEDATANGAN') !== -1
    ) {
      return r + 1;
    }
  }
  return 1;
}

/**
 * Mencari baris header tabel Data Karyawan (mendukung alias & migrasi Baris 1/2 -> Baris 3).
 */
function findStaffHeaderRow(sheet) {
  if (!sheet) return STAFF_HEADER_ROW;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol === 0) return 0;
  var scanRows = Math.min(6, lastRow);
  var grid = sheet.getRange(1, 1, scanRows, lastCol).getValues();
  for (var r = 0; r < grid.length; r++) {
    var upper = grid[r].map(function (h) {
      return String(h || '').replace(/\s+/g, ' ').trim().toUpperCase();
    });
    var hasName = upper.indexOf('NAMA') !== -1 || upper.indexOf('NAMA LENGKAP') !== -1 || upper.indexOf('NAMA KARYAWAN') !== -1;
    var hasRole = upper.indexOf('KONSELOR') !== -1 || upper.indexOf('MASTER_ADMIN') !== -1 || upper.indexOf('MASTER ADMIN') !== -1 || upper.indexOf('PASSWORD') !== -1;
    if (hasName && hasRole) {
      return r + 1;
    }
  }
  return 1;
}

/**
 * Menggambar Kop Resmi Yayasan Nawasena Arsa Indonesia pada Baris 1-2 sheet apa pun.
 */
function renderSheetKop(sheet, totalCols, titleText, subtitleText, primaryHex, subtitleBgHex, subtitleFgHex, accentBorderHex) {
  if (!sheet || totalCols < 1) return;
  try {
    sheet.getRange(1, 1, 2, Math.max(sheet.getMaxColumns(), totalCols)).breakApart();
  } catch (e) {}

  var r1 = sheet.getRange(1, 1, 1, totalCols);
  r1.merge();
  r1.setValue(titleText);
  r1.setBackground(primaryHex);
  r1.setFontColor('#ffffff');
  r1.setFontWeight('bold');
  r1.setFontSize(13);
  r1.setHorizontalAlignment('center');
  r1.setVerticalAlignment('middle');
  r1.setBorder(true, true, false, true, false, false, primaryHex, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(1, 42);

  var r2 = sheet.getRange(2, 1, 1, totalCols);
  r2.merge();
  r2.setValue(subtitleText);
  r2.setBackground(subtitleBgHex);
  r2.setFontColor(subtitleFgHex);
  r2.setFontWeight('bold');
  r2.setFontSize(9);
  r2.setHorizontalAlignment('center');
  r2.setVerticalAlignment('middle');
  r2.setBorder(false, true, true, true, false, false, accentBorderHex || '#f59e0b', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(2, 26);
}

function getClientsSheet() {
  var ss = getTargetSpreadsheet();
  var sheet = findSheetByNameInsensitive(ss, SHEET_CLIENTS);
  if (!sheet) {
    var sheets = ss.getSheets();
    var staffLower = SHEET_STAFF.toLowerCase();
    var summaryLower = SHEET_SUMMARY.toLowerCase();
    var problemLower = SHEET_PROBLEM_REPORTS.toLowerCase();
    var tahapanLower = SHEET_TAHAPAN.toLowerCase();
    var queueLower = SHEET_QUEUE_LOG.toLowerCase();
    for (var i = 0; i < sheets.length; i++) {
      var sName = String(sheets[i].getName() || '').trim().toLowerCase();
      if (sName === staffLower || sName === summaryLower || sName === problemLower || sName === tahapanLower || sName === queueLower) continue;
      var lr = sheets[i].getLastRow();
      var lc = sheets[i].getLastColumn();
      if (lr > 0 && lc > 0) {
        var scan = Math.min(5, lr);
        var grid = sheets[i].getRange(1, 1, scan, lc).getValues();
        var matched = false;
        for (var r = 0; r < grid.length; r++) {
          var rowUpper = grid[r].map(function (h) {
            return String(h || '').replace(/\s+/g, ' ').trim().toUpperCase();
          });
          if (rowUpper.indexOf('NO REKAM MEDIS') !== -1 || rowUpper.indexOf('NAMA LENGKAP') !== -1) {
            matched = true;
            break;
          }
        }
        if (matched) {
          sheet = sheets[i];
          break;
        }
      }
    }
    if (!sheet) {
      for (var j = 0; j < sheets.length; j++) {
        var nm = String(sheets[j].getName() || '').trim().toLowerCase();
        if (nm !== staffLower && nm !== summaryLower && nm !== problemLower && nm !== tahapanLower && nm !== queueLower) {
          sheet = sheets[j];
          break;
        }
      }
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_CLIENTS);
  }
  ensureClientHeaders(sheet);
  return sheet;
}

function isColumnEmptyBelowHeader(sheet, colIndex1Based, headerRow) {
  var hRow = headerRow || CLIENT_HEADER_ROW;
  var dataStart = hRow + 1;
  var lastRow = sheet.getLastRow();
  if (lastRow < dataStart) return true;
  var vals = sheet.getRange(dataStart, colIndex1Based, lastRow - hRow, 1).getValues();
  for (var r = 0; r < vals.length; r++) {
    if (String(vals[r][0] === null || vals[r][0] === undefined ? '' : vals[r][0]).trim() !== '') {
      return false;
    }
  }
  return true;
}

function ensureClientHeaders(sheet) {
  var needed = BASE_HEADERS.concat(EXTRA_HEADERS);
  var canonicalByUpper = {};
  for (var n = 0; n < needed.length; n++) {
    canonicalByUpper[needed[n].toUpperCase()] = needed[n];
  }

  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();
  if (lastCol === 0 || lastRow === 0) {
    sheet.getRange(CLIENT_HEADER_ROW, 1, 1, needed.length).setValues([needed]);
    formatClientSheetAppearance(sheet, needed, CLIENT_HEADER_ROW);
    return needed;
  }

  var headerRow = findClientHeaderRow(sheet);
  var migratedKop = false;
  if (headerRow === 1) {
    sheet.insertRowsBefore(1, 2);
    headerRow = CLIENT_HEADER_ROW;
    migratedKop = true;
  } else if (headerRow === 2) {
    sheet.insertRowsBefore(1, 1);
    headerRow = CLIENT_HEADER_ROW;
    migratedKop = true;
  } else if (headerRow === 0) {
    headerRow = CLIENT_HEADER_ROW;
    sheet.getRange(headerRow, 1, 1, needed.length).setValues([needed]);
    migratedKop = true;
  }

  // Hapus kolom lama 'JENIS DOKUMEN IDENTITAS' bila kosong agar tabel bersih sesuai versi terbaru
  lastCol = sheet.getLastColumn();
  var rawHeaderRow = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0];
  for (var d = rawHeaderRow.length - 1; d >= 0; d--) {
    var hUpper = String(rawHeaderRow[d] || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (hUpper === 'JENIS DOKUMEN IDENTITAS' && isColumnEmptyBelowHeader(sheet, d + 1, headerRow)) {
      sheet.deleteColumn(d + 1);
      migratedKop = true;
    }
  }

  lastCol = sheet.getLastColumn();
  rawHeaderRow = lastCol > 0 ? sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0] : [];

  var existing = [];
  var lastNonEmptyHeaderIdx = -1;
  for (var i = 0; i < rawHeaderRow.length; i++) {
    var cleaned = String(rawHeaderRow[i] || '').replace(/\s+/g, ' ').trim();
    existing.push(cleaned);
    if (cleaned) lastNonEmptyHeaderIdx = i;
  }

  var headerUpdated = migratedKop;
  var existingSet = {};
  for (var eIdx = 0; eIdx <= lastNonEmptyHeaderIdx; eIdx++) {
    if (existing[eIdx]) {
      existingSet[existing[eIdx]] = true;
      existingSet[existing[eIdx].toUpperCase()] = true;
    }
  }

  // Rapikan ejaan/kapitalisasi header & konversi alias keterangan grup lama
  var groupAliases = {
    'KETERANGAN DARI GRUP': true,
    'KETERANGAN GRUP': true,
    'KETERANGAN GRUP WA': true,
    'PENJELASAN GRUP': true,
    'PENJELASAN GRUP WA': true,
  };

  for (var u = 0; u <= lastNonEmptyHeaderIdx; u++) {
    var cur = existing[u];
    if (!cur) continue;
    var curUpper = cur.toUpperCase();
    if (canonicalByUpper[curUpper] && cur !== canonicalByUpper[curUpper]) {
      existing[u] = canonicalByUpper[curUpper];
      sheet.getRange(headerRow, u + 1).setValue(existing[u]);
      headerUpdated = true;
    } else if (curUpper === 'NAMA SESUAI KTP' && !existingSet['NAMA LENGKAP']) {
      existing[u] = 'NAMA LENGKAP';
      existingSet['NAMA LENGKAP'] = true;
      sheet.getRange(headerRow, u + 1).setValue('NAMA LENGKAP');
      headerUpdated = true;
    } else if (curUpper === '23 HARI' && !existingSet['28 HARI']) {
      existing[u] = '28 HARI';
      existingSet['28 HARI'] = true;
      sheet.getRange(headerRow, u + 1).setValue('28 HARI');
      headerUpdated = true;
    } else if (
      (groupAliases[curUpper] || (curUpper === 'KETERANGAN' && (u >= 59 || isColumnEmptyBelowHeader(sheet, u + 1, headerRow)))) &&
      !existingSet['PENJELASAN DARI GRUP']
    ) {
      existing[u] = 'PENJELASAN DARI GRUP';
      existingSet['PENJELASAN DARI GRUP'] = true;
      sheet.getRange(headerRow, u + 1).setValue('PENJELASAN DARI GRUP');
      headerUpdated = true;
    }
  }

  // Pastikan kolom NAMA SEMENTARA berada tepat di sebelah kiri NAMA LENGKAP (NAMA SESUAI KTP)
  var idxNamaLengkap = -1;
  var idxNamaSementara = -1;
  for (var ni = 0; ni <= lastNonEmptyHeaderIdx; ni++) {
    var hNorm = String(existing[ni] || '').toUpperCase();
    if (hNorm === 'NAMA LENGKAP' && idxNamaLengkap === -1) idxNamaLengkap = ni;
    if (hNorm === 'NAMA SEMENTARA' && idxNamaSementara === -1) idxNamaSementara = ni;
  }
  if (idxNamaLengkap !== -1) {
    if (idxNamaSementara === -1) {
      sheet.insertColumnBefore(idxNamaLengkap + 1);
      sheet.getRange(headerRow, idxNamaLengkap + 1).setValue('NAMA SEMENTARA');
      headerUpdated = true;
    } else if (idxNamaSementara !== idxNamaLengkap - 1) {
      var insertPos = idxNamaLengkap + 1;
      sheet.insertColumnBefore(insertPos);
      sheet.getRange(headerRow, insertPos).setValue('NAMA SEMENTARA');
      var oldCol1Based = idxNamaSementara >= idxNamaLengkap ? idxNamaSementara + 2 : idxNamaSementara + 1;
      var curLastRowMig = sheet.getLastRow();
      if (curLastRowMig > headerRow) {
        var numMigRows = curLastRowMig - headerRow;
        var migVals = sheet.getRange(headerRow + 1, oldCol1Based, numMigRows, 1).getValues();
        sheet.getRange(headerRow + 1, insertPos, numMigRows, 1).setValues(migVals);
      }
      sheet.deleteColumn(oldCol1Based);
      headerUpdated = true;
    }

    lastCol = sheet.getLastColumn();
    rawHeaderRow = lastCol > 0 ? sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0] : [];
    existing = [];
    lastNonEmptyHeaderIdx = -1;
    for (var ri = 0; ri < rawHeaderRow.length; ri++) {
      var rClean = String(rawHeaderRow[ri] || '').replace(/\s+/g, ' ').trim();
      existing.push(rClean);
      if (rClean) lastNonEmptyHeaderIdx = ri;
    }
  }

  // Bangun ulang set berdasarkan header yang sudah dirapikan
  existingSet = {};
  var trimmedExisting = existing.slice(0, lastNonEmptyHeaderIdx + 1);
  for (var s = 0; s < trimmedExisting.length; s++) {
    if (trimmedExisting[s]) existingSet[trimmedExisting[s]] = true;
  }

  var toAppend = [];
  for (var j = 0; j < needed.length; j++) {
    if (!existingSet[needed[j]]) {
      toAppend.push(needed[j]);
      existingSet[needed[j]] = true;
    }
  }

  if (toAppend.length > 0) {
    var startCol = lastNonEmptyHeaderIdx + 2;
    sheet.getRange(headerRow, startCol, 1, toAppend.length).setValues([toAppend]);
    trimmedExisting = trimmedExisting.concat(toAppend);
    headerUpdated = true;
  }

  // Pastikan Kop Yayasan pada Baris 1 selalu tampil jika belum ada
  var r1Val = String(sheet.getRange(1, 1).getValue() || '').toUpperCase();
  if (r1Val.indexOf('NAWASENA') === -1) {
    headerUpdated = true;
  }

  if (headerUpdated) {
    formatClientSheetAppearance(sheet, trimmedExisting, headerRow);
    SpreadsheetApp.flush();
  }
  return trimmedExisting;
}

/**
 * Pewarnaan lengkap, Kop Yayasan Nawasena Arsa Indonesia, tooltip keterangan, lebar kolom,
 * badge status/TAT/YA-TIDAK, & conditional formatting pada tab 'Data Klien'.
 */
function formatClientSheetAppearance(sheet, headers, explicitHeaderRow) {
  if (!sheet || !headers || headers.length === 0) return;

  var headerRow = explicitHeaderRow || findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  var dataStartRow = headerRow + 1;

  try {
    sheet.setTabColor('#059669');
  } catch (e) {}

  if (headerRow >= 3) {
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM yyyy HH:mm');
    renderSheetKop(
      sheet,
      headers.length,
      'YAYASAN REHABILITASI NAWASENA ARSA INDONESIA — DATA KLIEN REHABILITASI',
      'Rekapitulasi Resmi Registrasi, Konseling, Identitas, Alamat, Riwayat, Kepulangan & Dokumen Klien   |   Diperbarui: ' + nowStr,
      '#065f46',
      '#d1fae5',
      '#064e3b',
      '#f59e0b'
    );
  }

  sheet.setFrozenRows(headerRow);
  sheet.setRowHeight(headerRow, 48);

  var headerMeta = {
    'TANGGAL KEDATANGAN': {
      bg: '#047857',
      colBg: '#d1fae5',
      colBgAlt: '#ecfdf5',
      width: 145,
      align: 'center',
      note: 'Tanggal klien datang / mulai masuk rehabilitasi.',
    },
    'TANGGAL': {
      bg: '#047857',
      colBg: '#d1fae5',
      colBgAlt: '#ecfdf5',
      width: 120,
      align: 'center',
      note: 'Tanggal kedatangan (alias bawaan).',
    },
    'TANGGAL KEPULANGAN': {
      bg: '#1d4ed8',
      colBg: '#dbeafe',
      colBgAlt: '#eff6ff',
      width: 150,
      align: 'center',
      note: 'Tanggal klien benar-benar pulang. Dapat dibatalkan via tombol Batalkan Kepulangan di aplikasi bila salah pencet.',
    },
    'STATUS KEPULANGAN': {
      bg: '#1d4ed8',
      colBg: '#eff6ff',
      colBgAlt: '#e0e7ff',
      width: 155,
      align: 'center',
      note: 'Status kepulangan klien (DIPULANGKAN atau kosong jika masih aktif dirawat).',
    },
    '28 HARI': {
      bg: '#d97706',
      colBg: '#fef3c7',
      colBgAlt: '#fffbeb',
      width: 105,
      align: 'center',
      note: 'Indikator pulang cepat (< 28 hari). Terisi otomatis "X/28" jika < 28 hari, kosong jika >= 28 hari.',
    },
    'LAMA PERAWATAN': {
      bg: '#0891b2',
      colBg: '#cffafe',
      colBgAlt: '#ecfeff',
      width: 145,
      align: 'center',
      note: 'Jumlah Hari Efektif perawatan (selisih Tanggal Kepulangan - Tanggal Kedatangan).',
    },
    'JML PULANG': {
      bg: '#0891b2',
      colBg: '#cffafe',
      colBgAlt: '#ecfeff',
      width: 120,
      align: 'center',
      note: 'Jumlah Hari Efektif kepulangan (sinkron otomatis dengan Lama Perawatan).',
    },
    'TANGGAL SEHARUSNYA PULANG': {
      bg: '#7c3aed',
      colBg: '#ede9fe',
      colBgAlt: '#f5f3ff',
      width: 175,
      align: 'center',
      note: 'Tanggal Rekomendasi Pulang yang ditetapkan Master Admin.',
    },
    'JUMLAH HARI SEHARUSNYA': {
      bg: '#7c3aed',
      colBg: '#ede9fe',
      colBgAlt: '#f5f3ff',
      width: 165,
      align: 'center',
      note: 'Jumlah Hari Rekomendasi (dihitung otomatis dari Tanggal Kedatangan s.d. Tanggal Rekomendasi Pulang).',
    },
    'NAMA SEMENTARA': {
      bg: '#0f766e',
      colBg: '#f0fdfa',
      colBgAlt: '#ccfbf1',
      width: 185,
      align: 'left',
      note: 'Nama sementara / panggilan awal klien saat pendaftaran admin dari grup WA.',
    },
    'NAMA LENGKAP': {
      bg: '#0284c7',
      colBg: '#f0f9ff',
      colBgAlt: '#e0f2fe',
      width: 215,
      align: 'left',
      note: 'Nama lengkap resmi klien sesuai KTP / kartu identitas.',
    },
  };

  var customWidths = {
    'NO': 60,
    'NO.': 60,
    'NO. 2': 65,
    'NO REKAM MEDIS': 155,
    'MODE NO RM': 105,
    'TAT / TAT MEDIS': 125,
    'JENIS PERAWATAN': 130,
    'BULAN': 105,
    'SUMBER PASIEN': 150,
    'SUMBER BIAYA': 125,
    'NAMA LENGKAP': 210,
    'NAMA SEMENTARA': 175,
    'PENJELASAN DARI GRUP': 250,
    'NAMA KONSELOR': 155,
    'ASST. KONSELOR': 150,
    'PJ PENJEMPUTAN': 155,
    'KONEKSI DENGAN PJ': 140,
    'ALAMAT RUMAH': 260,
    'FOTO KEDATANGAN': 190,
    'FOTO KONSELING': 190,
    'FOTO KEPULANGAN': 190,
    'FOTO KTP / SIM / PASPOR': 190,
    'FOTO KK': 190,
  };

  var regEmeraldCols = {
    'NO': true, 'NO.': true, 'NO. 2': true, 'NO REKAM MEDIS': true, 'MODE NO RM': true, 'NOMOR REKOM': true,
    'BULAN': true, 'SUMBER PASIEN': true, 'SUMBER BIAYA': true,
    'NAMA SEMENTARA': true, 'PENJELASAN DARI GRUP': true,
  };

  var identityBlueCols = {
    'NAMA LENGKAP': true, 'NIK': true, 'NAMA IBU': true, 'NAMA AYAH': true,
    'TEMPAT LAHIR': true, 'TANGGAL LAHIR': true, 'UMUR': true, 'STATUS MENIKAH': true,
    'PENDIDIKAN TERAKHIR': true, 'PEKERJAAN': true, 'GOL. DARAH': true, 'AGAMA': true,
    'SUKU': true, 'NO TELEPON/ HP': true, 'NAMA KELUARGA (BS DIHUB)': true,
    'TAT / TAT MEDIS': true, 'JENIS PERAWATAN': true,
  };

  var addressIndigoCols = {
    'ALAMAT RUMAH': true, 'JL/DESA - RT/RW': true, 'DESA/KELURAHAN': true,
    'KECAMATAN': true, 'KABUPATEN': true, 'PROVINSI': true,
  };

  var counselorTealCols = {
    'PJ PENJEMPUTAN': true, 'NAMA KONSELOR': true, 'ASST. KONSELOR': true, 'KONEKSI DENGAN PJ': true,
  };

  var docPhotoCols = {
    'FOTO KEDATANGAN': true, 'FOTO KONSELING': true, 'FOTO KEPULANGAN': true, 'FOTO': true,
    'FOTO KTP / SIM / PASPOR': true, 'FOTO KK': true,
  };

  var substancePurpleCols = {
    'USIA PERTAMA KALI MENGGUNAKAN': true,
    'RIWAYAT KESEHATAN PENYAKIT': true,
    'SABU': true, 'GANJA': true, 'EXTASI': true, 'BENZO': true, 'TRAMADOL': true, 'TRIKHEX': true,
    'SHABU': true, 'EKSTASI': true, 'HEROIN': true, 'KOKAIN': true, 'LAIN-LAIN': true,
    'KETERANGAN ZAT LAIN-LAIN': true,
  };

  var rehabOrchidCols = {
    'RAWAT INAP': true, 'TEMPAT REHABILITASI (INAP)': true,
    'RAWAT JALAN': true, 'TEMPAT REHABILITASI (JALAN)': true,
    'BARU': true, 'RAWAT ULANG': true,
    'LAMA PERAWATAN SEBELUMNYA': true, 'KETERANGAN PERAWATAN': true,
    'NAMA TEMPAT PERAWATAN SEBELUMNYA': true,
  };

  var yesNoHighlightCols = {
    'SABU': true, 'GANJA': true, 'EXTASI': true, 'BENZO': true, 'TRAMADOL': true, 'TRIKHEX': true,
    'RAWAT INAP': true, 'RAWAT JALAN': true, 'BARU': true, 'RAWAT ULANG': true,
  };

  var headerBgs = [];
  var headerFontColors = [];
  var headerNotes = [];
  var colAligns = [];

  for (var c = 0; c < headers.length; c++) {
    var h = headers[c];
    var meta = headerMeta[h];
    var bg = '#059669';
    if (meta) {
      bg = meta.bg;
    } else if (h === 'NAMA SEMENTARA' || h === 'PENJELASAN DARI GRUP') {
      bg = '#0f766e';
    } else if (regEmeraldCols[h]) {
      bg = '#059669';
    } else if (counselorTealCols[h]) {
      bg = '#0d9488';
    } else if (identityBlueCols[h]) {
      bg = '#0284c7';
    } else if (addressIndigoCols[h]) {
      bg = '#4f46e5';
    } else if (docPhotoCols[h]) {
      bg = '#be185d';
    } else if (substancePurpleCols[h]) {
      bg = '#7e22ce';
    } else if (rehabOrchidCols[h]) {
      bg = '#9333ea';
    }
    headerBgs.push(bg);
    headerFontColors.push('#ffffff');
    headerNotes.push(meta ? meta.note : '');
    colAligns.push(
      meta && meta.align
        ? meta.align
        : (h === 'NO' || h === 'NO.' || h === 'NO. 2' || h === 'NO REKAM MEDIS' || h === 'BULAN' || h === 'UMUR' || yesNoHighlightCols[h] || h === 'TAT / TAT MEDIS' || h === 'JENIS PERAWATAN'
            ? 'center'
            : 'left')
    );

    if (customWidths[h] || (meta && meta.width)) {
      sheet.setColumnWidth(c + 1, (meta && meta.width) || customWidths[h]);
    }
  }

  var headerRange = sheet.getRange(headerRow, 1, 1, headers.length);
  headerRange.setBackgrounds([headerBgs]);
  headerRange.setFontColors([headerFontColors]);
  headerRange.setFontWeight('bold');
  headerRange.setFontSize(10);
  headerRange.setHorizontalAlignment('center');
  headerRange.setVerticalAlignment('middle');
  headerRange.setWrap(true);
  headerRange.setNotes([headerNotes]);
  headerRange.setBorder(true, true, false, true, true, true, '#0f172a', SpreadsheetApp.BorderStyle.SOLID);
  headerRange.setBorder(null, null, true, null, null, null, '#0f172a', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  var lastRow = sheet.getLastRow();
  if (lastRow >= dataStartRow) {
    var numRows = lastRow - headerRow;
    var map = getHeaderMap(headers);
    var values = sheet.getRange(dataStartRow, 1, numRows, headers.length).getValues();
    var rowBgs = [];
    var rowFontColors = [];
    var rowWeights = [];
    var rowAligns = [];

    for (var r = 0; r < numRows; r++) {
      var isEven = r % 2 === 0;
      var bgRow = [];
      var fcRow = [];
      var fwRow = [];
      for (var c2 = 0; c2 < headers.length; c2++) {
        var colKey = headers[c2];
        var cellMeta = headerMeta[colKey];
        var cellBg = isEven ? '#ffffff' : '#f8fafc';
        if (cellMeta) {
          cellBg = isEven ? cellMeta.colBg : cellMeta.colBgAlt;
        } else if (regEmeraldCols[colKey]) {
          cellBg = isEven ? '#f0fdf4' : '#ecfdf5';
        } else if (counselorTealCols[colKey]) {
          cellBg = isEven ? '#f0fdfa' : '#ccfbf1';
        } else if (identityBlueCols[colKey]) {
          cellBg = isEven ? '#f0f9ff' : '#e0f2fe';
        } else if (addressIndigoCols[colKey]) {
          cellBg = isEven ? '#eef2ff' : '#e0e7ff';
        } else if (docPhotoCols[colKey]) {
          cellBg = isEven ? '#fdf2f8' : '#fce7f3';
        } else if (substancePurpleCols[colKey] || rehabOrchidCols[colKey]) {
          cellBg = isEven ? '#faf5ff' : '#f3e8ff';
        }

        var cellFc = '#0f172a';
        var cellFw = (colKey === 'NAMA LENGKAP' || colKey === 'NO REKAM MEDIS') ? 'bold' : 'normal';
        var rawVal = String(values[r][c2] === null || values[r][c2] === undefined ? '' : values[r][c2]).trim();
        var rawUpper = rawVal.toUpperCase();

        if ((colKey === '28 HARI' || colKey === '23 HARI') && (rawVal.indexOf('/28') !== -1 || rawVal.indexOf('/23') !== -1)) {
          cellBg = '#fecaca';
          cellFc = '#991b1b';
          cellFw = 'bold';
        } else if (colKey === 'STATUS KEPULANGAN' && rawUpper === 'DIPULANGKAN') {
          cellBg = '#bbf7d0';
          cellFc = '#166534';
          cellFw = 'bold';
        } else if ((colKey === 'LAMA PERAWATAN' || colKey === 'JML PULANG') && rawVal) {
          cellFc = '#155e75';
          cellFw = 'bold';
        } else if ((colKey === 'TANGGAL SEHARUSNYA PULANG' || colKey === 'JUMLAH HARI SEHARUSNYA') && rawVal) {
          cellFc = '#5b21b6';
          cellFw = colKey === 'JUMLAH HARI SEHARUSNYA' ? 'bold' : 'normal';
        } else if (colKey === 'TANGGAL KEDATANGAN' && rawVal) {
          cellFc = '#065f46';
          cellFw = 'bold';
        } else if (colKey === 'TANGGAL KEPULANGAN' && rawVal) {
          cellFc = '#1e40af';
          cellFw = 'bold';
        } else if (colKey === 'TAT / TAT MEDIS' && rawUpper) {
          if (rawUpper === 'TAT') {
            cellBg = '#fef3c7';
            cellFc = '#92400e';
            cellFw = 'bold';
          } else if (rawUpper === 'TAT MEDIS') {
            cellBg = '#ede9fe';
            cellFc = '#5b21b6';
            cellFw = 'bold';
          } else if (rawUpper === 'MEDIS') {
            cellBg = '#dbeafe';
            cellFc = '#1e40af';
            cellFw = 'bold';
          }
        } else if (colKey === 'JENIS PERAWATAN' && rawUpper) {
          if (rawUpper.indexOf('INAP') !== -1) {
            cellBg = '#dbeafe';
            cellFc = '#1e40af';
            cellFw = 'bold';
          } else if (rawUpper.indexOf('JALAN') !== -1) {
            cellBg = '#fef3c7';
            cellFc = '#92400e';
            cellFw = 'bold';
          }
        } else if (yesNoHighlightCols[colKey] && rawUpper) {
          if (rawUpper === 'YA' || rawUpper === 'YES' || rawUpper === 'TRUE') {
            cellBg = '#dcfce7';
            cellFc = '#166534';
            cellFw = 'bold';
          } else if (rawUpper === 'TIDAK' || rawUpper === 'NO') {
            cellFc = '#94a3b8';
          }
        } else if (docPhotoCols[colKey] && rawVal.indexOf('http') === 0) {
          cellFc = '#9d174d';
          cellFw = 'bold';
        } else if (colKey === 'NAMA LENGKAP' && rawVal) {
          cellFc = '#0c4a6e';
        }

        bgRow.push(cellBg);
        fcRow.push(cellFc);
        fwRow.push(cellFw);
      }
      rowBgs.push(bgRow);
      rowFontColors.push(fcRow);
      rowWeights.push(fwRow);
      rowAligns.push(colAligns);
    }

    var bodyRange = sheet.getRange(dataStartRow, 1, numRows, headers.length);
    bodyRange.setBackgrounds(rowBgs);
    bodyRange.setFontColors(rowFontColors);
    bodyRange.setFontWeights(rowWeights);
    bodyRange.setHorizontalAlignments(rowAligns);
    bodyRange.setVerticalAlignment('middle');
    bodyRange.setFontSize(10);
    bodyRange.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.setRowHeights(dataStartRow, numRows, 28);

    // Format tampilan tanggal rapi tanpa mengubah nilai Date
    var dateCols = ['TANGGAL KEDATANGAN', 'TANGGAL', 'TANGGAL KEPULANGAN', 'TANGGAL SEHARUSNYA PULANG'];
    for (var dc = 0; dc < dateCols.length; dc++) {
      if (map[dateCols[dc]] !== undefined) {
        sheet.getRange(dataStartRow, map[dateCols[dc]] + 1, numRows, 1).setNumberFormat('dd mmm yyyy');
      }
    }

    // Conditional formatting otomatis bila diedit langsung dari Google Sheets
    try {
      var rules = [];
      var col28Idx = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
      if (col28Idx !== undefined) {
        var r28 = sheet.getRange(dataStartRow, col28Idx + 1, Math.max(numRows + 150, 250), 1);
        rules.push(
          SpreadsheetApp.newConditionalFormatRule()
            .whenTextContains('/28')
            .setBackground('#fecaca')
            .setFontColor('#991b1b')
            .setBold(true)
            .setRanges([r28])
            .build()
        );
      }
      if (map['STATUS KEPULANGAN'] !== undefined) {
        var rStat = sheet.getRange(dataStartRow, map['STATUS KEPULANGAN'] + 1, Math.max(numRows + 150, 250), 1);
        rules.push(
          SpreadsheetApp.newConditionalFormatRule()
            .whenTextEqualTo('DIPULANGKAN')
            .setBackground('#bbf7d0')
            .setFontColor('#166534')
            .setBold(true)
            .setRanges([rStat])
            .build()
        );
      }
      sheet.setConditionalFormatRules(rules);
    } catch (errCf) {}
  }
}

function parseYmdToDate(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  var p = ymd.split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function parseDaysNumber(val) {
  if (typeof val === 'number' && !isNaN(val)) return val;
  var m = String(val || '').match(/-?\d+/);
  return m ? Number(m[0]) : null;
}

/**
 * Membuat & memperbarui tab khusus 'Ringkasan Durasi & Pulang'
 * Menampilkan KPI + 2 Diagram (Kedatangan vs Kepulangan per Bulan + Status 28 Hari)
 * + tabel ringkas side-by-side untuk Tanggal Kedatangan, Kepulangan, 28 Hari,
 * Tanggal Rekomendasi Pulang, Jumlah Hari Efektif, dan Jumlah Hari Rekomendasi.
 */
function refreshDurationSummarySheet() {
  var ss = getTargetSpreadsheet();
  var clientSheet = getClientsSheet();
  var headers = ensureClientHeaders(clientSheet);
  var headerRow = findClientHeaderRow(clientSheet) || CLIENT_HEADER_ROW;
  var dataStartRow = headerRow + 1;
  var map = getHeaderMap(headers);
  var lastRow = clientSheet.getLastRow();
  var values = lastRow >= dataStartRow
    ? clientSheet.getRange(dataStartRow, 1, lastRow - headerRow, headers.length).getValues()
    : [];

  var sumSheet = findSheetByNameInsensitive(ss, SHEET_SUMMARY);
  if (!sumSheet) {
    sumSheet = ss.insertSheet(SHEET_SUMMARY);
  }
  try {
    sumSheet.setTabColor('#6d28d9');
  } catch (e) {}

  // Hapus diagram lama agar tidak menumpuk saat refresh
  var existingCharts = sumSheet.getCharts();
  for (var ec = 0; ec < existingCharts.length; ec++) {
    sumSheet.removeChart(existingCharts[ec]);
  }

  sumSheet.clear();
  sumSheet.setFrozenRows(5);

  var todayYmd = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var totalKlien = 0;
  var aktifDirawat = 0;
  var sudahDipulangkan = 0;
  var pulangKurang23 = 0;
  var lewatRekomendasi = 0;

  var shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var monthlyDatang = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var monthlyPulang = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var monthlyUnder23 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  var summaryRows = [];
  var rowBgs = [];
  var rowFcs = [];
  var rowFws = [];
  var rowAligns = [];

  var colAlignTemplate = [
    'center', 'center', 'left', 'left', 'left', 'left',
    'center', 'center', 'center', 'center', 'center', 'center', 'left'
  ];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var namaLengkap = map['NAMA LENGKAP'] !== undefined ? String(row[map['NAMA LENGKAP']] || '').trim() : '';
    var namaSementara = map['NAMA SEMENTARA'] !== undefined ? String(row[map['NAMA SEMENTARA']] || '').trim() : '';
    var noRm = map['NO REKAM MEDIS'] !== undefined ? String(row[map['NO REKAM MEDIS']] || '').trim() : '';
    var tglMasukYmd = formatDateYmd(
      (map['TANGGAL KEDATANGAN'] !== undefined ? row[map['TANGGAL KEDATANGAN']] : '') ||
      (map['TANGGAL'] !== undefined ? row[map['TANGGAL']] : '')
    );

    if (!namaLengkap && !namaSementara && !noRm && !tglMasukYmd) continue;
    totalKlien++;

    var noVal = map['NO'] !== undefined && String(row[map['NO']] || '').trim()
      ? String(row[map['NO']]).trim()
      : String(totalKlien);
    var konselor = map['NAMA KONSELOR'] !== undefined ? String(row[map['NAMA KONSELOR']] || '').trim() : '';
    var asistenKonselor = map['ASST. KONSELOR'] !== undefined ? String(row[map['ASST. KONSELOR']] || '').trim() : '';
    var tglRekomYmd = map['TANGGAL SEHARUSNYA PULANG'] !== undefined
      ? formatDateYmd(row[map['TANGGAL SEHARUSNYA PULANG']])
      : '';
    var tglPulangYmd = map['TANGGAL KEPULANGAN'] !== undefined
      ? formatDateYmd(row[map['TANGGAL KEPULANGAN']])
      : '';
    var statusPulang = map['STATUS KEPULANGAN'] !== undefined
      ? String(row[map['STATUS KEPULANGAN']] || '').trim().toUpperCase()
      : '';
    if (!statusPulang && tglPulangYmd) statusPulang = 'DIPULANGKAN';

    var isDischarged = statusPulang === 'DIPULANGKAN' || Boolean(tglPulangYmd);
    if (isDischarged) {
      sudahDipulangkan++;
    } else {
      aktifDirawat++;
    }

    // Hitung Kedatangan per bulan (Jan - Des)
    if (tglMasukYmd && /^\d{4}-\d{2}/.test(tglMasukYmd)) {
      var mInIdx = Number(tglMasukYmd.slice(5, 7)) - 1;
      if (mInIdx >= 0 && mInIdx < 12) monthlyDatang[mInIdx]++;
    } else if (map['BULAN'] !== undefined) {
      var bLower = String(row[map['BULAN']] || '').trim().toLowerCase();
      for (var bn = 0; bn < BULAN_NAMES.length; bn++) {
        if (BULAN_NAMES[bn].toLowerCase() === bLower) {
          monthlyDatang[bn]++;
          break;
        }
      }
    }

    // Jumlah Hari Rekomendasi
    var rekomDays = tglMasukYmd && tglRekomYmd ? calcDaysBetweenYmd(tglMasukYmd, tglRekomYmd) : null;
    if (rekomDays === null && map['JUMLAH HARI SEHARUSNYA'] !== undefined) {
      rekomDays = parseDaysNumber(row[map['JUMLAH HARI SEHARUSNYA']]);
    }
    var jmlRekomStr = rekomDays !== null ? (rekomDays + ' Hari') : '-';

    // Jumlah Hari Efektif
    var efektifDays = null;
    var jmlEfektifStr = '-';
    if (tglMasukYmd && tglPulangYmd) {
      efektifDays = calcDaysBetweenYmd(tglMasukYmd, tglPulangYmd);
      if (efektifDays !== null) {
        jmlEfektifStr = efektifDays + ' Hari';
      }
    } else if (map['LAMA PERAWATAN'] !== undefined && String(row[map['LAMA PERAWATAN']] || '').trim()) {
      efektifDays = parseDaysNumber(row[map['LAMA PERAWATAN']]);
      jmlEfektifStr = String(row[map['LAMA PERAWATAN']]).trim();
    } else if (tglMasukYmd && !isDischarged) {
      var runningDays = calcDaysBetweenYmd(tglMasukYmd, todayYmd);
      if (runningDays !== null) {
        jmlEfektifStr = runningDays + ' Hari (berjalan)';
      }
    }

    // 28 HARI
    var col28KeyIdx = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
    var col23Val = col28KeyIdx !== undefined ? String(row[col28KeyIdx] || '').trim() : '';
    if (tglMasukYmd && tglPulangYmd) {
      col23Val = calc23HariString(tglMasukYmd, tglPulangYmd);
    }
    var isUnder23 = (tglMasukYmd && tglPulangYmd && efektifDays !== null)
      ? (isDischarged && efektifDays < 28)
      : (col23Val.indexOf('/28') !== -1 || col23Val.indexOf('/23') !== -1 || (isDischarged && efektifDays !== null && efektifDays < 28));
    if (isUnder23) {
      pulangKurang23++;
      if (!col23Val && efektifDays !== null) col23Val = efektifDays + '/28';
    }
    var display23 = isUnder23
      ? col23Val
      : (isDischarged && efektifDays !== null && efektifDays >= 28 ? 'Aman (>= 28 Hr)' : '-');

    // Hitung Kepulangan & Pulang < 28 Hari per bulan
    if (tglPulangYmd && /^\d{4}-\d{2}/.test(tglPulangYmd)) {
      var mOutIdx = Number(tglPulangYmd.slice(5, 7)) - 1;
      if (mOutIdx >= 0 && mOutIdx < 12) {
        monthlyPulang[mOutIdx]++;
        if (isUnder23) monthlyUnder23[mOutIdx]++;
      }
    }

    // Status & Selisih terhadap Rekomendasi
    var statusLabel = isDischarged ? 'DIPULANGKAN' : 'AKTIF DIRAWAT';
    var isOverdue = false;
    if (isDischarged) {
      if (rekomDays !== null && efektifDays !== null) {
        var diffDischarged = efektifDays - rekomDays;
        if (diffDischarged === 0) {
          statusLabel = 'DIPULANGKAN · Tepat Rekomendasi';
        } else if (diffDischarged < 0) {
          statusLabel = 'DIPULANGKAN · Lebih Cepat ' + Math.abs(diffDischarged) + ' Hari';
        } else {
          statusLabel = 'DIPULANGKAN · Lewat ' + diffDischarged + ' Hari';
        }
      }
    } else if (tglRekomYmd) {
      if (todayYmd > tglRekomYmd) {
        var lateDays = calcDaysBetweenYmd(tglRekomYmd, todayYmd);
        statusLabel = 'AKTIF · Lewat Rekomendasi ' + (lateDays !== null ? lateDays + ' Hari' : '');
        isOverdue = true;
        lewatRekomendasi++;
      } else {
        var remDays = calcDaysBetweenYmd(todayYmd, tglRekomYmd);
        statusLabel = 'AKTIF · Sisa ' + (remDays !== null ? remDays + ' Hari' : '0 Hari');
      }
    }

    var dMasuk = parseYmdToDate(tglMasukYmd);
    var dRekom = parseYmdToDate(tglRekomYmd);
    var dPulang = parseYmdToDate(tglPulangYmd);

    summaryRows.push([
      noVal,
      noRm || '-',
      namaSementara || '-',
      namaLengkap || namaSementara || '-',
      konselor || '-',
      asistenKonselor || '-',
      dMasuk || (tglMasukYmd || '-'),
      dRekom || (tglRekomYmd || '-'),
      jmlRekomStr,
      dPulang || (tglPulangYmd || '-'),
      jmlEfektifStr,
      display23,
      statusLabel,
    ]);

    var zebra = (summaryRows.length - 1) % 2 === 0 ? '#ffffff' : '#f8fafc';
    var rBg = [
      zebra, zebra, zebra, zebra, zebra, zebra,
      '#d1fae5',
      '#ede9fe',
      '#f5f3ff',
      '#dbeafe',
      '#cffafe',
      isUnder23 ? '#fecaca' : (isDischarged ? '#bbf7d0' : zebra),
      isUnder23
        ? '#fecaca'
        : (isOverdue ? '#fef3c7' : (isDischarged ? '#bbf7d0' : '#e0f2fe')),
    ];
    var rFc = [
      '#334155', '#0f172a', '#475569', '#0f172a', '#334155', '#5e217a',
      '#065f46',
      '#5b21b6',
      '#5b21b6',
      '#1e40af',
      '#155e75',
      isUnder23 ? '#991b1b' : (isDischarged ? '#166534' : '#64748b'),
      isUnder23
        ? '#991b1b'
        : (isOverdue ? '#92400e' : (isDischarged ? '#166534' : '#0369a1')),
    ];
    var rFw = [
      'normal', 'bold', 'normal', 'bold', 'normal', 'normal',
      'bold',
      'normal',
      'bold',
      'bold',
      'bold',
      isUnder23 ? 'bold' : 'normal',
      'bold',
    ];
    rowBgs.push(rBg);
    rowFcs.push(rFc);
    rowFws.push(rFw);
    rowAligns.push(colAlignTemplate);
  }

  var nowFormatted = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM yyyy HH:mm');
  renderSheetKop(
    sumSheet,
    13,
    'YAYASAN REHABILITASI NAWASENA ARSA INDONESIA — RINGKASAN DURASI, KEPULANGAN & DIAGRAM',
    'Diperbarui: ' + nowFormatted +
      '   |   Legenda:  [Hijau] Sudah Dipulangkan   •   [Merah] Pulang < 28 Hari (X/28)   •   [Ungu] Jadwal & Hari Rekomendasi   •   [Kuning] Lewat Tgl Rekomendasi',
    '#4c1d95',
    '#ede9fe',
    '#4c1d95',
    '#f59e0b'
  );

  // Row 3-4: 5 Kartu KPI Ringkas
  var kpis = [
    { startCol: 1, span: 2, label: 'TOTAL KLIEN', val: totalKlien, bg: '#ecfdf5', border: '#10b981', fc: '#065f46' },
    { startCol: 3, span: 2, label: 'AKTIF DIRAWAT', val: aktifDirawat, bg: '#eff6ff', border: '#3b82f6', fc: '#1e40af' },
    { startCol: 5, span: 2, label: 'SUDAH DIPULANGKAN', val: sudahDipulangkan, bg: '#dcfce7', border: '#22c55e', fc: '#166534' },
    { startCol: 7, span: 3, label: 'PULANG < 28 HARI (PERLU PERHATIAN)', val: pulangKurang23, bg: '#fee2e2', border: '#ef4444', fc: '#991b1b' },
    { startCol: 10, span: 3, label: 'AKTIF LEWAT TGL REKOMENDASI', val: lewatRekomendasi, bg: '#fef3c7', border: '#f59e0b', fc: '#92400e' },
  ];
  sumSheet.setRowHeight(3, 22);
  sumSheet.setRowHeight(4, 32);
  sumSheet.setRowHeight(5, 10);

  for (var k = 0; k < kpis.length; k++) {
    var kp = kpis[k];
    var lblRange = sumSheet.getRange(3, kp.startCol, 1, kp.span);
    lblRange.merge();
    lblRange.setValue(kp.label);
    lblRange.setBackground(kp.bg);
    lblRange.setFontColor(kp.fc);
    lblRange.setFontWeight('bold');
    lblRange.setFontSize(9);
    lblRange.setHorizontalAlignment('center');
    lblRange.setVerticalAlignment('middle');

    var valRange = sumSheet.getRange(4, kp.startCol, 1, kp.span);
    valRange.merge();
    valRange.setValue(kp.val + ' Klien');
    valRange.setBackground(kp.bg);
    valRange.setFontColor(kp.fc);
    valRange.setFontWeight('bold');
    valRange.setFontSize(14);
    valRange.setHorizontalAlignment('center');
    valRange.setVerticalAlignment('middle');

    var cardBox = sumSheet.getRange(3, kp.startCol, 2, kp.span);
    cardBox.setBorder(true, true, true, true, false, false, kp.border, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  }

  // Area Grafik (Baris 6 s.d. 22) + Tabel Sumber Grafik di Kolom O:R
  sumSheet.setColumnWidth(14, 24);
  var monthlyChartTable = [['BULAN', 'KEDATANGAN', 'KEPULANGAN', 'PULANG < 28 HR']];
  for (var mIdx = 0; mIdx < 12; mIdx++) {
    monthlyChartTable.push([
      shortMonths[mIdx],
      monthlyDatang[mIdx],
      monthlyPulang[mIdx],
      monthlyUnder23[mIdx],
    ]);
  }
  var mTableHdr = sumSheet.getRange(6, 15, 1, 4);
  mTableHdr.setValues([monthlyChartTable[0]]);
  mTableHdr.setBackground('#0f766e');
  mTableHdr.setFontColor('#ffffff');
  mTableHdr.setFontWeight('bold');
  mTableHdr.setFontSize(9);
  mTableHdr.setHorizontalAlignment('center');

  var mTableBody = sumSheet.getRange(7, 15, 12, 4);
  mTableBody.setValues(monthlyChartTable.slice(1));
  mTableBody.setFontSize(9);
  mTableBody.setHorizontalAlignment('center');
  mTableBody.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);

  var pulangNormalCount = Math.max(0, sudahDipulangkan - pulangKurang23);
  var statusChartTable = [
    ['STATUS KLIEN', 'JUMLAH'],
    ['Aktif Dirawat', aktifDirawat],
    ['Pulang >= 28 Hari', pulangNormalCount],
    ['Pulang < 28 Hari', pulangKurang23],
  ];
  var sTableHdr = sumSheet.getRange(20, 15, 1, 2);
  sTableHdr.setValues([statusChartTable[0]]);
  sTableHdr.setBackground('#1e293b');
  sTableHdr.setFontColor('#ffffff');
  sTableHdr.setFontWeight('bold');
  sTableHdr.setFontSize(9);
  sTableHdr.setHorizontalAlignment('center');

  var sTableBody = sumSheet.getRange(21, 15, 3, 2);
  sTableBody.setValues(statusChartTable.slice(1));
  sTableBody.setFontSize(9);
  sTableBody.setHorizontalAlignment('center');
  sTableBody.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);

  sumSheet.setColumnWidths(15, 4, 115);

  for (var srRow = 6; srRow <= 22; srRow++) {
    sumSheet.setRowHeight(srRow, 21);
  }

  try {
    var flowChart = sumSheet.newChart()
      .setChartType(Charts.ChartType.COLUMN)
      .addRange(sumSheet.getRange('O6:R18'))
      .setPosition(6, 1, 6, 4)
      .setOption('title', 'Diagram Kedatangan vs Kepulangan Klien per Bulan')
      .setOption('width', 860)
      .setOption('height', 330)
      .setOption('legend', { position: 'top' })
      .setOption('colors', ['#10b981', '#2563eb', '#e11d48'])
      .setOption('vAxis', { minValue: 0, format: '#' })
      .setOption('hAxis', { slantedText: false })
      .build();
    sumSheet.insertChart(flowChart);

    var statusChart = sumSheet.newChart()
      .setChartType(Charts.ChartType.PIE)
      .addRange(sumSheet.getRange('O20:P23'))
      .setPosition(6, 7, 10, 4)
      .setOption('title', 'Proporsi Status Kepulangan & 28 Hari')
      .setOption('width', 680)
      .setOption('height', 330)
      .setOption('pieHole', 0.45)
      .setOption('legend', { position: 'right' })
      .setOption('colors', ['#f59e0b', '#0284c7', '#e11d48'])
      .build();
    sumSheet.insertChart(statusChart);
  } catch (errChart) {}

  // Row 23: Header Tabel Ringkasan Detail (13 kolom: Konselor & Asisten Konselor dipisah)
  var sumHeaders = [
    'NO',
    'NO REKAM MEDIS',
    'NAMA SEMENTARA (GRUP)',
    'NAMA LENGKAP (KTP)',
    'NAMA KONSELOR',
    'ASISTEN KONSELOR',
    'TANGGAL KEDATANGAN',
    'TANGGAL REKOMENDASI PULANG',
    'JUMLAH HARI REKOMENDASI',
    'TANGGAL KEPULANGAN',
    'JUMLAH HARI EFEKTIF',
    '28 HARI',
    'STATUS & KETERANGAN DURASI',
  ];
  var sumHeaderBgs = [
    '#059669', '#059669', '#0f766e', '#0284c7', '#0d9488', '#5e217a',
    '#047857', // Kedatangan
    '#7c3aed', // Rekomendasi Pulang
    '#7c3aed', // Jml Hari Rekomendasi
    '#1d4ed8', // Kepulangan
    '#0891b2', // Jml Hari Efektif
    '#d97706', // 28 Hari
    '#1e293b', // Status
  ];

  var hdrRowIdx = 23;
  var hdrRange = sumSheet.getRange(hdrRowIdx, 1, 1, 13);
  hdrRange.setValues([sumHeaders]);
  hdrRange.setBackgrounds([sumHeaderBgs]);
  hdrRange.setFontColor('#ffffff');
  hdrRange.setFontWeight('bold');
  hdrRange.setFontSize(10);
  hdrRange.setHorizontalAlignment('center');
  hdrRange.setVerticalAlignment('middle');
  hdrRange.setWrap(true);
  hdrRange.setBorder(true, true, true, true, true, true, '#0f172a', SpreadsheetApp.BorderStyle.SOLID);
  sumSheet.setRowHeight(hdrRowIdx, 40);

  if (summaryRows.length > 0) {
    var dataRange = sumSheet.getRange(hdrRowIdx + 1, 1, summaryRows.length, 13);
    dataRange.setValues(summaryRows);
    dataRange.setBackgrounds(rowBgs);
    dataRange.setFontColors(rowFcs);
    dataRange.setFontWeights(rowFws);
    dataRange.setHorizontalAlignments(rowAligns);
    dataRange.setVerticalAlignment('middle');
    dataRange.setFontSize(10);
    dataRange.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
    sumSheet.setRowHeights(hdrRowIdx + 1, summaryRows.length, 28);

    sumSheet.getRange(hdrRowIdx + 1, 7, summaryRows.length, 1).setNumberFormat('dd mmm yyyy');
    sumSheet.getRange(hdrRowIdx + 1, 8, summaryRows.length, 1).setNumberFormat('dd mmm yyyy');
    sumSheet.getRange(hdrRowIdx + 1, 10, summaryRows.length, 1).setNumberFormat('dd mmm yyyy');
  } else {
    var emptyRange = sumSheet.getRange(hdrRowIdx + 1, 1, 1, 13);
    emptyRange.merge();
    emptyRange.setValue('Belum ada data klien pada tab Data Klien.');
    emptyRange.setHorizontalAlignment('center');
    emptyRange.setFontColor('#64748b');
    sumSheet.setRowHeight(hdrRowIdx + 1, 36);
  }

  var widths = [55, 145, 165, 200, 150, 150, 145, 175, 155, 145, 155, 115, 260];
  for (var w = 0; w < widths.length; w++) {
    sumSheet.setColumnWidth(w + 1, widths[w]);
  }
  SpreadsheetApp.flush();
}

/**
 * Jalankan fungsi ini dari Editor Apps Script atau lewat menu 'Nawasena Admin' di Google Sheets
 * untuk memperbarui Kop Yayasan, pewarnaan tabel Data Klien, Data Karyawan (beserta isi default bila kosong),
 * dan tab Ringkasan Durasi & Pulang.
 */
/**
 * Jalankan fungsi ini sekali untuk memigrasi kolom '23 HARI' -> '28 HARI',
 * menghitung ulang seluruh nilai pulang < 28 hari (X/28) pada sheet Data Klien,
 * serta memperbarui tab Ringkasan Durasi & Pulang secara otomatis.
 */
function perbaruiKe28Hari() {
  var sheet = getClientsSheet();
  var headers = ensureClientHeaders(sheet);
  var headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  var dataStartRow = headerRow + 1;
  var map = getHeaderMap(headers);
  var col28Idx = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
  var lastRow = sheet.getLastRow();

  if (col28Idx !== undefined && lastRow >= dataStartRow) {
    var numRows = lastRow - headerRow;
    var vals = sheet.getRange(dataStartRow, 1, numRows, headers.length).getValues();
    var out28 = [];
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      var tglIn = formatDateYmd(
        (map['TANGGAL KEDATANGAN'] !== undefined ? r[map['TANGGAL KEDATANGAN']] : '') ||
        (map['TANGGAL'] !== undefined ? r[map['TANGGAL']] : '')
      );
      var tglOut = map['TANGGAL KEPULANGAN'] !== undefined
        ? formatDateYmd(r[map['TANGGAL KEPULANGAN']])
        : '';
      var curVal = String(r[col28Idx] || '').trim();
      if (tglIn && tglOut) {
        out28.push([calc23HariString(tglIn, tglOut)]);
      } else if (curVal.indexOf('/23') !== -1) {
        out28.push([curVal.replace('/23', '/28')]);
      } else {
        out28.push([curVal]);
      }
    }
    sheet.getRange(dataStartRow, col28Idx + 1, numRows, 1).setNumberFormat('@').setValues(out28);
  }

  formatClientSheetAppearance(sheet, headers, headerRow);
  refreshDurationSummarySheet();
  try {
    syncAllClientsToTahapanSheet();
  } catch (errSyncTahapan) {
    Logger.log('Sinkronisasi Tahapan Klien di perbaruiKe28Hari dilewati: ' + errSyncTahapan);
  }
  SpreadsheetApp.flush();
  try {
    getTargetSpreadsheet().toast(
      'Selesai: Kolom 28 Hari diperbarui, Ringkasan Durasi & Pulang disegarkan, dan Total Hari & Assist di Tahapan Klien diperbaiki.',
      'Nawasena Admin',
      7
    );
  } catch (e) {}
  return { status: 'success', minCareDays: 28 };
}

function rapikanTampilanSpreadsheet() {
  getStaffSheet();
  return perbaruiKe28Hari();
}

function sinkronkanHeaderTabel() {
  return perbaruiKe28Hari();
}

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('Nawasena Admin')
      .addItem('Perbarui Semua (28 Hari, Ringkasan & Tahapan)', 'perbaruiKe28Hari')
      .addItem('Perbarui Kop, Header & Percantik Tampilan', 'rapikanTampilanSpreadsheet')
      .addItem('Perbarui Ringkasan Durasi & Pulang', 'refreshDurationSummarySheet')
      .addItem('Samakan & Perbaiki Sheet Tahapan Klien (Total Hari & Assist)', 'buatSheetTahapanKlien')
      .addItem('Rapikan No. RM & Nama Foto Drive', 'resequenceClientSheetAndPhotos')
      .addToUi();
  } catch (e) {
    // Abaikan bila UI tidak tersedia
  }
}

function getHeaderMap(headers) {
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || '').trim();
    if (key) map[key] = i;
  }
  return map;
}

function staffRowsToMatrix(staffList) {
  return (staffList || []).map(function (s, idx) {
    var roles = s.roles || {};
    return [
      String(s.id || ('stf-' + (idx + 1))),
      String(s.name || '').trim(),
      String(s.password || '123456').trim() || '123456',
      roles.konselor ? 'YA' : 'TIDAK',
      roles.pj ? 'YA' : 'TIDAK',
      roles.asst ? 'YA' : 'TIDAK',
      roles.masterAdmin ? 'YA' : 'TIDAK',
      String(s.fotoProfil || '').trim(),
    ];
  });
}

function formatStaffSheetAppearance(sheet, explicitHeaderRow) {
  if (!sheet) return;
  var headerRow = explicitHeaderRow || findStaffHeaderRow(sheet) || STAFF_HEADER_ROW;
  var dataStartRow = headerRow + 1;
  var lastCol = Math.max(sheet.getLastColumn(), STAFF_HEADERS.length);

  try {
    sheet.setTabColor('#0284c7');
  } catch (e) {}

  if (headerRow >= 3) {
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM yyyy HH:mm');
    renderSheetKop(
      sheet,
      lastCol,
      'YAYASAN REHABILITASI NAWASENA ARSA INDONESIA — DATA KARYAWAN & STAF',
      'Daftar Resmi Akun Login, Peran Master Admin, Konselor, PJ Penjemputan, Asisten Konselor & Foto Profil   |   Diperbarui: ' + nowStr,
      '#0f4c81',
      '#e0f2fe',
      '#0c4a6e',
      '#f59e0b'
    );
  }

  sheet.setFrozenRows(headerRow);
  var headerPalette = ['#0f766e', '#0369a1', '#475569', '#059669', '#0284c7', '#4f46e5', '#7c3aed', '#be185d'];
  var headerNotes = [
    'ID unik pegawai di sistem.',
    'Nama lengkap pegawai / konselor / admin.',
    'Kata sandi login ke aplikasi.',
    'Peran sebagai Konselor (YA / TIDAK).',
    'Peran sebagai PJ Penjemputan (YA / TIDAK).',
    'Peran sebagai Asisten Konselor (YA / TIDAK).',
    'Hak akses penuh Master Admin / Super Admin (YA / TIDAK).',
    'Tautan foto profil pegawai pada folder Drive Karyawan.',
  ];
  var bgRow = [];
  var noteRow = [];
  for (var c = 0; c < lastCol; c++) {
    bgRow.push(headerPalette[c] || '#334155');
    noteRow.push(headerNotes[c] || '');
  }

  var hRange = sheet.getRange(headerRow, 1, 1, lastCol);
  hRange.setBackgrounds([bgRow]);
  hRange.setFontColor('#ffffff');
  hRange.setFontWeight('bold');
  hRange.setFontSize(10);
  hRange.setHorizontalAlignment('center');
  hRange.setVerticalAlignment('middle');
  hRange.setWrap(true);
  hRange.setNotes([noteRow]);
  hRange.setBorder(true, true, false, true, true, true, '#0f172a', SpreadsheetApp.BorderStyle.SOLID);
  hRange.setBorder(null, null, true, null, null, null, '#0f172a', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(headerRow, 42);

  var widths = [110, 200, 125, 110, 110, 110, 140, 290];
  for (var w = 0; w < widths.length && w < lastCol; w++) {
    sheet.setColumnWidth(w + 1, widths[w]);
  }

  var lastRow = sheet.getLastRow();
  if (lastRow >= dataStartRow) {
    var numRows = lastRow - headerRow;
    var vals = sheet.getRange(dataStartRow, 1, numRows, lastCol).getValues();
    var bgs = [];
    var fcs = [];
    var fws = [];
    var aligns = [];

    for (var r = 0; r < numRows; r++) {
      var isEven = r % 2 === 0;
      var rBg = [];
      var rFc = [];
      var rFw = [];
      var rAlign = [];
      for (var col = 0; col < lastCol; col++) {
        var cellText = String(vals[r][col] === null || vals[r][col] === undefined ? '' : vals[r][col]).trim().toUpperCase();
        var cellBg = isEven ? '#ffffff' : '#f8fafc';
        var cellFc = '#0f172a';
        var cellFw = col === 1 ? 'bold' : 'normal';
        var cellAlign = (col === 1 || col === 7) ? 'left' : 'center';

        if (col === 0) {
          cellBg = isEven ? '#f0fdfa' : '#ccfbf1';
          cellFc = '#0f766e';
          cellFw = 'bold';
        } else if (col === 1) {
          cellBg = isEven ? '#f0f9ff' : '#e0f2fe';
          cellFc = '#0c4a6e';
          cellFw = 'bold';
        } else if (col === 2) {
          cellBg = isEven ? '#f8fafc' : '#f1f5f9';
          cellFc = '#475569';
        } else if (col >= 3 && col <= 6) {
          if (cellText === 'YA' || cellText === 'TRUE') {
            if (col === 3) {
              cellBg = '#dcfce7';
              cellFc = '#166534';
            } else if (col === 4) {
              cellBg = '#dbeafe';
              cellFc = '#1e40af';
            } else if (col === 5) {
              cellBg = '#e0e7ff';
              cellFc = '#3730a3';
            } else {
              cellBg = '#ede9fe';
              cellFc = '#5b21b6';
            }
            cellFw = 'bold';
          } else {
            cellBg = isEven ? '#f8fafc' : '#f1f5f9';
            cellFc = '#94a3b8';
          }
        } else if (col === 7) {
          cellBg = isEven ? '#fdf2f8' : '#fce7f3';
          if (String(vals[r][col] || '').trim()) {
            cellFc = '#9d174d';
            cellFw = 'bold';
          } else {
            cellFc = '#94a3b8';
          }
        }

        rBg.push(cellBg);
        rFc.push(cellFc);
        rFw.push(cellFw);
        rAlign.push(cellAlign);
      }
      bgs.push(rBg);
      fcs.push(rFc);
      fws.push(rFw);
      aligns.push(rAlign);
    }

    var bodyRange = sheet.getRange(dataStartRow, 1, numRows, lastCol);
    bodyRange.setBackgrounds(bgs);
    bodyRange.setFontColors(fcs);
    bodyRange.setFontWeights(fws);
    bodyRange.setHorizontalAlignments(aligns);
    bodyRange.setVerticalAlignment('middle');
    bodyRange.setFontSize(10);
    bodyRange.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
    sheet.setRowHeights(dataStartRow, numRows, 30);

    try {
      var stRules = [];
      var roleRanges = [
        { col: 4, bg: '#dcfce7', fc: '#166534' },
        { col: 5, bg: '#dbeafe', fc: '#1e40af' },
        { col: 6, bg: '#e0e7ff', fc: '#3730a3' },
        { col: 7, bg: '#ede9fe', fc: '#5b21b6' },
      ];
      for (var rr = 0; rr < roleRanges.length; rr++) {
        var rCfg = roleRanges[rr];
        stRules.push(
          SpreadsheetApp.newConditionalFormatRule()
            .whenTextEqualTo('YA')
            .setBackground(rCfg.bg)
            .setFontColor(rCfg.fc)
            .setBold(true)
            .setRanges([sheet.getRange(dataStartRow, rCfg.col, Math.max(numRows + 50, 80), 1)])
            .build()
        );
      }
      sheet.setConditionalFormatRules(stRules);
    } catch (errStCf) {}
  }
}

function getNormalizedStaffHeaderMap(rawHeaders) {
  var map = {};
  for (var i = 0; i < rawHeaders.length; i++) {
    var upper = String(rawHeaders[i] || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!upper) continue;
    map[upper] = i;
    if (upper === 'NAMA LENGKAP' || upper === 'NAMA KARYAWAN' || upper === 'NAMA PEGAWAI' || upper === 'NAMA STAF') {
      if (map['NAMA'] === undefined) map['NAMA'] = i;
    } else if (upper === 'MASTER ADMIN' || upper === 'SUPER ADMIN') {
      if (map['MASTER_ADMIN'] === undefined) map['MASTER_ADMIN'] = i;
    } else if (upper === 'ASST. KONSELOR' || upper === 'ASISTEN' || upper === 'ASISTEN KONSELOR') {
      if (map['ASST'] === undefined) map['ASST'] = i;
    } else if (upper === 'PJ PENJEMPUTAN') {
      if (map['PJ'] === undefined) map['PJ'] = i;
    } else if (upper === 'FOTO PROFIL' || upper === 'FOTO') {
      if (map['FOTO_PROFIL'] === undefined) map['FOTO_PROFIL'] = i;
    }
  }
  return map;
}

function getStaffSheet(skipAutoSeed) {
  var ss = getTargetSpreadsheet();
  var sheet = findSheetByNameInsensitive(ss, SHEET_STAFF);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_STAFF);
    sheet.getRange(STAFF_HEADER_ROW, 1, 1, STAFF_HEADERS.length).setValues([STAFF_HEADERS]);
  } else {
    var lastCol = sheet.getLastColumn();
    var lastRow = sheet.getLastRow();
    if (lastCol === 0 || lastRow === 0) {
      sheet.getRange(STAFF_HEADER_ROW, 1, 1, STAFF_HEADERS.length).setValues([STAFF_HEADERS]);
    } else {
      var headerRow = findStaffHeaderRow(sheet);
      if (headerRow === 1) {
        sheet.insertRowsBefore(1, 2);
        headerRow = STAFF_HEADER_ROW;
      } else if (headerRow === 2) {
        sheet.insertRowsBefore(1, 1);
        headerRow = STAFF_HEADER_ROW;
      } else if (headerRow === 0) {
        headerRow = STAFF_HEADER_ROW;
        sheet.getRange(headerRow, 1, 1, STAFF_HEADERS.length).setValues([STAFF_HEADERS]);
      }

      lastCol = sheet.getLastColumn();
      var existingHeaders = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0].map(function (h) {
        return String(h || '').replace(/\s+/g, ' ').trim();
      });
      var existingUpper = existingHeaders.map(function (h) { return h.toUpperCase(); });
      if (existingUpper.indexOf('FOTO_PROFIL') === -1 && existingUpper.indexOf('FOTO PROFIL') === -1) {
        sheet.getRange(headerRow, existingHeaders.length + 1).setValue('FOTO_PROFIL');
      }
    }
  }

  var finalHeaderRow = findStaffHeaderRow(sheet) || STAFF_HEADER_ROW;
  var finalDataStart = finalHeaderRow + 1;

  // Isi otomatis 12 karyawan default jika tab Data Karyawan masih kosong di bawah header
  if (!skipAutoSeed) {
    var curLastRow = sheet.getLastRow();
    var hasAnyStaffName = false;
    if (curLastRow >= finalDataStart) {
      var curHeaders = sheet.getRange(finalHeaderRow, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
      var sMap = getNormalizedStaffHeaderMap(curHeaders);
      var nameColIdx = sMap['NAMA'] !== undefined ? sMap['NAMA'] : 1;
      var checkVals = sheet.getRange(finalDataStart, 1, curLastRow - finalHeaderRow, Math.max(sheet.getLastColumn(), 2)).getValues();
      for (var cr = 0; cr < checkVals.length; cr++) {
        if (String(checkVals[cr][nameColIdx] || '').trim() !== '') {
          hasAnyStaffName = true;
          break;
        }
      }
    }
    if (!hasAnyStaffName) {
      sheet.getRange(finalHeaderRow, 1, 1, STAFF_HEADERS.length).setValues([STAFF_HEADERS]);
      var seedMatrix = staffRowsToMatrix(DEFAULT_STAFF_ROWS);
      sheet.getRange(finalDataStart, 1, seedMatrix.length, STAFF_HEADERS.length).setValues(seedMatrix);
    }
  }

  formatStaffSheetAppearance(sheet, finalHeaderRow);
  return sheet;
}

function readAllStaff() {
  var sheet = getStaffSheet(false);
  var headerRow = findStaffHeaderRow(sheet) || STAFF_HEADER_ROW;
  var dataStartRow = headerRow + 1;
  var lastRow = sheet.getLastRow();
  if (lastRow < dataStartRow) return [];
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0];
  var map = getNormalizedStaffHeaderMap(headers);
  var values = sheet.getRange(dataStartRow, 1, lastRow - headerRow, lastCol).getValues();

  var list = [];
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var name = map['NAMA'] !== undefined ? String(row[map['NAMA']] || '').trim() : '';
    if (!name) continue;
    list.push({
      id: (map['ID'] !== undefined ? String(row[map['ID']] || '').trim() : '') || ('stf-' + (r + 1)),
      name: name,
      password: (map['PASSWORD'] !== undefined ? String(row[map['PASSWORD']] || '').trim() : '') || '123456',
      fotoProfil: map['FOTO_PROFIL'] !== undefined ? String(row[map['FOTO_PROFIL']] || '').trim() : '',
      roles: {
        konselor: map['KONSELOR'] !== undefined ? parseBoolCell(row[map['KONSELOR']]) : false,
        pj: map['PJ'] !== undefined ? parseBoolCell(row[map['PJ']]) : false,
        asst: map['ASST'] !== undefined ? parseBoolCell(row[map['ASST']]) : false,
        masterAdmin: map['MASTER_ADMIN'] !== undefined ? parseBoolCell(row[map['MASTER_ADMIN']]) : false,
      },
    });
  }
  return list;
}

function writeAllStaff(staffList) {
  var sheet = getStaffSheet(true);
  var headerRow = STAFF_HEADER_ROW;
  var dataStartRow = STAFF_DATA_START_ROW;
  var lastRow = sheet.getLastRow();
  if (lastRow >= dataStartRow) {
    sheet.getRange(dataStartRow, 1, lastRow - headerRow, Math.max(sheet.getLastColumn(), STAFF_HEADERS.length)).clearContent();
  }
  sheet.getRange(headerRow, 1, 1, STAFF_HEADERS.length).setValues([STAFF_HEADERS]);

  var rowsToWrite = (staffList && staffList.length > 0) ? staffList : DEFAULT_STAFF_ROWS;
  var rows = staffRowsToMatrix(rowsToWrite);
  if (rows.length > 0) {
    sheet.getRange(dataStartRow, 1, rows.length, STAFF_HEADERS.length).setValues(rows);
  }
  formatStaffSheetAppearance(sheet, headerRow);
}

function parseBoolCell(val) {
  var s = String(val || '').trim().toUpperCase();
  return s === 'TRUE' || s === 'YA' || s === 'YES' || s === '1' || s === 'V';
}

function getDriveAccountEmailSafe() {
  try {
    return String(Session.getEffectiveUser().getEmail() || '').trim();
  } catch (e) {
    return '';
  }
}

function saveBase64ToDrive(folderId, fileName, mimeType, base64Data) {
  var targetId = String(folderId || '').trim();
  if (!targetId) {
    throw new Error('ID Folder Google Drive tujuan kosong.');
  }
  var folder;
  try {
    folder = DriveApp.getFolderById(targetId);
  } catch (errGet) {
    var emailHint = getDriveAccountEmailSafe();
    throw new Error(
      'Folder Drive (' + targetId + ') tidak dapat dibuka' +
      (emailHint ? ' oleh akun ' + emailHint : '') +
      '. Pastikan folder dibagikan sebagai Editor ke akun pemilik Apps Script. Detail: ' +
      (errGet && errGet.message ? errGet.message : String(errGet))
    );
  }
  var cleanBase64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
  if (!cleanBase64) {
    throw new Error('Data gambar Base64 kosong atau tidak valid.');
  }
  var bytes = Utilities.base64Decode(cleanBase64);
  var blob = Utilities.newBlob(bytes, mimeType || 'image/jpeg', fileName || ('foto_' + Date.now() + '.jpg'));
  var file;
  try {
    file = folder.createFile(blob);
  } catch (errCreate) {
    var emailCreateHint = getDriveAccountEmailSafe();
    throw new Error(
      'Gagal menyimpan file ke Folder Drive "' + folder.getName() + '" (' + targetId + ')' +
      (emailCreateHint ? ' dengan akun ' + emailCreateHint : '') +
      '. Pastikan akses folder adalah Editor (bukan hanya Viewer). Detail: ' +
      (errCreate && errCreate.message ? errCreate.message : String(errCreate))
    );
  }
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    // Abaikan jika domain Workspace membatasi sharing publik
  }
  return 'https://drive.google.com/file/d/' + file.getId() + '/view';
}

function extractDriveFileIdsFromText(text) {
  var str = String(text || '');
  var ids = [];
  var seen = {};
  var re = /(?:\/d\/|id=)([a-zA-Z0-9_-]{15,})/g;
  var m;
  while ((m = re.exec(str)) !== null) {
    if (m[1] && !seen[m[1]]) {
      seen[m[1]] = true;
      ids.push(m[1]);
    }
  }
  return ids;
}

function trashDriveFilesFromUrls(urlsList) {
  var trashedCount = 0;
  var errors = [];
  var seenIds = {};
  var list = Array.isArray(urlsList) ? urlsList : [];
  for (var i = 0; i < list.length; i++) {
    var ids = extractDriveFileIdsFromText(list[i]);
    for (var j = 0; j < ids.length; j++) {
      var fid = ids[j];
      if (seenIds[fid]) continue;
      seenIds[fid] = true;
      try {
        var f = DriveApp.getFileById(fid);
        if (f && !f.isTrashed()) {
          f.setTrashed(true);
          trashedCount++;
        }
      } catch (errTrash) {
        errors.push(fid + ': ' + (errTrash && errTrash.message ? errTrash.message : String(errTrash)));
      }
    }
  }
  return {
    trashedCount: trashedCount,
    errors: errors,
  };
}

function deleteDriveFileByIdOrUrl(rawFileId, rawUrl) {
  var fid = String(rawFileId || '').trim();
  if (!fid && rawUrl) {
    var extracted = extractDriveFileIdsFromText(rawUrl);
    if (extracted.length > 0) fid = extracted[0];
  }
  if (!fid) {
    return { deleted: false, fileId: '', method: 'none', message: 'File ID Drive kosong.' };
  }
  // Coba hapus permanen via Advanced Drive Service jika aktif, fallback ke setTrashed(true)
  try {
    if (typeof Drive !== 'undefined' && Drive && Drive.Files && typeof Drive.Files.remove === 'function') {
      Drive.Files.remove(fid);
      return { deleted: true, fileId: fid, method: 'drive_files_delete', message: 'Foto lama sudah dihapus dari Drive.' };
    }
  } catch (errAdv) {
    // Fallback ke DriveApp
  }
  try {
    var f = DriveApp.getFileById(fid);
    if (f && !f.isTrashed()) {
      f.setTrashed(true);
    }
    return { deleted: true, fileId: fid, method: 'drive_app_trash', message: 'Foto lama sudah dihapus dari Drive.' };
  } catch (errTrash) {
    return {
      deleted: false,
      fileId: fid,
      method: 'error',
      message: errTrash && errTrash.message ? errTrash.message : String(errTrash),
    };
  }
}

function getProblemReportsSheet() {
  var ss = getTargetSpreadsheet();
  var sheet = findSheetByNameInsensitive(ss, SHEET_PROBLEM_REPORTS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_PROBLEM_REPORTS);
  }
  try {
    sheet.setTabColor('#5E217A');
  } catch (e) {}
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol < PROBLEM_REPORT_HEADERS.length) {
    sheet.getRange(1, 1, 1, PROBLEM_REPORT_HEADERS.length).setValues([PROBLEM_REPORT_HEADERS]);
    var hdr = sheet.getRange(1, 1, 1, PROBLEM_REPORT_HEADERS.length);
    hdr.setBackground('#5E217A');
    hdr.setFontColor('#ffffff');
    hdr.setFontWeight('bold');
    hdr.setHorizontalAlignment('center');
    hdr.setVerticalAlignment('middle');
    sheet.setRowHeight(1, 32);
    var widths = [165, 160, 110, 180, 95, 360, 220, 110, 320];
    for (var w = 0; w < widths.length; w++) {
      sheet.setColumnWidth(w + 1, widths[w]);
    }
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readProblemReports() {
  var sheet = getProblemReportsSheet();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, PROBLEM_REPORT_HEADERS.length).getValues();
  var list = [];
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var issueText = String(row[5] || '').trim();
    var reporterName = String(row[1] || '').trim();
    if (!issueText && !reporterName) continue;
    list.push({
      rowNumber: r + 2,
      Tanggal_Jam: String(row[0] || ''),
      Nama: reporterName,
      Peran: String(row[2] || ''),
      Layar: String(row[3] || ''),
      Perangkat: String(row[4] || ''),
      Masalah_Yang_Diketik: issueText,
      Link_Screenshot: String(row[6] || ''),
      Status: String(row[7] || 'Baru'),
      Balasan_Admin: String(row[8] || ''),
    });
  }
  return list.reverse();
}

function formatDateYmd(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    var dd = ('0' + dmy[1]).slice(-2);
    var mm = ('0' + dmy[2]).slice(-2);
    return dmy[3] + '-' + mm + '-' + dd;
  }
  var d = new Date(s);
  if (!isNaN(d.getTime())) {
    return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return '';
}

function calcDaysBetweenYmd(startYmd, endYmd) {
  if (!startYmd || !endYmd) return null;
  var p1 = startYmd.split('-');
  var p2 = endYmd.split('-');
  if (p1.length !== 3 || p2.length !== 3) return null;
  var d1 = new Date(Number(p1[0]), Number(p1[1]) - 1, Number(p1[2]));
  var d2 = new Date(Number(p2[0]), Number(p2[1]) - 1, Number(p2[2]));
  var diff = Math.round((d2.getTime() - d1.getTime()) / 86400000);
  if (isNaN(diff) || diff < 0) return null;
  return diff;
}

function calc23HariString(startYmd, endYmd) {
  var days = calcDaysBetweenYmd(startYmd, endYmd);
  if (days === null) return '';
  return days < 28 ? (days + '/28') : '';
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action).trim() : '';

  if (action === 'getStaff') {
    var brandLogoUrl = PropertiesService.getScriptProperties().getProperty(BRAND_LOGO_PROP_KEY) || '';
    return jsonOut({
      status: 'success',
      staffSupported: true,
      staff: readAllStaff(),
      brandLogoUrl: brandLogoUrl,
    });
  }

  if (action === 'getProblemReports') {
    return jsonOut({
      status: 'success',
      reportsSupported: true,
      reports: readProblemReports(),
    });
  }

  if (action === 'getTahapanKlien') {
    var tahapanRowsRes = [];
    var tahapanErrMsg = '';
    try {
      tahapanRowsRes = syncAllClientsToTahapanSheet();
    } catch (errThp) {
      tahapanErrMsg = errThp && errThp.message ? errThp.message : String(errThp);
      try {
        tahapanRowsRes = readAllTahapanRows();
      } catch (e2) {
        tahapanRowsRes = [];
      }
    }
    return jsonOut({
      status: tahapanErrMsg ? 'error' : 'success',
      tahapanSupported: true,
      tahapanError: tahapanErrMsg || undefined,
      tahapanKlien: tahapanRowsRes,
      tahapanDecisions: readTahapanDecisions(),
      assistantNotifications: readAssistantNotifications(),
    });
  }

  if (action === 'checkDriveAccess') {
    var accountEmail = getDriveAccountEmailSafe();
    var allFolders = [
      { key: 'datang', label: 'Foto Kedatangan', folderId: DRIVE_FOLDERS.datang },
      { key: 'konseling', label: 'Foto Konseling', folderId: DRIVE_FOLDERS.konseling },
      { key: 'pulang', label: 'Foto Kepulangan', folderId: DRIVE_FOLDERS.pulang },
      { key: 'ktp', label: 'Foto KTP / SIM / Paspor', folderId: DRIVE_FOLDERS.ktp },
      { key: 'kk', label: 'Foto KK', folderId: DRIVE_FOLDERS.kk },
      { key: 'staffProfile', label: 'Logo Yayasan & Foto Karyawan', folderId: DRIVE_FOLDERS.staffProfile },
    ];
    var results = [];
    for (var fi = 0; fi < allFolders.length; fi++) {
      var item = allFolders[fi];
      var entry = {
        key: item.key,
        label: item.label,
        folderId: item.folderId,
        accessible: false,
        canEdit: false,
        permission: 'UNKNOWN',
        folderName: '',
        error: '',
      };
      try {
        var fdr = DriveApp.getFolderById(item.folderId);
        entry.accessible = true;
        entry.folderName = fdr.getName();
        if (accountEmail) {
          try {
            var perm = fdr.getAccess(accountEmail);
            var permStr = String(perm || '').toUpperCase();
            entry.permission = permStr || 'UNKNOWN';
            entry.canEdit =
              perm === DriveApp.Permission.OWNER ||
              perm === DriveApp.Permission.EDIT ||
              perm === DriveApp.Permission.ORGANIZER ||
              perm === DriveApp.Permission.FILE_ORGANIZER;
          } catch (errPerm) {
            entry.permission = 'ACCESSIBLE';
            entry.canEdit = true;
          }
        } else {
          entry.permission = 'ACCESSIBLE';
          entry.canEdit = true;
        }
      } catch (errFolder) {
        entry.error = errFolder && errFolder.message ? errFolder.message : String(errFolder);
        entry.permission = 'NONE';
      }
      results.push(entry);
    }
    return jsonOut({
      status: 'success',
      driveAccessSupported: true,
      accountEmail: accountEmail,
      folders: results,
    });
  }

  if (action === 'listDrivePhotos') {
    var categories = [
      { category: 'datang', columnKey: 'FOTO KEDATANGAN', folderId: DRIVE_FOLDERS.datang },
      { category: 'konseling', columnKey: 'FOTO KONSELING', folderId: DRIVE_FOLDERS.konseling },
      { category: 'pulang', columnKey: 'FOTO KEPULANGAN', folderId: DRIVE_FOLDERS.pulang },
      { category: 'ktp', columnKey: 'FOTO KTP / SIM / PASPOR', folderId: DRIVE_FOLDERS.ktp },
      { category: 'kk', columnKey: 'FOTO KK', folderId: DRIVE_FOLDERS.kk },
    ];
    var photos = [];
    var folderErrors = [];
    for (var c = 0; c < categories.length; c++) {
      var cat = categories[c];
      try {
        var folder = DriveApp.getFolderById(cat.folderId);
        var files = folder.getFiles();
        while (files.hasNext()) {
          var f = files.next();
          if (f.isTrashed()) continue;
          photos.push({
            id: f.getId(),
            name: f.getName(),
            url: 'https://drive.google.com/file/d/' + f.getId() + '/view',
            category: cat.category,
            columnKey: cat.columnKey,
            updatedAt: f.getLastUpdated() ? f.getLastUpdated().toISOString() : '',
          });
        }
      } catch (err) {
        folderErrors.push(cat.columnKey + ' (' + cat.folderId + '): ' + (err && err.message ? err.message : String(err)));
      }
    }
    return jsonOut({
      status: 'success',
      driveSupported: true,
      photos: photos,
      folderErrors: folderErrors,
    });
  }

  // Default: ambil seluruh data klien dari Data Klien
  var sheet = getClientsSheet();
  var headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  var dataStartRow = headerRow + 1;
  var lastRow = sheet.getLastRow();
  var syncedTahapan = [];
  var tahapanErrDefault = '';
  try {
    syncedTahapan = syncAllClientsToTahapanSheet();
  } catch (errSyncThp) {
    tahapanErrDefault = errSyncThp && errSyncThp.message ? errSyncThp.message : String(errSyncThp);
    try {
      syncedTahapan = readAllTahapanRows();
    } catch (eReadThp) {
      syncedTahapan = [];
    }
  }
  if (lastRow < dataStartRow) {
    return jsonOut({
      status: 'success',
      data: [],
      dischargeNotifications: readDischargeNotifications(),
      adminUploadedClients: readServerAdminUploadedClients(),
      tahapanSupported: true,
      tahapanError: tahapanErrDefault || undefined,
      tahapanKlien: syncedTahapan,
      tahapanDecisions: readTahapanDecisions(),
      assistantNotifications: readAssistantNotifications(),
      handlingDecisions: readHandlingDecisions(),
    });
  }
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var values = sheet.getRange(dataStartRow, 1, lastRow - headerRow, lastCol).getValues();
  var rows = [];

  for (var r = 0; r < values.length; r++) {
    var rowArr = values[r];
    var record = { _rowNumber: dataStartRow + r };
    var hasValue = false;
    for (var colIdx = 0; colIdx < headers.length; colIdx++) {
      var hName = headers[colIdx];
      if (!hName) continue;
      var cellVal = rowArr[colIdx];
      if (Object.prototype.toString.call(cellVal) === '[object Date]' && !isNaN(cellVal.getTime())) {
        cellVal = Utilities.formatDate(cellVal, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      if (cellVal !== '' && cellVal !== null && cellVal !== undefined) {
        hasValue = true;
      }
      record[hName] = cellVal === null || cellVal === undefined ? '' : cellVal;
    }
    if (hasValue) rows.push(record);
  }

  return jsonOut({
    status: 'success',
    data: rows,
    dischargeNotifications: readDischargeNotifications(),
    adminUploadedClients: readServerAdminUploadedClients(),
    tahapanSupported: true,
    tahapanError: tahapanErrDefault || undefined,
    tahapanKlien: syncedTahapan,
    tahapanDecisions: readTahapanDecisions(),
    assistantNotifications: readAssistantNotifications(),
    handlingDecisions: readHandlingDecisions(),
  });
}

function buatSheetTahapanKlien() {
  var rows = syncAllClientsToTahapanSheet();
  var msg = 'Sheet "' + SHEET_TAHAPAN + '" sudah disamakan dengan "' + SHEET_CLIENTS + '"! Total baris klien: ' + rows.length;
  Logger.log(msg);
  try {
    var ss = getTargetSpreadsheet();
    var tSheet = findSheetByNameInsensitive(ss, SHEET_TAHAPAN);
    if (tSheet) ss.setActiveSheet(tSheet);
    ss.toast(msg, 'Nawasena Admin', 6);
  } catch (e) {}
  return rows;
}

function normalizeTahapanRmKey(rm) {
  return String(rm || '').replace(/\s+/g, ' ').trim().toUpperCase();
}

function parseYmdToDateObj(val) {
  var ymd = formatDateYmd(val);
  if (!ymd) return '';
  var m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

function formatTahapanCellDate(val) {
  if (val === '' || val === null || val === undefined) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return formatDateYmd(val) || '';
}

function addDaysToYmd(ymd, days) {
  if (!ymd) return '';
  var m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  var dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  dt.setDate(dt.getDate() + Number(days || 0));
  return Utilities.formatDate(dt, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function formatYmdToDmy(ymd) {
  if (!ymd) return '';
  var m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return m[3] + '/' + m[2] + '/' + m[1];
}

function ensureTahapanSheet() {
  var ss = getTargetSpreadsheet();
  var sheet = findSheetByNameInsensitive(ss, SHEET_TAHAPAN);
  var isNew = false;
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_TAHAPAN);
    isNew = true;
  }

  if (!isNew && sheet.getLastColumn() >= 5) {
    // Auto-migrasi aman dari struktur lama (26 kolom, tanpa kolom Asisten Konselor) ke 27 kolom (A–AA)
    // tanpa menghapus tanggal pelaksanaan atau centang I–W lama (bergeser rapi ke J–X).
    var colEHeader = String(sheet.getRange(1, 5).getValue() || '').trim().toLowerCase();
    if (
      colEHeader &&
      colEHeader !== 'asisten konselor' &&
      (colEHeader.indexOf('tgl') !== -1 || colEHeader.indexOf('kedatangan') !== -1)
    ) {
      sheet.insertColumnBefore(5);
      sheet.getRange(1, 5).setValue('Asisten Konselor');
    }
  }

  if (sheet.getMaxColumns() < TAHAPAN_TOTAL_COLS) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), TAHAPAN_TOTAL_COLS - sheet.getMaxColumns());
  }
  if (sheet.getMaxRows() < 2) {
    sheet.insertRowsAfter(sheet.getMaxRows(), 2 - sheet.getMaxRows());
  }

  var allHeaders = TAHAPAN_HEADERS.concat(TAHAPAN_DEADLINE_HEADERS);
  var existingHeaders = [];
  if (!isNew && sheet.getLastColumn() >= 1) {
    existingHeaders = sheet.getRange(1, 1, 1, TAHAPAN_TOTAL_COLS).getValues()[0];
  }
  var needHeaderWrite = isNew;
  if (!needHeaderWrite) {
    for (var hi = 0; hi < allHeaders.length; hi++) {
      if (String(existingHeaders[hi] || '').trim() !== allHeaders[hi]) {
        needHeaderWrite = true;
        break;
      }
    }
  }
  if (needHeaderWrite) {
    var mainHeaderRange = sheet.getRange(1, 1, 1, TAHAPAN_HEADERS.length);
    mainHeaderRange.setValues([TAHAPAN_HEADERS]);
    mainHeaderRange.setFontWeight('bold');
    mainHeaderRange.setBackground('#5E217A');
    mainHeaderRange.setFontColor('#FFFFFF');
    mainHeaderRange.setHorizontalAlignment('center');
    mainHeaderRange.setVerticalAlignment('middle');
    mainHeaderRange.setWrap(true);

    var dlHeaderRange = sheet.getRange(1, TAHAPAN_HEADERS.length + 1, 1, TAHAPAN_DEADLINE_HEADERS.length);
    dlHeaderRange.setValues([TAHAPAN_DEADLINE_HEADERS]);
    dlHeaderRange.setFontWeight('bold');
    dlHeaderRange.setBackground('#6D28D9');
    dlHeaderRange.setFontColor('#FFFFFF');
    dlHeaderRange.setHorizontalAlignment('center');
    dlHeaderRange.setVerticalAlignment('middle');
    dlHeaderRange.setWrap(true);
    sheet.setRowHeight(1, 44);
  } else {
    sheet.getRange(1, 1, 1, TAHAPAN_TOTAL_COLS).setFontWeight('bold');
  }
  sheet.setFrozenRows(1);

  if (isNew) {
    var colWidths = [48, 190, 145, 140, 145, 118, 118, 86, 110, 38, 122, 38, 125, 38, 115, 38, 138, 38, 125, 38, 115, 38, 138, 38, 135, 150, 150];
    for (var cw = 0; cw < colWidths.length; cw++) {
      sheet.setColumnWidth(cw + 1, colWidths[cw]);
    }
  }

  return sheet;
}

function applyTahapanDeadlinesAndColors(sheet, startRow, endRow) {
  if (!sheet || endRow < startRow) return;
  var numRows = endRow - startRow + 1;
  var grid = sheet.getRange(startRow, 1, numRows, TAHAPAN_HEADERS.length).getValues();
  var todayYmd = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var deadlineMatrix = [];

  for (var i = 0; i < numRows; i++) {
    var rNum = startRow + i;
    var row = grid[i];
    var arrivalYmd = formatTahapanCellDate(row[5]);

    var d3Ymd = arrivalYmd ? addDaysToYmd(arrivalYmd, 3) : '';
    var d7Ymd = arrivalYmd ? addDaysToYmd(arrivalYmd, 7) : '';
    var d21Ymd = arrivalYmd ? addDaysToYmd(arrivalYmd, 21) : '';
    deadlineMatrix.push([
      d3Ymd ? parseYmdToDateObj(d3Ymd) : '',
      d7Ymd ? parseYmdToDateObj(d7Ymd) : '',
      d21Ymd ? parseYmdToDateObj(d21Ymd) : '',
    ]);

    for (var s = 0; s < TAHAPAN_STAGE_RULES.length; s++) {
      var rule = TAHAPAN_STAGE_RULES[s];
      var rawCheck = row[rule.checkCol - 1];
      var isChecked = rawCheck === true || String(rawCheck || '').trim().toUpperCase() === 'TRUE';
      var execYmd = formatTahapanCellDate(row[rule.dateCol - 1]);
      var limitYmd = arrivalYmd ? addDaysToYmd(arrivalYmd, rule.offsetDays) : '';

      var checkCell = sheet.getRange(rNum, rule.checkCol);
      if (isChecked) {
        var compareYmd = execYmd || todayYmd;
        if (!limitYmd || compareYmd <= limitYmd) {
          checkCell.setBackground('#DCFCE7').setFontColor('#15803D'); // Hijau: tepat waktu
        } else {
          checkCell.setBackground('#FEE2E2').setFontColor('#B91C1C'); // Merah: terlambat
        }
      } else {
        checkCell.setBackground('#FFFFFF').setFontColor('#334155');
      }

      if (rule.showNote) {
        var dateCell = sheet.getRange(rNum, rule.dateCol);
        if (limitYmd) {
          if (isChecked) {
            dateCell.setFontColor('#1E293B').setFontStyle('normal');
          } else {
            dateCell.setFontColor('#475569').setFontStyle('normal');
          }
          dateCell.setNote('Batas maksimal ' + rule.label + ': ' + formatYmdToDmy(limitYmd) + ' (+' + rule.offsetDays + ' hari sejak kedatangan)');
        } else {
          dateCell.clearNote();
        }
      }
    }
  }

  var dlRange = sheet.getRange(startRow, 25, numRows, 3);
  dlRange.setValues(deadlineMatrix);
  dlRange.setNumberFormat('dd/mm/yyyy');
  dlRange.setHorizontalAlignment('center');
  dlRange.setBackground('#F5F3FF');
  dlRange.setFontColor('#5B21B6');
}

function applyTahapanColumnFormats(sheet, startRow, numRows) {
  if (!numRows || numRows <= 0) return;
  // Format kolom RM (kolom C) sebagai teks agar nol di depan seperti 00123 tidak hilang
  sheet.getRange(startRow, 3, numRows, 1).setNumberFormat('@');
  for (var di = 0; di < TAHAPAN_DATE_COLS.length; di++) {
    sheet.getRange(startRow, TAHAPAN_DATE_COLS[di], numRows, 1).setNumberFormat('dd/mm/yyyy');
  }
  for (var ci = 0; ci < TAHAPAN_CHECK_COLS.length; ci++) {
    var cRange = sheet.getRange(startRow, TAHAPAN_CHECK_COLS[ci], numRows, 1);
    cRange.insertCheckboxes();
    cRange.setHorizontalAlignment('center');
  }
}

function parseTahapanRowArray(rowArr, rowNumber) {
  var toBool = function (v) {
    if (v === true) return true;
    var s = String(v || '').trim().toUpperCase();
    return s === 'TRUE' || s === 'YES' || s === 'YA' || s === '1' || s === '✓';
  };
  var rawTotalHari = rowArr[7];
  var cleanTotalHari = (rawTotalHari === null || rawTotalHari === undefined || /^#/.test(String(rawTotalHari).trim()))
    ? ''
    : rawTotalHari;
  return {
    rowNumber: rowNumber,
    no: rowArr[0] === null || rowArr[0] === undefined ? '' : rowArr[0],
    nama: String(rowArr[1] || '').trim(),
    rm: String(rowArr[2] || '').trim(),
    konselor: String(rowArr[3] || '').trim(),
    asisten: String(rowArr[4] || '').trim(),
    tglKedatangan: formatTahapanCellDate(rowArr[5]),
    tglKepulangan: formatTahapanCellDate(rowArr[6]),
    totalHari: cleanTotalHari,
    assistDate: formatTahapanCellDate(rowArr[8]),
    assistDone: toBool(rowArr[9]),
    asesmenDate: formatTahapanCellDate(rowArr[10]),
    asesmenDone: toBool(rowArr[11]),
    rt1Date: formatTahapanCellDate(rowArr[12]),
    rt1Done: toBool(rowArr[13]),
    konseling1Date: formatTahapanCellDate(rowArr[14]),
    konseling1Done: toBool(rowArr[15]),
    urica1Date: formatTahapanCellDate(rowArr[16]),
    urica1Done: toBool(rowArr[17]),
    rt2Date: formatTahapanCellDate(rowArr[18]),
    rt2Done: toBool(rowArr[19]),
    konseling2Date: formatTahapanCellDate(rowArr[20]),
    konseling2Done: toBool(rowArr[21]),
    urica2Date: formatTahapanCellDate(rowArr[22]),
    urica2Done: toBool(rowArr[23]),
  };
}

function readAllTahapanRows() {
  var sheet = ensureTahapanSheet();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var vals = sheet.getRange(2, 1, lastRow - 1, TAHAPAN_HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var rm = String(vals[i][2] || '').trim();
    var nama = String(vals[i][1] || '').trim();
    if (!rm && !nama) continue;
    out.push(parseTahapanRowArray(vals[i], 2 + i));
  }
  return out;
}

function tahapanColToLetter(col1Based) {
  var letter = '';
  var n = Number(col1Based) || 1;
  while (n > 0) {
    var rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function getDataKlienLinkSpec(cSheet, cHeaderRow) {
  var cLastCol = Math.max(1, cSheet.getLastColumn());
  var cHeaders = cSheet.getRange(cHeaderRow, 1, 1, cLastCol).getValues()[0].map(function (h) {
    return String(h || '').replace(/\s+/g, ' ').trim().toUpperCase();
  });
  var cMap = {};
  for (var hc = 0; hc < cHeaders.length; hc++) {
    if (cHeaders[hc] && cMap[cHeaders[hc]] === undefined) {
      cMap[cHeaders[hc]] = hc;
    }
  }
  var sheetNameSafe = "'" + String(cSheet.getName() || SHEET_CLIENTS).replace(/'/g, "''") + "'";
  var startRow = cHeaderRow + 1;
  var colRef = function (headerName) {
    if (cMap[headerName] === undefined) return '';
    var colLetter = tahapanColToLetter(cMap[headerName] + 1);
    return sheetNameSafe + '!$' + colLetter + '$' + startRow + ':$' + colLetter;
  };
  return {
    cMap: cMap,
    startRow: startRow,
    rmRef: colRef('NO REKAM MEDIS'),
    namaRef: colRef('NAMA LENGKAP'),
    namaSemRef: colRef('NAMA SEMENTARA'),
    konselorRef: colRef('NAMA KONSELOR'),
    asistenRef: colRef('ASST. KONSELOR'),
    datangRef: colRef('TANGGAL KEDATANGAN') || colRef('TANGGAL'),
    pulangRef: colRef('TANGGAL KEPULANGAN'),
  };
}

function buildTahapanLinkedFormulas(rowNum, linkSpec) {
  var r = rowNum;
  var rmKey = 'C' + r;
  var noFormula = '=IF(' + rmKey + '="","",ROW()-1)';
  var namaFormula = '';
  var konselorFormula = '';
  var asistenFormula = '';
  var datangFormula = '';
  var pulangFormula = '';

  if (linkSpec && linkSpec.rmRef) {
    var matchExpr = 'MATCH(' + rmKey + ',' + linkSpec.rmRef + ',0)';
    if (linkSpec.namaRef && linkSpec.namaSemRef) {
      var idxNama = 'INDEX(' + linkSpec.namaRef + ',' + matchExpr + ')';
      var idxSem = 'INDEX(' + linkSpec.namaSemRef + ',' + matchExpr + ')';
      namaFormula = '=IF(' + rmKey + '="","",IFERROR(IF(' + idxNama + '<>"",' + idxNama + ',' + idxSem + '&""),""))';
    } else if (linkSpec.namaRef || linkSpec.namaSemRef) {
      namaFormula = '=IF(' + rmKey + '="","",IFERROR(INDEX(' + (linkSpec.namaRef || linkSpec.namaSemRef) + ',' + matchExpr + ')&"",""))';
    }
    if (linkSpec.konselorRef) {
      konselorFormula = '=IF(' + rmKey + '="","",IFERROR(INDEX(' + linkSpec.konselorRef + ',' + matchExpr + ')&"",""))';
    }
    if (linkSpec.asistenRef) {
      asistenFormula = '=IF(' + rmKey + '="","",IFERROR(INDEX(' + linkSpec.asistenRef + ',' + matchExpr + ')&"",""))';
    }
    if (linkSpec.datangRef) {
      var idxDat = 'INDEX(' + linkSpec.datangRef + ',' + matchExpr + ')';
      datangFormula = '=IF(' + rmKey + '="","",IFERROR(IF(' + idxDat + '="","",' + idxDat + '),""))';
    }
    if (linkSpec.pulangRef) {
      var idxPul = 'INDEX(' + linkSpec.pulangRef + ',' + matchExpr + ')';
      pulangFormula = '=IF(' + rmKey + '="","",IFERROR(IF(' + idxPul + '="","",' + idxPul + '),""))';
    }
  }

  return {
    no: noFormula,
    nama: namaFormula,
    konselor: konselorFormula,
    asisten: asistenFormula,
    datang: datangFormula,
    pulang: pulangFormula,
    totalHari: '',
    assist: '',
  };
}

function syncAllClientsToTahapanSheet(optRmRenameMap) {
  var tSheet = ensureTahapanSheet();
  var cSheet = getClientsSheet();
  var cHeaderRow = findClientHeaderRow(cSheet) || CLIENT_HEADER_ROW;
  var cDataStart = cHeaderRow + 1;
  var cLastRow = cSheet.getLastRow();
  var linkSpec = getDataKlienLinkSpec(cSheet, cHeaderRow);
  var cMap = linkSpec.cMap;

  var pickColIdx = function (names) {
    for (var ni = 0; ni < names.length; ni++) {
      if (cMap[names[ni]] !== undefined) return cMap[names[ni]];
    }
    return undefined;
  };
  var rmColIdx = pickColIdx(['NO REKAM MEDIS', 'NO. REKAM MEDIS', 'NO RM', 'RM']);
  var namaLengkapIdx = pickColIdx(['NAMA LENGKAP', 'NAMA']);
  var namaSemIdx = pickColIdx(['NAMA SEMENTARA']);
  var konselorIdx = pickColIdx(['NAMA KONSELOR', 'KONSELOR']);
  var asistenIdx = pickColIdx(['ASST. KONSELOR', 'ASISTEN KONSELOR', 'ASST KONSELOR']);
  var datangIdx = pickColIdx(['TANGGAL KEDATANGAN', 'TGL KEDATANGAN', 'TANGGAL']);
  var pulangIdx = pickColIdx(['TANGGAL KEPULANGAN', 'TGL KEPULANGAN']);

  // Jangan hapus data Tahapan Klien bila header Data Klien tidak valid / tidak ditemukan
  if (rmColIdx === undefined && namaLengkapIdx === undefined) {
    return readAllTahapanRows();
  }

  var normNameKey = function (name) {
    return String(name || '').replace(/\s+/g, ' ').trim().toUpperCase();
  };
  var toBoolVal = function (v) {
    if (v === true) return true;
    var s = String(v || '').trim().toUpperCase();
    return s === 'TRUE' || s === 'YES' || s === 'YA' || s === '1' || s === '✓';
  };
  var cleanStageDate = function (v) {
    if (v === '' || v === null || v === undefined) return '';
    if (typeof v === 'string' && /^#/.test(v.trim())) return '';
    return parseYmdToDateObj(v) || '';
  };

  // Baca seluruh klien dari Data Klien sesuai urutan baris asli (1-ke-1)
  var clients = [];
  if (cLastRow >= cDataStart) {
    var cLastCol = Math.max(1, cSheet.getLastColumn());
    var cValues = cSheet.getRange(cDataStart, 1, cLastRow - cHeaderRow, cLastCol).getValues();
    for (var ri = 0; ri < cValues.length; ri++) {
      var rArr = cValues[ri];
      var rmRaw = rmColIdx !== undefined ? String(rArr[rmColIdx] || '').trim() : '';
      var namaLengkap = namaLengkapIdx !== undefined ? String(rArr[namaLengkapIdx] || '').trim() : '';
      var namaSem = namaSemIdx !== undefined ? String(rArr[namaSemIdx] || '').trim() : '';
      var displayNama = namaLengkap || namaSem || '';
      if (!rmRaw && !displayNama) continue;

      var konselor = konselorIdx !== undefined ? String(rArr[konselorIdx] || '').trim() : '';
      var asisten = asistenIdx !== undefined ? String(rArr[asistenIdx] || '').trim() : '';
      var datangObj = datangIdx !== undefined ? (parseYmdToDateObj(rArr[datangIdx]) || '') : '';
      var pulangObj = pulangIdx !== undefined ? (parseYmdToDateObj(rArr[pulangIdx]) || '') : '';
      var datYmd = formatTahapanCellDate(datangObj);
      var pulYmd = formatTahapanCellDate(pulangObj);

      clients.push({
        rm: rmRaw,
        rmKey: normalizeTahapanRmKey(rmRaw),
        nama: displayNama,
        nameKey: normNameKey(displayNama),
        konselor: konselor,
        asisten: asisten,
        datang: datangObj,
        pulang: pulangObj,
        datYmd: datYmd,
        pulYmd: pulYmd,
      });
    }
  }

  // Normalisasi peta rename RM bila berasal dari resequenceClientSheetAndPhotos atau edit RM manual
  var renameMap = {};
  var renameTargets = {};
  if (optRmRenameMap && typeof optRmRenameMap === 'object') {
    for (var rk in optRmRenameMap) {
      if (Object.prototype.hasOwnProperty.call(optRmRenameMap, rk)) {
        var oldK = normalizeTahapanRmKey(rk);
        var newK = normalizeTahapanRmKey(optRmRenameMap[rk]);
        if (oldK && newK && oldK !== newK) {
          renameMap[oldK] = newK;
          renameTargets[newK] = true;
        }
      }
    }
  }

  // Baca seluruh baris Tahapan Klien yang ada agar progres J–X tetap aman saat diurutkan/di-rename
  var oldLastRow = tSheet.getLastRow();
  var existingEntries = [];
  if (oldLastRow >= 2) {
    var oldCount = oldLastRow - 1;
    var oldGrid = tSheet.getRange(2, 1, oldCount, TAHAPAN_HEADERS.length).getValues();
    for (var ei = 0; ei < oldGrid.length; ei++) {
      var oRow = oldGrid[ei];
      var oNamaRaw = String(oRow[1] || '').trim();
      var oNama = /^#/.test(oNamaRaw) ? '' : oNamaRaw;
      var oRmRaw = String(oRow[2] || '').trim();
      var oRm = /^#/.test(oRmRaw) ? '' : oRmRaw;
      var oDatYmd = (typeof oRow[5] === 'string' && /^#/.test(oRow[5].trim())) ? '' : formatTahapanCellDate(oRow[5]);
      if (!oRm && !oNama) continue;

      var oRmKey = normalizeTahapanRmKey(oRm);
      var stageCells = oRow.slice(9, 24); // J–X (15 kolom)
      var progressScore = 0;
      for (var si = 1; si < stageCells.length; si++) { // K–X (abaikan auto-check J saat hitung prioritas)
        var sv = stageCells[si];
        if (sv === true || (sv !== '' && sv !== false && sv !== null && sv !== undefined && !/^#/.test(String(sv).trim()))) {
          progressScore++;
        }
      }

      existingEntries.push({
        oldRmKey: oRmKey,
        mappedRmKey: (oRmKey && renameMap[oRmKey]) ? renameMap[oRmKey] : '',
        nameKey: normNameKey(oNama),
        datYmd: oDatYmd,
        stageCells: stageCells,
        score: progressScore,
        claimed: false,
      });
    }
  }

  // 4-tahap pencocokan aman (setiap baris lama hanya boleh dipakai 1 kali -> bebas duplikat & orphan)
  var matchedExisting = new Array(clients.length);
  var pickBest = function (indices) {
    var bestIdx = -1;
    var bestScore = -1;
    for (var ii = 0; ii < indices.length; ii++) {
      var idx = indices[ii];
      if (existingEntries[idx].claimed) continue;
      if (existingEntries[idx].score > bestScore) {
        bestScore = existingEntries[idx].score;
        bestIdx = idx;
      }
    }
    return bestIdx;
  };

  // Pass 1: cocokkan via peta rename RM (menangani tukar RM 01<->02 tanpa tertukar)
  for (var p1 = 0; p1 < clients.length; p1++) {
    if (matchedExisting[p1] || !clients[p1].rmKey) continue;
    var cands1 = [];
    for (var e1 = 0; e1 < existingEntries.length; e1++) {
      if (!existingEntries[e1].claimed && existingEntries[e1].mappedRmKey === clients[p1].rmKey) {
        cands1.push(e1);
      }
    }
    var b1 = pickBest(cands1);
    if (b1 !== -1) {
      existingEntries[b1].claimed = true;
      matchedExisting[p1] = existingEntries[b1];
    }
  }

  // Pass 2: cocokkan via RM asli (kecuali baris lama yang sudah di-rename ke RM lain)
  for (var p2 = 0; p2 < clients.length; p2++) {
    if (matchedExisting[p2] || !clients[p2].rmKey) continue;
    var cands2 = [];
    for (var e2 = 0; e2 < existingEntries.length; e2++) {
      var ex2 = existingEntries[e2];
      if (!ex2.claimed && !ex2.mappedRmKey && ex2.oldRmKey === clients[p2].rmKey) {
        cands2.push(e2);
      }
    }
    var b2 = pickBest(cands2);
    if (b2 !== -1) {
      existingEntries[b2].claimed = true;
      matchedExisting[p2] = existingEntries[b2];
    }
  }

  // Pass 3: cocokkan via Nama + Tanggal Kedatangan (bila RM diubah manual di Data Klien)
  for (var p3 = 0; p3 < clients.length; p3++) {
    if (matchedExisting[p3] || !clients[p3].nameKey || !clients[p3].datYmd) continue;
    var cands3 = [];
    for (var e3 = 0; e3 < existingEntries.length; e3++) {
      var ex3 = existingEntries[e3];
      if (!ex3.claimed && ex3.nameKey === clients[p3].nameKey && ex3.datYmd === clients[p3].datYmd) {
        cands3.push(e3);
      }
    }
    var b3 = pickBest(cands3);
    if (b3 !== -1) {
      existingEntries[b3].claimed = true;
      matchedExisting[p3] = existingEntries[b3];
    }
  }

  // Pass 4: cocokkan via Nama unik (hanya bila nama muncul tepat 1 kali di sisa klien & sisa Tahapan)
  var unmatchedClientNameCounts = {};
  for (var u1 = 0; u1 < clients.length; u1++) {
    if (!matchedExisting[u1] && clients[u1].nameKey) {
      unmatchedClientNameCounts[clients[u1].nameKey] = (unmatchedClientNameCounts[clients[u1].nameKey] || 0) + 1;
    }
  }
  var unmatchedExistNameCounts = {};
  for (var u2 = 0; u2 < existingEntries.length; u2++) {
    if (!existingEntries[u2].claimed && existingEntries[u2].nameKey) {
      unmatchedExistNameCounts[existingEntries[u2].nameKey] = (unmatchedExistNameCounts[existingEntries[u2].nameKey] || 0) + 1;
    }
  }
  for (var p4 = 0; p4 < clients.length; p4++) {
    var nk4 = clients[p4].nameKey;
    if (matchedExisting[p4] || !nk4) continue;
    if (unmatchedClientNameCounts[nk4] !== 1 || unmatchedExistNameCounts[nk4] !== 1) continue;
    for (var e4 = 0; e4 < existingEntries.length; e4++) {
      if (!existingEntries[e4].claimed && existingEntries[e4].nameKey === nk4) {
        existingEntries[e4].claimed = true;
        matchedExisting[p4] = existingEntries[e4];
        break;
      }
    }
  }

  // Bangun ulang seluruh baris Tahapan Klien agar 100% sama dengan Data Klien
  var rebuiltRows = [];
  for (var bi = 0; bi < clients.length; bi++) {
    var cl = clients[bi];
    var m = matchedExisting[bi];
    var totalHariVal = (cl.datYmd && cl.pulYmd) ? calcDaysBetweenYmd(cl.datYmd, cl.pulYmd) : null;
    var assistDateObj = cl.datYmd ? (parseYmdToDateObj(cl.datYmd) || '') : '';
    var sc = m ? m.stageCells : null;
    var assistDone = cl.datYmd ? true : (sc ? toBoolVal(sc[0]) : false);

    rebuiltRows.push([
      bi + 1,
      cl.nama,
      cl.rm,
      cl.konselor,
      cl.asisten,
      cl.datang,
      cl.pulang,
      totalHariVal === null ? '' : totalHariVal,
      assistDateObj,
      assistDone,
      sc ? cleanStageDate(sc[1]) : '',
      sc ? toBoolVal(sc[2]) : false,
      sc ? cleanStageDate(sc[3]) : '',
      sc ? toBoolVal(sc[4]) : false,
      sc ? cleanStageDate(sc[5]) : '',
      sc ? toBoolVal(sc[6]) : false,
      sc ? cleanStageDate(sc[7]) : '',
      sc ? toBoolVal(sc[8]) : false,
      sc ? cleanStageDate(sc[9]) : '',
      sc ? toBoolVal(sc[10]) : false,
      sc ? cleanStageDate(sc[11]) : '',
      sc ? toBoolVal(sc[12]) : false,
      sc ? cleanStageDate(sc[13]) : '',
      sc ? toBoolVal(sc[14]) : false,
    ]);
  }

  if (rebuiltRows.length > 0) {
    var neededLastRow = 1 + rebuiltRows.length;
    if (tSheet.getMaxRows() < neededLastRow) {
      tSheet.insertRowsAfter(tSheet.getMaxRows(), neededLastRow - tSheet.getMaxRows());
    }
    tSheet.getRange(2, 3, rebuiltRows.length, 1).setNumberFormat('@');
    tSheet.getRange(2, 1, rebuiltRows.length, TAHAPAN_HEADERS.length).setValues(rebuiltRows);
    tSheet.getRange(2, 1, rebuiltRows.length, 1).setNumberFormat('0').setHorizontalAlignment('center');
    tSheet.getRange(2, 8, rebuiltRows.length, 1).setNumberFormat('0').setHorizontalAlignment('center');
    for (var di = 0; di < TAHAPAN_DATE_COLS.length; di++) {
      tSheet.getRange(2, TAHAPAN_DATE_COLS[di], rebuiltRows.length, 1).setNumberFormat('dd/mm/yyyy');
    }

    // Pastikan kolom checkbox benar-benar memiliki checkbox asli
    for (var cIdx = 0; cIdx < TAHAPAN_CHECK_COLS.length; cIdx++) {
      var checkRange = tSheet.getRange(2, TAHAPAN_CHECK_COLS[cIdx], rebuiltRows.length, 1);
      var dvList = checkRange.getDataValidations();
      var missingCheckbox = false;
      for (var dvi = 0; dvi < dvList.length; dvi++) {
        var rule = dvList[dvi][0];
        if (!rule || rule.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.CHECKBOX) {
          missingCheckbox = true;
          break;
        }
      }
      if (missingCheckbox) {
        checkRange.insertCheckboxes();
      }
      checkRange.setHorizontalAlignment('center');
    }

    applyTahapanDeadlinesAndColors(tSheet, 2, neededLastRow);

    // Hapus baris sisa/duplikat/orphan di bawah data klien terakhir agar jumlah baris persis sama
    if (oldLastRow > neededLastRow) {
      var extraCount = oldLastRow - neededLastRow;
      var extraRange = tSheet.getRange(neededLastRow + 1, 1, extraCount, TAHAPAN_TOTAL_COLS);
      extraRange.clearContent();
      extraRange.clearNote();
      extraRange.clearDataValidations();
      extraRange.setBackground('#FFFFFF');
      try {
        tSheet.deleteRows(neededLastRow + 1, extraCount);
      } catch (errDelExtra) {
        // Abaikan jika Google Sheets menolak penghapusan baris
      }
    }
  } else if (oldLastRow >= 2) {
    // Data Klien kosong namun header valid: bersihkan seluruh baris data di Tahapan Klien
    var clearCount = oldLastRow - 1;
    var clearRange = tSheet.getRange(2, 1, clearCount, TAHAPAN_TOTAL_COLS);
    clearRange.clearContent();
    clearRange.clearNote();
    clearRange.clearDataValidations();
    clearRange.setBackground('#FFFFFF');
    if (clearCount > 1) {
      try {
        tSheet.deleteRows(3, clearCount - 1);
      } catch (errDelEmpty) {}
    }
  }

  return readAllTahapanRows();
}

function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var editedSheet = e.range.getSheet();
    if (!editedSheet) return;
    var sName = String(editedSheet.getName() || '').trim().toLowerCase();
    if (sName === SHEET_CLIENTS.toLowerCase()) {
      syncAllClientsToTahapanSheet();
      return;
    }
    if (sName === SHEET_TAHAPAN.toLowerCase()) {
      var startR = Math.max(2, e.range.getRow());
      var endR = e.range.getRow() + e.range.getNumRows() - 1;
      if (endR < 2) return;
      // Hitung langsung Total Hari (H) & Assist (I) sebagai nilai asli bebas #ERROR! / #VALUE!
      var numR = endR - startR + 1;
      var fgValsEdit = editedSheet.getRange(startR, 6, numR, 2).getValues();
      var hValsEdit = [];
      var iValsEdit = [];
      var jRangeEdit = editedSheet.getRange(startR, 10, numR, 1);
      var jValsEdit = jRangeEdit.getValues();
      var jChanged = false;
      for (var ei = 0; ei < numR; ei++) {
        var edDatYmd = formatTahapanCellDate(fgValsEdit[ei][0]);
        var edPulYmd = formatTahapanCellDate(fgValsEdit[ei][1]);
        var edTotal = (edDatYmd && edPulYmd) ? calcDaysBetweenYmd(edDatYmd, edPulYmd) : null;
        hValsEdit.push([edTotal === null ? '' : edTotal]);
        iValsEdit.push([edDatYmd ? (parseYmdToDateObj(edDatYmd) || '') : '']);
        if (edDatYmd && jValsEdit[ei][0] !== true) {
          jValsEdit[ei][0] = true;
          jChanged = true;
        }
      }
      editedSheet.getRange(startR, 8, numR, 1).setValues(hValsEdit).setNumberFormat('0');
      editedSheet.getRange(startR, 9, numR, 1).setValues(iValsEdit).setNumberFormat('dd/mm/yyyy');
      if (jChanged) {
        jRangeEdit.insertCheckboxes();
        jRangeEdit.setValues(jValsEdit);
        jRangeEdit.setHorizontalAlignment('center');
      }
      applyTahapanDeadlinesAndColors(editedSheet, startR, endR);
    }
  } catch (err) {
    Logger.log('onEdit sync Tahapan Klien diabaikan: ' + err);
  }
}

function readTahapanDecisions() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(TAHAPAN_DECISIONS_PROP_KEY);
    if (!raw) return {};
    var parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    return {};
  }
}

function readAssistantNotifications() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(ASST_NOTIFS_PROP_KEY);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function handleSaveTahapanStep(payload) {
  var rmRaw = String(payload.rm || payload.noRekamMedis || '').trim();
  var rmKey = normalizeTahapanRmKey(rmRaw);
  var stepKey = String(payload.stepKey || '').trim();
  if (!rmKey) {
    return jsonOut({ status: 'error', message: 'Nomor RM wajib diisi untuk menyimpan tahapan.' });
  }
  var colSpec = TAHAPAN_STEP_COL_MAP[stepKey];
  if (!colSpec) {
    return jsonOut({ status: 'error', message: 'Jenis tahapan tidak dikenal: ' + stepKey });
  }

  var tSheet = ensureTahapanSheet();
  var lastRow = tSheet.getLastRow();
  var targetRow = 0;
  if (lastRow >= 2) {
    var rmCol = tSheet.getRange(2, 3, lastRow - 1, 1).getValues();
    for (var i = 0; i < rmCol.length; i++) {
      if (normalizeTahapanRmKey(rmCol[i][0]) === rmKey) {
        targetRow = 2 + i;
        break;
      }
    }
  }

  if (!targetRow) {
    // Pastikan klien dari Data Klien disinkronkan terlebih dulu
    syncAllClientsToTahapanSheet();
    lastRow = tSheet.getLastRow();
    if (lastRow >= 2) {
      var rmCol2 = tSheet.getRange(2, 3, lastRow - 1, 1).getValues();
      for (var j = 0; j < rmCol2.length; j++) {
        if (normalizeTahapanRmKey(rmCol2[j][0]) === rmKey) {
          targetRow = 2 + j;
          break;
        }
      }
    }
  }

  if (!targetRow) {
    var fb = payload.clientFallback || {};
    var appendR = Math.max(tSheet.getLastRow(), 1) + 1;
    if (tSheet.getMaxRows() < appendR) {
      tSheet.insertRowsAfter(tSheet.getMaxRows(), appendR - tSheet.getMaxRows());
    }
    var fbDat = parseYmdToDateObj(fb.tglKedatangan) || '';
    var fbPul = parseYmdToDateObj(fb.tglKepulangan) || '';
    var fbDatYmd = formatTahapanCellDate(fbDat);
    var fbPulYmd = formatTahapanCellDate(fbPul);
    var fbTotal = (fbDatYmd && fbPulYmd) ? calcDaysBetweenYmd(fbDatYmd, fbPulYmd) : null;
    var fbAssistObj = fbDatYmd ? (parseYmdToDateObj(fbDatYmd) || '') : '';
    tSheet.getRange(appendR, 3).setNumberFormat('@');
    tSheet.getRange(appendR, 1, 1, TAHAPAN_HEADERS.length).setValues([[
      appendR - 1,
      String(fb.nama || '').trim(),
      rmRaw,
      String(fb.konselor || '').trim(),
      String(fb.asisten || '').trim(),
      fbDat,
      fbPul,
      fbTotal === null ? '' : fbTotal,
      fbAssistObj,
      Boolean(fbDatYmd), '', false, '', false, '', false, '', false, '', false, '', false, '', false,
    ]]);
    applyTahapanColumnFormats(tSheet, appendR, 1);
    tSheet.getRange(appendR, 8).setNumberFormat('0');
    tSheet.getRange(appendR, 9).setNumberFormat('dd/mm/yyyy');
    targetRow = appendR;
  }

  var dateYmd = formatDateYmd(payload.date || '');
  var checkedBool = Boolean(payload.checked);
  var arrivalYmd = formatTahapanCellDate(tSheet.getRange(targetRow, 6).getValue());

  if (stepKey === 'assist') {
    var assistTarget = dateYmd ? parseYmdToDateObj(dateYmd) : (arrivalYmd ? parseYmdToDateObj(arrivalYmd) : '');
    tSheet.getRange(targetRow, colSpec.dateCol).setValue(assistTarget).setNumberFormat('dd/mm/yyyy');
    if (arrivalYmd || dateYmd) checkedBool = true;
  } else {
    var dateCell = tSheet.getRange(targetRow, colSpec.dateCol);
    if (dateYmd) {
      dateCell.setValue(parseYmdToDateObj(dateYmd));
      dateCell.setNumberFormat('dd/mm/yyyy');
    } else {
      dateCell.setValue('');
    }
  }

  var checkCell = tSheet.getRange(targetRow, colSpec.checkCol);
  checkCell.insertCheckboxes();
  checkCell.setValue(checkedBool);
  checkCell.setHorizontalAlignment('center');

  applyTahapanDeadlinesAndColors(tSheet, targetRow, targetRow);

  var updatedValues = tSheet.getRange(targetRow, 1, 1, TAHAPAN_HEADERS.length).getValues()[0];
  var updatedRowObj = parseTahapanRowArray(updatedValues, targetRow);

  return jsonOut({
    status: 'success',
    tahapanSupported: true,
    row: updatedRowObj,
    message: 'Tahapan klien berhasil diperbarui di sheet Tahapan Klien.',
  });
}

function handleSetTahapanCukup1x(payload) {
  var rmKey = normalizeTahapanRmKey(payload.rm || payload.noRekamMedis || '');
  if (!rmKey) {
    return jsonOut({ status: 'error', message: 'Nomor RM wajib diisi.' });
  }
  var enabled = Boolean(payload.enabled);
  var map = readTahapanDecisions();
  if (enabled) {
    map[rmKey] = {
      rm: String(payload.rm || payload.noRekamMedis || '').trim(),
      decidedBy: String(payload.decidedBy || 'Konselor').trim(),
      decidedAt: formatDateYmd(payload.decidedAt || new Date()) || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
      decidedAtIso: new Date().toISOString(),
    };
  } else {
    delete map[rmKey];
  }
  PropertiesService.getScriptProperties().setProperty(TAHAPAN_DECISIONS_PROP_KEY, JSON.stringify(map));
  return jsonOut({
    status: 'success',
    tahapanSupported: true,
    tahapanDecisions: map,
    message: enabled ? 'Status Cukup 1x berhasil disimpan.' : 'Status Cukup 1x dibatalkan.',
  });
}

function handleAddAssistantNotification(payload) {
  var entry = payload.notification;
  if (!entry || !entry.targetStaffName) {
    return jsonOut({ status: 'error', message: 'Data notifikasi asisten tidak lengkap.' });
  }
  var list = readAssistantNotifications();
  var rmKey = normalizeTahapanRmKey(entry.noRekamMedis || '');
  var staffKey = String(entry.targetStaffName || '').trim().toLowerCase();
  var filtered = list.filter(function (item) {
    var sameStaff = String(item.targetStaffName || '').trim().toLowerCase() === staffKey;
    var sameClient = rmKey
      ? normalizeTahapanRmKey(item.noRekamMedis || '') === rmKey
      : String(item.clientName || '').trim().toLowerCase() === String(entry.clientName || '').trim().toLowerCase();
    return !(sameStaff && sameClient);
  });
  filtered.push(entry);
  PropertiesService.getScriptProperties().setProperty(
    ASST_NOTIFS_PROP_KEY,
    JSON.stringify(filtered.slice(-200))
  );
  return jsonOut({
    status: 'success',
    tahapanSupported: true,
    assistantNotifications: filtered.slice(-200),
    message: 'Notifikasi untuk Asisten Konselor tersimpan.',
  });
}

function removeAssistantNotificationsHelper(params) {
  var list = readAssistantNotifications();
  var rmKey = normalizeTahapanRmKey((params && params.noRekamMedis) || '');
  var nameKey = String((params && params.clientName) || '').trim().toLowerCase();
  var staffKey = String((params && params.targetStaffName) || '').trim().toLowerCase();
  var filtered = list.filter(function (item) {
    var sameClient = rmKey
      ? normalizeTahapanRmKey(item.noRekamMedis || '') === rmKey
      : Boolean(nameKey) && String(item.clientName || '').trim().toLowerCase() === nameKey;
    if (!sameClient) return true;
    if (!staffKey) return false;
    return String(item.targetStaffName || '').trim().toLowerCase() !== staffKey;
  });
  PropertiesService.getScriptProperties().setProperty(
    ASST_NOTIFS_PROP_KEY,
    JSON.stringify(filtered.slice(-200))
  );
  return filtered.slice(-200);
}

function handleRemoveAssistantNotification(payload) {
  var remaining = removeAssistantNotificationsHelper({
    targetStaffName: payload.targetStaffName || '',
    noRekamMedis: payload.noRekamMedis || '',
    clientName: payload.clientName || '',
  });
  return jsonOut({
    status: 'success',
    tahapanSupported: true,
    assistantNotifications: remaining,
    message: 'Notifikasi asisten lama berhasil dihapus.',
  });
}

function readHandlingDecisions() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(HANDLING_DECISIONS_PROP_KEY);
    if (!raw) return {};
    var parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    return {};
  }
}

function handleSaveHandlingDecision(payload) {
  var decision = payload.decision;
  if (!decision || (!decision.clientKey && !decision.rm)) {
    return jsonOut({ status: 'error', message: 'Data keputusan penanganan klien tidak lengkap.' });
  }
  var map = readHandlingDecisions();
  var key = String(decision.clientKey || '').trim();
  var rmKey = normalizeTahapanRmKey(decision.rm || '');
  if (key) map[key] = decision;
  if (rmKey) map['rm:' + rmKey] = decision;
  PropertiesService.getScriptProperties().setProperty(HANDLING_DECISIONS_PROP_KEY, JSON.stringify(map));

  // Jika asisten diganti atau dibatalkan, bersihkan notifikasi usang milik asisten sebelumnya
  if (decision.previousAssistant) {
    removeAssistantNotificationsHelper({
      targetStaffName: decision.previousAssistant,
      noRekamMedis: decision.rm || '',
    });
  }

  return jsonOut({
    status: 'success',
    handlingSupported: true,
    handlingDecisions: map,
    message: 'Keputusan penanganan klien berhasil disimpan.',
  });
}

function handleAcceptAssistantNotification(payload) {
  var notifId = String(payload.notificationId || '').trim();
  var staffKey = String(payload.targetStaffName || '').trim().toLowerCase();
  var rmKey = normalizeTahapanRmKey(payload.noRekamMedis || '');
  var list = readAssistantNotifications();
  var nowIso = new Date().toISOString();
  var updated = list.map(function (item) {
    var matchId = notifId && item.id === notifId;
    var matchFallback =
      staffKey &&
      String(item.targetStaffName || '').trim().toLowerCase() === staffKey &&
      rmKey &&
      normalizeTahapanRmKey(item.noRekamMedis || '') === rmKey;
    if (matchId || matchFallback) {
      item.acceptedAt = nowIso;
    }
    return item;
  });
  PropertiesService.getScriptProperties().setProperty(
    ASST_NOTIFS_PROP_KEY,
    JSON.stringify(updated.slice(-200))
  );
  return jsonOut({
    status: 'success',
    tahapanSupported: true,
    assistantNotifications: updated.slice(-200),
    message: 'Penyerahan klien kepada Asisten diterima.',
  });
}

function readDischargeNotifications() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(DISCHARGE_NOTIFS_PROP_KEY);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function buildDischargeNotifKey(noRm, clientName, rowNumber) {
  var rm = String(noRm || '').trim().toLowerCase();
  if (rm) return 'rm:' + rm;
  if (rowNumber && Number(rowNumber) >= 2) return 'row:' + Number(rowNumber);
  return 'name:' + String(clientName || '').trim().toLowerCase();
}

function recordDischargeNotification(entry) {
  try {
    var list = readDischargeNotifications();
    var targetKey = buildDischargeNotifKey(entry.noRekamMedis, entry.clientName, entry.rowNumber);
    var filtered = list.filter(function (item) {
      var itemKey = buildDischargeNotifKey(item.noRekamMedis, item.clientName, item.rowNumber);
      return itemKey !== targetKey;
    });
    filtered.push(entry);
    PropertiesService.getScriptProperties().setProperty(
      DISCHARGE_NOTIFS_PROP_KEY,
      JSON.stringify(filtered.slice(-100))
    );
  } catch (err) {
    // Abaikan jika PropertiesService penuh
  }
}

function removeDischargeNotification(noRm, clientName, rowNumber) {
  try {
    var list = readDischargeNotifications();
    if (!list.length) return;
    var targetKey = buildDischargeNotifKey(noRm, clientName, rowNumber);
    var filtered = list.filter(function (item) {
      var itemKey = buildDischargeNotifKey(item.noRekamMedis, item.clientName, item.rowNumber);
      return itemKey !== targetKey;
    });
    PropertiesService.getScriptProperties().setProperty(
      DISCHARGE_NOTIFS_PROP_KEY,
      JSON.stringify(filtered)
    );
  } catch (err) {
    // Abaikan
  }
}

function readServerAdminUploadedClients() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(ADMIN_CLIENTS_PROP_KEY);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function recordServerAdminUploadedClient(entry) {
  try {
    var list = readServerAdminUploadedClients();
    var targetRm = String(entry.noRekamMedis || '').trim().toLowerCase();
    var targetRow = Number(entry.rowNumber || 0);
    var filtered = list.filter(function (item) {
      var itemRm = String(item.noRekamMedis || '').trim().toLowerCase();
      if (targetRm && itemRm && itemRm === targetRm) return false;
      if (targetRow >= 2 && Number(item.rowNumber || 0) === targetRow) return false;
      return true;
    });
    filtered.push(entry);
    PropertiesService.getScriptProperties().setProperty(
      ADMIN_CLIENTS_PROP_KEY,
      JSON.stringify(filtered.slice(-250))
    );
  } catch (err) {
    // Abaikan
  }
}

function removeServerAdminUploadedClient(noRm, clientName, rowNumber) {
  try {
    var list = readServerAdminUploadedClients();
    if (!list.length) return;
    var targetRm = String(noRm || '').trim().toLowerCase();
    var targetName = String(clientName || '').trim().toLowerCase();
    var targetRow = Number(rowNumber || 0);
    var filtered = list.filter(function (item) {
      var itemRm = String(item.noRekamMedis || '').trim().toLowerCase();
      if (targetRm && itemRm && itemRm === targetRm) return false;
      if (targetRow >= 2 && Number(item.rowNumber || 0) === targetRow) return false;
      var itemName = String(item.namaLengkap || item.namaSementara || '').trim().toLowerCase();
      if (!targetRm && targetName && itemName && itemName === targetName) return false;
      return true;
    });
    PropertiesService.getScriptProperties().setProperty(
      ADMIN_CLIENTS_PROP_KEY,
      JSON.stringify(filtered)
    );
  } catch (err) {
    // Abaikan
  }
}

function findTargetRowNumber(sheet, headers, map, payload, dataStartRow) {
  var startRow = dataStartRow || CLIENT_DATA_START_ROW;
  var rowNum = Number(payload.rowNumber || payload._rowNumber || 0);
  var lastRow = sheet.getLastRow();
  if (rowNum >= startRow && rowNum <= lastRow) {
    return rowNum;
  }

  var origRm = String(payload.originalNoRekamMedis || payload['NO REKAM MEDIS'] || '').trim().toLowerCase();
  var origName = String(payload.originalNamaLengkap || payload['NAMA LENGKAP'] || '').trim().toLowerCase();
  if (lastRow < startRow) return 0;

  var rmCol = map['NO REKAM MEDIS'];
  var nameCol = map['NAMA LENGKAP'];
  var data = sheet.getRange(startRow, 1, lastRow - startRow + 1, headers.length).getValues();

  for (var i = 0; i < data.length; i++) {
    var rowRm = rmCol !== undefined ? String(data[i][rmCol] || '').trim().toLowerCase() : '';
    var rowName = nameCol !== undefined ? String(data[i][nameCol] || '').trim().toLowerCase() : '';
    if (origRm && rowRm === origRm) return i + startRow;
    if (origName && rowName === origName) return i + startRow;
  }
  return 0;
}

function getFolderIdForPhotoCategory(category, explicitFolderId) {
  if (category === 'ktp') return DRIVE_FOLDERS.ktp;
  if (category === 'kk') return DRIVE_FOLDERS.kk;
  if (category === 'konseling') return DRIVE_FOLDERS.konseling;
  if (category === 'pulang') return DRIVE_FOLDERS.pulang;
  if (category === 'datang') return DRIVE_FOLDERS.datang;
  return explicitFolderId || DRIVE_FOLDERS.datang;
}

function processPhotoUploads(payload) {
  var photoErrors = [];
  var uploadedUrls = {
    datang: String(payload['FOTO KEDATANGAN'] || '').trim(),
    konseling: String(payload['FOTO KONSELING'] || '').trim(),
    pulang: String(payload['FOTO KEPULANGAN'] || '').trim(),
    ktp: String(payload['FOTO KTP / SIM / PASPOR'] || '').trim(),
    kk: String(payload['FOTO KK'] || '').trim(),
  };

  if (Array.isArray(payload.photos)) {
    for (var i = 0; i < payload.photos.length; i++) {
      var item = payload.photos[i];
      if (!item) continue;
      var cat = String(item.category || 'datang').trim();
      if (item.fotoBase64) {
        try {
          var targetFolderId = getFolderIdForPhotoCategory(cat, item.folderId);
          var url = saveBase64ToDrive(
            targetFolderId,
            item.fileName || ('Klien_' + cat + '_' + Date.now() + '.jpg'),
            item.mimeType || 'image/jpeg',
            item.fotoBase64
          );
          uploadedUrls[cat] = url;
        } catch (err) {
          photoErrors.push((item.columnKey || cat) + ': ' + err.message);
        }
      } else if (item.existingUrl && !uploadedUrls[cat]) {
        uploadedUrls[cat] = String(item.existingUrl).trim();
      }
    }
  } else if (payload.fotoBase64) {
    try {
      var fallbackUrl = saveBase64ToDrive(
        payload.folderId || DRIVE_FOLDERS.datang,
        payload.fileName || ('Klien_' + Date.now() + '.jpg'),
        payload.mimeType || 'image/jpeg',
        payload.fotoBase64
      );
      if (!uploadedUrls.datang) uploadedUrls.datang = fallbackUrl;
    } catch (err2) {
      photoErrors.push('Foto: ' + err2.message);
    }
  }

  return {
    urls: uploadedUrls,
    photoErrors: photoErrors,
  };
}

function resequenceClientSheetAndPhotos(optInitialRenameMap) {
  var sheet = getClientsSheet();
  var headers = ensureClientHeaders(sheet);
  var headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  var dataStartRow = headerRow + 1;
  var lastRow = sheet.getLastRow();
  if (lastRow < dataStartRow) return { updatedRows: 0, renamedPhotos: 0 };

  var map = getHeaderMap(headers);
  var data = sheet.getRange(dataStartRow, 1, lastRow - headerRow, headers.length).getValues();

  // Sort rows chronologically by TANGGAL KEDATANGAN / TANGGAL
  var entries = [];
  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    var tgl = formatDateYmd(row[map['TANGGAL KEDATANGAN']] || row[map['TANGGAL']]);
    entries.push({ row: row, tgl: tgl || '9999-12-31', idx: i });
  }
  entries.sort(function (a, b) {
    if (a.tgl < b.tgl) return -1;
    if (a.tgl > b.tgl) return 1;
    return a.idx - b.idx;
  });

  // Kumpulkan nomor RM manual yang sudah dipakai tiap bulan agar nomor otomatis tidak bentrok
  var usedMonthlySeqs = {};
  for (var u = 0; u < entries.length; u++) {
    var uRow = entries[u].row;
    var uMode = map['MODE NO RM'] !== undefined ? String(uRow[map['MODE NO RM']] || '').trim().toUpperCase() : '';
    var uRm = map['NO REKAM MEDIS'] !== undefined ? String(uRow[map['NO REKAM MEDIS']] || '').trim().toUpperCase() : '';
    if (uMode === 'MANUAL' && uRm) {
      var uMatch = uRm.match(/\/(\d{4})\/(\d{2,})$/);
      if (uMatch) {
        var uMonthCode = uMatch[1];
        var uSeq = parseInt(uMatch[2], 10);
        if (!isNaN(uSeq) && uSeq > 0) {
          if (!usedMonthlySeqs[uMonthCode]) usedMonthlySeqs[uMonthCode] = {};
          usedMonthlySeqs[uMonthCode][uSeq] = true;
        }
      }
    }
  }

  var monthCounters = {};
  var updatedRows = 0;
  var renamedPhotos = 0;
  var nextMatrix = [];
  var seqRenameMap = {};

  for (var j = 0; j < entries.length; j++) {
    var r = entries[j].row.slice();
    var ymd = entries[j].tgl === '9999-12-31' ? '' : entries[j].tgl;
    var parts = ymd ? ymd.split('-') : [];
    var yyyy = parts[0] || String(new Date().getFullYear());
    var mmIdx = parts[1] ? Number(parts[1]) - 1 : -1;
    var monthName = (mmIdx >= 0 && mmIdx < 12) ? BULAN_NAMES[mmIdx] : String(r[map['BULAN']] || '').trim();
    var monthKey = yyyy + '-' + (monthName || 'Unknown').toLowerCase();
    monthCounters[monthKey] = (monthCounters[monthKey] || 0) + 1;

    var noVal = String(j + 1);
    var no2Val = String(monthCounters[monthKey]);

    var gender = map['L/P'] !== undefined ? String(r[map['L/P']] || '').trim().toUpperCase() : '';
    if (gender !== 'P' && gender !== 'L') {
      var curRmUpper = map['NO REKAM MEDIS'] !== undefined ? String(r[map['NO REKAM MEDIS']] || '').toUpperCase() : '';
      gender = curRmUpper.indexOf('/P/') !== -1 ? 'P' : 'L';
    }
    var mmStr = parts[1] || '01';
    var yyStr = yyyy.slice(-2);
    var monthCode = mmStr + yyStr;
    var curMode = map['MODE NO RM'] !== undefined ? String(r[map['MODE NO RM']] || '').trim().toUpperCase() : '';
    var curRmVal = map['NO REKAM MEDIS'] !== undefined ? String(r[map['NO REKAM MEDIS']] || '').trim() : '';
    var isManualRow = curMode === 'MANUAL' && curRmVal !== '';

    var effectiveRm = curRmVal;
    if (!isManualRow) {
      if (!usedMonthlySeqs[monthCode]) usedMonthlySeqs[monthCode] = {};
      var seqCandidate = monthCounters[monthKey];
      while (usedMonthlySeqs[monthCode][seqCandidate]) {
        seqCandidate++;
      }
      usedMonthlySeqs[monthCode][seqCandidate] = true;
      var padMonthSeq = seqCandidate < 10 ? ('0' + seqCandidate) : String(seqCandidate);
      effectiveRm = 'NAI/' + gender + '/' + monthCode + '/' + padMonthSeq;
    }

    if (curRmVal && effectiveRm && normalizeTahapanRmKey(curRmVal) !== normalizeTahapanRmKey(effectiveRm)) {
      seqRenameMap[normalizeTahapanRmKey(curRmVal)] = effectiveRm;
    }

    if (String(r[map['NO']] || '') !== noVal || String(r[map['NO. 2']] || '') !== no2Val || String(r[map['NO REKAM MEDIS']] || '') !== effectiveRm) {
      updatedRows++;
    }

    if (map['NO'] !== undefined) r[map['NO']] = noVal;
    if (map['NO.'] !== undefined) r[map['NO.']] = noVal;
    if (map['NO. 2'] !== undefined) r[map['NO. 2']] = no2Val;
    if (map['BULAN'] !== undefined && monthName) r[map['BULAN']] = monthName;
    if (map['NO REKAM MEDIS'] !== undefined) r[map['NO REKAM MEDIS']] = effectiveRm;
    if (map['MODE NO RM'] !== undefined && !curMode) {
      r[map['MODE NO RM']] = isManualRow ? 'MANUAL' : 'AUTO';
    }

    var clientName = String(r[map['NAMA LENGKAP']] || r[map['NAMA SEMENTARA']] || 'Klien').trim();
    var photoCols = ['FOTO KEDATANGAN', 'FOTO KONSELING', 'FOTO KEPULANGAN', 'FOTO KTP / SIM / PASPOR', 'FOTO KK'];
    for (var p = 0; p < photoCols.length; p++) {
      var colName = photoCols[p];
      if (map[colName] === undefined) continue;
      var url = String(r[map[colName]] || '');
      var match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        try {
          var f = DriveApp.getFileById(match[1]);
          var expectedPrefix = clientName.replace(/[^a-zA-Z0-9_-]+/g, '_') + '_' + effectiveRm.replace(/[^a-zA-Z0-9_-]+/g, '_');
          if (f.getName().indexOf(expectedPrefix) !== 0) {
            f.setName(expectedPrefix + '_' + colName.replace(/\s+/g, '_') + '.jpg');
            renamedPhotos++;
          }
        } catch (err) {
          // Lewati jika file tidak dapat di-rename
        }
      }
    }

    nextMatrix.push(r);
  }

  sheet.getRange(dataStartRow, 1, nextMatrix.length, headers.length).setValues(nextMatrix);
  formatClientSheetAppearance(sheet, headers, headerRow);
  refreshDurationSummarySheet();
  var finalRenameMap = {};
  for (var srk in seqRenameMap) {
    if (Object.prototype.hasOwnProperty.call(seqRenameMap, srk)) {
      finalRenameMap[srk] = seqRenameMap[srk];
    }
  }
  if (optInitialRenameMap && typeof optInitialRenameMap === 'object') {
    for (var irk in optInitialRenameMap) {
      if (Object.prototype.hasOwnProperty.call(optInitialRenameMap, irk)) {
        var initOldKey = normalizeTahapanRmKey(irk);
        var initMidVal = optInitialRenameMap[irk];
        var initMidKey = normalizeTahapanRmKey(initMidVal);
        if (initOldKey && initMidKey) {
          finalRenameMap[initOldKey] = seqRenameMap[initMidKey] || initMidVal;
        }
      }
    }
  }
  try {
    syncAllClientsToTahapanSheet(finalRenameMap);
  } catch (errThpSeq) {
    // Jangan gagalkan resequence jika sheet Tahapan Klien gagal diperbarui
  }
  return { updatedRows: updatedRows, renamedPhotos: renamedPhotos };
}

function handleCreateMonthlyReport(bulan, tahun) {
  var sheet = getClientsSheet();
  var headers = ensureClientHeaders(sheet);
  var headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  var dataStartRow = headerRow + 1;
  var lastRow = sheet.getLastRow();
  var map = getHeaderMap(headers);
  var values = lastRow >= dataStartRow
    ? sheet.getRange(dataStartRow, 1, lastRow - headerRow, headers.length).getValues()
    : [];

  var filtered = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var rowBulan = String(row[map['BULAN']] || '').trim().toLowerCase();
    var rowTgl = formatDateYmd(row[map['TANGGAL KEDATANGAN']] || row[map['TANGGAL']]);
    var rowTahun = rowTgl ? rowTgl.slice(0, 4) : '';
    var matchBulan = !bulan || bulan === 'SEMUA' || rowBulan === String(bulan).trim().toLowerCase();
    var matchTahun = !tahun || tahun === 'SEMUA' || rowTahun === String(tahun).trim();
    if (matchBulan && matchTahun) filtered.push(row);
  }

  var title = 'Laporan_Klien_' + (bulan || 'Semua') + '_' + (tahun || 'Semua');
  var tempSs = SpreadsheetApp.create(title);
  var tempSheet = tempSs.getSheets()[0];
  var reportHeaders = [
    'NO',
    'NO REKAM MEDIS',
    'NAMA SEMENTARA',
    'NAMA LENGKAP',
    'TAT / TAT MEDIS',
    'JENIS PERAWATAN',
    'TANGGAL KEDATANGAN',
    'TGL REKOMENDASI PULANG',
    'JML HARI REKOMENDASI',
    'TANGGAL KEPULANGAN',
    'JML HARI EFEKTIF',
    '28 HARI',
    'STATUS KEPULANGAN',
    'NAMA KONSELOR'
  ];
  var sourceCols = [
    'NO',
    'NO REKAM MEDIS',
    'NAMA SEMENTARA',
    'NAMA LENGKAP',
    'TAT / TAT MEDIS',
    'JENIS PERAWATAN',
    'TANGGAL KEDATANGAN',
    'TANGGAL SEHARUSNYA PULANG',
    'JUMLAH HARI SEHARUSNYA',
    'TANGGAL KEPULANGAN',
    'LAMA PERAWATAN',
    '28 HARI',
    'STATUS KEPULANGAN',
    'NAMA KONSELOR'
  ];

  renderSheetKop(
    tempSheet,
    reportHeaders.length,
    'YAYASAN REHABILITASI NAWASENA ARSA INDONESIA — LAPORAN KLIEN',
    'Periode: ' + (bulan || 'Semua Bulan') + ' ' + (tahun || 'Semua Tahun') + '   |   Total: ' + filtered.length + ' Klien',
    '#065f46',
    '#d1fae5',
    '#064e3b',
    '#f59e0b'
  );

  var outRows = [reportHeaders];
  for (var j = 0; j < filtered.length; j++) {
    outRows.push(sourceCols.map(function (c) {
      var val = map[c] !== undefined ? filtered[j][map[c]] : '';
      return Object.prototype.toString.call(val) === '[object Date]' ? formatDateYmd(val) : String(val || '');
    }));
  }

  tempSheet.getRange(3, 1, outRows.length, reportHeaders.length).setValues(outRows);
  var rHdr = tempSheet.getRange(3, 1, 1, reportHeaders.length);
  rHdr.setBackground('#0f766e');
  rHdr.setFontColor('#ffffff');
  rHdr.setFontWeight('bold');
  rHdr.setHorizontalAlignment('center');
  rHdr.setVerticalAlignment('middle');
  rHdr.setWrap(true);
  tempSheet.setRowHeight(3, 34);
  if (outRows.length > 1) {
    var rBody = tempSheet.getRange(4, 1, outRows.length - 1, reportHeaders.length);
    rBody.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
    rBody.setVerticalAlignment('middle');
  }
  tempSheet.autoResizeColumns(1, reportHeaders.length);
  SpreadsheetApp.flush();

  var folder = DriveApp.getFolderById(DRIVE_FOLDERS.reports);
  var excelFile = DriveApp.getFileById(tempSs.getId());
  excelFile.moveTo(folder);
  try { excelFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}

  var pdfBlob = tempSs.getAs('application/pdf').setName(title + '.pdf');
  var pdfFile = folder.createFile(pdfBlob);
  try { pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}

  return jsonOut({
    status: 'success',
    pdfUrl: 'https://drive.google.com/file/d/' + pdfFile.getId() + '/view',
    excelUrl: 'https://docs.google.com/spreadsheets/d/' + excelFile.getId() + '/edit',
    pdfFileName: pdfFile.getName(),
    excelFileName: excelFile.getName(),
    totalRows: filtered.length,
    message: 'Laporan berhasil dibuat dan disimpan ke Google Drive.',
  });
}

function getClientsSheetFast() {
  var ss = getTargetSpreadsheet();
  var sheet = findSheetByNameInsensitive(ss, SHEET_CLIENTS);
  if (!sheet) {
    var sheets = ss.getSheets();
    var staffLower = SHEET_STAFF.toLowerCase();
    var summaryLower = SHEET_SUMMARY.toLowerCase();
    var problemLower = SHEET_PROBLEM_REPORTS.toLowerCase();
    for (var i = 0; i < sheets.length; i++) {
      var sName = String(sheets[i].getName() || '').trim().toLowerCase();
      if (sName !== staffLower && sName !== summaryLower && sName !== problemLower) {
        sheet = sheets[i];
        break;
      }
    }
  }
  if (!sheet || sheet.getLastRow() === 0 || sheet.getLastColumn() === 0) {
    return getClientsSheet();
  }
  return sheet;
}

function findClientHeaderRowFast(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol === 0) return 0;
  if (lastRow >= CLIENT_HEADER_ROW) {
    var r3 = sheet.getRange(CLIENT_HEADER_ROW, 1, 1, lastCol).getValues()[0];
    for (var i = 0; i < r3.length; i++) {
      var u3 = String(r3[i] || '').replace(/\s+/g, ' ').trim().toUpperCase();
      if (u3 === 'NO REKAM MEDIS' || u3 === 'NAMA LENGKAP' || u3 === 'TANGGAL KEDATANGAN') {
        return CLIENT_HEADER_ROW;
      }
    }
  }
  var r1 = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var j = 0; j < r1.length; j++) {
    var u1 = String(r1[j] || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (u1 === 'NO REKAM MEDIS' || u1 === 'NAMA LENGKAP' || u1 === 'TANGGAL KEDATANGAN') {
      return 1;
    }
  }
  return findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
}

function saveKonselorRecordFast(payload) {
  var sheet = getClientsSheetFast();
  var headerRow = findClientHeaderRowFast(sheet);
  if (!headerRow) {
    sheet = getClientsSheet();
    headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  }
  var dataStartRow = headerRow + 1;
  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();
  var headers = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').replace(/\s+/g, ' ').trim();
  });
  var map = getHeaderMap(headers);

  var konselorObj = (payload.konselor && typeof payload.konselor === 'object') ? payload.konselor : {};
  var identitasObj = (payload.identitas && typeof payload.identitas === 'object') ? payload.identitas : {};
  var alamatObj = (payload.alamat && typeof payload.alamat === 'object') ? payload.alamat : {};
  var riwayatObj = (payload.riwayat && typeof payload.riwayat === 'object') ? payload.riwayat : {};
  var fotoObj = (payload.foto && typeof payload.foto === 'object') ? payload.foto : {};

  // Gabungkan 4 bagian input konselor ke 1 objek datar di memori (tanpa VLOOKUP/QUERY)
  var merged = {};
  var sections = [konselorObj, identitasObj, alamatObj, riwayatObj];
  for (var s = 0; s < sections.length; s++) {
    var sec = sections[s];
    for (var key in sec) {
      if (Object.prototype.hasOwnProperty.call(sec, key) && sec[key] !== undefined) {
        merged[key] = sec[key];
      }
    }
  }
  if (merged['SHABU'] !== undefined && map['SHABU'] === undefined && map['SABU'] !== undefined) {
    merged['SABU'] = merged['SHABU'];
  }
  if (merged['EKSTASI'] !== undefined && map['EKSTASI'] === undefined && map['EXTASI'] !== undefined) {
    merged['EXTASI'] = merged['EKSTASI'];
  }

  // Upload foto dari base64 (datang, konseling, pulang, ktp, kk) dalam 1 siklus eksekusi
  var photoCats = [
    { key: 'datang', col: 'FOTO KEDATANGAN', folderId: DRIVE_FOLDERS.datang },
    { key: 'konseling', col: 'FOTO KONSELING', folderId: DRIVE_FOLDERS.konseling },
    { key: 'pulang', col: 'FOTO KEPULANGAN', folderId: DRIVE_FOLDERS.pulang },
    { key: 'ktp', col: 'FOTO KTP / SIM / PASPOR', folderId: DRIVE_FOLDERS.ktp },
    { key: 'kk', col: 'FOTO KK', folderId: DRIVE_FOLDERS.kk },
  ];
  var urls = { datang: '', konseling: '', pulang: '', ktp: '', kk: '' };
  var photoErrors = [];

  for (var pc = 0; pc < photoCats.length; pc++) {
    var catCfg = photoCats[pc];
    var fItem = fotoObj[catCfg.key];
    if (fItem === null) {
      urls[catCfg.key] = '';
      merged[catCfg.col] = '';
    } else if (fItem && typeof fItem === 'object') {
      if (fItem.fotoBase64) {
        try {
          var uploadedUrl = saveBase64ToDrive(
            getFolderIdForPhotoCategory(catCfg.key, fItem.folderId || catCfg.folderId),
            fItem.fileName || ('Klien_' + catCfg.key + '_' + Date.now() + '.jpg'),
            fItem.mimeType || 'image/jpeg',
            fItem.fotoBase64
          );
          urls[catCfg.key] = uploadedUrl;
          merged[catCfg.col] = uploadedUrl;
        } catch (errFoto) {
          photoErrors.push(catCfg.col + ': ' + (errFoto && errFoto.message ? errFoto.message : String(errFoto)));
        }
      } else if (fItem.existingUrl !== undefined) {
        var cleanUrl = String(fItem.existingUrl || '').trim();
        urls[catCfg.key] = cleanUrl;
        merged[catCfg.col] = cleanUrl;
      }
    }
  }

  // Baca hanya 1 baris target jika memperbarui baris yang sudah ada; jika baru, 0 read data & langsung appendRow
  var reqRow = Number(payload.rowNumber || payload._rowNumber || 0);
  var isUpdate = reqRow >= dataStartRow && reqRow <= lastRow;
  var existingRowArr = isUpdate
    ? sheet.getRange(reqRow, 1, 1, headers.length).getValues()[0]
    : new Array(headers.length + 1).join('.').split('.').slice(0, headers.length).map(function () { return ''; });

  var existingStatus = (isUpdate && map['STATUS KEPULANGAN'] !== undefined)
    ? String(existingRowArr[map['STATUS KEPULANGAN']] || '').trim().toUpperCase()
    : '';
  var existingPulangYmd = (isUpdate && map['TANGGAL KEPULANGAN'] !== undefined)
    ? formatDateYmd(existingRowArr[map['TANGGAL KEPULANGAN']])
    : '';
  var alreadyDischarged = existingStatus === 'DIPULANGKAN';

  var adminLockedCols = {
    'NAMA KONSELOR': true,
    'NAMA SEMENTARA': true,
    'PENJELASAN DARI GRUP': true,
    'TANGGAL KEDATANGAN': true,
    'TANGGAL': true,
    'BULAN': true,
    'SUMBER PASIEN': true,
    'SUMBER BIAYA': true,
    'NO REKAM MEDIS': true,
    'L/P': true,
    'TANGGAL SEHARUSNYA PULANG': true,
    'JUMLAH HARI SEHARUSNYA': true,
  };

  var rowOut = existingRowArr.slice();
  for (var k = 0; k < headers.length; k++) {
    var hKey = headers[k];
    if (!hKey) continue;
    if (alreadyDischarged && (
      hKey === 'STATUS KEPULANGAN' ||
      hKey === 'TANGGAL KEPULANGAN' ||
      hKey === '28 HARI' ||
      hKey === '23 HARI' ||
      hKey === 'LAMA PERAWATAN' ||
      hKey === 'JML PULANG' ||
      hKey === 'ALASAN PULANG' ||
      hKey === 'CATATAN KEPULANGAN'
    )) {
      continue;
    }
    if (isUpdate && adminLockedCols[hKey] && String(existingRowArr[k] || '').trim() !== '') {
      continue;
    }
    if (isUpdate && payload.lockAsstForStaff && hKey === 'ASST. KONSELOR' && String(existingRowArr[k] || '').trim() !== '') {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(merged, hKey) && merged[hKey] !== undefined) {
      rowOut[k] = merged[hKey];
    }
  }

  var finalDatangUrl = map['FOTO KEDATANGAN'] !== undefined ? String(rowOut[map['FOTO KEDATANGAN']] || '').trim() : '';
  var finalKonselingUrl = map['FOTO KONSELING'] !== undefined ? String(rowOut[map['FOTO KONSELING']] || '').trim() : '';
  var finalPulangUrl = map['FOTO KEPULANGAN'] !== undefined ? String(rowOut[map['FOTO KEPULANGAN']] || '').trim() : '';
  var legacyFotos = [];
  if (finalDatangUrl) legacyFotos.push('Foto Kedatangan: ' + finalDatangUrl);
  if (finalKonselingUrl) legacyFotos.push('Foto Konseling: ' + finalKonselingUrl);
  if (finalPulangUrl) legacyFotos.push('Foto Kepulangan: ' + finalPulangUrl);
  if (map['FOTO'] !== undefined) {
    rowOut[map['FOTO']] = legacyFotos.join(' | ');
  }

  // Hitung durasi di JS memori (tanpa VLOOKUP / QUERY)
  var arrivalYmd = formatDateYmd(rowOut[map['TANGGAL KEDATANGAN']] || rowOut[map['TANGGAL']]);
  var actualPulangYmd = map['TANGGAL KEPULANGAN'] !== undefined
    ? formatDateYmd(rowOut[map['TANGGAL KEPULANGAN']])
    : '';
  if (!alreadyDischarged && arrivalYmd && actualPulangYmd) {
    var effectiveDays = calcDaysBetweenYmd(arrivalYmd, actualPulangYmd);
    if (effectiveDays !== null) {
      if (map['LAMA PERAWATAN'] !== undefined && !String(rowOut[map['LAMA PERAWATAN']] || '').trim()) {
        rowOut[map['LAMA PERAWATAN']] = effectiveDays + ' Hari';
      }
      if (map['JML PULANG'] !== undefined && map['LAMA PERAWATAN'] !== undefined) {
        rowOut[map['JML PULANG']] = rowOut[map['LAMA PERAWATAN']];
      }
      var c28Save = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
      if (c28Save !== undefined) {
        rowOut[c28Save] = calc23HariString(arrivalYmd, actualPulangYmd);
      }
    }
  }

  var targetRow;
  if (isUpdate) {
    sheet.getRange(reqRow, 1, 1, headers.length).setValues([rowOut]);
    targetRow = reqRow;
  } else {
    sheet.appendRow(rowOut);
    targetRow = sheet.getLastRow();
  }

  // Bersihkan foto lama yang dihapus/diganti jika ada
  var deletedList = Array.isArray(fotoObj.deletedPhotoUrls)
    ? fotoObj.deletedPhotoUrls
    : (Array.isArray(payload.deletedPhotoUrls) ? payload.deletedPhotoUrls : []);
  var deletedDriveCount = 0;
  var trashErrors = [];
  if (deletedList.length > 0) {
    var trashRes = trashDriveFilesFromUrls(deletedList);
    deletedDriveCount = trashRes.trashedCount;
    trashErrors = trashRes.errors;
  }

  // Catat notifikasi kepulangan hanya jika klien baru dipulangkan
  var finalStatusUpper = map['STATUS KEPULANGAN'] !== undefined
    ? String(rowOut[map['STATUS KEPULANGAN']] || '').trim().toUpperCase()
    : '';
  if (!alreadyDischarged && !existingPulangYmd && (finalStatusUpper === 'DIPULANGKAN' || Boolean(actualPulangYmd))) {
    var notifDays = (arrivalYmd && actualPulangYmd) ? calcDaysBetweenYmd(arrivalYmd, actualPulangYmd) : null;
    var notifName = String(
      (map['NAMA LENGKAP'] !== undefined ? rowOut[map['NAMA LENGKAP']] : '') ||
      (map['NAMA SEMENTARA'] !== undefined ? rowOut[map['NAMA SEMENTARA']] : '') ||
      'Klien'
    ).trim();
    var notifRm = map['NO REKAM MEDIS'] !== undefined ? String(rowOut[map['NO REKAM MEDIS']] || '').trim() : '';
    var notifKonselor = map['NAMA KONSELOR'] !== undefined ? String(rowOut[map['NAMA KONSELOR']] || '').trim() : '';
    var notifLama = map['LAMA PERAWATAN'] !== undefined ? String(rowOut[map['LAMA PERAWATAN']] || '').trim() : '';
    var c28Notif = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
    var notif23 = c28Notif !== undefined ? String(rowOut[c28Notif] || '').trim() : '';
    recordDischargeNotification({
      id: 'dchg-' + Date.now() + '-' + Math.floor(Math.random() * 10000),
      clientName: notifName,
      noRekamMedis: notifRm,
      tanggalKedatangan: arrivalYmd,
      tanggalKepulangan: actualPulangYmd,
      lamaPerawatan: notifLama || (notifDays !== null ? notifDays + ' Hari' : ''),
      status23Hari: notif23 || (notifDays !== null && notifDays < 28 ? notifDays + '/28' : ''),
      daysCount: notifDays,
      konselorName: notifKonselor,
      dischargedById: String(payload.dischargedById || payload.createdById || '').trim(),
      dischargedByName: String(payload.dischargedByName || payload.createdByName || notifKonselor || 'Konselor').trim(),
      rowNumber: targetRow,
      createdAt: new Date().toISOString(),
    });
  }

  var warningParts = [];
  if (photoErrors.length > 0) {
    warningParts.push('Sebagian foto gagal masuk ke Google Drive: ' + photoErrors.join('; '));
  }
  if (trashErrors.length > 0) {
    warningParts.push('Sebagian file Drive lama gagal dihapus: ' + trashErrors.join('; '));
  }

  try {
    syncAllClientsToTahapanSheet();
  } catch (errThpFast) {
    // Jangan gagalkan penyimpanan utama jika sheet Tahapan Klien gagal diperbarui
  }

  return jsonOut({
    status: 'success',
    action: isUpdate ? 'updated' : 'created',
    konselorSupported: true,
    rowNumber: targetRow,
    fotoKedatanganUrl: urls.datang || finalDatangUrl || '',
    fotoKonselingUrl: urls.konseling || finalKonselingUrl || '',
    fotoKepulanganUrl: urls.pulang || finalPulangUrl || '',
    fotoKtpUrl: urls.ktp || (map['FOTO KTP / SIM / PASPOR'] !== undefined ? String(rowOut[map['FOTO KTP / SIM / PASPOR']] || '').trim() : ''),
    fotoKkUrl: urls.kk || (map['FOTO KK'] !== undefined ? String(rowOut[map['FOTO KK']] || '').trim() : ''),
    photoErrors: photoErrors,
    trashSupported: true,
    deletedDriveCount: deletedDriveCount,
    driveTrashErrors: trashErrors,
    warning: warningParts.length > 0 ? warningParts.join(' | ') : undefined,
    message: 'Data Form Konselor berhasil disimpan dalam 1x request.',
  });
}

var SHEET_QUEUE_LOG = 'Log_Antrian';

function getQueueLogSheet() {
  var ss = getTargetSpreadsheet();
  var sheet = findSheetByNameInsensitive(ss, SHEET_QUEUE_LOG);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_QUEUE_LOG);
    sheet.getRange(1, 1, 1, 6).setValues([[
      'ID_ANTRIAN',
      'TIPE',
      'NO_REKAM_MEDIS',
      'NAMA_KONSELOR',
      'WAKTU_INPUT_HP',
      'WAKTU_TERIMA_SERVER',
    ]]);
    sheet.setFrozenRows(1);
    try {
      sheet.hideSheet();
    } catch (e) {
      // Abaikan jika tidak bisa menyembunyikan sheet
    }
  }
  return sheet;
}

function hasProcessedQueueId(idAntrian) {
  var cleanId = String(idAntrian || '').trim();
  if (!cleanId) return false;
  var sheet = getQueueLogSheet();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  // Cek dari baris paling bawah (paling sering duplikat berada di baris terbaru)
  var values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0] || '').trim() === cleanId) {
      return true;
    }
  }
  return false;
}

function recordProcessedQueueId(idAntrian, tipe, noRekamMedis, namaKonselor, waktuInput) {
  var cleanId = String(idAntrian || '').trim();
  if (!cleanId) return;
  var sheet = getQueueLogSheet();
  sheet.appendRow([
    cleanId,
    String(tipe || ''),
    String(noRekamMedis || ''),
    String(namaKonselor || ''),
    String(waktuInput || ''),
    new Date().toISOString(),
  ]);
}

function findRowNumberStrictlyByRm(sheet, headers, map, noRekamMedis, dataStartRow) {
  var targetRm = String(noRekamMedis || '').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!targetRm) return 0;
  var rmColIdx = map['NO REKAM MEDIS'];
  if (rmColIdx === undefined) return 0;
  var lastRow = sheet.getLastRow();
  if (lastRow < dataStartRow) return 0;
  var rmValues = sheet.getRange(dataStartRow, rmColIdx + 1, lastRow - dataStartRow + 1, 1).getValues();
  for (var i = 0; i < rmValues.length; i++) {
    var cellRm = String(rmValues[i][0] || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (cellRm && cellRm === targetRm) {
      return dataStartRow + i;
    }
  }
  return 0;
}

function handleKonselorOfflineTextSync(payload) {
  var idAntrian = String(payload.idAntrian || '').trim();
  var noRekamMedis = String(payload.noRekamMedis || '').trim();
  var namaKonselor = String(payload.namaKonselor || '').trim();
  var waktuInput = String(payload.waktuInput || new Date().toISOString()).trim();

  if (idAntrian && hasProcessedQueueId(idAntrian)) {
    return jsonOut({
      status: 'success',
      offlineSyncSupported: true,
      duplicateIgnored: true,
      idAntrian: idAntrian,
      message: 'Kiriman teks duplikat diabaikan (sudah pernah diproses).',
    });
  }

  var sheet = getClientsSheetFast();
  var headerRow = findClientHeaderRowFast(sheet);
  if (!headerRow) {
    sheet = getClientsSheet();
    headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  }
  var dataStartRow = headerRow + 1;
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').replace(/\s+/g, ' ').trim();
  });
  var map = getHeaderMap(headers);

  var targetRow = findRowNumberStrictlyByRm(sheet, headers, map, noRekamMedis, dataStartRow);
  if (targetRow < dataStartRow) {
    return jsonOut({
      status: 'error',
      offlineSyncSupported: true,
      message: 'Baris klien dengan No. Rekam Medis "' + noRekamMedis + '" belum ditemukan di Spreadsheet. Tidak membuat baris baru.',
    });
  }

  var existingRowArr = sheet.getRange(targetRow, 1, 1, headers.length).getValues()[0];
  var existingStatus = map['STATUS KEPULANGAN'] !== undefined
    ? String(existingRowArr[map['STATUS KEPULANGAN']] || '').trim().toUpperCase()
    : '';
  var existingPulangYmd = map['TANGGAL KEPULANGAN'] !== undefined
    ? formatDateYmd(existingRowArr[map['TANGGAL KEPULANGAN']])
    : '';
  var alreadyDischarged = existingStatus === 'DIPULANGKAN';

  var adminLockedCols = {
    'NAMA KONSELOR': true,
    'NAMA SEMENTARA': true,
    'PENJELASAN DARI GRUP': true,
    'TANGGAL KEDATANGAN': true,
    'TANGGAL': true,
    'BULAN': true,
    'SUMBER PASIEN': true,
    'SUMBER BIAYA': true,
    'NO REKAM MEDIS': true,
    'L/P': true,
    'TANGGAL SEHARUSNYA PULANG': true,
    'JUMLAH HARI SEHARUSNYA': true,
  };

  var changedFields = (payload.changedFields && typeof payload.changedFields === 'object')
    ? payload.changedFields
    : {};
  var merged = {};
  for (var key in changedFields) {
    if (Object.prototype.hasOwnProperty.call(changedFields, key) && changedFields[key] !== undefined) {
      merged[key] = changedFields[key];
    }
  }
  if (merged['SHABU'] !== undefined && map['SHABU'] === undefined && map['SABU'] !== undefined) {
    merged['SABU'] = merged['SHABU'];
  }
  if (merged['EKSTASI'] !== undefined && map['EKSTASI'] === undefined && map['EXTASI'] !== undefined) {
    merged['EXTASI'] = merged['EKSTASI'];
  }

  var rowOut = existingRowArr.slice();
  for (var k = 0; k < headers.length; k++) {
    var hKey = headers[k];
    if (!hKey) continue;
    if (alreadyDischarged && (
      hKey === 'STATUS KEPULANGAN' ||
      hKey === 'TANGGAL KEPULANGAN' ||
      hKey === '28 HARI' ||
      hKey === '23 HARI' ||
      hKey === 'LAMA PERAWATAN' ||
      hKey === 'JML PULANG' ||
      hKey === 'ALASAN PULANG' ||
      hKey === 'CATATAN KEPULANGAN'
    )) {
      continue;
    }
    if (adminLockedCols[hKey] && String(existingRowArr[k] || '').trim() !== '') {
      continue;
    }
    if (payload.lockAsstForStaff && hKey === 'ASST. KONSELOR' && String(existingRowArr[k] || '').trim() !== '') {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(merged, hKey)) {
      rowOut[k] = merged[hKey];
    }
  }

  var arrivalYmd = formatDateYmd(rowOut[map['TANGGAL KEDATANGAN']] || rowOut[map['TANGGAL']]);
  var actualPulangYmd = map['TANGGAL KEPULANGAN'] !== undefined
    ? formatDateYmd(rowOut[map['TANGGAL KEPULANGAN']])
    : '';
  if (!alreadyDischarged && arrivalYmd && actualPulangYmd) {
    var effectiveDays = calcDaysBetweenYmd(arrivalYmd, actualPulangYmd);
    if (effectiveDays !== null) {
      if (map['LAMA PERAWATAN'] !== undefined && !String(rowOut[map['LAMA PERAWATAN']] || '').trim()) {
        rowOut[map['LAMA PERAWATAN']] = effectiveDays + ' Hari';
      }
      if (map['JML PULANG'] !== undefined && map['LAMA PERAWATAN'] !== undefined) {
        rowOut[map['JML PULANG']] = rowOut[map['LAMA PERAWATAN']];
      }
      var c28Upd = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
      if (c28Upd !== undefined) {
        rowOut[c28Upd] = calc23HariString(arrivalYmd, actualPulangYmd);
      }
    }
  }

  sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowOut]);

  var deletedList = Array.isArray(payload.deletedPhotoUrls) ? payload.deletedPhotoUrls : [];
  if (deletedList.length > 0) {
    trashDriveFilesFromUrls(deletedList);
  }

  var finalStatusUpper = map['STATUS KEPULANGAN'] !== undefined
    ? String(rowOut[map['STATUS KEPULANGAN']] || '').trim().toUpperCase()
    : '';
  if (!alreadyDischarged && !existingPulangYmd && (finalStatusUpper === 'DIPULANGKAN' || Boolean(actualPulangYmd))) {
    var notifDays = (arrivalYmd && actualPulangYmd) ? calcDaysBetweenYmd(arrivalYmd, actualPulangYmd) : null;
    var notifName = String(
      (map['NAMA LENGKAP'] !== undefined ? rowOut[map['NAMA LENGKAP']] : '') ||
      (map['NAMA SEMENTARA'] !== undefined ? rowOut[map['NAMA SEMENTARA']] : '') ||
      'Klien'
    ).trim();
    var notifKonselor = map['NAMA KONSELOR'] !== undefined ? String(rowOut[map['NAMA KONSELOR']] || '').trim() : namaKonselor;
    recordDischargeNotification({
      id: 'dchg-' + Date.now() + '-' + Math.floor(Math.random() * 10000),
      clientName: notifName,
      noRekamMedis: noRekamMedis,
      tanggalKedatangan: arrivalYmd,
      tanggalKepulangan: actualPulangYmd,
      lamaPerawatan: map['LAMA PERAWATAN'] !== undefined ? String(rowOut[map['LAMA PERAWATAN']] || '').trim() : '',
      status23Hari: (map['28 HARI'] !== undefined ? String(rowOut[map['28 HARI']] || '').trim() : (map['23 HARI'] !== undefined ? String(rowOut[map['23 HARI']] || '').trim() : '')),
      daysCount: notifDays,
      konselorName: notifKonselor,
      dischargedById: String(payload.dischargedById || payload.createdById || '').trim(),
      dischargedByName: String(payload.dischargedByName || payload.createdByName || notifKonselor || 'Konselor').trim(),
      rowNumber: targetRow,
      createdAt: waktuInput || new Date().toISOString(),
    });
  }

  try {
    syncAllClientsToTahapanSheet();
  } catch (errThpOff) {
    // Jangan gagalkan sinkronisasi offline jika sheet Tahapan Klien gagal diperbarui
  }

  recordProcessedQueueId(idAntrian, 'text', noRekamMedis, namaKonselor, waktuInput);

  return jsonOut({
    status: 'success',
    action: 'updated',
    offlineSyncSupported: true,
    idAntrian: idAntrian,
    rowNumber: targetRow,
    waktuInput: waktuInput,
    message: 'Perubahan teks Konselor berhasil diperbarui berdasarkan No. RM.',
  });
}

function handleKonselorOfflineDocUpload(payload) {
  var idAntrian = String(payload.idAntrian || '').trim();
  var noRekamMedis = String(payload.noRekamMedis || '').trim();
  var namaKonselor = String(payload.namaKonselor || '').trim();
  var waktuInput = String(payload.waktuInput || new Date().toISOString()).trim();
  var jenisDokumen = String(payload.jenisDokumen || '').trim().toLowerCase();
  var mimeType = String(payload.mimeType || 'image/jpeg').trim();
  var fileName = String(payload.fileName || ('dokumen_' + jenisDokumen + '_' + Date.now())).trim();
  var fileBase64 = String(payload.fileBase64 || '').trim();

  if (idAntrian && hasProcessedQueueId(idAntrian)) {
    return jsonOut({
      status: 'success',
      offlineSyncSupported: true,
      duplicateIgnored: true,
      idAntrian: idAntrian,
      message: 'Unggahan dokumen duplikat diabaikan (sudah pernah diproses).',
    });
  }

  if (!fileBase64) {
    return jsonOut({
      status: 'error',
      offlineSyncSupported: true,
      message: 'Data file dokumen kosong.',
    });
  }

  // Batas aman PDF maks 5 MB (sekitar 6.990.506 karakter base64)
  if (mimeType === 'application/pdf' && fileBase64.length > 7200000) {
    return jsonOut({
      status: 'error',
      offlineSyncSupported: true,
      message: 'Ukuran file PDF melebihi batas maksimal 5 MB.',
    });
  }

  var colMapByCat = {
    datang: 'FOTO KEDATANGAN',
    konseling: 'FOTO KONSELING',
    pulang: 'FOTO KEPULANGAN',
    ktp: 'FOTO KTP / SIM / PASPOR',
    kk: 'FOTO KK',
  };
  var columnKey = colMapByCat[jenisDokumen] || String(payload.columnKey || '').trim();
  if (!columnKey) {
    return jsonOut({
      status: 'error',
      offlineSyncSupported: true,
      message: 'Jenis dokumen tidak dikenali: ' + jenisDokumen,
    });
  }

  var sheet = getClientsSheetFast();
  var headerRow = findClientHeaderRowFast(sheet);
  if (!headerRow) {
    sheet = getClientsSheet();
    headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
  }
  var dataStartRow = headerRow + 1;
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').replace(/\s+/g, ' ').trim();
  });
  var map = getHeaderMap(headers);

  var targetRow = findRowNumberStrictlyByRm(sheet, headers, map, noRekamMedis, dataStartRow);
  if (targetRow < dataStartRow) {
    return jsonOut({
      status: 'error',
      offlineSyncSupported: true,
      message: 'Baris klien dengan No. Rekam Medis "' + noRekamMedis + '" belum ditemukan di Spreadsheet.',
    });
  }

  var folderId = getFolderIdForPhotoCategory(jenisDokumen, payload.folderId || '');
  var uploadedUrl = saveBase64ToDrive(folderId, fileName, mimeType, fileBase64);

  var colIdx = map[columnKey];
  if (colIdx !== undefined) {
    sheet.getRange(targetRow, colIdx + 1).setValue(uploadedUrl);
  }

  // Segarkan ringkasan kolom FOTO lama jika ada perubahan foto datang/konseling/pulang
  if (map['FOTO'] !== undefined && (jenisDokumen === 'datang' || jenisDokumen === 'konseling' || jenisDokumen === 'pulang')) {
    var rowSnap = sheet.getRange(targetRow, 1, 1, headers.length).getValues()[0];
    var fDat = map['FOTO KEDATANGAN'] !== undefined ? String(rowSnap[map['FOTO KEDATANGAN']] || '').trim() : '';
    var fKon = map['FOTO KONSELING'] !== undefined ? String(rowSnap[map['FOTO KONSELING']] || '').trim() : '';
    var fPul = map['FOTO KEPULANGAN'] !== undefined ? String(rowSnap[map['FOTO KEPULANGAN']] || '').trim() : '';
    var leg = [];
    if (fDat) leg.push('Foto Kedatangan: ' + fDat);
    if (fKon) leg.push('Foto Konseling: ' + fKon);
    if (fPul) leg.push('Foto Kepulangan: ' + fPul);
    sheet.getRange(targetRow, map['FOTO'] + 1).setValue(leg.join(' | '));
  }

  recordProcessedQueueId(idAntrian, 'doc:' + jenisDokumen, noRekamMedis, namaKonselor, waktuInput);

  return jsonOut({
    status: 'success',
    action: 'documentUploaded',
    offlineSyncSupported: true,
    idAntrian: idAntrian,
    rowNumber: targetRow,
    jenisDokumen: jenisDokumen,
    columnKey: columnKey,
    fileUrl: uploadedUrl,
    url: uploadedUrl,
    waktuInput: waktuInput,
    message: 'Dokumen ' + columnKey + ' berhasil diunggah ke Google Drive.',
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);
    var action = String(payload.action || 'create').trim();

    if (action === 'konselorOfflineSync') {
      return handleKonselorOfflineTextSync(payload);
    }

    if (action === 'konselorOfflineUploadDoc') {
      return handleKonselorOfflineDocUpload(payload);
    }

    if (action === 'saveTahapanStep') {
      return handleSaveTahapanStep(payload);
    }

    if (action === 'setTahapanCukup1x') {
      return handleSetTahapanCukup1x(payload);
    }

    if (action === 'addAssistantNotification') {
      return handleAddAssistantNotification(payload);
    }

    if (action === 'saveHandlingDecision') {
      return handleSaveHandlingDecision(payload);
    }

    if (action === 'acceptAssistantNotification') {
      return handleAcceptAssistantNotification(payload);
    }

    if (action === 'removeAssistantNotification') {
      return handleRemoveAssistantNotification(payload);
    }

    if (action === 'saveKonselor' || (payload.konselor && payload.identitas && payload.alamat && payload.riwayat)) {
      return saveKonselorRecordFast(payload);
    }

    if (action === 'saveStaff') {
      var incomingStaff = Array.isArray(payload.staff) ? payload.staff : [];
      var prevStaffForTrash = readAllStaff();
      var nextAvatarSet = {};
      for (var ns = 0; ns < incomingStaff.length; ns++) {
        var nUrl = String((incomingStaff[ns] && incomingStaff[ns].fotoProfil) || '').trim();
        if (nUrl) nextAvatarSet[nUrl] = true;
      }
      var obsoleteStaffUrls = [];
      for (var ps = 0; ps < prevStaffForTrash.length; ps++) {
        var oldAvatar = String(prevStaffForTrash[ps].fotoProfil || '').trim();
        if (oldAvatar && !nextAvatarSet[oldAvatar] && oldAvatar.indexOf('http') === 0) {
          obsoleteStaffUrls.push(oldAvatar);
        }
      }
      writeAllStaff(incomingStaff);
      var staffTrash = trashDriveFilesFromUrls(obsoleteStaffUrls);
      return jsonOut({
        status: 'success',
        trashSupported: true,
        deletedDriveCount: staffTrash.trashedCount,
        message: 'Data karyawan & password berhasil disinkronkan ke tab Data Karyawan.',
      });
    }

    if (action === 'uploadStaffAvatar') {
      var staffList = readAllStaff();
      var targetStaffId = String(payload.staffId || '').trim();
      var targetStaffNameLower = String(payload.staffName || '').trim().toLowerCase();
      var oldAvatarUrls = [];
      for (var sa = 0; sa < staffList.length; sa++) {
        var stf = staffList[sa];
        if (stf.id === targetStaffId || (targetStaffNameLower && stf.name.toLowerCase() === targetStaffNameLower)) {
          if (stf.fotoProfil && String(stf.fotoProfil).trim().indexOf('http') === 0) {
            oldAvatarUrls.push(String(stf.fotoProfil).trim());
          }
        }
      }
      if (payload.remove) {
        var clearedStaff = staffList.map(function (s) {
          if (s.id === targetStaffId || (targetStaffNameLower && s.name.toLowerCase() === targetStaffNameLower)) {
            s.fotoProfil = '';
          }
          return s;
        });
        writeAllStaff(clearedStaff);
        var removedAvatarRes = trashDriveFilesFromUrls(oldAvatarUrls);
        return jsonOut({
          status: 'success',
          action: 'staffAvatarRemoved',
          avatarSupported: true,
          trashSupported: true,
          deletedDriveCount: removedAvatarRes.trashedCount,
          fotoUrl: '',
          message: removedAvatarRes.trashedCount > 0
            ? 'Foto profil berhasil dihapus dari Spreadsheet & Google Drive.'
            : 'Foto profil berhasil dihapus dari Spreadsheet.',
        });
      }
      var avatarUrl = saveBase64ToDrive(
        payload.folderId || DRIVE_FOLDERS.staffProfile,
        payload.fileName || ('Profil_' + String(payload.staffName || 'Pegawai').replace(/\s+/g, '_') + '.jpg'),
        payload.mimeType || 'image/jpeg',
        payload.fotoBase64
      );
      var updatedStaff = staffList.map(function (s) {
        if (s.id === targetStaffId || (targetStaffNameLower && s.name.toLowerCase() === targetStaffNameLower)) {
          s.fotoProfil = avatarUrl;
        }
        return s;
      });
      writeAllStaff(updatedStaff);
      trashDriveFilesFromUrls(oldAvatarUrls);
      return jsonOut({
        status: 'success',
        action: 'staffAvatarUploaded',
        avatarSupported: true,
        fotoUrl: avatarUrl,
        message: 'Foto profil berhasil diunggah ke Google Drive Karyawan & tersimpan di Spreadsheet.',
      });
    }

    if (action === 'uploadBrandLogo') {
      var props = PropertiesService.getScriptProperties();
      var oldBrandLogoUrl = props.getProperty(BRAND_LOGO_PROP_KEY) || '';
      if (payload.remove) {
        props.deleteProperty(BRAND_LOGO_PROP_KEY);
        var logoTrashRes = trashDriveFilesFromUrls(oldBrandLogoUrl ? [oldBrandLogoUrl] : []);
        return jsonOut({
          status: 'success',
          action: 'brandLogoRemoved',
          logoSupported: true,
          trashSupported: true,
          deletedDriveCount: logoTrashRes.trashedCount,
          logoUrl: '',
          message: logoTrashRes.trashedCount > 0
            ? 'Logo yayasan dihapus dari Google Drive & dikembalikan ke ikon bawaan aplikasi.'
            : 'Logo yayasan dikembalikan ke ikon bawaan aplikasi.',
        });
      }
      var logoUrl = saveBase64ToDrive(
        payload.folderId || DRIVE_FOLDERS.staffProfile,
        payload.fileName || ('Logo_Yayasan_Nawasena_' + Date.now() + '.png'),
        payload.mimeType || 'image/png',
        payload.fotoBase64
      );
      props.setProperty(BRAND_LOGO_PROP_KEY, logoUrl);
      if (oldBrandLogoUrl && oldBrandLogoUrl !== logoUrl) {
        trashDriveFilesFromUrls([oldBrandLogoUrl]);
      }
      return jsonOut({
        status: 'success',
        action: 'brandLogoUploaded',
        logoSupported: true,
        logoUrl: logoUrl,
        message: 'Logo yayasan berhasil diunggah ke folder Drive Karyawan & aktif untuk seluruh perangkat.',
      });
    }

    if (action === 'buatLaporan') {
      return handleCreateMonthlyReport(payload.bulan || '', payload.tahun || '');
    }

    if (action === 'deleteDriveFile') {
      var delDriveRes = deleteDriveFileByIdOrUrl(payload.fileId, payload.fileUrl);
      if (payload.rowNumber && payload.columnKey) {
        try {
          var cSheet = getClientsSheet();
          var cHeaders = ensureClientHeaders(cSheet);
          var cHeaderRow = findClientHeaderRow(cSheet) || CLIENT_HEADER_ROW;
          var cMap = getHeaderMap(cHeaders);
          var tRow = Number(payload.rowNumber);
          var cKey = String(payload.columnKey || '').trim();
          if (tRow > cHeaderRow && tRow <= cSheet.getLastRow() && cMap[cKey] !== undefined) {
            cSheet.getRange(tRow, cMap[cKey] + 1).setValue('');
          }
        } catch (errCell) {}
      }
      return jsonOut({
        status: delDriveRes.deleted ? 'success' : 'error',
        deleteDriveSupported: true,
        deleted: delDriveRes.deleted,
        fileId: delDriveRes.fileId,
        method: delDriveRes.method,
        message: delDriveRes.message,
      });
    }

    if (action === 'submitProblemReport') {
      var repSheet = getProblemReportsSheet();
      var screenshotUrl = String(payload.linkScreenshot || '').trim();
      if (payload.screenshotBase64) {
        try {
          screenshotUrl = saveBase64ToDrive(
            DRIVE_FOLDERS.reports,
            payload.screenshotFileName || ('Laporan_Masalah_' + Date.now() + '.jpg'),
            payload.screenshotMimeType || 'image/jpeg',
            payload.screenshotBase64
          );
        } catch (errSs) {
          screenshotUrl = 'Gagal upload screenshot: ' + (errSs && errSs.message ? errSs.message : String(errSs));
        }
      }
      var tanggalJam = String(payload.tanggalJam || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'));
      var namaRep = String(payload.nama || 'Staf').trim();
      var peranRep = String(payload.peran || 'Konselor').trim();
      var layarRep = String(payload.layar || 'Dashboard').trim();
      var perangkatRep = String(payload.perangkat || 'Laptop').trim();
      var masalahRep = String(payload.masalah || '').trim();
      var nextRepRow = Math.max(repSheet.getLastRow(), 1) + 1;
      repSheet.getRange(nextRepRow, 1, 1, PROBLEM_REPORT_HEADERS.length).setValues([[
        tanggalJam,
        namaRep,
        peranRep,
        layarRep,
        perangkatRep,
        masalahRep,
        screenshotUrl,
        'Baru',
        '',
      ]]);
      return jsonOut({
        status: 'success',
        reportsSupported: true,
        report: {
          rowNumber: nextRepRow,
          Tanggal_Jam: tanggalJam,
          Nama: namaRep,
          Peran: peranRep,
          Layar: layarRep,
          Perangkat: perangkatRep,
          Masalah_Yang_Diketik: masalahRep,
          Link_Screenshot: screenshotUrl,
          Status: 'Baru',
          Balasan_Admin: '',
        },
        message: 'Laporanmu sudah dikirim ke Admin. Admin akan hubungi kamu.',
      });
    }

    if (action === 'replyProblemReport') {
      var repSheet2 = getProblemReportsSheet();
      var rNum = Number(payload.rowNumber || 0);
      if (rNum < 2 || rNum > repSheet2.getLastRow()) {
        return jsonOut({ status: 'error', message: 'Baris laporan masalah tidak ditemukan.' });
      }
      var nextStatus = String(payload.status || 'Ditangani').trim() || 'Ditangani';
      var replyText = String(payload.balasanAdmin || '').trim();
      repSheet2.getRange(rNum, 8).setValue(nextStatus);
      repSheet2.getRange(rNum, 9).setValue(replyText);
      return jsonOut({
        status: 'success',
        reportsSupported: true,
        rowNumber: rNum,
        Status: nextStatus,
        Balasan_Admin: replyText,
        message: 'Balasan Admin tersimpan ke tab Laporan_Masalah.',
      });
    }

    if (action === 'resequenceRecords') {
      var resSeq = resequenceClientSheetAndPhotos();
      return jsonOut({
        status: 'success',
        action: 'resequenced',
        resequenceSupported: true,
        updatedRows: resSeq.updatedRows,
        renamedPhotos: resSeq.renamedPhotos,
        message: 'Urutan No., No. 2, No. Rekam Medis & nama file foto Drive selesai dirapikan.',
      });
    }

    if (action === 'syncDrivePhotos') {
      var sSheet = getClientsSheet();
      var sHeaders = ensureClientHeaders(sSheet);
      var sHeaderRow = findClientHeaderRow(sSheet) || CLIENT_HEADER_ROW;
      var sDataStartRow = sHeaderRow + 1;
      var sMap = getHeaderMap(sHeaders);
      var sLastRow = sSheet.getLastRow();
      var updatedPhotoRows = 0;
      if (sLastRow >= sDataStartRow) {
        var sData = sSheet.getRange(sDataStartRow, 1, sLastRow - sHeaderRow, sHeaders.length).getValues();
        var syncCats = [
          { col: 'FOTO KEDATANGAN', folderId: DRIVE_FOLDERS.datang },
          { col: 'FOTO KONSELING', folderId: DRIVE_FOLDERS.konseling },
          { col: 'FOTO KEPULANGAN', folderId: DRIVE_FOLDERS.pulang },
          { col: 'FOTO KTP / SIM / PASPOR', folderId: DRIVE_FOLDERS.ktp },
          { col: 'FOTO KK', folderId: DRIVE_FOLDERS.kk },
        ];
        var folderFiles = {};
        for (var sc = 0; sc < syncCats.length; sc++) {
          folderFiles[syncCats[sc].col] = [];
          try {
            var it = DriveApp.getFolderById(syncCats[sc].folderId).getFiles();
            while (it.hasNext()) {
              var fObj = it.next();
              if (fObj.isTrashed()) continue;
              folderFiles[syncCats[sc].col].push({
                nameLower: fObj.getName().toLowerCase(),
                url: 'https://drive.google.com/file/d/' + fObj.getId() + '/view',
              });
            }
          } catch (errF) {}
        }
        for (var sr = 0; sr < sData.length; sr++) {
          var rowChanged = false;
          var rmKey = String(sData[sr][sMap['NO REKAM MEDIS']] || '').trim().replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase();
          var nmKey = String(sData[sr][sMap['NAMA LENGKAP']] || '').trim().replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase();
          for (var sc2 = 0; sc2 < syncCats.length; sc2++) {
            var colKey = syncCats[sc2].col;
            if (sMap[colKey] === undefined || String(sData[sr][sMap[colKey]] || '').trim()) continue;
            var candidates = folderFiles[colKey] || [];
            for (var fi = 0; fi < candidates.length; fi++) {
              if ((rmKey && candidates[fi].nameLower.indexOf(rmKey) !== -1) || (nmKey && candidates[fi].nameLower.indexOf(nmKey) !== -1)) {
                sData[sr][sMap[colKey]] = candidates[fi].url;
                rowChanged = true;
                break;
              }
            }
          }
          if (rowChanged) updatedPhotoRows++;
        }
        if (updatedPhotoRows > 0) {
          sSheet.getRange(sDataStartRow, 1, sData.length, sHeaders.length).setValues(sData);
        }
      }
      return jsonOut({
        status: 'success',
        updatedCount: updatedPhotoRows,
        message: 'Sinkronisasi foto Drive selesai (' + updatedPhotoRows + ' baris diperbarui).',
      });
    }

    var sheet = getClientsSheet();
    var headers = ensureClientHeaders(sheet);
    var headerRow = findClientHeaderRow(sheet) || CLIENT_HEADER_ROW;
    var dataStartRow = headerRow + 1;
    var map = getHeaderMap(headers);

    if (action === 'delete') {
      var delRow = findTargetRowNumber(sheet, headers, map, payload, dataStartRow);
      if (delRow < dataStartRow) {
        return jsonOut({ status: 'error', message: 'Baris data klien yang akan dihapus tidak ditemukan.' });
      }
      var delRowVals = sheet.getRange(delRow, 1, 1, headers.length).getValues()[0];
      var delPhotoCols = ['FOTO KEDATANGAN', 'FOTO KONSELING', 'FOTO KEPULANGAN', 'FOTO KTP / SIM / PASPOR', 'FOTO KK', 'FOTO'];
      var delPhotoUrls = [];
      for (var dpc = 0; dpc < delPhotoCols.length; dpc++) {
        var dpKey = delPhotoCols[dpc];
        if (map[dpKey] !== undefined) {
          var dpVal = String(delRowVals[map[dpKey]] || '').trim();
          if (dpVal) delPhotoUrls.push(dpVal);
        }
      }
      var delTrashRes = trashDriveFilesFromUrls(delPhotoUrls);
      var delRmVal = map['NO REKAM MEDIS'] !== undefined ? String(delRowVals[map['NO REKAM MEDIS']] || '').trim() : '';
      var delNameVal = String(
        (map['NAMA LENGKAP'] !== undefined ? delRowVals[map['NAMA LENGKAP']] : '') ||
        (map['NAMA SEMENTARA'] !== undefined ? delRowVals[map['NAMA SEMENTARA']] : '') ||
        ''
      ).trim();
      removeServerAdminUploadedClient(delRmVal, delNameVal, delRow);
      sheet.deleteRow(delRow);
      formatClientSheetAppearance(sheet, headers, headerRow);
      refreshDurationSummarySheet();
      try {
        syncAllClientsToTahapanSheet();
      } catch (errSyncDel) {
        Logger.log('Sinkronisasi Tahapan Klien pasca hapus diabaikan: ' + errSyncDel);
      }
      return jsonOut({
        status: 'success',
        action: 'deleted',
        trashSupported: true,
        deletedDriveCount: delTrashRes.trashedCount,
        driveTrashErrors: delTrashRes.errors,
        message: delTrashRes.trashedCount > 0
          ? 'Data klien pada baris ' + delRow + ' & ' + delTrashRes.trashedCount + ' foto Drive terkait berhasil dihapus.'
          : 'Data klien pada baris ' + delRow + ' berhasil dihapus.',
      });
    }

    // Create atau Update Data Klien
    var targetRow = action === 'update' ? findTargetRowNumber(sheet, headers, map, payload, dataStartRow) : 0;
    var existingRowArr = targetRow >= dataStartRow
      ? sheet.getRange(targetRow, 1, 1, headers.length).getValues()[0]
      : new Array(headers.length).join('.').split('.').map(function () { return ''; });

    // FITUR 6 + Undo Kepulangan: kunci kepulangan jika sudah berstatus DIPULANGKAN, kecuali ada aksi cancelDischarge
    var existingStatus = map['STATUS KEPULANGAN'] !== undefined
      ? String(existingRowArr[map['STATUS KEPULANGAN']] || '').trim().toUpperCase()
      : '';
    var existingPulangYmd = map['TANGGAL KEPULANGAN'] !== undefined
      ? formatDateYmd(existingRowArr[map['TANGGAL KEPULANGAN']])
      : '';
    var cancelDischarge = Boolean(payload.cancelDischarge) && targetRow >= dataStartRow;
    var alreadyDischarged = existingStatus === 'DIPULANGKAN' && !cancelDischarge;

    var uploadResult = processPhotoUploads(payload);
    var urls = uploadResult.urls;

    var lockKonselorForStaff = Boolean(payload.lockKonselorForStaff) && targetRow >= dataStartRow;
    var adminLockedCols = {
      'NAMA KONSELOR': true,
      'NAMA SEMENTARA': true,
      'PENJELASAN DARI GRUP': true,
      'TANGGAL KEDATANGAN': true,
      'TANGGAL': true,
      'BULAN': true,
      'SUMBER PASIEN': true,
      'SUMBER BIAYA': true,
      'NO REKAM MEDIS': true,
      'MODE NO RM': true,
      'L/P': true,
      'TANGGAL SEHARUSNYA PULANG': true,
      'JUMLAH HARI SEHARUSNYA': true,
    };

    var rowOut = existingRowArr.slice();
    for (var k = 0; k < headers.length; k++) {
      var hKey = headers[k];
      if (!hKey) continue;
      if (alreadyDischarged && (
        hKey === 'STATUS KEPULANGAN' ||
        hKey === 'TANGGAL KEPULANGAN' ||
        hKey === '28 HARI' ||
        hKey === '23 HARI' ||
        hKey === 'LAMA PERAWATAN' ||
        hKey === 'JML PULANG' ||
        hKey === 'ALASAN PULANG' ||
        hKey === 'CATATAN KEPULANGAN'
      )) {
        continue; // Pertahankan nilai kepulangan yang sudah dikunci
      }
      if (lockKonselorForStaff && adminLockedCols[hKey] && String(existingRowArr[k] || '').trim() !== '') {
        continue; // Pertahankan kolom pilihan Admin & Konselor saat diubah oleh akun Staf
      }
      if (Boolean(payload.lockAsstForStaff) && targetRow >= dataStartRow && hKey === 'ASST. KONSELOR' && String(existingRowArr[k] || '').trim() !== '') {
        continue; // Pertahankan pilihan Asisten saat diedit oleh akun Asisten
      }
      if (Object.prototype.hasOwnProperty.call(payload, hKey) && payload[hKey] !== undefined) {
        rowOut[k] = payload[hKey];
      }
    }

    if (map['MODE NO RM'] !== undefined && !lockKonselorForStaff) {
      var incomingRmMode = String(
        payload['MODE NO RM'] || payload.rmMode || (payload.isRmManual ? 'MANUAL' : '')
      ).trim().toUpperCase();
      if (incomingRmMode === 'MANUAL' || incomingRmMode === 'AUTO') {
        rowOut[map['MODE NO RM']] = incomingRmMode;
      } else if (!String(rowOut[map['MODE NO RM']] || '').trim()) {
        rowOut[map['MODE NO RM']] = 'AUTO';
      }
    }

    if (cancelDischarge) {
      if (map['STATUS KEPULANGAN'] !== undefined) rowOut[map['STATUS KEPULANGAN']] = '';
      if (map['TANGGAL KEPULANGAN'] !== undefined) rowOut[map['TANGGAL KEPULANGAN']] = '';
      if (map['28 HARI'] !== undefined) rowOut[map['28 HARI']] = '';
      if (map['23 HARI'] !== undefined) rowOut[map['23 HARI']] = '';
      if (map['LAMA PERAWATAN'] !== undefined) rowOut[map['LAMA PERAWATAN']] = '';
      if (map['JML PULANG'] !== undefined) rowOut[map['JML PULANG']] = '';
      if (map['ALASAN PULANG'] !== undefined) rowOut[map['ALASAN PULANG']] = '';
      if (map['CATATAN KEPULANGAN'] !== undefined) rowOut[map['CATATAN KEPULANGAN']] = '';
    }

    // Set URL foto hasil upload ke kolom masing-masing
    if (map['FOTO KEDATANGAN'] !== undefined && urls.datang) rowOut[map['FOTO KEDATANGAN']] = urls.datang;
    if (map['FOTO KONSELING'] !== undefined && urls.konseling) rowOut[map['FOTO KONSELING']] = urls.konseling;
    if (map['FOTO KEPULANGAN'] !== undefined && urls.pulang) rowOut[map['FOTO KEPULANGAN']] = urls.pulang;
    if (map['FOTO KTP / SIM / PASPOR'] !== undefined && urls.ktp) rowOut[map['FOTO KTP / SIM / PASPOR']] = urls.ktp;
    if (map['FOTO KK'] !== undefined && urls.kk) rowOut[map['FOTO KK']] = urls.kk;

    var finalDatangUrl = map['FOTO KEDATANGAN'] !== undefined ? String(rowOut[map['FOTO KEDATANGAN']] || '').trim() : '';
    var finalKonselingUrl = map['FOTO KONSELING'] !== undefined ? String(rowOut[map['FOTO KONSELING']] || '').trim() : '';
    var finalPulangUrl = map['FOTO KEPULANGAN'] !== undefined ? String(rowOut[map['FOTO KEPULANGAN']] || '').trim() : '';
    var legacyFotos = [];
    if (finalDatangUrl) legacyFotos.push('Foto Kedatangan: ' + finalDatangUrl);
    if (finalKonselingUrl) legacyFotos.push('Foto Konseling: ' + finalKonselingUrl);
    if (finalPulangUrl) legacyFotos.push('Foto Kepulangan: ' + finalPulangUrl);
    if (map['FOTO'] !== undefined) {
      rowOut[map['FOTO']] = legacyFotos.join(' | ');
    }

    // Hapus file Google Drive yang tautannya dikosongkan / diganti pada update ini
    var photoCheckCols = ['FOTO KEDATANGAN', 'FOTO KONSELING', 'FOTO KEPULANGAN', 'FOTO KTP / SIM / PASPOR', 'FOTO KK'];
    var remainingDriveIds = {};
    for (var rc = 0; rc < photoCheckCols.length; rc++) {
      var rcKey = photoCheckCols[rc];
      if (map[rcKey] === undefined) continue;
      var remIds = extractDriveFileIdsFromText(rowOut[map[rcKey]]);
      for (var ri = 0; ri < remIds.length; ri++) {
        remainingDriveIds[remIds[ri]] = true;
      }
    }
    var urlsToTrash = [];
    if (targetRow >= dataStartRow) {
      for (var oc = 0; oc < photoCheckCols.length; oc++) {
        var ocKey = photoCheckCols[oc];
        if (map[ocKey] === undefined) continue;
        var prevVal = String(existingRowArr[map[ocKey]] || '').trim();
        if (!prevVal) continue;
        var prevIds = extractDriveFileIdsFromText(prevVal);
        for (var pi = 0; pi < prevIds.length; pi++) {
          if (!remainingDriveIds[prevIds[pi]]) {
            urlsToTrash.push('https://drive.google.com/file/d/' + prevIds[pi] + '/view');
          }
        }
      }
    }
    if (Array.isArray(payload.deletedPhotoUrls)) {
      for (var du = 0; du < payload.deletedPhotoUrls.length; du++) {
        var delUrlStr = String(payload.deletedPhotoUrls[du] || '').trim();
        if (!delUrlStr) continue;
        var delIds = extractDriveFileIdsFromText(delUrlStr);
        for (var di = 0; di < delIds.length; di++) {
          if (!remainingDriveIds[delIds[di]]) {
            urlsToTrash.push('https://drive.google.com/file/d/' + delIds[di] + '/view');
          }
        }
      }
    }
    var clientTrashRes = trashDriveFilesFromUrls(urlsToTrash);

    // Hitung otomatis JUMLAH HARI SEHARUSNYA (Jumlah Hari Rekomendasi) bila Tgl Rekomendasi Pulang diisi
    var arrivalYmd = formatDateYmd(rowOut[map['TANGGAL KEDATANGAN']] || rowOut[map['TANGGAL']]);
    var expectedEndYmd = map['TANGGAL SEHARUSNYA PULANG'] !== undefined
      ? formatDateYmd(rowOut[map['TANGGAL SEHARUSNYA PULANG']])
      : '';
    if (map['JUMLAH HARI SEHARUSNYA'] !== undefined) {
      if (arrivalYmd && expectedEndYmd) {
        var expectedDays = calcDaysBetweenYmd(arrivalYmd, expectedEndYmd);
        if (expectedDays !== null) {
          rowOut[map['JUMLAH HARI SEHARUSNYA']] = expectedDays + ' Hari';
        }
      } else if (!expectedEndYmd) {
        rowOut[map['JUMLAH HARI SEHARUSNYA']] = '';
      }
    }

    // Sinkronkan LAMA PERAWATAN, JML PULANG (Jumlah Hari Efektif) & 23 HARI
    var actualPulangYmd = map['TANGGAL KEPULANGAN'] !== undefined
      ? formatDateYmd(rowOut[map['TANGGAL KEPULANGAN']])
      : '';
    if (!cancelDischarge && !alreadyDischarged && arrivalYmd && actualPulangYmd) {
      var effectiveDays = calcDaysBetweenYmd(arrivalYmd, actualPulangYmd);
      if (effectiveDays !== null) {
        if (map['LAMA PERAWATAN'] !== undefined && !String(rowOut[map['LAMA PERAWATAN']] || '').trim()) {
          rowOut[map['LAMA PERAWATAN']] = effectiveDays + ' Hari';
        }
        if (map['JML PULANG'] !== undefined && map['LAMA PERAWATAN'] !== undefined) {
          rowOut[map['JML PULANG']] = rowOut[map['LAMA PERAWATAN']];
        }
      }
    }

    // Pastikan aturan 28 Hari (<28: X/28, >=28: kosong) & status DIPULANGKAN tetap konsisten
    if (alreadyDischarged && map['STATUS KEPULANGAN'] !== undefined) {
      rowOut[map['STATUS KEPULANGAN']] = 'DIPULANGKAN';
    } else if (!cancelDischarge && map['STATUS KEPULANGAN'] !== undefined && String(rowOut[map['STATUS KEPULANGAN']] || '').trim().toUpperCase() === 'DIPULANGKAN') {
      var c28Final = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
      if (arrivalYmd && actualPulangYmd && c28Final !== undefined) {
        rowOut[c28Final] = calc23HariString(arrivalYmd, actualPulangYmd);
      }
    }

    var preSaveOldRm = (targetRow >= dataStartRow && map['NO REKAM MEDIS'] !== undefined)
      ? String(existingRowArr[map['NO REKAM MEDIS']] || '').trim()
      : '';
    var postSaveNewRm = map['NO REKAM MEDIS'] !== undefined ? String(rowOut[map['NO REKAM MEDIS']] || '').trim() : '';
    var saveRmRenameMap = {};
    if (preSaveOldRm && postSaveNewRm && normalizeTahapanRmKey(preSaveOldRm) !== normalizeTahapanRmKey(postSaveNewRm)) {
      saveRmRenameMap[preSaveOldRm] = postSaveNewRm;
    }

    var wasCreatedRow = targetRow < dataStartRow;
    if (targetRow >= dataStartRow) {
      if (map['NO REKAM MEDIS'] !== undefined) {
        sheet.getRange(targetRow, map['NO REKAM MEDIS'] + 1).setNumberFormat('@');
      }
      sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowOut]);
    } else {
      var insertRow = Math.max(sheet.getLastRow(), headerRow) + 1;
      if (map['NO REKAM MEDIS'] !== undefined) {
        sheet.getRange(insertRow, map['NO REKAM MEDIS'] + 1).setNumberFormat('@');
      }
      sheet.getRange(insertRow, 1, 1, headers.length).setValues([rowOut]);
      targetRow = insertRow;
    }

    var finalStatusUpper = map['STATUS KEPULANGAN'] !== undefined
      ? String(rowOut[map['STATUS KEPULANGAN']] || '').trim().toUpperCase()
      : '';
    var notifRmForProp = map['NO REKAM MEDIS'] !== undefined ? String(rowOut[map['NO REKAM MEDIS']] || '').trim() : '';
    var notifNameForProp = String(
      (map['NAMA LENGKAP'] !== undefined ? rowOut[map['NAMA LENGKAP']] : '') ||
      (map['NAMA SEMENTARA'] !== undefined ? rowOut[map['NAMA SEMENTARA']] : '') ||
      ''
    ).trim();
    var notifSementaraForProp = map['NAMA SEMENTARA'] !== undefined ? String(rowOut[map['NAMA SEMENTARA']] || '').trim() : '';

    if (wasCreatedRow && Boolean(payload.createdByAdmin) && finalStatusUpper !== 'DIPULANGKAN' && !actualPulangYmd) {
      recordServerAdminUploadedClient({
        noRekamMedis: notifRmForProp,
        namaLengkap: notifNameForProp,
        namaSementara: notifSementaraForProp,
        tanggalKedatangan: arrivalYmd,
        rowNumber: targetRow,
        source: String(payload.uploadSource || 'form'),
        uploadedAt: new Date().toISOString(),
      });
    } else if (finalStatusUpper === 'DIPULANGKAN' || Boolean(actualPulangYmd)) {
      removeServerAdminUploadedClient(notifRmForProp, notifNameForProp, targetRow);
    }

    if (cancelDischarge) {
      removeDischargeNotification(
        map['NO REKAM MEDIS'] !== undefined ? rowOut[map['NO REKAM MEDIS']] : '',
        map['NAMA LENGKAP'] !== undefined ? rowOut[map['NAMA LENGKAP']] : (map['NAMA SEMENTARA'] !== undefined ? rowOut[map['NAMA SEMENTARA']] : ''),
        targetRow
      );
    } else if (!alreadyDischarged && !existingPulangYmd && (finalStatusUpper === 'DIPULANGKAN' || Boolean(actualPulangYmd))) {
      var notifDays = (arrivalYmd && actualPulangYmd) ? calcDaysBetweenYmd(arrivalYmd, actualPulangYmd) : null;
      var notifName = String(
        (map['NAMA LENGKAP'] !== undefined ? rowOut[map['NAMA LENGKAP']] : '') ||
        (map['NAMA SEMENTARA'] !== undefined ? rowOut[map['NAMA SEMENTARA']] : '') ||
        'Klien'
      ).trim();
      var notifRm = map['NO REKAM MEDIS'] !== undefined ? String(rowOut[map['NO REKAM MEDIS']] || '').trim() : '';
      var notifKonselor = map['NAMA KONSELOR'] !== undefined ? String(rowOut[map['NAMA KONSELOR']] || '').trim() : '';
      var notifLama = map['LAMA PERAWATAN'] !== undefined ? String(rowOut[map['LAMA PERAWATAN']] || '').trim() : '';
      var c28Ntf = map['28 HARI'] !== undefined ? map['28 HARI'] : map['23 HARI'];
      var notif23 = c28Ntf !== undefined ? String(rowOut[c28Ntf] || '').trim() : '';
      recordDischargeNotification({
        id: 'dchg-' + Date.now() + '-' + Math.floor(Math.random() * 10000),
        clientName: notifName,
        noRekamMedis: notifRm,
        tanggalKedatangan: arrivalYmd,
        tanggalKepulangan: actualPulangYmd,
        lamaPerawatan: notifLama || (notifDays !== null ? notifDays + ' Hari' : ''),
        status23Hari: notif23 || (notifDays !== null && notifDays < 28 ? notifDays + '/28' : ''),
        daysCount: notifDays,
        konselorName: notifKonselor,
        dischargedById: String(payload.dischargedById || payload.createdById || '').trim(),
        dischargedByName: String(payload.dischargedByName || payload.createdByName || notifKonselor || 'Konselor').trim(),
        rowNumber: targetRow,
        createdAt: new Date().toISOString(),
      });
    }

    var seqSummary = { updatedRows: 0, renamedPhotos: 0 };
    if (!payload.skipResequence) {
      seqSummary = resequenceClientSheetAndPhotos(saveRmRenameMap);
    } else {
      formatClientSheetAppearance(sheet, headers, headerRow);
      refreshDurationSummarySheet();
      try {
        syncAllClientsToTahapanSheet(saveRmRenameMap);
      } catch (errThpMain) {
        // Jangan gagalkan penyimpanan utama
      }
    }

    var photoErrorList = uploadResult.photoErrors || [];
    var trashErrorsList = (typeof clientTrashRes !== 'undefined' && clientTrashRes.errors) ? clientTrashRes.errors : [];
    var deletedDriveCount = (typeof clientTrashRes !== 'undefined' && clientTrashRes.trashedCount) ? clientTrashRes.trashedCount : 0;
    var warningParts = [];
    if (photoErrorList.length > 0) {
      warningParts.push('Sebagian foto gagal masuk ke Google Drive: ' + photoErrorList.join('; '));
    }
    if (trashErrorsList.length > 0) {
      warningParts.push('Sebagian file Drive lama gagal dihapus: ' + trashErrorsList.join('; '));
    }
    var warningMsg = warningParts.join(' | ');

    return jsonOut({
      status: 'success',
      action: targetRow >= dataStartRow && action === 'update' ? 'updated' : 'created',
      rowNumber: targetRow,
      fotoKedatanganUrl: urls.datang || '',
      fotoKonselingUrl: urls.konseling || '',
      fotoKepulanganUrl: urls.pulang || '',
      fotoKtpUrl: urls.ktp || '',
      fotoKkUrl: urls.kk || '',
      photoErrors: photoErrorList,
      trashSupported: true,
      deletedDriveCount: deletedDriveCount,
      driveTrashErrors: trashErrorsList,
      warning: warningMsg || undefined,
      resequencedCount: seqSummary.updatedRows,
      renamedPhotosCount: seqSummary.renamedPhotos,
      message: 'Data klien berhasil disimpan ke Google Spreadsheet.',
    });
  } catch (err) {
    return jsonOut({
      status: 'error',
      message: err && err.message ? err.message : String(err),
    });
  } finally {
    lock.releaseLock();
  }
}
