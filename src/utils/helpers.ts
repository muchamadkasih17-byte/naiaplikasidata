import {
  ALL_55_COLUMNS,
  BULAN_OPTIONS,
  ClientRecord,
  PHOTO_CATEGORY_OPTIONS,
  PhotoCategory,
} from '../types/client';

/**
 * Mengambil nama bulan Indonesia (Januari - Desember) dari string tanggal YYYY-MM-DD.
 */
export function getMonthNameFromDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length < 2) return '';
  const monthIdx = parseInt(parts[1], 10) - 1;
  if (monthIdx >= 0 && monthIdx < BULAN_OPTIONS.length) {
    return BULAN_OPTIONS[monthIdx];
  }
  return '';
}

/**
 * Menghitung umur akurat dalam tahun dari tanggal lahir YYYY-MM-DD.
 */
export function calculateAgeFromBirthDate(birthDateStr: string): string {
  if (!birthDateStr) return '';
  const birthDate = new Date(birthDateStr);
  if (Number.isNaN(birthDate.getTime())) return '';

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age >= 0 && age <= 130 ? String(age) : '';
}

/**
 * Mengurai tanggal YYYY-MM-DD atau ISO menjadi timestamp UTC tengah malam.
 */
function parseUtcMidnight(dateStr: string): number | null {
  const raw = String(dateStr || '').trim();
  if (!raw) return null;
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    return Date.UTC(year, month, day);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Menghitung selisih hari antara tanggal masuk dan tanggal kepulangan.
 */
export function calculateDaysBetween(startStr: string, endStr: string): number | null {
  const startMs = parseUtcMidnight(startStr);
  const endMs = parseUtcMidnight(endStr);
  if (startMs === null || endMs === null) return null;
  const days = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
  return days >= 0 ? days : null;
}

/**
 * Menghitung status kolom 28 HARI berdasarkan selisih tanggal kedatangan dan tanggal kepulangan.
 * Jika < 28 hari -> "<hari>/28" (contoh: "11/28"). Jika >= 28 hari -> kosong ("").
 */
export function calculate23HariStatus(startStr: string, endStr: string): string {
  const days = calculateDaysBetween(startStr, endStr);
  if (days === null) return '';
  if (days < 28) {
    return `${days}/28`;
  }
  return '';
}

/**
 * Mengecek apakah klien yang sudah dipulangkan memiliki lama perawatan < 28 hari.
 */
export function isClientUnder28Days(client: ClientRecord): boolean {
  const arrival = getTanggalKedatanganRaw(client);
  const discharge = String(client['TANGGAL KEPULANGAN'] ?? '').trim();
  if (arrival && discharge) {
    const days = calculateDaysBetween(arrival, discharge);
    if (days !== null) return days < 28;
  }
  const existing = String(
    (client as Record<string, unknown>)['28 HARI'] ?? client['23 HARI'] ?? ''
  ).trim();
  if (existing.includes('/28') || existing.includes('/23')) return true;
  const lamaMatch = String(client['LAMA PERAWATAN'] ?? '').match(/-?\d+/);
  if (lamaMatch && isClientDischarged(client)) {
    const d = parseInt(lamaMatch[0], 10);
    if (Number.isFinite(d) && d >= 0) return d < 28;
  }
  return false;
}

export function isClientDischarged(client: ClientRecord | null | undefined): boolean {
  if (!client) return false;
  return String(client['STATUS KEPULANGAN'] || '').trim().toUpperCase() === 'DIPULANGKAN';
}

export function getClientDisplayName(client: ClientRecord | null | undefined): string {
  if (!client) return '';
  return (
    String(client['NAMA LENGKAP'] || '').trim() ||
    String(client['NAMA SEMENTARA'] || '').trim()
  );
}

/**
 * Mengubah nilai cell menjadi string bersih untuk ditampilkan.
 */
export function formatCellValue(val: unknown, isDate = false): string {
  if (val === null || val === undefined) return '';
  const raw = String(val).trim();
  if (!raw) return '';

  if (isDate) {
    // Jika ISO string dari Google Sheets seperti 2026-03-15T17:00:00.000Z
    const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) {
      const dateObj = new Date(raw);
      if (!Number.isNaN(dateObj.getTime())) {
        return dateObj.toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      }
      return isoMatch[1];
    }
  }
  return raw;
}

/**
 * Mengonversi nilai tanggal dari Google Sheets (ISO atau YYYY-MM-DD) menjadi format input[type="date"] (YYYY-MM-DD).
 */
export function toDateInputValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  const raw = String(val).trim();
  if (!raw) return '';

  // Jika sudah persis YYYY-MM-DD, gunakan langsung agar tidak bergeser zona waktu
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  const prefixMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return prefixMatch ? prefixMatch[1] : '';
}

/**
 * Mengurai string kontak keluarga (mis. "Sulis (Ibu); Soleh (Ayah)" atau format lama "Sulis (Ibu) - 0812...") menjadi array terstruktur.
 */
export function parseFamilyContactsString(
  rawValue: unknown
): Array<{ nama: string; hubungan: string; telp: string }> {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return [{ nama: '', hubungan: '', telp: '' }];

  const parts = raw
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) return [{ nama: '', hubungan: '', telp: '' }];

  return parts.map((entry) => {
    let leftPart = entry;
    let telp = '';

    const dashIdx = entry.lastIndexOf(' - ');
    if (dashIdx !== -1) {
      const afterDash = entry.slice(dashIdx + 3).trim();
      const looksLikePhone =
        /\d{4,}/.test(afterDash) ||
        (/^[\d\s+()./-]+$/.test(afterDash) && /\d/.test(afterDash));
      if (looksLikePhone) {
        leftPart = entry.slice(0, dashIdx).trim();
        telp = afterDash;
      }
    }

    let nama = leftPart;
    let hubungan = '';
    const relMatch = leftPart.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (relMatch) {
      nama = relMatch[1].trim();
      hubungan = relMatch[2].trim();
    }

    return { nama, hubungan, telp };
  });
}

/**
 * Memformat daftar kontak keluarga untuk kolom NAMA KELUARGA (BS DIHUB):
 * hanya berisi nama dan status hubungan (tanpa nomor HP).
 */
export function formatFamilyContactsNamesOnly(
  contacts: Array<{ nama: string; hubungan: string; telp?: string }>
): string {
  return contacts
    .map((c) => {
      const nama = c.nama.trim();
      const hub = c.hubungan.trim();
      if (!nama && !hub) return '';
      return hub ? `${nama || 'Keluarga'} (${hub})` : nama;
    })
    .filter(Boolean)
    .join('; ');
}

/**
 * Menggabungkan nomor telepon unik dari daftar kontak keluarga untuk kolom NO TELEPON/ HP.
 */
export function extractPhonesFromFamilyContacts(
  contacts: Array<{ telp?: string }>
): string {
  const phones = contacts.map((c) => String(c.telp || '').trim()).filter(Boolean);
  return Array.from(new Set(phones)).join(' / ');
}

export interface ParsedClientPhoto {
  category: PhotoCategory;
  label: string;
  url: string;
}

function inferPhotoCategoryFromLabel(text: string, fallbackIndex: number): {
  category: PhotoCategory;
  label: string;
} {
  const lower = text.toLowerCase();
  if (lower.includes('ktp') || lower.includes('sim') || lower.includes('paspor')) {
    return { category: 'ktp', label: 'Foto KTP / SIM / PASPOR' };
  }
  if (/\bkk\b/.test(lower) || lower.includes('kartu keluarga')) {
    return { category: 'kk', label: 'Foto KK (Kartu Keluarga)' };
  }
  if (lower.includes('pulang')) {
    return { category: 'pulang', label: 'Foto Klien Pulang' };
  }
  if (lower.includes('konseling')) {
    return { category: 'konseling', label: 'Foto Konseling' };
  }
  if (lower.includes('datang')) {
    return { category: 'datang', label: 'Foto Klien Datang' };
  }
  const fallback = PHOTO_CATEGORY_OPTIONS[fallbackIndex] || PHOTO_CATEGORY_OPTIONS[0];
  return { category: fallback.id, label: fallback.label };
}

/**
 * Mengurai isi kolom FOTO (baik 1 tautan maupun gabungan hingga 3 foto berlabel) menjadi array terstruktur.
 */
export function parseClientPhotos(rawValue: unknown): ParsedClientPhoto[] {
  if (!rawValue) return [];
  const raw = String(rawValue).trim();
  if (!raw) return [];

  if (raw.startsWith('data:image/')) {
    return [{ category: 'datang', label: 'Foto Klien Datang', url: raw }];
  }

  // Dukungan jika tersimpan dalam format JSON array
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw) as Array<{ category?: string; label?: string; url?: string }>;
      if (Array.isArray(arr)) {
        return arr
          .map((item, idx) => {
            const url = String(item?.url || '').trim();
            if (!url) return null;
            const inferred = inferPhotoCategoryFromLabel(
              String(item?.label || item?.category || ''),
              idx
            );
            return {
              category: inferred.category,
              label: item?.label ? String(item.label).trim() : inferred.label,
              url,
            };
          })
          .filter((x): x is ParsedClientPhoto => Boolean(x))
          .slice(0, 3);
      }
    } catch {
      // Lanjut ke parsing teks biasa
    }
  }

  const segments = raw
    .split(/\s*\|\s*|\n+|;\s*(?=Foto\b|http)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed: ParsedClientPhoto[] = [];
  segments.forEach((seg, idx) => {
    const httpIdx = seg.search(/https?:\/\//i);
    if (httpIdx !== -1) {
      const labelPart = seg.slice(0, httpIdx).replace(/[:\-\s]+$/g, '').trim();
      const urlPart = seg.slice(httpIdx).trim();
      if (!urlPart) return;
      const inferred = inferPhotoCategoryFromLabel(labelPart, idx);
      parsed.push({
        category: inferred.category,
        label: labelPart || inferred.label,
        url: urlPart,
      });
    } else if (seg.length > 20) {
      const inferred = inferPhotoCategoryFromLabel(seg, idx);
      parsed.push({
        category: inferred.category,
        label: inferred.label,
        url: seg,
      });
    }
  });

  return parsed.slice(0, 3);
}

/**
 * Menggabungkan daftar foto berlabel (maksimal 3) menjadi string kolom FOTO Spreadsheet.
 */
export function formatClientPhotosString(
  items: Array<{ label: string; url: string }>
): string {
  return items
    .map((item) => {
      const url = item.url.trim();
      if (!url) return '';
      const label = item.label.trim() || 'Foto Klien';
      return `${label}: ${url}`;
    })
    .filter(Boolean)
    .slice(0, 3)
    .join(' | ');
}

/**
 * Mengekstrak ID file Google Drive dari berbagai format URL Drive.
 */
export function extractGoogleDriveFileId(rawValue: unknown): string | null {
  if (!rawValue) return null;
  const raw = String(rawValue).trim();
  if (!raw) return null;

  const match =
    raw.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    raw.match(/\/d\/([a-zA-Z0-9_-]+)/) ||
    raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);

  return match && match[1] ? match[1] : null;
}

