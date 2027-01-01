/**
 * Skrip Tambahan Mandiri: Buat & Perbarui Sheet "Tahapan Klien" BEBAS ERROR
 * -------------------------------------------------------------------
 * - Kolom A–H diisi NILAI ASLI langsung dari "Data Klien" (termasuk Total Hari & Assist),
 *   sehingga 100% bebas tulisan #ERROR! / #REF! / #VALUE! / #N/A.
 * - Kolom X–Z menampilkan TANGGAL BATAS MAKSIMAL otomatis dari Tgl Kedatangan:
 *     X: Batas Asesmen (+3 hari)
 *     Y: Batas URICA & WHOQOL Ke-1 (+7 hari)
 *     Z: Batas URICA & WHOQOL Ke-2 (+21 hari)
 * - Catatan (note) pada sel Asesmen, URICA & WHOQOL Ke-1, dan URICA & WHOQOL Ke-2
 *   juga menampilkan batas tanggal maksimalnya.
 * - Warna centang otomatis (hijau = sesuai / dalam jangka waktu, merah = lewat batas).
 * - Kolom I–W (tanggal pelaksanaan & centang yang sudah diisi) tidak pernah terhapus saat dijalankan ulang.
 */

var TK_SPREADSHEET_ID = ''; // Opsional: kosongkan jika dijalankan dari Ekstensi -> Apps Script di dalam Spreadsheet.
var TK_SHEET_NAME = 'Tahapan Klien';
var TK_CLIENTS_SHEET_NAME = 'Data Klien';

var TK_HEADERS = [
  'No',
  'Nama',
  'RM',
  'Konselor',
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

var TK_DEADLINE_HEADERS = [
  'Batas Asesmen (+3 hr)',
  'Batas URICA & WHOQOL Ke-1 (+7 hr)',
  'Batas URICA & WHOQOL Ke-2 (+21 hr)',
];

var TK_TOTAL_COLS = 26; // A–Z
var TK_DATE_COLS = [5, 6, 8, 10, 12, 14, 16, 18, 20, 22]; // E, F, H, J, L, N, P, R, T, V
var TK_CHECK_COLS = [9, 11, 13, 15, 17, 19, 21, 23]; // I, K, M, O, Q, S, U, W

var TK_STAGE_RULES = [
  { dateCol: 8, checkCol: 9, offsetDays: 0, label: 'Assist' },
  { dateCol: 10, checkCol: 11, offsetDays: 3, label: 'Asesmen', showNote: true },
  { dateCol: 12, checkCol: 13, offsetDays: 7, label: 'Rencana Terapi Ke-1' },
  { dateCol: 14, checkCol: 15, offsetDays: 7, label: 'Konseling Ke-1' },
  { dateCol: 16, checkCol: 17, offsetDays: 7, label: 'URICA & WHOQOL Ke-1', showNote: true },
  { dateCol: 18, checkCol: 19, offsetDays: 21, label: 'Rencana Terapi Ke-2' },
  { dateCol: 20, checkCol: 21, offsetDays: 21, label: 'Konseling Ke-2' },
  { dateCol: 22, checkCol: 23, offsetDays: 21, label: 'URICA & WHOQOL Ke-2', showNote: true },
];

function tkNormalizeRm(rm) {
  return String(rm || '').replace(/\s+/g, ' ').trim().toUpperCase();
}

function tkParseDateObj(val) {
  if (val === '' || val === null || val === undefined) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return new Date(val.getFullYear(), val.getMonth(), val.getDate(), 12, 0, 0);
  }
  var s = String(val || '').trim();
  if (!s || /^#/.test(s)) return '';
  var ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0);
  }
  var dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 12, 0, 0);
  }
  var d = new Date(s);
  if (!isNaN(d.getTime())) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  }
  return '';
}

