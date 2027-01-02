import {
  ClientPostPayload,
  ClientRecord,
  createEmptyClientForm,
  KonselorSavePayload,
} from '../types/client';
import {
  AssistantAssignmentNotification,
  ClientHandlingDecision,
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanStepKey,
} from '../types/tahapan';

export const API_URL =
  'https://script.google.com/macros/s/AKfycby1cbxHmlWW56hDhVBAg8ArKVCJyr-Afg_xmL8dcStkb87Iuwz4D1uYodFfM_DP6lr9/exec';

export const DEFAULT_GAS_API_URL = API_URL;

const LEGACY_GAS_API_URLS = new Set<string>([
  'https://script.google.com/macros/s/AKfycbzkgifFDdrwj52jPThDM4rwUraNtGSmWMUUx0Upl7Glh2exzf0FgAeTGBwItp_blafq/exec',
  'https://script.google.com/macros/s/AKfycbzX7KSR2p9rB1YD3iACRWEoAJ_1vTaiC6pVAQzYr2TIv0v50Hujp84VqKTnAVuO8V8/exec',
  'https://script.google.com/macros/s/AKfycbx2-L0AfTMvZU4zDm2RhlpgRDrAZ2OWgN_qfH2a02OVJya_D1LeKkaM1saHRxwMbbjO9Q/exec',
  'https://script.google.com/macros/s/AKfycbyCdCrGgV0eZCfOjQQxwiuj620ZZR22nObPX2qTMxXccGHe7EwLQfWZkQT6PRoxuRvEKg/exec',
  'https://script.google.com/macros/s/AKfycby_xXZUF-HUPXrU9bDMOyB-rFol38MJpxABGTrBAflfA_Px0Xs0cxIFneFXN6UqDSKz/exec',
]);

export const GAS_URL_STORAGE_KEY = 'nawasena_gas_api_url_v1';