/**
 * Mengembalikan daftar kandidat URL gambar yang dapat dicoba berurutan (termasuk fallback Google Drive).
 */
export function resolvePhotoCandidates(rawValue: unknown): string[] {
  if (!rawValue) return [];
  const raw = String(rawValue).trim();
  if (!raw) return [];

  if (raw.startsWith('data:image/')) {
    return [raw];
  }

  // Jika berisi beberapa foto berlabel, ambil URL foto pertama yang valid untuk thumbnail utama
  const multi = parseClientPhotos(raw);
  const primaryRaw = multi.length > 0 ? multi[0].url : raw;

  const fileId = extractGoogleDriveFileId(primaryRaw);
  if (fileId) {
    return [
      `https://drive.google.com/thumbnail?id=${fileId}&sz=w600`,
      `https://lh3.googleusercontent.com/d/${fileId}=w600`,
      `https://drive.google.com/uc?export=view&id=${fileId}`,
    ];
  }

  if (
    primaryRaw.startsWith('http://') ||
    primaryRaw.startsWith('https://') ||
    primaryRaw.startsWith('/') ||
    primaryRaw.startsWith('./') ||
    primaryRaw.startsWith('assets/')
  ) {
    return [primaryRaw];
  }

  // Jika raw base64 tanpa prefix data:
  if (primaryRaw.length > 100 && /^[A-Za-z0-9+/=]+$/.test(primaryRaw.slice(0, 64))) {
    return [`data:image/jpeg;base64,${primaryRaw}`];
  }

  return [];
}

/**
 * Mengonversi URL Google Drive atau string foto menjadi URL gambar utama yang dapat ditampilkan.
 */
export function resolvePhotoUrl(rawValue: unknown): string | null {
  const candidates = resolvePhotoCandidates(rawValue);
  return candidates.length > 0 ? candidates[0] : null;
}

export function getInitials(name: unknown): string {
  const clean = String(name || '').trim();
  if (!clean) return 'KL';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export interface CompressedPhotoResult {
  dataUrl: string;
  fotoBase64: string;
  fileName: string;
  mimeType: string;
  originalSizeKB: number;
  compressedSizeKB: number;
  width: number;
  height: number;
}

/**
 * Mengompres gambar menggunakan Canvas dengan dimensi terpanjang maksimal 800px
 * dan ukuran hasil maksimal 300KB (menurunkan kualitas/skala bertahap jika perlu).
 */
export async function compressImageOnCanvas(
  file: File,
  maxDimension = 800,
  initialQuality = 0.7,
  maxSizeKB = 300
): Promise<CompressedPhotoResult> {
  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));

  const dataUrlFromFile = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar dari perangkat.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(
        new Error(
          'Format gambar tidak dapat diproses browser. Gunakan foto JPG, PNG, atau WebP.'
        )
      );
    image.src = dataUrlFromFile;
  });

  let targetWidth = img.naturalWidth || img.width || 1;
  let targetHeight = img.naturalHeight || img.height || 1;

  if (targetWidth > maxDimension || targetHeight > maxDimension) {
    if (targetWidth >= targetHeight) {
      targetHeight = Math.max(1, Math.round((targetHeight * maxDimension) / targetWidth));
      targetWidth = maxDimension;
    } else {
      targetWidth = Math.max(1, Math.round((targetWidth * maxDimension) / targetHeight));
      targetHeight = maxDimension;
    }
  }

  const mimeType = 'image/jpeg';
  const maxBytes = maxSizeKB * 1024;
  const encodeAtSize = (w: number, h: number, q: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak didukung pada peramban ini.');
    }
    // Isi latar putih agar gambar PNG transparan tidak menjadi hitam saat dikonversi ke JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const dataUrl = canvas.toDataURL(mimeType, q);
    const base64Part = dataUrl.split(',')[1] || '';
    const approxBytes = Math.round((base64Part.length * 3) / 4);
    return { dataUrl, base64Part, approxBytes };
  };

  let bestWidth = targetWidth;
  let bestHeight = targetHeight;
  let encoded = encodeAtSize(bestWidth, bestHeight, initialQuality);

  // Turunkan kualitas bertahap secara menurun hingga ukuran <= maxSizeKB
  const qualitySteps = [0.65, 0.55, 0.45, 0.35, 0.25].filter((q) => q < initialQuality);
  for (let i = 0; i < qualitySteps.length && encoded.approxBytes > maxBytes; i++) {
    encoded = encodeAtSize(bestWidth, bestHeight, qualitySteps[i]);
  }

  // Jika masih > 300KB (mis. gambar sangat detail), perkecil dimensi bertahap
  let scalePass = 0;
  while (encoded.approxBytes > maxBytes && scalePass < 4 && bestWidth > 200 && bestHeight > 200) {
    scalePass++;
    bestWidth = Math.max(200, Math.round(bestWidth * 0.8));
    bestHeight = Math.max(200, Math.round(bestHeight * 0.8));
    encoded = encodeAtSize(bestWidth, bestHeight, 0.55);
    if (encoded.approxBytes > maxBytes) {
      encoded = encodeAtSize(bestWidth, bestHeight, 0.38);
    }
  }

  if (!encoded.base64Part) {
    throw new Error('Gagal mengonversi gambar hasil kompresi.');
  }

  const compressedSizeKB = Math.max(1, Math.round(encoded.approxBytes / 1024));
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto_klien';
  const safeFileName = `${baseName.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`;

  return {
    dataUrl: encoded.dataUrl,
    fotoBase64: encoded.base64Part,
    fileName: safeFileName,
    mimeType,
    originalSizeKB,
    compressedSizeKB,
    width: bestWidth,
    height: bestHeight,
  };
}

/**
 * Mengecek apakah nilai boolean string dianggap 'Ya'.
 */
export function isAffirmative(val: unknown): boolean {
  const norm = String(val ?? '').trim().toLowerCase();
  return norm === 'ya' || norm === 'yes' || norm === 'true' || norm === '1' || norm === 'v' || norm === '✓';
}

/**
 * Mengambil nilai tanggal kedatangan dari record (mendukung TANGGAL KEDATANGAN maupun TANGGAL dari backend).
 */
export function getTanggalKedatanganRaw(client: ClientRecord): string {
  const val = client['TANGGAL KEDATANGAN'] ?? client['TANGGAL'] ?? '';
  return String(val || '').trim();
}

/**
 * Mengambil nomor urut klien (mendukung header "NO." maupun "NO" dari Google Sheets).
 */
export function getClientNoRaw(client: ClientRecord): string {
  const val = client['NO.'] ?? client['NO'] ?? client['no'] ?? '';
  return String(val ?? '').trim();
}

/**
 * Mengambil nilai kolom 28 HARI (kompatibel dengan kolom lama 23 HARI; dihitung ulang dari tanggal bila tersedia).
 */
export function getClient23HariDisplay(client: ClientRecord): string {
  const arrival = getTanggalKedatanganRaw(client);
  const discharge = String(client['TANGGAL KEPULANGAN'] ?? '').trim();
  if (arrival && discharge) {
    return calculate23HariStatus(arrival, discharge);
  }
  const existing = String(
    (client as Record<string, unknown>)['28 HARI'] ?? client['23 HARI'] ?? ''
  ).trim();
  if (existing) return existing;
  return '';
}

/**
 * Mengambil tautan foto untuk kategori tertentu dari kolom baru maupun kolom FOTO lama.
 */
export function getClientPhotoByCategory(
  client: ClientRecord,
  category: PhotoCategory
): string {
  const colMap: Record<PhotoCategory, string> = {
    datang: 'FOTO KEDATANGAN',
    konseling: 'FOTO KONSELING',
    pulang: 'FOTO KEPULANGAN',
    ktp: 'FOTO KTP / SIM / PASPOR',
    kk: 'FOTO KK',
  };
  const direct = String(client[colMap[category]] ?? '').trim();
  if (direct) return direct;

  if (category === 'ktp' || category === 'kk') {
    return '';
  }

  const legacyRaw =
    client['FOTO'] ??
    client['foto'] ??
    client['FOTO KLIEN'] ??
    client['LINK FOTO'] ??
    client['LINK FOTO GOOGLE DRIVE'] ??
    client['URL FOTO'] ??
    client['foto_url'] ??
    '';
  const parsed = parseClientPhotos(legacyRaw);
  return parsed.find((p) => p.category === category)?.url || '';
}

/**
 * Mengambil nilai/tautan foto klien dari 3 kolom foto baru (FOTO KEDATANGAN, FOTO KONSELING, FOTO KEPULANGAN)
 * maupun kolom FOTO lama sebagai cadangan.
 */
export function getClientPhotoRaw(client: ClientRecord): string {
  const datang = String(client['FOTO KEDATANGAN'] ?? '').trim();
  const konseling = String(client['FOTO KONSELING'] ?? '').trim();
  const pulang = String(client['FOTO KEPULANGAN'] ?? '').trim();

  const items: Array<{ label: string; url: string }> = [];
  if (datang) items.push({ label: 'Foto Klien Datang', url: datang });
  if (konseling) items.push({ label: 'Foto Konseling', url: konseling });
  if (pulang) items.push({ label: 'Foto Klien Pulang', url: pulang });

  if (items.length > 0) {
    return formatClientPhotosString(items);
  }

  const val =
    client['FOTO'] ??
    client['foto'] ??
    client['FOTO KLIEN'] ??
    client['LINK FOTO'] ??
    client['LINK FOTO GOOGLE DRIVE'] ??
    client['URL FOTO'] ??
    client['foto_url'] ??
    '';
  return String(val ?? '').trim();
}

