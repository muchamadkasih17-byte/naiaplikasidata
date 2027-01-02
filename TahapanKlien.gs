/**
 * Skrip Tambahan Mandiri: Buat & Perbarui Sheet "Tahapan Klien" BEBAS ERROR
 * -------------------------------------------------------------------
 * - Kolom A–I diisi NILAI ASLI langsung dari "Data Klien" (termasuk Asisten Konselor, Total Hari & Assist),
 *   sehingga 100% bebas tulisan #ERROR! / #REF! / #VALUE! / #N/A.
 * - Kolom Y–AA menampilkan TANGGAL BATAS MAKSIMAL otomatis dari Tgl Kedatangan:
 *     Y: Batas Asesmen (+3 hari)
 *     Z: Batas URICA & WHOQOL Ke-1 (+7 hari)
 *     AA: Batas URICA & WHOQOL Ke-2 (+21 hari)
 * - Catatan (note) pada sel Asesmen, URICA & WHOQOL Ke-1, dan URICA & WHOQOL Ke-2
 *   juga menampilkan batas tanggal maksimalnya.
 * - Warna centang otomatis (hijau = sesuai / dalam jangka waktu, merah = lewat batas).
 * - Kolom J–X (tanggal pelaksanaan & centang yang sudah diisi) tidak pernah terhapus saat dijalankan ulang.
 */

var TK_SPREADSHEET_ID = ''; // Opsional: kosongkan jika dijalankan dari Ekstensi -> Apps Script di dalam Spreadsheet.
var TK_SHEET_NAME = 'Tahapan Klien';
var TK_CLIENTS_SHEET_NAME = 'Data Klien';