function tkToYmd(val) {
  var d = tkParseDateObj(val);
  if (!d) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function tkAddDaysYmd(ymd, days) {
  if (!ymd) return '';
  var m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  var dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  dt.setDate(dt.getDate() + Number(days || 0));
  return Utilities.formatDate(dt, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function tkYmdToDmy(ymd) {
  if (!ymd) return '';
  var m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return m[3] + '/' + m[2] + '/' + m[1];
}

function tkDiffDays(startYmd, endYmd) {
  if (!startYmd || !endYmd) return '';
  var p1 = startYmd.split('-');
  var p2 = endYmd.split('-');
  var d1 = new Date(Number(p1[0]), Number(p1[1]) - 1, Number(p1[2]));
  var d2 = new Date(Number(p2[0]), Number(p2[1]) - 1, Number(p2[2]));
  var diff = Math.round((d2.getTime() - d1.getTime()) / 86400000);
  return (isNaN(diff) || diff < 0) ? '' : diff;
}

function tkFindSheet(ss, name) {
  var target = String(name || '').trim().toLowerCase();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().trim().toLowerCase() === target) return sheets[i];
  }
  return null;
}

function tkApplyDeadlinesAndColors(sheet, startRow, endRow) {
  if (!sheet || endRow < startRow) return;
  var numRows = endRow - startRow + 1;
  var grid = sheet.getRange(startRow, 1, numRows, TK_HEADERS.length).getValues();
  var todayYmd = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var dlMatrix = [];

  for (var i = 0; i < numRows; i++) {
    var rNum = startRow + i;
    var row = grid[i];
    var arrivalYmd = tkToYmd(row[4]);

    var d3 = arrivalYmd ? tkAddDaysYmd(arrivalYmd, 3) : '';
    var d7 = arrivalYmd ? tkAddDaysYmd(arrivalYmd, 7) : '';
    var d21 = arrivalYmd ? tkAddDaysYmd(arrivalYmd, 21) : '';
    dlMatrix.push([
      d3 ? tkParseDateObj(d3) : '',
      d7 ? tkParseDateObj(d7) : '',
      d21 ? tkParseDateObj(d21) : '',
    ]);

    for (var s = 0; s < TK_STAGE_RULES.length; s++) {
      var rule = TK_STAGE_RULES[s];
      var rawCheck = row[rule.checkCol - 1];
      var isChecked = rawCheck === true || String(rawCheck || '').trim().toUpperCase() === 'TRUE';
      var execYmd = tkToYmd(row[rule.dateCol - 1]);
      var limitYmd = arrivalYmd ? tkAddDaysYmd(arrivalYmd, rule.offsetDays) : '';

      var checkCell = sheet.getRange(rNum, rule.checkCol);
      if (rule.offsetDays === 0 && arrivalYmd) {
        // Assist otomatis tercatat sama dengan Tgl Kedatangan & langsung tercentang hijau
        sheet.getRange(rNum, rule.dateCol).setValue(tkParseDateObj(arrivalYmd)).setNumberFormat('dd/mm/yyyy');
        checkCell.setValue(true).setBackground('#DCFCE7').setFontColor('#15803D');
        isChecked = true;
      } else if (isChecked) {
        var cmpYmd = execYmd || todayYmd;
        if (!limitYmd || cmpYmd <= limitYmd) {
          checkCell.setBackground('#DCFCE7').setFontColor('#15803D'); // Hijau: tepat waktu
        } else {
          checkCell.setBackground('#FEE2E2').setFontColor('#B91C1C'); // Merah: lewat batas
        }
      } else {
        checkCell.setBackground('#FFFFFF').setFontColor('#334155');
      }

      if (rule.showNote) {
        var dateCell = sheet.getRange(rNum, rule.dateCol);
        if (limitYmd) {
          if (!execYmd && !isChecked) {
            dateCell.setValue(tkParseDateObj(limitYmd)).setNumberFormat('dd/mm/yyyy');
          }
          if (isChecked) {
            dateCell.setFontColor('#1E293B').setFontStyle('normal');
          } else {
            dateCell.setFontColor('#5B21B6').setFontStyle('italic');
          }
          dateCell.setNote('Batas maksimal ' + rule.label + ': ' + tkYmdToDmy(limitYmd) + ' (+' + rule.offsetDays + ' hari sejak kedatangan)');
        } else {
          dateCell.clearNote();
        }
      }
    }
  }

  var dlRange = sheet.getRange(startRow, 24, numRows, 3);
  dlRange.setValues(dlMatrix);
  dlRange.setNumberFormat('dd/mm/yyyy');
  dlRange.setHorizontalAlignment('center');
  dlRange.setBackground('#F5F3FF');
  dlRange.setFontColor('#5B21B6');
}

function buatSheetTahapanKlienMandiri() {
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {}
  if (!ss && TK_SPREADSHEET_ID && String(TK_SPREADSHEET_ID).trim()) {
    ss = SpreadsheetApp.openById(String(TK_SPREADSHEET_ID).trim());
  }
  if (!ss) {
    throw new Error('Spreadsheet tidak ditemukan. Buka Ekstensi -> Apps Script di dalam Google Spreadsheet Anda, atau isi TK_SPREADSHEET_ID.');
  }

  var tSheet = tkFindSheet(ss, TK_SHEET_NAME);
  var isNew = false;
  if (!tSheet) {
    tSheet = ss.insertSheet(TK_SHEET_NAME);
    isNew = true;
  }

  if (tSheet.getMaxColumns() < TK_TOTAL_COLS) {
    tSheet.insertColumnsAfter(tSheet.getMaxColumns(), TK_TOTAL_COLS - tSheet.getMaxColumns());
  }
  if (tSheet.getMaxRows() < 2) {
    tSheet.insertRowsAfter(tSheet.getMaxRows(), 2 - tSheet.getMaxRows());
  }

  var mainHeaderRange = tSheet.getRange(1, 1, 1, TK_HEADERS.length);
  mainHeaderRange.setValues([TK_HEADERS]);
  mainHeaderRange.setFontWeight('bold');
  mainHeaderRange.setBackground('#5E217A');
  mainHeaderRange.setFontColor('#FFFFFF');
  mainHeaderRange.setHorizontalAlignment('center');
  mainHeaderRange.setVerticalAlignment('middle');
  mainHeaderRange.setWrap(true);

  var dlHeaderRange = tSheet.getRange(1, TK_HEADERS.length + 1, 1, TK_DEADLINE_HEADERS.length);
  dlHeaderRange.setValues([TK_DEADLINE_HEADERS]);
  dlHeaderRange.setFontWeight('bold');
  dlHeaderRange.setBackground('#6D28D9');
  dlHeaderRange.setFontColor('#FFFFFF');
  dlHeaderRange.setHorizontalAlignment('center');
  dlHeaderRange.setVerticalAlignment('middle');
  dlHeaderRange.setWrap(true);

  tSheet.setRowHeight(1, 44);
  tSheet.setFrozenRows(1);

  if (isNew) {
    var widths = [48, 190, 145, 140, 118, 118, 86, 110, 38, 122, 38, 125, 38, 115, 38, 138, 38, 125, 38, 115, 38, 138, 38, 135, 150, 150];
    for (var w = 0; w < widths.length; w++) {
      tSheet.setColumnWidth(w + 1, widths[w]);
    }
  }

  var cSheet = tkFindSheet(ss, TK_CLIENTS_SHEET_NAME);
  if (!cSheet) {
    var allSheets = ss.getSheets();
    for (var si = 0; si < allSheets.length; si++) {
      var cand = allSheets[si];
      var candName = cand.getName().trim().toLowerCase();
      if (candName === TK_SHEET_NAME.toLowerCase() || candName === 'log_antrian' || candName === 'data karyawan') continue;
      var candLr = cand.getLastRow();
      var candLc = cand.getLastColumn();
      if (candLr > 0 && candLc > 0) {
        var candGrid = cand.getRange(1, 1, Math.min(10, candLr), candLc).getValues();
        for (var cg = 0; cg < candGrid.length; cg++) {
          var candUp = candGrid[cg].map(function (c) { return String(c || '').replace(/\s+/g, ' ').trim().toUpperCase(); });
          if (candUp.indexOf('NO REKAM MEDIS') !== -1) {
            cSheet = cand;
            break;
          }
        }
      }
      if (cSheet) break;
    }
  }
  if (!cSheet) {
    throw new Error('Sheet "' + TK_CLIENTS_SHEET_NAME + '" (dengan kolom NO REKAM MEDIS) tidak ditemukan.');
  }

  var cLastRow = cSheet.getLastRow();
  var cLastCol = Math.max(1, cSheet.getLastColumn());
  var headerRowIdx = 3;
  if (cLastRow > 0) {
    var scanRows = Math.min(10, cLastRow);
    var topVals = cSheet.getRange(1, 1, scanRows, cLastCol).getValues();
    for (var sr = 0; sr < topVals.length; sr++) {
      var joined = topVals[sr].map(function (c) { return String(c || '').replace(/\s+/g, ' ').trim().toUpperCase(); });
      if (joined.indexOf('NO REKAM MEDIS') !== -1 || joined.indexOf('NAMA LENGKAP') !== -1) {
        headerRowIdx = sr + 1;
        break;
      }
    }
  }

  var cHeaders = cSheet.getRange(headerRowIdx, 1, 1, cLastCol).getValues()[0].map(function (h) {
    return String(h || '').replace(/\s+/g, ' ').trim().toUpperCase();
  });
  var cMap = {};
  for (var hi = 0; hi < cHeaders.length; hi++) {
    if (cHeaders[hi] && cMap[cHeaders[hi]] === undefined) cMap[cHeaders[hi]] = hi;
  }
  if (cMap['NO REKAM MEDIS'] === undefined) {
    throw new Error('Kolom "NO REKAM MEDIS" tidak ditemukan di sheet "' + cSheet.getName() + '".');
  }

  var clients = [];
  var clientByRm = {};
  if (cLastRow > headerRowIdx) {
    var startDataRow = headerRowIdx + 1;
    var cValues = cSheet.getRange(startDataRow, 1, cLastRow - headerRowIdx, cLastCol).getValues();
    for (var ri = 0; ri < cValues.length; ri++) {
      var row = cValues[ri];
      var rmRaw = String(row[cMap['NO REKAM MEDIS']] || '').trim();
      var rmKey = tkNormalizeRm(rmRaw);
      if (!rmKey || clientByRm[rmKey]) continue;

      var namaLengkap = cMap['NAMA LENGKAP'] !== undefined ? String(row[cMap['NAMA LENGKAP']] || '').trim() : '';
      var namaSem = cMap['NAMA SEMENTARA'] !== undefined ? String(row[cMap['NAMA SEMENTARA']] || '').trim() : '';
      var konselor = cMap['NAMA KONSELOR'] !== undefined ? String(row[cMap['NAMA KONSELOR']] || '').trim() : '';
      var datangIdx = cMap['TANGGAL KEDATANGAN'] !== undefined ? cMap['TANGGAL KEDATANGAN'] : cMap['TANGGAL'];
      var datangObj = datangIdx !== undefined ? tkParseDateObj(row[datangIdx]) : '';
      var pulangObj = cMap['TANGGAL KEPULANGAN'] !== undefined ? tkParseDateObj(row[cMap['TANGGAL KEPULANGAN']]) : '';

      var rec = {
        rmKey: rmKey,
        rm: rmRaw,
        nama: namaLengkap || namaSem || '',
        konselor: konselor,
        datang: datangObj,
        pulang: pulangObj,
      };
      clientByRm[rmKey] = rec;
      clients.push(rec);
    }
  }

  var tLastRow = tSheet.getLastRow();
  var existingByRm = {};
  if (tLastRow >= 2) {
    var exRms = tSheet.getRange(2, 3, tLastRow - 1, 1).getValues();
    for (var ei = 0; ei < exRms.length; ei++) {
      var k = tkNormalizeRm(exRms[ei][0]);
      if (k && existingByRm[k] === undefined) existingByRm[k] = ei;
    }
  }

  var toAppend = [];
  for (var ci = 0; ci < clients.length; ci++) {
    if (existingByRm[clients[ci].rmKey] === undefined) {
      toAppend.push(clients[ci]);
    }
  }

  if (toAppend.length > 0) {
    var appendStart = Math.max(tSheet.getLastRow(), 1) + 1;
    if (tSheet.getMaxRows() < appendStart + toAppend.length - 1) {
      tSheet.insertRowsAfter(tSheet.getMaxRows(), appendStart + toAppend.length - 1 - tSheet.getMaxRows());
    }
    var plainOut = [];
    for (var ai = 0; ai < toAppend.length; ai++) {
      var it = toAppend[ai];
      var hasDat = Boolean(it.datang);
      plainOut.push([
        '', it.nama, it.rm, it.konselor, it.datang, it.pulang, '', it.datang,
        hasDat, '', false, '', false, '', false, '', false, '', false, '', false, '', false,
      ]);
    }
    tSheet.getRange(appendStart, 1, plainOut.length, TK_HEADERS.length).setValues(plainOut);
  }

  var finalLastRow = tSheet.getLastRow();
  if (finalLastRow >= 2) {
    var totalRows = finalLastRow - 1;
    var ahRange = tSheet.getRange(2, 1, totalRows, 8);
    var ahVals = ahRange.getValues();
    var ahFormulas = ahRange.getFormulas();

    var nextAh = [];
    var seq = 1;

    for (var fi = 0; fi < totalRows; fi++) {
      var cur = afSafeRow(ahVals[fi]);
      var rmCell = String(cur[2] || '').trim();
      var rmKey2 = tkNormalizeRm(rmCell);
      var src = rmKey2 ? clientByRm[rmKey2] : null;

      var fNama = '';
      var fRm = rmCell;
      var fKons = '';
      var fDat = '';
      var fPul = '';

      if (src) {
        fNama = src.nama;
        fRm = src.rm;
        fKons = src.konselor;
        fDat = src.datang;
        fPul = src.pulang;
      } else if (rmCell || (String(cur[1] || '').trim() && !/^#/.test(String(cur[1] || '')))) {
        fNama = /^#/.test(String(cur[1] || '')) ? '' : cur[1];
        fKons = /^#/.test(String(cur[3] || '')) ? '' : cur[3];
        fDat = /^#/.test(String(cur[4] || '')) ? '' : tkParseDateObj(cur[4]);
        fPul = /^#/.test(String(cur[5] || '')) ? '' : tkParseDateObj(cur[5]);
      }

      var hasClient = Boolean(fRm || fNama);
      var totalHariVal = tkDiffDays(tkToYmd(fDat), tkToYmd(fPul));

      // Kolom H (Assist): ganti rumus/error dengan Tgl Kedatangan valid.
      var curH = cur[7];
      var curHFormula = ahFormulas[fi][7];
      var curHStr = String(curH || '').trim();
      var isHErr = /^#(ERROR|REF|NAME|VALUE|N\/A|DIV)/i.test(curHStr);
      var assistVal = (!curHFormula && !isHErr && curHStr !== '')
        ? (tkParseDateObj(curH) || fDat || '')
        : (fDat || '');

      if (hasClient) {
        nextAh.push([seq++, fNama, fRm, fKons, fDat, fPul, totalHariVal, assistVal]);
      } else {
        nextAh.push(['', '', '', '', '', '', '', '']);
      }
    }

    ahRange.setValues(nextAh);
    tSheet.getRange(2, 7, totalRows, 1).setNumberFormat('0');

    for (var di = 0; di < TK_DATE_COLS.length; di++) {
      tSheet.getRange(2, TK_DATE_COLS[di], totalRows, 1).setNumberFormat('dd/mm/yyyy');
    }
    for (var cki = 0; cki < TK_CHECK_COLS.length; cki++) {
      var rng = tSheet.getRange(2, TK_CHECK_COLS[cki], totalRows, 1);
      var dvs = rng.getDataValidations();
      var missing = false;
      for (var dvi = 0; dvi < dvs.length; dvi++) {
        var rObj = dvs[dvi][0];
        if (!rObj || rObj.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.CHECKBOX) {
          missing = true;
          break;
        }
      }
      if (missing) {
        rng.insertCheckboxes();
        rng.setHorizontalAlignment('center');
      }
    }

    tkApplyDeadlinesAndColors(tSheet, 2, finalLastRow);
  }

  var msg = 'Selesai! Total Hari & Assist bebas error, batas tanggal (X–Z) terisi, dan warna centang hijau/merah aktif. Total klien: ' + clients.length + '.';
  Logger.log(msg);
  try {
    ss.setActiveSheet(tSheet);
    ss.toast(msg, 'Tahapan Klien', 6);
  } catch (e) {}
}

function afSafeRow(r) {
  return r || ['', '', '', '', '', '', '', ''];
}