/**
 * Mengambil nilai kolom klien dengan dukungan alias (NO./NO, TANGGAL KEDATANGAN/TANGGAL, 23 HARI, L/P, foto per kolom).
 */
export function getClientColumnValue(client: ClientRecord, key: string): string {
  if (key === 'TANGGAL KEDATANGAN') {
    return getTanggalKedatanganRaw(client);
  }
  if (key === 'NO.' || key === 'NO') {
    return getClientNoRaw(client);
  }
  if (key === '23 HARI') {
    return getClient23HariDisplay(client);
  }
  if (key === 'L/P') {
    const direct = String(client['L/P'] ?? '').trim();
    if (direct) return direct;
    const rm = String(client['NO REKAM MEDIS'] ?? '').toUpperCase();
    if (rm.includes('/P/')) return 'P';
    if (rm.includes('/L/')) return 'L';
    return '';
  }
  if (key === 'NAMA KELUARGA (BS DIHUB)') {
    const raw = String(client['NAMA KELUARGA (BS DIHUB)'] ?? '').trim();
    if (!raw) return '';
    const parsed = parseFamilyContactsString(raw);
    const hasEmbeddedPhone = parsed.some((c) => Boolean(c.telp));
    return hasEmbeddedPhone ? formatFamilyContactsNamesOnly(parsed) : raw;
  }
  if (key === 'NO TELEPON/ HP') {
    const direct = String(client['NO TELEPON/ HP'] ?? '').trim();
    if (direct) return direct;
    const parsed = parseFamilyContactsString(client['NAMA KELUARGA (BS DIHUB)']);
    return extractPhonesFromFamilyContacts(parsed);
  }
  if (key === 'FOTO KEDATANGAN') {
    return getClientPhotoByCategory(client, 'datang');
  }
  if (key === 'FOTO KONSELING') {
    return getClientPhotoByCategory(client, 'konseling');
  }
  if (key === 'FOTO KEPULANGAN') {
    return getClientPhotoByCategory(client, 'pulang');
  }
  if (key === 'FOTO') {
    return getClientPhotoRaw(client);
  }
  return String(client[key] ?? '').trim();
}