var TK_HEADERS = [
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

var TK_DEADLINE_HEADERS = [
  'Batas Asesmen (+3 hr)',
  'Batas URICA & WHOQOL Ke-1 (+7 hr)',
  'Batas URICA & WHOQOL Ke-2 (+21 hr)',
];

var TK_TOTAL_COLS = 27; // A–AA
var TK_DATE_COLS = [6, 7, 9, 11, 13, 15, 17, 19, 21, 23]; // F, G, I, K, M, O, Q, S, U, W
var TK_CHECK_COLS = [10, 12, 14, 16, 18, 20, 22, 24]; // J, L, N, P, R, T, V, X

var TK_STAGE_RULES = [
  { dateCol: 9, checkCol: 10, offsetDays: 0, label: 'Assist' },
  { dateCol: 11, checkCol: 12, offsetDays: 3, label: 'Asesmen', showNote: true },
  { dateCol: 13, checkCol: 14, offsetDays: 7, label: 'Rencana Terapi Ke-1' },
  { dateCol: 15, checkCol: 16, offsetDays: 7, label: 'Konseling Ke-1' },
  { dateCol: 17, checkCol: 18, offsetDays: 7, label: 'URICA & WHOQOL Ke-1', showNote: true },
  { dateCol: 19, checkCol: 20, offsetDays: 21, label: 'Rencana Terapi Ke-2' },
  { dateCol: 21, checkCol: 22, offsetDays: 21, label: 'Konseling Ke-2' },
  { dateCol: 23, checkCol: 24, offsetDays: 21, label: 'URICA & WHOQOL Ke-2', showNote: true },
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
    var arrivalYmd = tkToYmd(row[5]);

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
      if (isChecked) {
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
          if (isChecked) {
            dateCell.setFontColor('#1E293B').setFontStyle('normal');
          } else {
            dateCell.setFontColor('#475569').setFontStyle('normal');
          }
          dateCell.setNote('Batas maksimal ' + rule.label + ': ' + tkYmdToDmy(limitYmd) + ' (+' + rule.offsetDays + ' hari sejak kedatangan)');
        } else {
          dateCell.clearNote();
        }
      }
    }
  }

  var dlRange = sheet.getRange(startRow, 25, numRows, 3);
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

  if (!isNew && tSheet.getLastColumn() >= 5) {
    // Auto-migrasi aman dari struktur lama (26 kolom) ke 27 kolom (A–AA) dengan menyisipkan kolom Asisten Konselor di kolom E
    var colEHeader = String(tSheet.getRange(1, 5).getValue() || '').trim().toLowerCase();
    if (
      colEHeader &&
      colEHeader !== 'asisten konselor' &&
      (colEHeader.indexOf('tgl') !== -1 || colEHeader.indexOf('kedatangan') !== -1)
    ) {
      tSheet.insertColumnBefore(5);
      tSheet.getRange(1, 5).setValue('Asisten Konselor');
    }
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
    var widths = [48, 190, 145, 140, 145, 118, 118, 86, 110, 38, 122, 38, 125, 38, 115, 38, 138, 38, 125, 38, 115, 38, 138, 38, 135, 150, 150];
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
  var pickCol = function (names) {
    for (var ni = 0; ni < names.length; ni++) {
      if (cMap[names[ni]] !== undefined) return cMap[names[ni]];
    }
    return undefined;
  };
  var rmColIdx = pickCol(['NO REKAM MEDIS', 'NO. REKAM MEDIS', 'NO RM', 'RM']);
  var namaLengkapIdx = pickCol(['NAMA LENGKAP', 'NAMA']);
  var namaSemIdx = pickCol(['NAMA SEMENTARA']);
  var konselorIdx = pickCol(['NAMA KONSELOR', 'KONSELOR']);
  var asistenIdx = pickCol(['ASST. KONSELOR', 'ASISTEN KONSELOR', 'ASST KONSELOR']);
  var datangIdx = pickCol(['TANGGAL KEDATANGAN', 'TGL KEDATANGAN', 'TANGGAL']);
  var pulangIdx = pickCol(['TANGGAL KEPULANGAN', 'TGL KEPULANGAN']);

  if (rmColIdx === undefined && namaLengkapIdx === undefined) {
    throw new Error('Kolom "NO REKAM MEDIS" atau "NAMA LENGKAP" tidak ditemukan di sheet "' + cSheet.getName() + '".');
  }

  var tkNormName = function (name) {
    return String(name || '').replace(/\s+/g, ' ').trim().toUpperCase();
  };
  var tkToBool = function (v) {
    if (v === true) return true;
    var s = String(v || '').trim().toUpperCase();
    return s === 'TRUE' || s === 'YES' || s === 'YA' || s === '1' || s === '✓';
  };
  var tkCleanStageDate = function (v) {
    if (v === '' || v === null || v === undefined) return '';
    if (typeof v === 'string' && /^#/.test(v.trim())) return '';
    return tkParseDateObj(v) || '';
  };

  // Baca seluruh klien dari Data Klien sesuai urutan baris asli (1-ke-1)
  var clients = [];
  if (cLastRow > headerRowIdx) {
    var startDataRow = headerRowIdx + 1;
    var cValues = cSheet.getRange(startDataRow, 1, cLastRow - headerRowIdx, cLastCol).getValues();
    for (var ri = 0; ri < cValues.length; ri++) {
      var row = cValues[ri];
      var rmRaw = rmColIdx !== undefined ? String(row[rmColIdx] || '').trim() : '';
      var namaLengkap = namaLengkapIdx !== undefined ? String(row[namaLengkapIdx] || '').trim() : '';
      var namaSem = namaSemIdx !== undefined ? String(row[namaSemIdx] || '').trim() : '';
      var displayNama = namaLengkap || namaSem || '';
      if (!rmRaw && !displayNama) continue;

      var konselor = konselorIdx !== undefined ? String(row[konselorIdx] || '').trim() : '';
      var asisten = asistenIdx !== undefined ? String(row[asistenIdx] || '').trim() : '';
      var datangObj = datangIdx !== undefined ? (tkParseDateObj(row[datangIdx]) || '') : '';
      var pulangObj = pulangIdx !== undefined ? (tkParseDateObj(row[pulangIdx]) || '') : '';
      var datYmd = tkToYmd(datangObj);
      var pulYmd = tkToYmd(pulangObj);

      clients.push({
        rm: rmRaw,
        rmKey: tkNormalizeRm(rmRaw),
        nama: displayNama,
        nameKey: tkNormName(displayNama),
        konselor: konselor,
        asisten: asisten,
        datang: datangObj,
        pulang: pulangObj,
        datYmd: datYmd,
        pulYmd: pulYmd,
      });
    }
  }

  // Baca seluruh baris Tahapan Klien lama agar progres J–X tetap aman
  var oldLastRow = tSheet.getLastRow();
  var existingEntries = [];
  if (oldLastRow >= 2) {
    var oldGrid = tSheet.getRange(2, 1, oldLastRow - 1, TK_HEADERS.length).getValues();
    for (var ei = 0; ei < oldGrid.length; ei++) {
      var oRow = afSafeRow(oldGrid[ei]);
      var oNamaRaw = String(oRow[1] || '').trim();
      var oNama = /^#/.test(oNamaRaw) ? '' : oNamaRaw;
      var oRmRaw = String(oRow[2] || '').trim();
      var oRm = /^#/.test(oRmRaw) ? '' : oRmRaw;
      var oDatYmd = (typeof oRow[5] === 'string' && /^#/.test(oRow[5].trim())) ? '' : tkToYmd(oRow[5]);
      if (!oRm && !oNama) continue;

      var stageCells = oRow.slice(9, 24);
      var progressScore = 0;
      for (var si = 1; si < stageCells.length; si++) {
        var sv = stageCells[si];
        if (sv === true || (sv !== '' && sv !== false && sv !== null && sv !== undefined && !/^#/.test(String(sv).trim()))) {
          progressScore++;
        }
      }

      existingEntries.push({
        oldRmKey: tkNormalizeRm(oRm),
        nameKey: tkNormName(oNama),
        datYmd: oDatYmd,
        stageCells: stageCells,
        score: progressScore,
        claimed: false,
      });
    }
  }

  // Pencocokan 3-tahap (RM -> Nama+Tgl Kedatangan -> Nama unik) agar bebas duplikat & orphan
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

  for (var p1 = 0; p1 < clients.length; p1++) {
    if (matchedExisting[p1] || !clients[p1].rmKey) continue;
    var cands1 = [];
    for (var e1 = 0; e1 < existingEntries.length; e1++) {
      if (!existingEntries[e1].claimed && existingEntries[e1].oldRmKey === clients[p1].rmKey) {
        cands1.push(e1);
      }
    }
    var b1 = pickBest(cands1);
    if (b1 !== -1) {
      existingEntries[b1].claimed = true;
      matchedExisting[p1] = existingEntries[b1];
    }
  }

  for (var p2 = 0; p2 < clients.length; p2++) {
    if (matchedExisting[p2] || !clients[p2].nameKey || !clients[p2].datYmd) continue;
    var cands2 = [];
    for (var e2 = 0; e2 < existingEntries.length; e2++) {
      var ex2 = existingEntries[e2];
      if (!ex2.claimed && ex2.nameKey === clients[p2].nameKey && ex2.datYmd === clients[p2].datYmd) {
        cands2.push(e2);
      }
    }
    var b2 = pickBest(cands2);
    if (b2 !== -1) {
      existingEntries[b2].claimed = true;
      matchedExisting[p2] = existingEntries[b2];
    }
  }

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
  for (var p3 = 0; p3 < clients.length; p3++) {
    var nk3 = clients[p3].nameKey;
    if (matchedExisting[p3] || !nk3) continue;
    if (unmatchedClientNameCounts[nk3] !== 1 || unmatchedExistNameCounts[nk3] !== 1) continue;
    for (var e3 = 0; e3 < existingEntries.length; e3++) {
      if (!existingEntries[e3].claimed && existingEntries[e3].nameKey === nk3) {
        existingEntries[e3].claimed = true;
        matchedExisting[p3] = existingEntries[e3];
        break;
      }
    }
  }

  var rebuiltRows = [];
  for (var bi = 0; bi < clients.length; bi++) {
    var cl = clients[bi];
    var m = matchedExisting[bi];
    var totalHariVal = (cl.datYmd && cl.pulYmd) ? tkDiffDays(cl.datYmd, cl.pulYmd) : '';
    var assistDateObj = cl.datYmd ? (tkParseDateObj(cl.datYmd) || '') : '';
    var sc = m ? m.stageCells : null;
    var assistDone = cl.datYmd ? true : (sc ? tkToBool(sc[0]) : false);

    rebuiltRows.push([
      bi + 1,
      cl.nama,
      cl.rm,
      cl.konselor,
      cl.asisten,
      cl.datang,
      cl.pulang,
      totalHariVal,
      assistDateObj,
      assistDone,
      sc ? tkCleanStageDate(sc[1]) : '',
      sc ? tkToBool(sc[2]) : false,
      sc ? tkCleanStageDate(sc[3]) : '',
      sc ? tkToBool(sc[4]) : false,
      sc ? tkCleanStageDate(sc[5]) : '',
      sc ? tkToBool(sc[6]) : false,
      sc ? tkCleanStageDate(sc[7]) : '',
      sc ? tkToBool(sc[8]) : false,
      sc ? tkCleanStageDate(sc[9]) : '',
      sc ? tkToBool(sc[10]) : false,
      sc ? tkCleanStageDate(sc[11]) : '',
      sc ? tkToBool(sc[12]) : false,
      sc ? tkCleanStageDate(sc[13]) : '',
      sc ? tkToBool(sc[14]) : false,
    ]);
  }

  if (rebuiltRows.length > 0) {
    var neededLastRow = 1 + rebuiltRows.length;
    if (tSheet.getMaxRows() < neededLastRow) {
      tSheet.insertRowsAfter(tSheet.getMaxRows(), neededLastRow - tSheet.getMaxRows());
    }
    tSheet.getRange(2, 3, rebuiltRows.length, 1).setNumberFormat('@');
    tSheet.getRange(2, 1, rebuiltRows.length, TK_HEADERS.length).setValues(rebuiltRows);
    tSheet.getRange(2, 1, rebuiltRows.length, 1).setNumberFormat('0').setHorizontalAlignment('center');
    tSheet.getRange(2, 8, rebuiltRows.length, 1).setNumberFormat('0').setHorizontalAlignment('center');
    for (var di = 0; di < TK_DATE_COLS.length; di++) {
      tSheet.getRange(2, TK_DATE_COLS[di], rebuiltRows.length, 1).setNumberFormat('dd/mm/yyyy');
    }
    for (var cki = 0; cki < TK_CHECK_COLS.length; cki++) {
      var rng = tSheet.getRange(2, TK_CHECK_COLS[cki], rebuiltRows.length, 1);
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
      }
      rng.setHorizontalAlignment('center');
    }

    tkApplyDeadlinesAndColors(tSheet, 2, neededLastRow);

    if (oldLastRow > neededLastRow) {
      var extraCount = oldLastRow - neededLastRow;
      var extraRange = tSheet.getRange(neededLastRow + 1, 1, extraCount, TK_TOTAL_COLS);
      extraRange.clearContent();
      extraRange.clearNote();
      extraRange.clearDataValidations();
      extraRange.setBackground('#FFFFFF');
      try {
        tSheet.deleteRows(neededLastRow + 1, extraCount);
      } catch (errDelExtra) {}
    }
  } else if (oldLastRow >= 2) {
    var clearCount = oldLastRow - 1;
    var clearRange = tSheet.getRange(2, 1, clearCount, TK_TOTAL_COLS);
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

  var msg = 'Selesai! Data "Tahapan Klien" sudah disamakan 100% dengan "' + cSheet.getName() + '", Total Hari & Assist bebas error, batas tanggal (Y–AA) terisi, dan warna centang hijau/merah aktif. Total klien: ' + clients.length + '.';
  Logger.log(msg);
  try {
    ss.setActiveSheet(tSheet);
    ss.toast(msg, 'Tahapan Klien', 6);
  } catch (e) {}
}

function afSafeRow(r) {
  return r || ['', '', '', '', '', '', '', ''];
}