export function getGasApiUrl(): string {
  try {
    const saved = localStorage.getItem(GAS_URL_STORAGE_KEY);
    if (saved) {
      const trimmed = saved.trim();
      if (LEGACY_GAS_API_URLS.has(trimmed)) {
        localStorage.removeItem(GAS_URL_STORAGE_KEY);
        return DEFAULT_GAS_API_URL;
      }
      if (trimmed.startsWith('https://script.google.com/')) {
        return trimmed;
      }
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
  return DEFAULT_GAS_API_URL;
}

export function setGasApiUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed || trimmed === DEFAULT_GAS_API_URL) {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    } else {
      localStorage.setItem(GAS_URL_STORAGE_KEY, trimmed);
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export const DEFAULT_DRIVE_FOLDER_ID = '1EbYJRwwGjdD192zcR5VS8kCepIEL2BIZ';
export const DEFAULT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1EbYJRwwGjdD192zcR5VS8kCepIEL2BIZ?usp=drive_link';

export const STAFF_PROFILE_DRIVE_FOLDER_ID = '19eVWiEwkHavcXaVfRyp0bK9EBRiZf4ID';
export const STAFF_PROFILE_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/19eVWiEwkHavcXaVfRyp0bK9EBRiZf4ID?usp=sharing';

export interface DischargeNotificationServerItem {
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
}

export interface AdminUploadedClientServerItem {
  noRekamMedis?: string;
  namaLengkap?: string;
  namaSementara?: string;
  tanggalKedatangan?: string;
  rowNumber?: number;
  source?: 'registrasi' | 'form' | 'import';
  uploadedAt?: string;
}

export interface GetClientsResponse {
  status: string;
  data?: ClientRecord[];
  dischargeNotifications?: DischargeNotificationServerItem[];
  adminUploadedClients?: AdminUploadedClientServerItem[];
  tahapanSupported?: boolean;
  tahapanKlien?: TahapanClientRow[];
  tahapanDecisions?: Record<string, TahapanCukup1xDecision>;
  assistantNotifications?: AssistantAssignmentNotification[];
  handlingDecisions?: Record<string, ClientHandlingDecision>;
  message?: string;
}

export interface PostClientResponse {
  status: string;
  action?: string;
  rowNumber?: number;
  no?: string | number;
  no2?: string | number;
  message?: string;
  warning?: string;
  photoErrors?: string[];
  data?: unknown;
  fotoUrl?: string;
  fotoKedatanganUrl?: string;
  fotoKonselingUrl?: string;
  fotoKepulanganUrl?: string;
  fotoKtpUrl?: string;
  fotoKkUrl?: string;
  trashSupported?: boolean;
  deletedDriveCount?: number;
  driveTrashErrors?: string[];
  resequencedCount?: number;
  renamedPhotosCount?: number;
  konselorSupported?: boolean;
}

export interface MonthlyReportResponse {
  status: string;
  pdfUrl?: string;
  excelUrl?: string;
  linkPdf?: string;
  linkExcel?: string;
  pdfFileName?: string;
  excelFileName?: string;
  totalRows?: number;
  message?: string;
}

export interface StaffMemberRecord {
  id: string;
  name: string;
  password: string;
  fotoProfil?: string;
  roles: {
    konselor: boolean;
    pj: boolean;
    asst: boolean;
    masterAdmin: boolean;
  };
}

function hasSubstantiveClientData(row: ClientRecord): boolean {
  const fieldsToCheck: Array<keyof ClientRecord> = [
    'NAMA LENGKAP',
    'NAMA SEMENTARA',
    'NO REKAM MEDIS',
    'NIK',
    'TANGGAL KEDATANGAN',
    'TANGGAL',
    'NO TELEPON/ HP',
    'FOTO KEDATANGAN',
    'FOTO KONSELING',
    'FOTO KEPULANGAN',
    'FOTO KTP / SIM / PASPOR',
    'FOTO KK',
    'FOTO',
  ];
  return fieldsToCheck.some((key) => String(row[key] ?? '').trim() !== '');
}

/**
 * Mengambil seluruh data klien beserta notifikasi kepulangan dari Google Apps Script REST API.
 */
export async function fetchClientsWithNotifications(): Promise<{
  clients: ClientRecord[];
  dischargeNotifications: DischargeNotificationServerItem[];
  adminUploadedClients: AdminUploadedClientServerItem[];
  tahapanSupported: boolean;
  tahapanKlien: TahapanClientRow[];
  tahapanDecisions: Record<string, TahapanCukup1xDecision>;
  assistantNotifications: AssistantAssignmentNotification[];
  handlingDecisions: Record<string, ClientHandlingDecision>;
}> {
  let response: Response;
  try {
    const baseUrl = getGasApiUrl();
    const separator = baseUrl.includes('?') ? '&' : '?';
    response = await fetch(`${baseUrl}${separator}_ts=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
    });
  } catch {
    throw new Error(
      'Tidak dapat terhubung ke Google Apps Script. Periksa koneksi internet atau akses Web App ("Anyone").'
    );
  }

  if (!response.ok) {
    throw new Error(`Gagal memuat data dari server (HTTP ${response.status}).`);
  }

  const text = await response.text();
  if (text.trim().startsWith('<')) {
    throw new Error(
      'Server Google Apps Script mengembalikan halaman HTML/otorisasi. Pastikan Web App di-deploy dengan akses "Anyone".'
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    throw new Error('Respons server bukan format JSON yang valid.');
  }

  let rawRows: ClientRecord[] = [];
  let dischargeNotifications: DischargeNotificationServerItem[] = [];
  let adminUploadedClients: AdminUploadedClientServerItem[] = [];
  let tahapanSupported = false;
  let tahapanKlien: TahapanClientRow[] = [];
  let tahapanDecisions: Record<string, TahapanCukup1xDecision> = {};
  let assistantNotifications: AssistantAssignmentNotification[] = [];
  let handlingDecisions: Record<string, ClientHandlingDecision> = {};
  if (Array.isArray(parsedJson)) {
    rawRows = parsedJson as ClientRecord[];
  } else if (parsedJson && typeof parsedJson === 'object') {
    const obj = parsedJson as GetClientsResponse;
    if (obj.status && obj.status !== 'success' && obj.status !== 'ok') {
      throw new Error(obj.message || 'Server mengembalikan status gagal saat mengambil data.');
    }
    rawRows = Array.isArray(obj.data) ? obj.data : [];
    if (Array.isArray(obj.dischargeNotifications)) {
      dischargeNotifications = obj.dischargeNotifications;
    }
    if (Array.isArray(obj.adminUploadedClients)) {
      adminUploadedClients = obj.adminUploadedClients;
    }
    if (obj.tahapanSupported === true) {
      tahapanSupported = true;
    }
    if (Array.isArray(obj.tahapanKlien)) {
      tahapanKlien = obj.tahapanKlien;
    }
    if (obj.tahapanDecisions && typeof obj.tahapanDecisions === 'object' && !Array.isArray(obj.tahapanDecisions)) {
      tahapanDecisions = obj.tahapanDecisions;
    }
    if (Array.isArray(obj.assistantNotifications)) {
      assistantNotifications = obj.assistantNotifications;
    }
    if (obj.handlingDecisions && typeof obj.handlingDecisions === 'object' && !Array.isArray(obj.handlingDecisions)) {
      handlingDecisions = obj.handlingDecisions;
    }
  } else {
    throw new Error('Format data dari server tidak dikenali.');
  }

  const clients = rawRows
    .map((row, idx) => ({
      ...row,
      _rowNumber:
        typeof row._rowNumber === 'number'
          ? row._rowNumber
          : typeof row.rowNumber === 'number'
            ? Number(row.rowNumber)
            : idx + 2,
    }))
    .filter(hasSubstantiveClientData);

  if (rawRows.length > 0 && clients.length === 0) {
    const firstKeys = Object.keys((rawRows[0] || {}) as Record<string, unknown>);
    const hasKopKey = firstKeys.some((k) =>
      k.toUpperCase().includes('YAYASAN REHABILITASI NAWASENA')
    );
    if (hasKopKey) {
      throw new Error(
        'URL Web App terhubung, tetapi kode Code.gs di Google Apps Script masih versi lama (membaca Baris 1 Kop Yayasan sebagai header). Tempel kode Code.gs terbaru ke Apps Script, jalankan rapikanTampilanSpreadsheet, lalu klik Deploy -> New version.'
      );
    }
  }

  return {
    clients,
    dischargeNotifications,
    adminUploadedClients,
    tahapanSupported,
    tahapanKlien,
    tahapanDecisions,
    assistantNotifications,
    handlingDecisions,
  };
}

/**
 * Mengambil seluruh data klien dari Google Apps Script REST API.
 * Mendukung respons berupa array JSON langsung maupun objek { status: 'success', data: [...] }.
 */
export async function fetchClients(): Promise<ClientRecord[]> {
  const res = await fetchClientsWithNotifications();
  return res.clients;
}

/**
 * Menyimpan atau memperbarui data klien ke Google Apps Script REST API.
 */
export async function saveClient(payload: ClientPostPayload): Promise<PostClientResponse> {
  let response: Response;
  try {
    response = await fetch(getGasApiUrl(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Gagal mengirim data ke Google Apps Script (koneksi/CORS). Pastikan Web App sudah di-deploy versi terbaru dengan akses "Anyone" dan izin Google Drive sudah disetujui.'
    );
  }

  if (!response.ok) {
    throw new Error(`Gagal menyimpan data ke server (HTTP ${response.status}).`);
  }

  const text = await response.text();
  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      'Server Google Apps Script mengembalikan halaman error/otorisasi. Pastikan Web App sudah di-deploy versi terbaru dan izin Drive sudah disetujui.'
    );
  }

  try {
    const json = JSON.parse(trimmed) as PostClientResponse;
    if (json.status && json.status !== 'success' && json.status !== 'ok') {
      throw new Error(json.message || 'Server menolak penyimpanan data.');
    }
    return json;
  } catch (err) {
    if (err instanceof SyntaxError) {
      return { status: 'success', message: trimmed || 'Data berhasil dikirim.' };
    }
    throw err;
  }
}

/**
 * Mengirim seluruh data Form Konselor (konselor, identitas, alamat, riwayat, foto)
 * dalam 1x HTTP POST request ke Google Apps Script.
 */
export async function saveKonselorClient(
  payload: KonselorSavePayload
): Promise<PostClientResponse> {
  let response: Response;
  try {
    response = await fetch(getGasApiUrl(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Gagal mengirim data Form Konselor ke Google Apps Script (koneksi/CORS). Pastikan Web App sudah di-deploy dengan akses "Anyone".'
    );
  }

  if (!response.ok) {
    throw new Error(`Gagal menyimpan data Form Konselor ke server (HTTP ${response.status}).`);
  }

  const text = await response.text();
  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      'Server Google Apps Script mengembalikan halaman error/otorisasi. Pastikan Web App sudah di-deploy versi terbaru dan izin Drive sudah disetujui.'
    );
  }

  try {
    const json = JSON.parse(trimmed) as PostClientResponse;
    if (json.status && json.status !== 'success' && json.status !== 'ok') {
      throw new Error(json.message || 'Server menolak penyimpanan data Form Konselor.');
    }
    return json;
  } catch (err) {
    if (err instanceof SyntaxError) {
      return { status: 'success', message: trimmed || 'Data Form Konselor berhasil disimpan.' };
    }
    throw err;
  }
}

/**
 * Memanggil fungsi buatLaporan(bulan, tahun) pada Google Apps Script
 * yang menyimpan file PDF & Excel ke folder Drive tujuan dan mengembalikan 2 tautan file.
 */
export async function generateMonthlyReport(
  bulan: string,
  tahun: string
): Promise<MonthlyReportResponse> {
  const baseUrl = getGasApiUrl();
  let response: Response;
  try {
    response = await fetch(baseUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'buatLaporan',
        bulan,
        tahun,
      }),
    });
  } catch {
    throw new Error(
      'Tidak dapat menghubungi server Apps Script untuk membuat laporan bulanan.'
    );
  }

  if (!response.ok) {
    throw new Error(`Gagal membuat laporan bulanan (HTTP ${response.status}).`);
  }

  const text = await response.text();
  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      'Apps Script mengembalikan HTML. Pastikan fungsi buatLaporan sudah ada pada kode terbaru dan sudah di-deploy ulang dengan akses "Anyone".'
    );
  }

  let json: MonthlyReportResponse;
  try {
    json = JSON.parse(trimmed) as MonthlyReportResponse;
  } catch {
    throw new Error('Respons server buatLaporan bukan JSON yang valid.');
  }

  if (json.status && json.status !== 'success' && json.status !== 'ok') {
    throw new Error(json.message || 'Server gagal membuat laporan bulanan.');
  }

  const pdfUrl = json.pdfUrl || json.linkPdf || '';
  const excelUrl = json.excelUrl || json.linkExcel || '';
  if (!pdfUrl && !excelUrl) {
    throw new Error(
      json.message ||
        'Server belum mengembalikan link PDF dan link Excel. Pastikan kode Apps Script terbaru sudah di-deploy sebagai versi baru.'
    );
  }

  return {
    ...json,
    pdfUrl,
    excelUrl,
  };
}

/**
 * Menghapus data klien dari Google Spreadsheet melalui Google Apps Script REST API.
 */
export async function deleteClient(client: ClientRecord): Promise<PostClientResponse> {
  const payload: ClientPostPayload = {
    ...createEmptyClientForm(),
    action: 'delete',
    rowNumber: client._rowNumber,
    _rowNumber: client._rowNumber,
    originalNoRekamMedis: String(client['NO REKAM MEDIS'] || '').trim(),
    originalNamaLengkap: String(client['NAMA LENGKAP'] || '').trim(),
    'NO REKAM MEDIS': String(client['NO REKAM MEDIS'] || '').trim(),
    'NAMA LENGKAP': String(client['NAMA LENGKAP'] || '').trim(),
  };
  const res = await saveClient(payload);
  const msg = String(res.message || '').toLowerCase();
  const confirmedDelete =
    res.action === 'deleted' || msg.includes('hapus') || msg.includes('deleted');

  if (!confirmedDelete) {
    throw new Error(
      'Server Google Apps Script belum memproses aksi hapus. Perbarui Code.gs dengan skrip terbaru lalu Deploy Versi Baru.'
    );
  }
  return res;
}

/**
 * Menghapus beberapa data klien sekaligus dari Google Spreadsheet secara aman
 * (diurutkan dari nomor baris terbesar ke terkecil agar indeks baris tidak bergeser).
 */
export async function deleteClientsBulk(
  clients: ClientRecord[],
  onProgress?: (completed: number, total: number) => void
): Promise<{
  deletedClients: ClientRecord[];
  failedClients: Array<{ client: ClientRecord; reason: string }>;
}> {
  const sorted = [...clients].sort(
    (a, b) => (Number(b._rowNumber) || 0) - (Number(a._rowNumber) || 0)
  );
  const deletedClients: ClientRecord[] = [];
  const failedClients: Array<{ client: ClientRecord; reason: string }> = [];

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    try {
      await deleteClient(item);
      deletedClients.push(item);
    } catch (err) {
      failedClients.push({
        client: item,
        reason: err instanceof Error ? err.message : 'Gagal menghapus data.',
      });
    }
    onProgress?.(i + 1, sorted.length);
  }

  return { deletedClients, failedClients };
}

/**
 * Mengambil daftar karyawan, peran (termasuk Master Admin), dan password dari tab Data Karyawan via Apps Script.
 * Mengembalikan { supported: false } jika Code.gs yang berjalan belum mendukung action=getStaff.
 */
export async function fetchStaffFromGas(): Promise<{
  supported: boolean;
  staff: StaffMemberRecord[];
  brandLogoUrl?: string;
}> {
  try {
    const baseUrl = getGasApiUrl();
    const separator = baseUrl.includes('?') ? '&' : '?';
    const response = await fetch(`${baseUrl}${separator}action=getStaff&_ts=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
    });
    if (!response.ok) return { supported: false, staff: [] };
    const text = (await response.text()).trim();
    if (!text || text.startsWith('<')) return { supported: false, staff: [] };
    const parsed = JSON.parse(text) as {
      status?: string;
      staffSupported?: boolean;
      staff?: StaffMemberRecord[];
      brandLogoUrl?: string;
    };
    if (
      parsed &&
      !Array.isArray(parsed) &&
      parsed.staffSupported === true &&
      Array.isArray(parsed.staff)
    ) {
      return {
        supported: true,
        staff: parsed.staff,
        brandLogoUrl:
          typeof parsed.brandLogoUrl === 'string'
            ? parsed.brandLogoUrl.trim()
            : undefined,
      };
    }
    return { supported: false, staff: [] };
  } catch {
    return { supported: false, staff: [] };
  }
}

/**
 * Menyimpan seluruh data karyawan, password per karyawan, dan peran Master Admin ke tab Data Karyawan di Google Spreadsheet.
 */
export async function saveStaffToGas(
  staff: StaffMemberRecord[]
): Promise<{ synced: boolean; message: string }> {
  // Cek dukungan action=getStaff lebih dulu agar skrip versi lama tidak menulis baris kosong ke Data Klien
  const probe = await fetchStaffFromGas();
  if (!probe.supported) {
    return {
      synced: false,
      message:
        'Perubahan tersimpan di aplikasi. Perbarui Code.gs & Deploy Versi Baru agar tab Data Karyawan ikut tersinkron ke Google Spreadsheet.',
    };
  }

  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'saveStaff',
      staff,
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal menyimpan data karyawan ke server (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server mengembalikan HTML saat menyimpan data karyawan.');
  }

  const json = JSON.parse(text) as { status?: string; message?: string };
  if (json.status !== 'success' && json.status !== 'ok') {
    throw new Error(json.message || 'Gagal menyimpan data karyawan ke Google Spreadsheet.');
  }
  return {
    synced: true,
    message: json.message || 'Data karyawan & password tersimpan ke Google Spreadsheet.',
  };
}

export interface DrivePhotoItem {
  id: string;
  name: string;
  url: string;
  category: 'datang' | 'konseling' | 'pulang' | 'ktp' | 'kk';
  columnKey:
    | 'FOTO KEDATANGAN'
    | 'FOTO KONSELING'
    | 'FOTO KEPULANGAN'
    | 'FOTO KTP / SIM / PASPOR'
    | 'FOTO KK';
  updatedAt?: string;
}

export interface DriveFolderDiagnosticItem {
  key: string;
  label: string;
  folderId: string;
  accessible: boolean;
  canEdit: boolean;
  permission: string;
  folderName: string;
  error?: string;
}

export interface DriveAccessCheckResponse {
  supported: boolean;
  accountEmail: string;
  folders: DriveFolderDiagnosticItem[];
}

/**
 * Mengecek status akses akun Google Apps Script terhadap seluruh 6 folder Google Drive tujuan.
 */
export async function checkDriveFoldersAccess(): Promise<DriveAccessCheckResponse> {
  const baseUrl = getGasApiUrl();
  const separator = baseUrl.includes('?') ? '&' : '?';
  const response = await fetch(`${baseUrl}${separator}action=checkDriveAccess&_ts=${Date.now()}`, {
    method: 'GET',
    redirect: 'follow',
  });
  if (!response.ok) {
    throw new Error(`Gagal memeriksa akses Drive (HTTP ${response.status}).`);
  }
  const text = (await response.text()).trim();
  if (!text || text.startsWith('<')) {
    throw new Error(
      'Apps Script mengembalikan HTML. Pastikan Web App sudah di-deploy dengan akses "Anyone".'
    );
  }
  const parsed = JSON.parse(text) as {
    driveAccessSupported?: boolean;
    accountEmail?: string;
    folders?: DriveFolderDiagnosticItem[];
  };
  if (
    parsed &&
    !Array.isArray(parsed) &&
    parsed.driveAccessSupported === true &&
    Array.isArray(parsed.folders)
  ) {
    return {
      supported: true,
      accountEmail: String(parsed.accountEmail || ''),
      folders: parsed.folders,
    };
  }
  return {
    supported: false,
    accountEmail: '',
    folders: [],
  };
}

/**
 * Mengambil daftar file foto yang sudah ada di folder Google Drive
 * (FOTO KEDATANGAN, FOTO KONSELING, FOTO KEPULANGAN, FOTO KTP, FOTO KK).
 */
export async function fetchDrivePhotosFromGas(): Promise<{
  supported: boolean;
  photos: DrivePhotoItem[];
  folderErrors?: string[];
}> {
  try {
    const baseUrl = getGasApiUrl();
    const separator = baseUrl.includes('?') ? '&' : '?';
    const response = await fetch(`${baseUrl}${separator}action=listDrivePhotos&_ts=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
    });
    if (!response.ok) return { supported: false, photos: [] };
    const text = (await response.text()).trim();
    if (!text || text.startsWith('<')) return { supported: false, photos: [] };
    const parsed = JSON.parse(text) as {
      status?: string;
      driveSupported?: boolean;
      photos?: DrivePhotoItem[];
      folderErrors?: string[];
    };
    if (
      parsed &&
      !Array.isArray(parsed) &&
      parsed.driveSupported === true &&
      Array.isArray(parsed.photos)
    ) {
      return {
        supported: true,
        photos: parsed.photos,
        folderErrors: Array.isArray(parsed.folderErrors) ? parsed.folderErrors : [],
      };
    }
    return { supported: false, photos: [] };
  } catch {
    return { supported: false, photos: [] };
  }
}

/**
 * Mencocokkan foto di 3 folder Google Drive ke kolom FOTO KEDATANGAN, FOTO KONSELING,
 * dan FOTO KEPULANGAN di Google Spreadsheet berdasarkan Nama Lengkap / No. Rekam Medis.
 */
export async function syncDrivePhotosToSheet(): Promise<{
  synced: boolean;
  updatedCount: number;
  message: string;
}> {
  const probe = await fetchDrivePhotosFromGas();
  if (!probe.supported) {
    return {
      synced: false,
      updatedCount: 0,
      message:
        'Perbarui Kode.gs dengan skrip terbaru & Deploy Versi Baru agar sinkronisasi link foto Drive ke Spreadsheet aktif.',
    };
  }

  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'syncDrivePhotos',
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal menyinkronkan link foto Drive (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server mengembalikan HTML saat menyinkronkan link foto Drive.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    updatedCount?: number;
    message?: string;
  };
  if (json.status !== 'success' && json.status !== 'ok') {
    throw new Error(json.message || 'Gagal menyinkronkan link foto Drive ke Spreadsheet.');
  }

  return {
    synced: true,
    updatedCount: Number(json.updatedCount || 0),
    message:
      json.message ||
      'Sinkronisasi link foto Google Drive ke Spreadsheet selesai dijalankan.',
  };
}

export interface ResequenceRecordsResponse {
  supported: boolean;
  updatedRows: number;
  renamedPhotos: number;
  message: string;
}

/**
 * Mengurutkan seluruh data klien secara kronologis berdasarkan TANGGAL KEDATANGAN,
 * memperbarui NO, NO. 2, dan NO REKAM MEDIS di Google Spreadsheet, serta
 * mengganti nama file foto di Google Drive agar No. Rekam Medis pada nama file ikut sesuai.
 */
export async function resequenceClientRecords(): Promise<ResequenceRecordsResponse> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'resequenceRecords',
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal merapikan No. RM & foto Drive (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server Google Apps Script mengembalikan HTML saat merapikan No. RM.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    action?: string;
    resequenceSupported?: boolean;
    updatedRows?: number;
    renamedPhotos?: number;
    message?: string;
  };

  if (json.status && json.status !== 'success' && json.status !== 'ok') {
    throw new Error(json.message || 'Gagal merapikan urutan No. Rekam Medis & foto Drive.');
  }

  const supported =
    json.resequenceSupported === true || json.action === 'resequenced';

  if (!supported) {
    return {
      supported: false,
      updatedRows: 0,
      renamedPhotos: 0,
      message:
        'Perbarui Code.gs dengan skrip terbaru lalu Deploy Versi Baru agar penomoran ulang otomatis & rename foto Drive aktif.',
    };
  }

  return {
    supported: true,
    updatedRows: Number(json.updatedRows || 0),
    renamedPhotos: Number(json.renamedPhotos || 0),
    message:
      json.message ||
      'Nomor Rekam Medis, nomor urut, dan nama file foto Google Drive berhasil disesuaikan.',
  };
}

export interface UploadStaffAvatarResponse {
  supported: boolean;
  trashSupported?: boolean;
  deletedDriveCount?: number;
  fotoUrl: string;
  message: string;
}

/**
 * Mengunggah foto profil pegawai (Master Admin maupun Staf) ke Google Drive
 * folder profil karyawan dan mencatat link fotonya ke tab Data Karyawan di Spreadsheet.
 */
export async function uploadStaffAvatarToGas(params: {
  staffId: string;
  staffName: string;
  fileName?: string;
  mimeType?: string;
  fotoBase64?: string;
  remove?: boolean;
}): Promise<UploadStaffAvatarResponse> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'uploadStaffAvatar',
      staffId: params.staffId,
      staffName: params.staffName,
      folderId: STAFF_PROFILE_DRIVE_FOLDER_ID,
      fileName: params.fileName || '',
      mimeType: params.mimeType || '',
      fotoBase64: params.fotoBase64 || '',
      remove: Boolean(params.remove),
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal mengunggah foto profil ke server (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server Google Apps Script mengembalikan HTML saat mengunggah foto profil.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    action?: string;
    avatarSupported?: boolean;
    trashSupported?: boolean;
    deletedDriveCount?: number;
    fotoUrl?: string;
    message?: string;
  };

  if (json.status && json.status !== 'success' && json.status !== 'ok') {
    throw new Error(json.message || 'Server gagal mengunggah foto profil ke Google Drive.');
  }

  const supported =
    json.avatarSupported === true ||
    json.action === 'staffAvatarUploaded' ||
    json.action === 'staffAvatarRemoved' ||
    Boolean(json.fotoUrl);

  if (!supported || (!params.remove && !json.fotoUrl)) {
    return {
      supported: false,
      trashSupported: Boolean(json.trashSupported),
      deletedDriveCount: Number(json.deletedDriveCount || 0),
      fotoUrl: '',
      message:
        'Foto tersimpan lokal. Perbarui Code.gs & Deploy Versi Baru agar foto profil otomatis masuk ke Google Drive & daftar Data Karyawan di Spreadsheet.',
    };
  }

  return {
    supported: true,
    trashSupported: Boolean(json.trashSupported),
    deletedDriveCount: Number(json.deletedDriveCount || 0),
    fotoUrl: json.fotoUrl || '',
    message:
      json.message ||
      (params.remove
        ? 'Foto profil pegawai berhasil dihapus dan disinkronkan.'
        : 'Foto profil berhasil diunggah ke Google Drive dan dicatat di tab Data Karyawan Spreadsheet.'),
  };
}

export interface UploadBrandLogoResponse {
  supported: boolean;
  trashSupported?: boolean;
  deletedDriveCount?: number;
  logoUrl: string;
  message: string;
}

/**
 * Mengunggah foto Logo Yayasan (khusus Master Admin) ke Google Drive folder foto profil karyawan
 * (19eVWiEwkHavcXaVfRyp0bK9EBRiZf4ID) dan menyimpannya agar langsung tampil di semua sesi.
 */
export async function uploadBrandLogoToGas(params: {
  uploadedByName: string;
  fileName?: string;
  mimeType?: string;
  fotoBase64?: string;
  remove?: boolean;
}): Promise<UploadBrandLogoResponse> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'uploadBrandLogo',
      uploadedByName: params.uploadedByName,
      folderId: STAFF_PROFILE_DRIVE_FOLDER_ID,
      fileName: params.fileName || '',
      mimeType: params.mimeType || 'image/png',
      fotoBase64: params.fotoBase64 || '',
      remove: Boolean(params.remove),
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal mengunggah logo yayasan ke server (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server Google Apps Script mengembalikan HTML saat mengunggah logo yayasan.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    action?: string;
    logoSupported?: boolean;
    trashSupported?: boolean;
    deletedDriveCount?: number;
    logoUrl?: string;
    message?: string;
  };

  if (json.status && json.status !== 'success' && json.status !== 'ok') {
    throw new Error(json.message || 'Server gagal menyimpan logo yayasan ke Google Drive.');
  }

  const supported =
    json.logoSupported === true ||
    json.action === 'brandLogoUploaded' ||
    json.action === 'brandLogoRemoved' ||
    Boolean(json.logoUrl);

  if (!supported) {
    return {
      supported: false,
      trashSupported: Boolean(json.trashSupported),
      deletedDriveCount: Number(json.deletedDriveCount || 0),
      logoUrl: '',
      message:
        'Logo tersimpan di perangkat ini. Perbarui Code.gs & Deploy Versi Baru agar Logo Yayasan ikut masuk ke folder Google Drive karyawan.',
    };
  }

  return {
    supported: true,
    trashSupported: Boolean(json.trashSupported),
    deletedDriveCount: Number(json.deletedDriveCount || 0),
    logoUrl: String(json.logoUrl || '').trim(),
    message:
      json.message ||
      (params.remove
        ? 'Logo yayasan dikembalikan ke ikon bawaan aplikasi.'
        : 'Logo yayasan berhasil diunggah ke folder Google Drive karyawan & langsung aktif.'),
  };
}

export interface DeleteDriveFileResponse {
  supported: boolean;
  deleted: boolean;
  fileId: string;
  message: string;
}

/**
 * Menghapus file lama dari Google Drive berdasarkan File ID (atau URL Drive)
 * sebelum mengganti atau menghapus foto di form klien.
 */
export async function deleteDriveFileFromGas(params: {
  fileId?: string;
  fileUrl?: string;
  rowNumber?: number;
  columnKey?: string;
}): Promise<DeleteDriveFileResponse> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'deleteDriveFile',
      fileId: params.fileId || '',
      fileUrl: params.fileUrl || '',
      rowNumber: params.rowNumber,
      columnKey: params.columnKey,
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal menghapus file dari Google Drive (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server Google Apps Script mengembalikan HTML saat menghapus file Drive.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    deleteDriveSupported?: boolean;
    deleted?: boolean;
    fileId?: string;
    message?: string;
  };

  if (json.status === 'error' && json.deleteDriveSupported === true) {
    throw new Error(json.message || 'Gagal menghapus file lama dari Google Drive.');
  }

  const supported = json.deleteDriveSupported === true;
  if (!supported) {
    return {
      supported: false,
      deleted: false,
      fileId: params.fileId || '',
      message:
        'Foto dihapus dari form. Pastikan Code.gs terbaru sudah di-deploy agar penghapusan langsung ke Google Drive aktif.',
    };
  }

  return {
    supported: true,
    deleted: Boolean(json.deleted),
    fileId: String(json.fileId || params.fileId || ''),
    message: json.message || 'Foto lama sudah dihapus dari Drive.',
  };
}

export interface ProblemReportRecord {
  rowNumber?: number;
  Tanggal_Jam: string;
  Nama: string;
  Peran: string;
  Layar: string;
  Perangkat: string;
  Masalah_Yang_Diketik: string;
  Link_Screenshot: string;
  Status: 'Baru' | 'Ditangani' | 'Selesai' | string;
  Balasan_Admin: string;
}

export async function fetchProblemReportsFromGas(): Promise<{
  supported: boolean;
  reports: ProblemReportRecord[];
}> {
  const baseUrl = getGasApiUrl();
  const sep = baseUrl.includes('?') ? '&' : '?';
  const response = await fetch(`${baseUrl}${sep}action=getProblemReports&_t=${Date.now()}`, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Gagal memuat laporan masalah (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server mengembalikan HTML saat memuat laporan masalah.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    reportsSupported?: boolean;
    reports?: ProblemReportRecord[];
    data?: unknown[];
  };

  if (!json.reportsSupported || !Array.isArray(json.reports)) {
    return { supported: false, reports: [] };
  }

  return {
    supported: true,
    reports: json.reports,
  };
}

export async function submitProblemReportToGas(params: {
  tanggalJam: string;
  nama: string;
  peran: string;
  layar: string;
  perangkat: string;
  masalah: string;
  screenshotFileName?: string;
  screenshotMimeType?: string;
  screenshotBase64?: string;
}): Promise<{
  supported: boolean;
  report: ProblemReportRecord;
  message: string;
}> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'submitProblemReport',
      tanggalJam: params.tanggalJam,
      nama: params.nama,
      peran: params.peran,
      layar: params.layar,
      perangkat: params.perangkat,
      masalah: params.masalah,
      screenshotFileName: params.screenshotFileName || '',
      screenshotMimeType: params.screenshotMimeType || 'image/jpeg',
      screenshotBase64: params.screenshotBase64 || '',
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal mengirim laporan masalah (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server mengembalikan HTML saat mengirim laporan masalah.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    reportsSupported?: boolean;
    report?: ProblemReportRecord;
    message?: string;
  };

  if (json.status === 'error') {
    throw new Error(json.message || 'Gagal mengirim laporan masalah ke Admin.');
  }

  const fallbackReport: ProblemReportRecord = {
    Tanggal_Jam: params.tanggalJam,
    Nama: params.nama,
    Peran: params.peran,
    Layar: params.layar,
    Perangkat: params.perangkat,
    Masalah_Yang_Diketik: params.masalah,
    Link_Screenshot: '',
    Status: 'Baru',
    Balasan_Admin: '',
  };

  return {
    supported: Boolean(json.reportsSupported),
    report: json.report || fallbackReport,
    message: json.message || 'Laporanmu sudah dikirim ke Admin. Admin akan hubungi kamu.',
  };
}

export async function replyProblemReportInGas(params: {
  rowNumber: number;
  status: 'Baru' | 'Ditangani' | 'Selesai' | string;
  balasanAdmin: string;
}): Promise<{ supported: boolean; message: string }> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'replyProblemReport',
      rowNumber: params.rowNumber,
      status: params.status,
      balasanAdmin: params.balasanAdmin,
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal menyimpan balasan Admin (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server mengembalikan HTML saat membalas laporan masalah.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    reportsSupported?: boolean;
    message?: string;
  };

  if (json.status === 'error') {
    throw new Error(json.message || 'Gagal memperbarui status laporan masalah.');
  }

  return {
    supported: Boolean(json.reportsSupported),
    message: json.message || 'Balasan Admin berhasil disimpan.',
  };
}

/**
 * Menyimpan tanggal pelaksanaan dan centang tahapan ke sheet "Tahapan Klien".
 */
export async function saveTahapanStepToGas(params: {
  rm: string;
  stepKey: TahapanStepKey;
  date: string; // yyyy-MM-dd atau ''
  checked: boolean;
  clientFallback?: {
    nama?: string;
    konselor?: string;
    asisten?: string;
    tglKedatangan?: string;
    tglKepulangan?: string;
  };
}): Promise<{
  supported: boolean;
  row?: TahapanClientRow;
  message: string;
}> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'saveTahapanStep',
      rm: params.rm,
      stepKey: params.stepKey,
      date: params.date,
      checked: params.checked,
      clientFallback: params.clientFallback,
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal menyimpan tahapan klien (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server Google Apps Script mengembalikan HTML saat menyimpan tahapan.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    tahapanSupported?: boolean;
    row?: TahapanClientRow;
    message?: string;
  };

  if (json.status === 'error') {
    throw new Error(json.message || 'Server gagal menyimpan tahapan klien.');
  }

  return {
    supported: Boolean(json.tahapanSupported),
    row: json.row,
    message:
      json.message ||
      (json.tahapanSupported
        ? 'Tahapan berhasil disimpan ke sheet Tahapan Klien.'
        : 'Tersimpan sementara di perangkat. Perbarui Code.gs & Deploy New version agar tersinkron ke sheet Tahapan Klien.'),
  };
}

/**
 * Menyimpan keputusan "Cukup 1x" untuk URICA dan WHOQOL Ke-2 (disimpan di aplikasi/PropertiesService, bukan kolom tambahan di spreadsheet).
 */
export async function setTahapanCukup1xInGas(params: {
  rm: string;
  enabled: boolean;
  decidedBy: string;
  decidedAt: string;
}): Promise<{
  supported: boolean;
  tahapanDecisions?: Record<string, TahapanCukup1xDecision>;
  message: string;
}> {
  const response = await fetch(getGasApiUrl(), {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'setTahapanCukup1x',
      rm: params.rm,
      enabled: params.enabled,
      decidedBy: params.decidedBy,
      decidedAt: params.decidedAt,
    }),
  });

  if (!response.ok) {
    throw new Error(`Gagal menyimpan status Cukup 1x (HTTP ${response.status}).`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Server mengembalikan HTML saat menyimpan status Cukup 1x.');
  }

  const json = JSON.parse(text) as {
    status?: string;
    tahapanSupported?: boolean;
    tahapanDecisions?: Record<string, TahapanCukup1xDecision>;
    message?: string;
  };

  if (json.status === 'error') {
    throw new Error(json.message || 'Gagal menyimpan status Cukup 1x.');
  }

  return {
    supported: Boolean(json.tahapanSupported),
    tahapanDecisions: json.tahapanDecisions,
    message: json.message || (params.enabled ? 'Status Cukup 1x tersimpan.' : 'Status Cukup 1x dibatalkan.'),
  };
}

/**
 * Mengirim notifikasi penugasan klien baru ke Asisten Konselor agar muncul di perangkat Asisten.
 */
export async function sendAssistantNotificationToGas(
  notification: AssistantAssignmentNotification
): Promise<{ supported: boolean }> {
  try {
    const response = await fetch(getGasApiUrl(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'addAssistantNotification',
        notification,
      }),
    });
    if (!response.ok) return { supported: false };
    const text = (await response.text()).trim();
    if (!text || text.startsWith('<')) return { supported: false };
    const json = JSON.parse(text) as { tahapanSupported?: boolean };
    return { supported: Boolean(json.tahapanSupported) };
  } catch {
    return { supported: false };
  }
}

/**
 * Menyimpan keputusan penanganan klien baru (Tangani Sendiri / Serahkan ke Asisten / Diterima Asisten) ke server.
 */
export async function saveHandlingDecisionToGas(
  decision: ClientHandlingDecision
): Promise<{ supported: boolean; handlingDecisions?: Record<string, ClientHandlingDecision> }> {
  try {
    const response = await fetch(getGasApiUrl(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'saveHandlingDecision',
        decision,
      }),
    });
    if (!response.ok) return { supported: false };
    const text = (await response.text()).trim();
    if (!text || text.startsWith('<')) return { supported: false };
    const json = JSON.parse(text) as {
      handlingSupported?: boolean;
      handlingDecisions?: Record<string, ClientHandlingDecision>;
    };
    return {
      supported: Boolean(json.handlingSupported),
      handlingDecisions: json.handlingDecisions,
    };
  } catch {
    return { supported: false };
  }
}

/**
 * Menandai notifikasi penyerahan klien ke Asisten sudah diterima oleh Asisten.
 */
export async function acceptAssistantNotificationInGas(params: {
  notificationId: string;
  targetStaffName: string;
  noRekamMedis: string;
  clientName: string;
}): Promise<{ supported: boolean }> {
  try {
    const response = await fetch(getGasApiUrl(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'acceptAssistantNotification',
        ...params,
      }),
    });
    if (!response.ok) return { supported: false };
    const text = (await response.text()).trim();
    if (!text || text.startsWith('<')) return { supported: false };
    const json = JSON.parse(text) as { tahapanSupported?: boolean };
    return { supported: Boolean(json.tahapanSupported) };
  } catch {
    return { supported: false };
  }
}

/**
 * Menghapus notifikasi penugasan asisten lama saat asisten diganti atau dibatalkan oleh Konselor/Admin.
 */
export async function removeAssistantNotificationInGas(params: {
  targetStaffName?: string;
  noRekamMedis?: string;
  clientName?: string;
}): Promise<{ supported: boolean }> {
  try {
    const response = await fetch(getGasApiUrl(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'removeAssistantNotification',
        ...params,
      }),
    });
    if (!response.ok) return { supported: false };
    const text = (await response.text()).trim();
    if (!text || text.startsWith('<')) return { supported: false };
    const json = JSON.parse(text) as { tahapanSupported?: boolean };
    return { supported: Boolean(json.tahapanSupported) };
  } catch {
    return { supported: false };
  }
}