function filterOutExcludedClient(
  existingClients: ClientRecord[],
  excludeClient?: ClientRecord | null
): ClientRecord[] {
  if (!excludeClient) return existingClients;
  return existingClients.filter((c) => {
    if (c === excludeClient) return false;
    if (
      typeof excludeClient._rowNumber === 'number' &&
      typeof c._rowNumber === 'number' &&
      c._rowNumber === excludeClient._rowNumber
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Mengecek apakah tanggal kedatangan yang diisi lebih awal dari data yang sudah ada,
 * sehingga penyimpanan akan memicu pengurutan ulang No. RM, No., No. 2, & nama file foto Drive.
 */
export function willRequireChronologicalResequence(
  tanggalKedatangan: string,
  existingClients: ClientRecord[],
  excludeClient?: ClientRecord | null
): { needsResequence: boolean; shiftedLaterCount: number; sameMonthShiftedCount: number } {
  const targetIso = toDateInputValue(tanggalKedatangan);
  if (!targetIso) {
    return { needsResequence: false, shiftedLaterCount: 0, sameMonthShiftedCount: 0 };
  }
  const targetYm = targetIso.slice(0, 7);
  const filtered = filterOutExcludedClient(existingClients, excludeClient);

  let shiftedLaterCount = 0;
  let sameMonthShiftedCount = 0;

  filtered.forEach((client) => {
    const clientIso = toDateInputValue(getTanggalKedatanganRaw(client));
    if (clientIso && clientIso > targetIso) {
      shiftedLaterCount++;
      if (clientIso.slice(0, 7) === targetYm) {
        sameMonthShiftedCount++;
      }
    }
  });

  return {
    needsResequence: shiftedLaterCount > 0,
    shiftedLaterCount,
    sameMonthShiftedCount,
  };
}

/**
 * Menghasilkan Nomor Rekam Medis otomatis secara kronologis:
 * Format: NAI/<L|P>/<MM><YY>/<XX>
 * Contoh: NAI/L/1226/01
 */
export function generateNoRekamMedis(
  tanggalKedatangan: string,
  genderCode: 'L' | 'P',
  existingClients: ClientRecord[],
  excludeClient?: ClientRecord | null
): string {
  const targetIso = toDateInputValue(tanggalKedatangan) || String(tanggalKedatangan || '').trim();
  const isoMatch = targetIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!isoMatch) return '';

  const yearFull = isoMatch[1];
  const monthTwo = isoMatch[2];
  const yearTwo = yearFull.slice(-2);
  const ymPrefix = `${yearFull}-${monthTwo}`;
  const mmyyCode = `${monthTwo}${yearTwo}`;
  const filtered = filterOutExcludedClient(existingClients, excludeClient);

  const usedSeqsInMonth = new Set<number>();
  let sameMonthEarlierOrEqual = 0;
  let hasLaterInSameMonth = false;
  let maxSeqInMonth = 0;

  filtered.forEach((client) => {
    const rawDate = getTanggalKedatanganRaw(client);
    const clientIso = toDateInputValue(rawDate);
    const rmStr = String(client['NO REKAM MEDIS'] || '').trim().toUpperCase();

    const dateMatches = clientIso ? clientIso.startsWith(ymPrefix) : rawDate.startsWith(ymPrefix);
    const rmMatchesMonth = rmStr.includes(`/${mmyyCode}/`);

    if (dateMatches || rmMatchesMonth) {
      if (dateMatches) {
        if (clientIso && clientIso > targetIso) {
          hasLaterInSameMonth = true;
        } else {
          sameMonthEarlierOrEqual++;
        }
      }

      if (rmMatchesMonth) {
        const seqMatch = rmStr.match(/\/(\d{2,})$/);
        if (seqMatch) {
          const parsedSeq = parseInt(seqMatch[1], 10);
          if (!Number.isNaN(parsedSeq) && parsedSeq > 0) {
            usedSeqsInMonth.add(parsedSeq);
            if (parsedSeq > maxSeqInMonth) {
              maxSeqInMonth = parsedSeq;
            }
          }
        }
      }
    }
  });

  let nextSeq = hasLaterInSameMonth
    ? sameMonthEarlierOrEqual + 1
    : Math.max(sameMonthEarlierOrEqual + 1, maxSeqInMonth + 1);
  while (usedSeqsInMonth.has(nextSeq)) {
    nextSeq++;
  }
  const seqPadded = String(nextSeq).padStart(2, '0');
  return `NAI/${genderCode}/${mmyyCode}/${seqPadded}`;
}

/**
 * Menghitung nomor urut otomatis secara kronologis:
 * - NO: nomor urut keseluruhan mulai dari 1 hingga berkas terakhir.
 * - NO. 2: nomor urut klien tiap bulan mulai dari 1 (otomatis kembali ke 1 saat ganti bulan).
 */
export function generateNextClientNumbers(
  tanggalKedatangan: string,
  bulanVal: string,
  existingClients: ClientRecord[],
  excludeClient?: ClientRecord | null
): { no: string; no2: string } {
  const filtered = filterOutExcludedClient(existingClients, excludeClient);
  const isoTarget = toDateInputValue(tanggalKedatangan);
  const targetYm = isoTarget ? isoTarget.slice(0, 7) : '';
  const mmyyCode = targetYm ? `${targetYm.slice(5, 7)}${targetYm.slice(2, 4)}` : '';
  const targetBulan = String(bulanVal || '').trim().toLowerCase();

  let maxNo = 0;
  let overallEarlierOrEqual = 0;
  let hasLaterOverall = false;

  let sameMonthEarlierOrEqual = 0;
  let sameMonthCount = 0;
  let hasLaterInSameMonth = false;
  let maxNo2 = 0;

  filtered.forEach((client) => {
    const rawNo = getClientNoRaw(client);
    const parsed = parseInt(rawNo.replace(/\D/g, ''), 10);
    if (!Number.isNaN(parsed) && parsed > maxNo) {
      maxNo = parsed;
    }

    const clientIso = toDateInputValue(getTanggalKedatanganRaw(client));
    if (isoTarget) {
      if (clientIso && clientIso > isoTarget) {
        hasLaterOverall = true;
      } else {
        overallEarlierOrEqual++;
      }
    }

    const clientYm = clientIso ? clientIso.slice(0, 7) : '';
    const clientBulan = String(client['BULAN'] || '').trim().toLowerCase();
    const rmUpper = String(client['NO REKAM MEDIS'] || '').trim().toUpperCase();

    let isSameMonth = false;
    if (targetYm) {
      if (clientYm) {
        isSameMonth = clientYm === targetYm;
      } else if (mmyyCode && rmUpper.includes(`/${mmyyCode}/`)) {
        isSameMonth = true;
      } else if (targetBulan && clientBulan) {
        isSameMonth = clientBulan === targetBulan;
      }
    } else if (targetBulan) {
      isSameMonth = clientBulan === targetBulan;
    }

    if (isSameMonth) {
      sameMonthCount++;
      if (isoTarget && clientIso && clientIso > isoTarget) {
        hasLaterInSameMonth = true;
      } else {
        sameMonthEarlierOrEqual++;
      }
      const rawNo2 = String(client['NO. 2'] ?? '').trim();
      const parsed2 = parseInt(rawNo2.replace(/\D/g, ''), 10);
      if (!Number.isNaN(parsed2) && parsed2 > maxNo2) {
        maxNo2 = parsed2;
      }
    }
  });

  const nextNo = hasLaterOverall
    ? overallEarlierOrEqual + 1
    : Math.max(maxNo + 1, filtered.length + 1);
  const nextNo2 = hasLaterInSameMonth
    ? sameMonthEarlierOrEqual + 1
    : Math.max(sameMonthCount + 1, maxNo2 + 1);

  return {
    no: String(nextNo),
    no2: String(nextNo2),
  };
}

/**
 * Mengekspor daftar klien ke CSV sesuai seluruh kolom.
 */
export function exportClientsToCsv(clients: ClientRecord[], filename = 'rekap-klien-rehabilitasi.csv'): void {
  const headers = ALL_55_COLUMNS.map((c) => c.key);
  const escapeCsv = (value: unknown) => {
    const str = String(value ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = clients.map((client) =>
    headers.map((h) => escapeCsv(getClientColumnValue(client, h))).join(',')
  );

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const CLIENT_OWNERSHIP_STORAGE_KEY = 'nawasena_client_ownership_v1';

interface LocalClientOwnershipEntry {
  staffId: string;
  staffName: string;
  rowNumber?: number;
  noRekamMedis?: string;
  namaLengkap?: string;
  savedAt: string;
}

function readLocalOwnershipList(): LocalClientOwnershipEntry[] {
  try {
    const raw = localStorage.getItem(CLIENT_OWNERSHIP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalClientOwnershipEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordLocalClientOwnership(
  staff: { id: string; name: string } | null | undefined,
  info: { rowNumber?: number | null; noRekamMedis?: string; namaLengkap?: string }
): void {
  if (!staff || !staff.id) return;
  const rowNum =
    typeof info.rowNumber === 'number' && info.rowNumber >= 2 ? info.rowNumber : undefined;
  const rm = String(info.noRekamMedis || '').trim();
  const nama = String(info.namaLengkap || '').trim();
  if (!rowNum && !rm && !nama) return;

  try {
    const list = readLocalOwnershipList();
    const filtered = list.filter((entry) => {
      if (rowNum && entry.rowNumber === rowNum) return false;
      if (rm && entry.noRekamMedis && entry.noRekamMedis.toLowerCase() === rm.toLowerCase()) {
        return false;
      }
      return true;
    });
    filtered.push({
      staffId: staff.id,
      staffName: staff.name,
      rowNumber: rowNum,
      noRekamMedis: rm || undefined,
      namaLengkap: nama || undefined,
      savedAt: new Date().toISOString(),
    });
    localStorage.setItem(CLIENT_OWNERSHIP_STORAGE_KEY, JSON.stringify(filtered.slice(-500)));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function parsePjPenjemputanPair(rawValue: unknown): { pj1: string; pj2: string } {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return { pj1: '', pj2: '' };
  const parts = raw
    .split(/\s*(?:\/|;)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    pj1: parts[0] || '',
    pj2: parts.slice(1).join(' / '),
  };
}

export function formatPjPenjemputanPair(pj1: string, pj2: string): string {
  return [pj1.trim(), pj2.trim()].filter(Boolean).join(' / ');
}

export function composeAlamatRumah(record: {
  'JL/DESA - RT/RW'?: string;
  'DESA/KELURAHAN'?: string;
  'KECAMATAN'?: string;
  'KABUPATEN'?: string;
  'PROVINSI'?: string;
}): string {
  const jl = String(record['JL/DESA - RT/RW'] || '').trim();
  const desa = String(record['DESA/KELURAHAN'] || '').trim();
  const kec = String(record['KECAMATAN'] || '').trim();
  const kab = String(record['KABUPATEN'] || '').trim();
  const prov = String(record['PROVINSI'] || '').trim();

  const parts = [
    jl,
    desa ? (desa.toLowerCase().startsWith('desa') || desa.toLowerCase().startsWith('kel') ? desa : `Ds./Kel. ${desa}`) : '',
    kec ? (kec.toLowerCase().startsWith('kec') ? kec : `Kec. ${kec}`) : '',
    kab,
    prov,
  ].filter(Boolean);

  return parts.join(', ');
}

function matchesStaffNameInField(fieldVal: string, staffNameLower: string): boolean {
  if (!fieldVal || !staffNameLower) return false;
  const normalized = fieldVal.trim().toLowerCase();
  if (normalized === staffNameLower) return true;
  return normalized
    .split(/[,;/]+/)
    .some((part) => part.trim() === staffNameLower);
}

export function getStaffAssignmentRoleForClient(
  client: ClientRecord,
  staff: { id: string; name: string } | null | undefined
): 'KONSELOR' | 'ASISTEN' | null {
  if (!staff) return null;

  const staffId = staff.id.trim().toLowerCase();
  const staffName = staff.name.trim().toLowerCase();
  const konselor = String(client['NAMA KONSELOR'] || '').trim();
  const asst = String(client['ASST. KONSELOR'] || '').trim();

  if (matchesStaffNameInField(konselor, staffName)) {
    return 'KONSELOR';
  }
  if (matchesStaffNameInField(asst, staffName)) {
    return 'ASISTEN';
  }

  // Jika Master Admin belum menentukan konselor, pembuat baris awal tetap memiliki akses
  if (!konselor) {
    const serverCreatorId = String(client._createdById || '').trim().toLowerCase();
    const serverCreatorName = String(client._createdByName || '').trim().toLowerCase();
    if (serverCreatorId && serverCreatorId === staffId) return 'KONSELOR';
    if (serverCreatorName && serverCreatorName === staffName) return 'KONSELOR';

    const rowNum = typeof client._rowNumber === 'number' ? client._rowNumber : undefined;
    const rm = String(client['NO REKAM MEDIS'] || '').trim().toLowerCase();
    const nama = getClientDisplayName(client).toLowerCase();

    const localEntries = readLocalOwnershipList();
    const matchedLocal = localEntries.some((entry) => {
      const sameStaff =
        entry.staffId.trim().toLowerCase() === staffId ||
        (Boolean(staffName) && entry.staffName.trim().toLowerCase() === staffName);
      if (!sameStaff) return false;

      if (rowNum && entry.rowNumber && entry.rowNumber === rowNum) return true;
      if (rm && entry.noRekamMedis && entry.noRekamMedis.trim().toLowerCase() === rm) return true;
      if (
        nama &&
        !rm &&
        entry.namaLengkap &&
        entry.namaLengkap.trim().toLowerCase() === nama
      ) {
        return true;
      }
      return false;
    });
    if (matchedLocal) return 'KONSELOR';
  }

  return null;
}

export function isClientFilledByAccount(
  client: ClientRecord,
  staff: { id: string; name: string } | null | undefined
): boolean {
  return getStaffAssignmentRoleForClient(client, staff) !== null;
}

export function canStaffEditClient(
  client: ClientRecord,
  staff: { id: string; name: string; roles: { masterAdmin: boolean } } | null | undefined
): boolean {
  if (!staff) return false;
  if (isClientDischarged(client)) return false;
  if (staff.roles.masterAdmin) return true;
  return isClientFilledByAccount(client, staff);
}

const INDONESIAN_TITLE_ACRONYMS = new Set([
  'SD',
  'SDN',
  'SMP',
  'SMPN',
  'SMA',
  'SMAN',
  'SMK',
  'SMKN',
  'MTS',
  'MTSN',
  'SLTA',
  'SLTP',
  'TK',
  'PAUD',
  'D1',
  'D2',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
  'RT',
  'RW',
  'DKI',
  'DIY',
  'NTB',
  'NTT',
  'BNN',
  'BNNP',
  'BNNK',
  'RSUD',
  'RSJ',
  'RSU',
  'KTP',
  'KK',
  'BPJS',
  'PNS',
  'ASN',
  'TNI',
  'POLRI',
  'BUMN',
  'BUMD',
  'PT',
  'CV',
  'PMI',
  'P4GN',
  'LRKM',
  'IPWL',
  'II',
  'III',
  'IV',
  'VI',
  'VII',
  'VIII',
  'IX',
  'XI',
  'XII',
]);

const INDONESIAN_MINOR_WORDS = new Set([
  'dan',
  'di',
  'ke',
  'dari',
  'yang',
  'untuk',
  'atau',
  'pada',
  'dalam',
  'serta',
  'dengan',
  'atas',
  'oleh',
]);

function capitalizeFirstAlphaInToken(token: string): string {
  const match = token.match(/^([^a-zA-ZÀ-ÿ]*)([a-zA-ZÀ-ÿ])(.*)$/);
  if (!match) return token;
  return `${match[1]}${match[2].toUpperCase()}${match[3].toLowerCase()}`;
}

/**
 * Memformat nama orang sesuai kaidah bahasa Indonesia (setiap kata diawali huruf kapital).
 * Contoh: "muchamad kasih hakiki" -> "Muchamad Kasih Hakiki".
 */
export function formatIndonesianName(raw: string): string {
  if (!raw) return '';
  return raw
    .split(/(\s+|-)/)
    .map((part) => {
      if (!part || /^\s+$/.test(part) || part === '-') return part;
      return capitalizeFirstAlphaInToken(part);
    })
    .join('');
}

/**
 * Memformat alamat, wilayah, fasilitas, pendidikan, dan pekerjaan sesuai kaidah bahasa Indonesia (EYD V):
 * - Setiap unsur nama diawali huruf kapital
 * - Kata tugas (di, ke, dari, dan, yang, dll.) di tengah frasa huruf kecil
 * - Singkatan resmi (RT, RW, SD, SMP, SMA, S1, BNN, RSUD, dll.) huruf kapital
 */
export function formatIndonesianTitle(raw: string): string {
  if (!raw) return '';
  const parts = raw.split(/(\s+|-|\/)/);
  let hasSeenWord = false;
  let forceCapNext = true;

  return parts
    .map((part) => {
      if (!part) return part;
      if (/^\s+$/.test(part)) return part;
      if (part === '-' || part === '/') {
        forceCapNext = true;
        return part;
      }

      const lettersOnly = part.replace(/[^a-zA-Z0-9]/g, '');
      const upperLetters = lettersOnly.toUpperCase();
      const lowerLetters = lettersOnly.toLowerCase();

      let formatted: string;
      if (upperLetters && INDONESIAN_TITLE_ACRONYMS.has(upperLetters)) {
        formatted = part.replace(/[a-zA-ZÀ-ÿ0-9]+/g, (seg) =>
          INDONESIAN_TITLE_ACRONYMS.has(seg.toUpperCase()) ? seg.toUpperCase() : seg
        );
      } else if (hasSeenWord && !forceCapNext && INDONESIAN_MINOR_WORDS.has(lowerLetters)) {
        formatted = part.toLowerCase();
      } else {
        formatted = capitalizeFirstAlphaInToken(part);
      }

      hasSeenWord = true;
      forceCapNext = /[.!?:(\["']$/.test(part);
      return formatted;
    })
    .join('');
}

/**
 * Memformat kalimat/keterangan sesuai kaidah bahasa Indonesia:
 * Diawali huruf kapital pada awal input serta awal kalimat baru setelah titik, tanda seru, tanda tanya, atau baris baru.
 */
export function formatIndonesianSentence(raw: string): string {
  if (!raw) return '';
  let result = raw;

  const letterChars = result.replace(/[^a-zA-ZÀ-ÿ]/g, '');
  if (
    letterChars.length >= 6 &&
    letterChars === letterChars.toUpperCase() &&
    letterChars !== letterChars.toLowerCase()
  ) {
    result = result.toLowerCase();
  }

  return result.replace(
    /(^|[.!?]\s+|\n\s*)([^a-zA-ZÀ-ÿ\n]*)([a-zA-ZÀ-ÿ])/g,
    (_, boundary: string, punctPrefix: string, firstChar: string) =>
      `${boundary}${punctPrefix}${firstChar.toUpperCase()}`
  );
}

/**
 * Menerapkan formatter teks pada input sambil mempertahankan posisi kursor jika user mengetik di tengah teks.
 */
export function formatInputWithCursor(
  input: HTMLInputElement | HTMLTextAreaElement,
  formatter: (val: string) => string
): string {
  const raw = input.value;
  const formatted = formatter(raw);
  if (formatted !== raw) {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    if (start !== null && end !== null && start < formatted.length) {
      window.requestAnimationFrame(() => {
        if (document.activeElement === input) {
          try {
            input.setSelectionRange(start, end);
          } catch {
            // Abaikan jika tipe input tidak mendukung selectionRange
          }
        }
      });
    }
  }
  return formatted;
}

const BRAND_LOGO_STORAGE_KEY = 'nawasena_brand_logo_v1';

export function getStoredBrandLogo(): string | null {
  try {
    const raw = localStorage.getItem(BRAND_LOGO_STORAGE_KEY);
    if (!raw) return null;
    if (
      raw.startsWith('data:image/') ||
      raw.startsWith('https://') ||
      raw.startsWith('http://')
    ) {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredBrandLogo(dataUrl: string | null): void {
  try {
    if (!dataUrl) {
      localStorage.removeItem(BRAND_LOGO_STORAGE_KEY);
    } else {
      localStorage.setItem(BRAND_LOGO_STORAGE_KEY, dataUrl);
    }
  } catch {
    throw new Error('Penyimpanan browser penuh. Gunakan gambar logo dengan ukuran lebih kecil.');
  }
}

/**
 * Mengompres gambar logo yayasan (maksimal 320px, <= 180KB) dengan menjaga transparansi jika PNG/WebP.
 */
export async function compressLogoImageOnCanvas(file: File): Promise<string> {
  const isHeic =
    /\.(heic|heif)$/i.test(file.name) ||
    file.type === 'image/heic' ||
    file.type === 'image/heif';
  if (isHeic) {
    throw new Error(
      'Format HEIC/HEIF belum didukung langsung oleh browser. Ubah ke PNG atau JPG terlebih dahulu.'
    );
  }

  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|svg|bmp|avif|jfif)$/i.test(file.name);
  if (!isImage) {
    throw new Error('Harap pilih file gambar yang valid (PNG, JPG, WebP, atau SVG).');
  }

  const dataUrlFromFile = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar logo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('Gambar logo tidak dapat diproses. Gunakan PNG, JPG, atau WebP.'));
    image.src = dataUrlFromFile;
  });

  const maxDim = 320;
  let w = img.naturalWidth || img.width || 256;
  let h = img.naturalHeight || img.height || 256;
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.max(1, Math.round((h * maxDim) / w));
      w = maxDim;
    } else {
      w = Math.max(1, Math.round((w * maxDim) / h));
      h = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak didukung pada browser ini.');
  }
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  // Coba PNG terlebih dahulu agar latar transparan tetap terjaga
  const pngUrl = canvas.toDataURL('image/png');
  if (pngUrl.length <= 240_000) {
    return pngUrl;
  }

  // Fallback ke WebP / JPEG terkompresi jika PNG masih terlalu besar
  const webpUrl = canvas.toDataURL('image/webp', 0.85);
  if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= 240_000) {
    return webpUrl;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.85);
}

const STAFF_AVATARS_STORAGE_KEY = 'nawasena_staff_avatars_v1';

export function getStaffInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PG';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getStoredStaffAvatars(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STAFF_AVATARS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        typeof value === 'string' &&
        (value.startsWith('data:image/') ||
          value.startsWith('https://') ||
          value.startsWith('http://'))
      ) {
        clean[key] = value;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function replaceStoredStaffAvatars(nextMap: Record<string, string>): void {
  try {
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(nextMap)) {
      if (
        typeof value === 'string' &&
        (value.startsWith('data:image/') ||
          value.startsWith('https://') ||
          value.startsWith('http://'))
      ) {
        clean[key] = value;
      }
    }
    localStorage.setItem(STAFF_AVATARS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Abaikan jika localStorage penuh
  }
}

export function saveStoredStaffAvatar(
  staffId: string,
  dataUrl: string | null
): Record<string, string> {
  const current = getStoredStaffAvatars();
  const next = { ...current };
  if (!dataUrl) {
    delete next[staffId];
  } else {
    next[staffId] = dataUrl;
  }
  try {
    localStorage.setItem(STAFF_AVATARS_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    throw new Error(
      'Penyimpanan browser penuh. Gunakan foto profil dengan ukuran lebih kecil atau hapus foto lama.'
    );
  }
}

/**
 * Mengompres & memotong foto profil pegawai ke rasio persegi 1:1 (maks. 256px, <= 90KB)
 * agar ringan disimpan di browser untuk setiap pegawai.
 */
export async function compressProfileAvatarOnCanvas(file: File): Promise<string> {
  const isHeic =
    /\.(heic|heif)$/i.test(file.name) ||
    file.type === 'image/heic' ||
    file.type === 'image/heif';
  if (isHeic) {
    throw new Error(
      'Format HEIC/HEIF belum didukung langsung oleh browser. Ubah ke JPG atau PNG terlebih dahulu.'
    );
  }

  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|bmp|avif|jfif)$/i.test(file.name);
  if (!isImage) {
    throw new Error('Harap pilih file foto yang valid (JPG, PNG, atau WebP).');
  }

  const dataUrlFromFile = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file foto profil.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('Foto profil tidak dapat diproses. Gunakan format JPG, PNG, atau WebP.'));
    image.src = dataUrlFromFile;
  });

  const srcW = img.naturalWidth || img.width || 256;
  const srcH = img.naturalHeight || img.height || 256;
  const cropSide = Math.min(srcW, srcH);
  const sx = Math.max(0, Math.round((srcW - cropSide) / 2));
  const sy = Math.max(0, Math.round((srcH - cropSide) / 2));
  const targetSize = Math.min(224, cropSide);

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak didukung pada browser ini.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, targetSize, targetSize);

  const webpUrl = canvas.toDataURL('image/webp', 0.8);
  if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= 42_000) {
    return webpUrl;
  }

  let quality = 0.8;
  let jpegUrl = canvas.toDataURL('image/jpeg', quality);
  while (jpegUrl.length > 42_000 && quality > 0.3) {
    quality -= 0.1;
    jpegUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return jpegUrl;
}

const STAFF_NOTIFICATIONS_STORAGE_KEY = 'nawasena_staff_notifications_v1';
const STAFF_DISMISSED_NOTIF_KEY = 'nawasena_staff_dismissed_notif_v1';

export interface StaffAssignmentNotification {
  id: string;
  targetStaffName: string;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  sumberPasien: string;
  createdByName: string;
  createdAt: string;
  rowNumber?: number;
}

export interface PendingStaffClientTask {
  notificationId: string;
  client: ClientRecord;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  sumberPasien: string;
  assignedBy: string;
  createdAt?: string;
}

function buildClientNotificationKey(
  noRekamMedis: unknown,
  clientName: unknown,
  rowNumber?: number
): string {
  const rm = String(noRekamMedis || '').trim().toLowerCase();
  if (rm) return `rm:${rm}`;
  if (typeof rowNumber === 'number' && rowNumber >= 2) return `row:${rowNumber}`;
  return `name:${String(clientName || '').trim().toLowerCase()}`;
}

const STAFF_COMPLETION_DETAIL_KEYS: Array<keyof ClientRecord> = [
  'NIK',
  'NAMA IBU',
  'NAMA AYAH',
  'TEMPAT LAHIR',
  'TANGGAL LAHIR',
  'JL/DESA - RT/RW',
  'DESA/KELURAHAN',
  'KECAMATAN',
  'KABUPATEN',
  'NO TELEPON/ HP',
  'NAMA KELUARGA (BS DIHUB)',
];

export function hasClientStaffDetailsEmpty(client: ClientRecord): boolean {
  return STAFF_COMPLETION_DETAIL_KEYS.every((k) => String(client[k] ?? '').trim() === '');
}

export function isClientPendingStaffCompletion(client: ClientRecord): boolean {
  const nama = getClientDisplayName(client);
  const konselor = String(client['NAMA KONSELOR'] || '').trim();
  const pulang = String(client['TANGGAL KEPULANGAN'] || '').trim();
  if (!nama || !konselor || pulang) return false;
  return hasClientStaffDetailsEmpty(client);
}

const ADMIN_UPLOADED_CLIENTS_KEY = 'nawasena_admin_uploaded_clients_v1';

export interface AdminUploadedClientEntry {
  noRekamMedis?: string;
  namaLengkap?: string;
  namaSementara?: string;
  tanggalKedatangan?: string;
  rowNumber?: number;
  source: 'registrasi' | 'form' | 'import';
  uploadedAt: string;
}

let cachedAdminUploadedClients: AdminUploadedClientEntry[] | null = null;

function readAdminUploadedClients(): AdminUploadedClientEntry[] {
  if (cachedAdminUploadedClients) return cachedAdminUploadedClients;
  try {
    const raw = localStorage.getItem(ADMIN_UPLOADED_CLIENTS_KEY);
    if (!raw) {
      cachedAdminUploadedClients = [];
      return cachedAdminUploadedClients;
    }
    const parsed = JSON.parse(raw);
    cachedAdminUploadedClients = Array.isArray(parsed)
      ? (parsed as AdminUploadedClientEntry[])
      : [];
    return cachedAdminUploadedClients;
  } catch {
    return [];
  }
}

export function recordAdminUploadedClient(params: {
  noRekamMedis?: string;
  namaLengkap?: string;
  namaSementara?: string;
  tanggalKedatangan?: string;
  rowNumber?: number | null;
  source: 'registrasi' | 'form' | 'import';
}): void {
  const rm = String(params.noRekamMedis || '').trim();
  const namaLengkap = String(params.namaLengkap || '').trim();
  const namaSementara = String(params.namaSementara || '').trim();
  const tglDatang = toDateInputValue(params.tanggalKedatangan) || String(params.tanggalKedatangan || '').trim();
  const rowNum =
    typeof params.rowNumber === 'number' && params.rowNumber >= 2 ? params.rowNumber : undefined;
  if (!rm && !namaLengkap && !namaSementara && !rowNum) return;

  try {
    const list = readAdminUploadedClients();
    const filtered = list.filter((entry) => {
      if (rm && entry.noRekamMedis && entry.noRekamMedis.toLowerCase() === rm.toLowerCase()) {
        return false;
      }
      if (rowNum && entry.rowNumber === rowNum) return false;
      return true;
    });
    filtered.push({
      noRekamMedis: rm || undefined,
      namaLengkap: namaLengkap || undefined,
      namaSementara: namaSementara || undefined,
      tanggalKedatangan: tglDatang || undefined,
      rowNumber: rowNum,
      source: params.source,
      uploadedAt: new Date().toISOString(),
    });
    const nextList = filtered.slice(-300);
    cachedAdminUploadedClients = nextList;
    localStorage.setItem(ADMIN_UPLOADED_CLIENTS_KEY, JSON.stringify(nextList));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function syncServerAdminUploadedClients(
  serverEntries: Array<{
    noRekamMedis?: string;
    namaLengkap?: string;
    namaSementara?: string;
    tanggalKedatangan?: string;
    rowNumber?: number;
    source?: 'registrasi' | 'form' | 'import';
    uploadedAt?: string;
  }> = []
): void {
  if (!Array.isArray(serverEntries) || serverEntries.length === 0) return;
  try {
    const localList = readAdminUploadedClients();
    const merged = [...localList];
    serverEntries.forEach((srv) => {
      const rm = String(srv.noRekamMedis || '').trim();
      const namaLengkap = String(srv.namaLengkap || '').trim();
      const namaSementara = String(srv.namaSementara || '').trim();
      const rowNum =
        typeof srv.rowNumber === 'number' && srv.rowNumber >= 2 ? srv.rowNumber : undefined;
      if (!rm && !namaLengkap && !namaSementara && !rowNum) return;

      const exists = merged.some((loc) => {
        if (rm && loc.noRekamMedis && loc.noRekamMedis.toLowerCase() === rm.toLowerCase()) {
          return true;
        }
        if (rowNum && loc.rowNumber === rowNum) return true;
        return false;
      });
      if (!exists) {
        merged.push({
          noRekamMedis: rm || undefined,
          namaLengkap: namaLengkap || undefined,
          namaSementara: namaSementara || undefined,
          tanggalKedatangan: toDateInputValue(srv.tanggalKedatangan) || srv.tanggalKedatangan || undefined,
          rowNumber: rowNum,
          source: srv.source || 'form',
          uploadedAt: srv.uploadedAt || new Date().toISOString(),
        });
      }
    });
    const nextList = merged.slice(-300);
    cachedAdminUploadedClients = nextList;
    localStorage.setItem(ADMIN_UPLOADED_CLIENTS_KEY, JSON.stringify(nextList));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

function findMatchingAdminUploadedEntry(
  client: ClientRecord,
  entries: AdminUploadedClientEntry[]
): AdminUploadedClientEntry | null {
  const rm = String(client['NO REKAM MEDIS'] || '').trim().toLowerCase();
  const namaLengkap = String(client['NAMA LENGKAP'] || '').trim().toLowerCase();
  const namaSementara = String(client['NAMA SEMENTARA'] || '').trim().toLowerCase();
  const tglDatang = toDateInputValue(getTanggalKedatanganRaw(client));
  const rowNum = typeof client._rowNumber === 'number' ? client._rowNumber : undefined;

  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    const entryRm = String(entry.noRekamMedis || '').trim().toLowerCase();
    if (rm && entryRm && rm === entryRm) return entry;

    const entryNameA = String(entry.namaLengkap || '').trim().toLowerCase();
    const entryNameB = String(entry.namaSementara || '').trim().toLowerCase();
    const nameMatched =
      (namaLengkap && (namaLengkap === entryNameA || namaLengkap === entryNameB)) ||
      (namaSementara && (namaSementara === entryNameA || namaSementara === entryNameB));
    if (nameMatched) {
      if (
        !entry.rowNumber ||
        !rowNum ||
        entry.rowNumber === rowNum ||
        (tglDatang && entry.tanggalKedatangan && tglDatang === entry.tanggalKedatangan)
      ) {
        return entry;
      }
    }
  }
  return null;
}

export function isNewClient(client: ClientRecord, _todayIso?: string): boolean {
  return Boolean(client);
}

export function addStaffAssignmentNotification(params: {
  targetStaffName: string;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  sumberPasien: string;
  createdByName: string;
  rowNumber?: number;
}): void {
  const target = params.targetStaffName.trim();
  const clientName = params.clientName.trim();
  if (!target || !clientName) return;

  try {
    const raw = localStorage.getItem(STAFF_NOTIFICATIONS_STORAGE_KEY);
    const list: StaffAssignmentNotification[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    const newKey = buildClientNotificationKey(
      params.noRekamMedis,
      clientName,
      params.rowNumber
    );
    const filtered = safeList.filter((item) => {
      const itemKey = buildClientNotificationKey(
        item.noRekamMedis,
        item.clientName,
        item.rowNumber
      );
      return !(
        item.targetStaffName.trim().toLowerCase() === target.toLowerCase() &&
        itemKey === newKey
      );
    });
    filtered.push({
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      targetStaffName: target,
      clientName,
      noRekamMedis: params.noRekamMedis.trim(),
      tanggalKedatangan: params.tanggalKedatangan.trim(),
      sumberPasien: params.sumberPasien.trim(),
      createdByName: params.createdByName.trim() || 'Master Admin',
      createdAt: new Date().toISOString(),
      rowNumber: params.rowNumber,
    });
    localStorage.setItem(STAFF_NOTIFICATIONS_STORAGE_KEY, JSON.stringify(filtered.slice(-200)));

    // Hapus dari daftar dismissed jika ada penugasan baru dengan kunci yang sama
    const dismissedRaw = localStorage.getItem(STAFF_DISMISSED_NOTIF_KEY);
    if (dismissedRaw) {
      const dismissedMap = JSON.parse(dismissedRaw) as Record<string, string[]>;
      const staffKey = target.toLowerCase();
      if (Array.isArray(dismissedMap[staffKey])) {
        dismissedMap[staffKey] = dismissedMap[staffKey].filter((k) => k !== newKey);
        localStorage.setItem(STAFF_DISMISSED_NOTIF_KEY, JSON.stringify(dismissedMap));
      }
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function dismissStaffAssignmentNotification(
  staffName: string,
  client: ClientRecord
): void {
  const staffKey = staffName.trim().toLowerCase();
  if (!staffKey) return;
  const clientKey = buildClientNotificationKey(
    client['NO REKAM MEDIS'],
    getClientDisplayName(client),
    client._rowNumber
  );

  try {
    const raw = localStorage.getItem(STAFF_DISMISSED_NOTIF_KEY);
    const dismissedMap: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const existing = Array.isArray(dismissedMap[staffKey]) ? dismissedMap[staffKey] : [];
    if (!existing.includes(clientKey)) {
      dismissedMap[staffKey] = [...existing, clientKey].slice(-200);
      localStorage.setItem(STAFF_DISMISSED_NOTIF_KEY, JSON.stringify(dismissedMap));
    }
  } catch {
    // Abaikan
  }
}

export function getPendingStaffClientTasks(
  staff: { id: string; name: string; roles: { masterAdmin: boolean } } | null | undefined,
  clients: ClientRecord[]
): PendingStaffClientTask[] {
  if (!staff || !staff.name.trim()) return [];
  const staffKey = staff.name.trim().toLowerCase();

  let dismissedKeys = new Set<string>();
  let storedNotifications: StaffAssignmentNotification[] = [];
  try {
    const dismissedRaw = localStorage.getItem(STAFF_DISMISSED_NOTIF_KEY);
    if (dismissedRaw) {
      const map = JSON.parse(dismissedRaw) as Record<string, string[]>;
      if (Array.isArray(map[staffKey])) {
        dismissedKeys = new Set(map[staffKey]);
      }
    }
    const notifRaw = localStorage.getItem(STAFF_NOTIFICATIONS_STORAGE_KEY);
    if (notifRaw) {
      const parsed = JSON.parse(notifRaw);
      if (Array.isArray(parsed)) {
        storedNotifications = parsed.filter(
          (n: StaffAssignmentNotification) =>
            String(n.targetStaffName || '').trim().toLowerCase() === staffKey
        );
      }
    }
  } catch {
    // Abaikan
  }

  const storedByClientKey = new Map<string, StaffAssignmentNotification>();
  storedNotifications.forEach((n) => {
    const k = buildClientNotificationKey(n.noRekamMedis, n.clientName, n.rowNumber);
    storedByClientKey.set(k, n);
  });

  const tasks: PendingStaffClientTask[] = [];
  const seenKeys = new Set<string>();

  clients.forEach((client) => {
    const konselor = String(client['NAMA KONSELOR'] || '').trim().toLowerCase();
    if (!konselor || konselor !== staffKey) return;
    if (!isClientPendingStaffCompletion(client)) return;

    const k = buildClientNotificationKey(
      client['NO REKAM MEDIS'],
      getClientDisplayName(client),
      client._rowNumber
    );
    if (dismissedKeys.has(k) || seenKeys.has(k)) return;
    seenKeys.add(k);

    const matchedNotif = storedByClientKey.get(k);
    tasks.push({
      notificationId: matchedNotif?.id || `task-${k}`,
      client,
      clientName: getClientDisplayName(client),
      noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
      tanggalKedatangan: getTanggalKedatanganRaw(client),
      sumberPasien: String(client['SUMBER PASIEN'] || '').trim(),
      assignedBy: matchedNotif?.createdByName || String(client._createdByName || 'Master Admin'),
      createdAt: matchedNotif?.createdAt,
    });
  });

  return tasks;
}

const EARLY_DISCHARGE_NOTIF_KEY = 'nawasena_early_discharge_notif_v1';
const EARLY_DISCHARGE_DISMISSED_KEY = 'nawasena_early_discharge_dismissed_v1';
const DISCHARGE_FEEDBACK_NOTIF_KEY = 'nawasena_discharge_feedback_notif_v1';
const DISCHARGE_FEEDBACK_DISMISSED_KEY = 'nawasena_discharge_feedback_dismissed_v1';
const DISCHARGE_SNAPSHOT_KEY = 'nawasena_client_discharge_snapshot_v1';

export interface EarlyDischargeAlert {
  id: string;
  clientKey: string;
  client: ClientRecord;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  tanggalKepulangan: string;
  daysCount: number;
  status23Hari: string;
  konselorName: string;
  dischargedByName: string;
}

interface StoredEarlyDischargeEntry {
  clientKey: string;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  tanggalKepulangan: string;
  daysCount: number;
  status23Hari: string;
  konselorName: string;
  dischargedById?: string;
  dischargedByName?: string;
  createdAt: string;
}

export interface DischargeFeedbackAlert {
  id: string;
  clientKey: string;
  client: ClientRecord;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  tanggalKepulangan: string;
  lamaPerawatan: string;
  daysCount: number | null;
  status23Hari: string;
  konselorName: string;
  dischargedById: string;
  dischargedByName: string;
  createdAt: string;
}

export interface StoredDischargeFeedbackEntry {
  id: string;
  clientKey: string;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  tanggalKepulangan: string;
  lamaPerawatan: string;
  daysCount: number | null;
  status23Hari: string;
  konselorName: string;
  dischargedById: string;
  dischargedByName: string;
  rowNumber?: number;
  createdAt: string;
}

interface DischargeSnapshotState {
  initialized: boolean;
  statuses: Record<string, boolean>;
}

function readStoredEarlyEntries(): StoredEarlyDischargeEntry[] {
  try {
    const raw = localStorage.getItem(EARLY_DISCHARGE_NOTIF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredEarlyDischargeEntry[]) : [];
  } catch {
    return [];
  }
}

function readStoredFeedbackEntries(): StoredDischargeFeedbackEntry[] {
  try {
    const raw = localStorage.getItem(DISCHARGE_FEEDBACK_NOTIF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredDischargeFeedbackEntry[]) : [];
  } catch {
    return [];
  }
}

function writeStoredFeedbackEntries(entries: StoredDischargeFeedbackEntry[]): void {
  try {
    localStorage.setItem(DISCHARGE_FEEDBACK_NOTIF_KEY, JSON.stringify(entries.slice(-200)));
  } catch {
    // Abaikan jika localStorage penuh
  }
}

function readDischargeSnapshot(): DischargeSnapshotState {
  try {
    const raw = localStorage.getItem(DISCHARGE_SNAPSHOT_KEY);
    if (!raw) return { initialized: false, statuses: {} };
    const parsed = JSON.parse(raw) as Partial<DischargeSnapshotState>;
    if (parsed && typeof parsed.statuses === 'object' && parsed.statuses !== null) {
      return {
        initialized: Boolean(parsed.initialized),
        statuses: parsed.statuses as Record<string, boolean>,
      };
    }
  } catch {
    // Abaikan
  }
  return { initialized: false, statuses: {} };
}

function writeDischargeSnapshot(snapshot: DischargeSnapshotState): void {
  try {
    localStorage.setItem(DISCHARGE_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Abaikan
  }
}

function isClientCurrentlyDischarged(client: ClientRecord): boolean {
  const status = String(client['STATUS KEPULANGAN'] || '').trim().toUpperCase();
  const pulang = toDateInputValue(client['TANGGAL KEPULANGAN']);
  return status === 'DIPULANGKAN' || Boolean(pulang);
}

export function addEarlyDischargeNotification(params: {
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  tanggalKepulangan: string;
  daysCount: number;
  konselorName: string;
  dischargedById?: string;
  dischargedByName?: string;
  rowNumber?: number;
}): void {
  if (params.daysCount >= 28 || params.daysCount < 0) return;
  try {
    const clientKey = buildClientNotificationKey(
      params.noRekamMedis,
      params.clientName,
      params.rowNumber
    );
    const safeList = readStoredEarlyEntries();
    const filtered = safeList.filter((item) => item.clientKey !== clientKey);
    filtered.push({
      clientKey,
      clientName: params.clientName.trim(),
      noRekamMedis: params.noRekamMedis.trim(),
      tanggalKedatangan: params.tanggalKedatangan.trim(),
      tanggalKepulangan: params.tanggalKepulangan.trim(),
      daysCount: params.daysCount,
      status23Hari: `${params.daysCount}/28`,
      konselorName: params.konselorName.trim() || 'Konselor',
      dischargedById: String(params.dischargedById || '').trim(),
      dischargedByName:
        String(params.dischargedByName || params.konselorName || 'Konselor').trim(),
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem(EARLY_DISCHARGE_NOTIF_KEY, JSON.stringify(filtered.slice(-200)));

    const dismissedRaw = localStorage.getItem(EARLY_DISCHARGE_DISMISSED_KEY);
    if (dismissedRaw) {
      const dismissed = JSON.parse(dismissedRaw) as string[];
      if (Array.isArray(dismissed)) {
        localStorage.setItem(
          EARLY_DISCHARGE_DISMISSED_KEY,
          JSON.stringify(dismissed.filter((k) => k !== clientKey))
        );
      }
    }
  } catch {
    // Abaikan jika localStorage penuh
  }
}

export function addDischargeFeedbackNotification(params: {
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  tanggalKepulangan: string;
  lamaPerawatan?: string;
  daysCount: number | null;
  status23Hari?: string;
  konselorName: string;
  dischargedById?: string;
  dischargedByName?: string;
  rowNumber?: number;
  createdAt?: string;
  id?: string;
}): void {
  // Jika pulang >= 28 hari: TIDAK ADA notifikasi dan TIDAK ADA pop-up
  if (params.daysCount === null || params.daysCount >= 28 || params.daysCount < 0) return;

  const clientName = params.clientName.trim();
  if (!clientName && !params.noRekamMedis.trim()) return;

  const clientKey = buildClientNotificationKey(
    params.noRekamMedis,
    clientName,
    params.rowNumber
  );
  const days = params.daysCount;
  const computed23 =
    String(params.status23Hari || '').trim() ||
    (days !== null && days >= 0 && days < 28 ? `${days}/28` : '');
  const computedLama =
    String(params.lamaPerawatan || '').trim() ||
    (days !== null && days >= 0 ? `${days} Hari` : '');

  try {
    const safeList = readStoredFeedbackEntries();
    const filtered = safeList.filter((item) => item.clientKey !== clientKey);
    filtered.push({
      id: params.id || `dchg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clientKey,
      clientName: clientName || 'Klien',
      noRekamMedis: params.noRekamMedis.trim(),
      tanggalKedatangan: params.tanggalKedatangan.trim(),
      tanggalKepulangan: params.tanggalKepulangan.trim(),
      lamaPerawatan: computedLama,
      daysCount: days,
      status23Hari: computed23,
      konselorName: params.konselorName.trim() || 'Konselor',
      dischargedById: String(params.dischargedById || '').trim(),
      dischargedByName:
        String(params.dischargedByName || params.konselorName || 'Konselor').trim(),
      rowNumber: params.rowNumber,
      createdAt: params.createdAt || new Date().toISOString(),
    });
    writeStoredFeedbackEntries(filtered);

    // Pastikan jika klien dipulangkan ulang, status dismissed sebelumnya direset
    const dismissedRaw = localStorage.getItem(DISCHARGE_FEEDBACK_DISMISSED_KEY);
    if (dismissedRaw) {
      const dismissedMap = JSON.parse(dismissedRaw) as Record<string, string[]>;
      if (dismissedMap && typeof dismissedMap === 'object' && !Array.isArray(dismissedMap)) {
        let changed = false;
        Object.keys(dismissedMap).forEach((k) => {
          if (Array.isArray(dismissedMap[k]) && dismissedMap[k].includes(clientKey)) {
            dismissedMap[k] = dismissedMap[k].filter((x) => x !== clientKey);
            changed = true;
          }
        });
        if (changed) {
          localStorage.setItem(DISCHARGE_FEEDBACK_DISMISSED_KEY, JSON.stringify(dismissedMap));
        }
      }
    }

    const snapshot = readDischargeSnapshot();
    snapshot.statuses[clientKey] = true;
    writeDischargeSnapshot(snapshot);
  } catch {
    // Abaikan jika localStorage penuh
  }
}

export function removeDischargeNotificationsForClient(client: ClientRecord): void {
  const clientKey = buildClientNotificationKey(
    client['NO REKAM MEDIS'],
    getClientDisplayName(client),
    client._rowNumber
  );
  try {
    const earlyList = readStoredEarlyEntries().filter((e) => e.clientKey !== clientKey);
    localStorage.setItem(EARLY_DISCHARGE_NOTIF_KEY, JSON.stringify(earlyList));

    const feedbackList = readStoredFeedbackEntries().filter((e) => e.clientKey !== clientKey);
    writeStoredFeedbackEntries(feedbackList);

    const snapshot = readDischargeSnapshot();
    if (snapshot.statuses[clientKey]) {
      snapshot.statuses[clientKey] = false;
      writeDischargeSnapshot(snapshot);
    }
  } catch {
    // Abaikan
  }
}

export function dismissDischargeFeedbackNotification(
  staffId: string,
  client: ClientRecord
): void {
  const keyScope = staffId.trim().toLowerCase() || 'global';
  const clientKey = buildClientNotificationKey(
    client['NO REKAM MEDIS'],
    getClientDisplayName(client),
    client._rowNumber
  );
  try {
    const raw = localStorage.getItem(DISCHARGE_FEEDBACK_DISMISSED_KEY);
    const dismissedMap: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const existing = Array.isArray(dismissedMap[keyScope]) ? dismissedMap[keyScope] : [];
    if (!existing.includes(clientKey)) {
      dismissedMap[keyScope] = [...existing, clientKey].slice(-250);
      localStorage.setItem(DISCHARGE_FEEDBACK_DISMISSED_KEY, JSON.stringify(dismissedMap));
    }
  } catch {
    // Abaikan
  }
}

export function dismissEarlyDischargeNotification(
  client: ClientRecord,
  staffId?: string
): void {
  const clientKey = buildClientNotificationKey(
    client['NO REKAM MEDIS'],
    getClientDisplayName(client),
    client._rowNumber
  );
  try {
    const raw = localStorage.getItem(EARLY_DISCHARGE_DISMISSED_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    if (!safeList.includes(clientKey)) {
      localStorage.setItem(
        EARLY_DISCHARGE_DISMISSED_KEY,
        JSON.stringify([...safeList, clientKey].slice(-200))
      );
    }
  } catch {
    // Abaikan
  }
  if (staffId) {
    dismissDischargeFeedbackNotification(staffId, client);
  }
}

export function syncDischargeSnapshotAndDetectNew(
  clients: ClientRecord[],
  serverNotifs: Array<{
    id: string;
    clientName: string;
    noRekamMedis: string;
    tanggalKedatangan: string;
    tanggalKepulangan: string;
    lamaPerawatan?: string;
    status23Hari?: string;
    daysCount?: number | null;
    konselorName?: string;
    dischargedById?: string;
    dischargedByName?: string;
    rowNumber?: number;
    createdAt?: string;
  }> = []
): void {
  const clientByKey = new Map<string, ClientRecord>();
  const nextStatuses: Record<string, boolean> = {};

  clients.forEach((c) => {
    const key = buildClientNotificationKey(
      c['NO REKAM MEDIS'],
      getClientDisplayName(c),
      c._rowNumber
    );
    clientByKey.set(key, c);
    nextStatuses[key] = isClientCurrentlyDischarged(c);
  });

  const snapshot = readDischargeSnapshot();
  const existingEntries = readStoredFeedbackEntries();
  const entryMap = new Map<string, StoredDischargeFeedbackEntry>();
  existingEntries.forEach((entry) => {
    const matchedClient = clientByKey.get(entry.clientKey);
    // Hapus entri lama jika klien sudah dibatalkan kepulangannya di Spreadsheet
    if (clients.length > 0 && matchedClient && !isClientCurrentlyDischarged(matchedClient)) {
      return;
    }
    entryMap.set(entry.clientKey, entry);
  });

  // 1. Gabungkan notifikasi resmi dari server hanya untuk Pulang Cepat (< 28 Hari)
  serverNotifs.forEach((srv) => {
    const key = buildClientNotificationKey(srv.noRekamMedis, srv.clientName, srv.rowNumber);
    const matchedClient = clientByKey.get(key);
    if (clients.length > 0 && matchedClient && !isClientCurrentlyDischarged(matchedClient)) {
      return;
    }
    const days =
      typeof srv.daysCount === 'number'
        ? srv.daysCount
        : srv.tanggalKedatangan && srv.tanggalKepulangan
          ? calculateDaysBetween(srv.tanggalKedatangan, srv.tanggalKepulangan)
          : null;
    if (days === null || days >= 28 || days < 0) return;

    if (!entryMap.has(key)) {
      entryMap.set(key, {
        id: srv.id || `dchg-srv-${key}`,
        clientKey: key,
        clientName: String(srv.clientName || 'Klien').trim(),
        noRekamMedis: String(srv.noRekamMedis || '').trim(),
        tanggalKedatangan: String(srv.tanggalKedatangan || '').trim(),
        tanggalKepulangan: String(srv.tanggalKepulangan || '').trim(),
        lamaPerawatan:
          String(srv.lamaPerawatan || '').trim() || `${days} Hari`,
        daysCount: days,
        status23Hari: String(srv.status23Hari || '').trim() || `${days}/28`,
        konselorName: String(srv.konselorName || '').trim() || 'Konselor',
        dischargedById: String(srv.dischargedById || '').trim(),
        dischargedByName:
          String(srv.dischargedByName || srv.konselorName || 'Konselor').trim(),
        rowNumber: srv.rowNumber,
        createdAt: srv.createdAt || new Date().toISOString(),
      });
    }
  });

  // 2. Deteksi perubahan status aktif -> dipulangkan dari Spreadsheet HANYA jika < 28 hari
  const todayIso = new Date().toISOString().slice(0, 10);
  clients.forEach((client) => {
    const key = buildClientNotificationKey(
      client['NO REKAM MEDIS'],
      getClientDisplayName(client),
      client._rowNumber
    );
    if (!nextStatuses[key]) return;

    const wasDischargedBefore = snapshot.initialized ? Boolean(snapshot.statuses[key]) : false;
    const arrival = toDateInputValue(getTanggalKedatanganRaw(client));
    const pulang = toDateInputValue(client['TANGGAL KEPULANGAN']);
    const days = arrival && pulang ? calculateDaysBetween(arrival, pulang) : null;
    if (days === null || days >= 28 || days < 0) return;

    const daysSincePulang = pulang ? calculateDaysBetween(pulang, todayIso) : null;

    const shouldCreateOnFirstLoad =
      !snapshot.initialized &&
      daysSincePulang !== null &&
      daysSincePulang >= 0 &&
      daysSincePulang <= 7;

    const transitionedToDischarged = snapshot.initialized && !wasDischargedBefore;

    if ((transitionedToDischarged || shouldCreateOnFirstLoad) && !entryMap.has(key)) {
      const konselor = String(client['NAMA KONSELOR'] || '').trim() || 'Konselor';
      const lama = String(client['LAMA PERAWATAN'] || '').trim() || `${days} Hari`;
      const status23 = getClient23HariDisplay(client) || `${days}/28`;
      entryMap.set(key, {
        id: `dchg-sync-${key}`,
        clientKey: key,
        clientName: getClientDisplayName(client) || 'Klien',
        noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
        tanggalKedatangan: arrival,
        tanggalKepulangan: pulang,
        lamaPerawatan: lama,
        daysCount: days,
        status23Hari: status23,
        konselorName: konselor,
        dischargedById: '',
        dischargedByName: konselor,
        rowNumber: client._rowNumber,
        createdAt: new Date().toISOString(),
      });
    }
  });

  writeStoredFeedbackEntries(Array.from(entryMap.values()));
  writeDischargeSnapshot({
    initialized: true,
    statuses: nextStatuses,
  });
}

export function getEarlyDischargeAlertsForMasterAdmin(
  staff: { id: string; name: string; roles: { masterAdmin: boolean } } | null | undefined,
  clients: ClientRecord[]
): EarlyDischargeAlert[] {
  if (!staff || !staff.roles.masterAdmin) return [];

  let dismissedKeys = new Set<string>();
  try {
    const dismissedRaw = localStorage.getItem(EARLY_DISCHARGE_DISMISSED_KEY);
    if (dismissedRaw) {
      const arr = JSON.parse(dismissedRaw);
      if (Array.isArray(arr)) {
        dismissedKeys = new Set(arr.map(String));
      }
    }
  } catch {
    // Abaikan
  }

  const storedEarlyByKey = new Map<string, StoredEarlyDischargeEntry>();
  readStoredEarlyEntries().forEach((e) => storedEarlyByKey.set(e.clientKey, e));
  const storedFeedbackByKey = new Map<string, StoredDischargeFeedbackEntry>();
  readStoredFeedbackEntries().forEach((e) => storedFeedbackByKey.set(e.clientKey, e));

  const alerts: EarlyDischargeAlert[] = [];
  const seenKeys = new Set<string>();

  clients.forEach((client) => {
    const status = String(client['STATUS KEPULANGAN'] || '').trim().toUpperCase();
    const pulang = toDateInputValue(client['TANGGAL KEPULANGAN']);
    const arrival = toDateInputValue(getTanggalKedatanganRaw(client));
    if (status !== 'DIPULANGKAN' && !pulang) return;
    if (!arrival || !pulang) return;

    const days = calculateDaysBetween(arrival, pulang);
    if (days === null || days >= 28) return;

    // Jika Master Admin sudah mengisi Tanggal Seharusnya Pulang, notifikasi pengisian tanggal dianggap selesai
    if (String(client['TANGGAL SEHARUSNYA PULANG'] || '').trim()) return;

    const key = buildClientNotificationKey(
      client['NO REKAM MEDIS'],
      getClientDisplayName(client),
      client._rowNumber
    );
    if (dismissedKeys.has(key) || seenKeys.has(key)) return;
    seenKeys.add(key);

    const earlyMeta = storedEarlyByKey.get(key);
    const fbMeta = storedFeedbackByKey.get(key);
    const konselor = String(client['NAMA KONSELOR'] || '').trim() || 'Konselor';
    const dischargedByName =
      fbMeta?.dischargedByName || earlyMeta?.dischargedByName || konselor;

    alerts.push({
      id: `early-${key}`,
      clientKey: key,
      client,
      clientName: getClientDisplayName(client),
      noRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
      tanggalKedatangan: arrival,
      tanggalKepulangan: pulang,
      daysCount: days,
      status23Hari: `${days}/28`,
      konselorName: konselor,
      dischargedByName,
    });
  });

  return alerts;
}

export function getDischargeFeedbackAlertsForMasterAdmin(
  _staff: { id: string; name: string; roles: { masterAdmin: boolean } } | null | undefined,
  _clients: ClientRecord[],
  _excludeClientKeys?: Set<string>
): DischargeFeedbackAlert[] {
  // Kepulangan >= 28 hari TIDAK menimbulkan notifikasi/pop-up;
  // Kepulangan < 28 hari sepenuhnya ditangani oleh getEarlyDischargeAlertsForMasterAdmin.
  return [];
}

/**
 * Memformat string tanggal/jam (ISO atau DD/MM/YYYY HH:mm) agar rapi ditampilkan di UI.
 */
export function formatTimestampDisplay(raw: string | undefined | null): string {
  const val = String(raw ?? '').trim();
  if (!val) return '-';

  // Jika sudah dalam format DD/MM/YYYY HH:mm
  if (/^\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/.test(val)) {
    return val;
  }

  const parsed = new Date(val);
  if (!Number.isNaN(parsed.getTime())) {
    const datePart = parsed.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const hh = String(parsed.getHours()).padStart(2, '0');
    const min = String(parsed.getMinutes()).padStart(2, '0');
    return `${datePart} ${hh}:${min}`;
  }

  return val;
}

