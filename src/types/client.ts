export interface ClientRecord {
  // Bagian 1: Registrasi & Layanan
  'NO'?: string | number;
  'NO.': string | number;
  'NO. 2': string | number;
  'NO REKAM MEDIS': string;
  'L/P': string;
  'TANGGAL KEDATANGAN': string;
  'TANGGAL'?: string;
  'BULAN': string;
  'SUMBER PASIEN': string;
  'SUMBER BIAYA': string;
  'TAT / TAT MEDIS': string;
  'NOMOR REKOM': string;
  'JENIS PERAWATAN': string;

  // Bagian 2: Identitas Klien & Keluarga
  'NAMA LENGKAP': string;
  'NIK': string;
  'NAMA IBU': string;
  'NAMA AYAH': string;
  'TEMPAT LAHIR': string;
  'TANGGAL LAHIR': string;
  'UMUR': string | number;
  'GOL. DARAH': string;
  'AGAMA': string;
  'SUKU': string;
  'STATUS MENIKAH': string;
  'PENDIDIKAN TERAKHIR': string;
  'PEKERJAAN': string;
  'NO TELEPON/ HP': string;
  'NAMA KELUARGA (BS DIHUB)': string;

  // Bagian 3: Alamat
  'ALAMAT RUMAH': string;
  'JL/DESA - RT/RW': string;
  'DESA/KELURAHAN': string;
  'KECAMATAN': string;
  'KABUPATEN': string;
  'PROVINSI': string;

  // Bagian 4: Penjemputan, Konselor & Kepulangan
  'PJ PENJEMPUTAN': string;
  'NAMA KONSELOR': string;
  'ASST. KONSELOR': string;
  'KONEKSI DENGAN PJ': string;
  'TANGGAL KEPULANGAN': string;
  '23 HARI': string;
  'LAMA PERAWATAN': string;
  'JML PULANG': string;

  // Bagian 5: Riwayat Zat, Kesehatan & Foto
  'USIA PERTAMA KALI MENGGUNAKAN': string;
  'RIWAYAT KESEHATAN PENYAKIT': string;
  'SHABU': string;
  'EKSTASI': string;
  'GANJA': string;
  'HEROIN': string;
  'KOKAIN': string;
  'LAIN-LAIN': string;
  'KETERANGAN ZAT LAIN-LAIN': string;
  'RAWAT INAP': string;
  'TEMPAT REHABILITASI (INAP)': string;
  'RAWAT JALAN': string;
  'TEMPAT REHABILITASI (JALAN)': string;
  'BARU': string;
  'RAWAT ULANG': string;
  'KETERANGAN PERAWATAN': string;
  'LAMA PERAWATAN SEBELUMNYA': string;
  'NAMA TEMPAT PERAWATAN SEBELUMNYA': string;
  'FOTO KEDATANGAN': string;
  'FOTO KONSELING': string;
  'FOTO KEPULANGAN': string;
  'FOTO'?: string;

  // Kolom Tambahan (Appended di akhir agar kolom 1-61 tidak bergeser)
  'NAMA SEMENTARA'?: string;
  'PENJELASAN DARI GRUP'?: string;
  'FOTO KTP / SIM / PASPOR'?: string;
  'FOTO KK'?: string;
  'STATUS KEPULANGAN'?: string;
  'TANGGAL SEHARUSNYA PULANG'?: string;
  'JUMLAH HARI SEHARUSNYA'?: string;
  'ALASAN PULANG'?: string;
  'CATATAN KEPULANGAN'?: string;
  'MODE NO RM'?: 'AUTO' | 'MANUAL' | string;

  _rowNumber?: number;
  _createdById?: string;
  _createdByName?: string;

  [key: string]: string | number | boolean | string[] | PhotoUploadItem[] | undefined;
}

export type ClientColumnKey = keyof ClientRecord & string;

export type PhotoCategory = 'datang' | 'konseling' | 'pulang' | 'ktp' | 'kk';

export type DocPhotoCategory = 'ktp' | 'kk';

export const KTP_DRIVE_FOLDER_ID = '1JZwYtfxTFCJymgf79Vg8Z54MK5USb9yK';
export const KK_DRIVE_FOLDER_ID = '1SsrFewXusY6aFFXj0ZvDFjMAcnEz1gsB';

export const PHOTO_CATEGORY_OPTIONS: ReadonlyArray<{
  id: 'datang' | 'konseling' | 'pulang';
  label: string;
  columnKey: 'FOTO KEDATANGAN' | 'FOTO KONSELING' | 'FOTO KEPULANGAN';
  folderId: string;
}> = [
  {
    id: 'datang',
    label: 'Foto Klien Datang',
    columnKey: 'FOTO KEDATANGAN',
    folderId: '1EbYJRwwGjdD192zcR5VS8kCepIEL2BIZ',
  },
  {
    id: 'konseling',
    label: 'Foto Konseling',
    columnKey: 'FOTO KONSELING',
    folderId: '1tmGIxSAMLViUnDaLFap1MKDNyFo23nq3',
  },
  {
    id: 'pulang',
    label: 'Foto Klien Pulang',
    columnKey: 'FOTO KEPULANGAN',
    folderId: '11BehL1N8tXqYSu1sZHMUiP4E18yk4Q9K',
  },
];

export const DOCUMENT_PHOTO_OPTIONS: ReadonlyArray<{
  id: DocPhotoCategory;
  label: string;
  columnKey: 'FOTO KTP / SIM / PASPOR' | 'FOTO KK';
  folderId: string;
}> = [
  {
    id: 'ktp',
    label: 'Foto KTP / SIM / PASPOR',
    columnKey: 'FOTO KTP / SIM / PASPOR',
    folderId: KTP_DRIVE_FOLDER_ID,
  },
  {
    id: 'kk',
    label: 'Foto KK (Kartu Keluarga)',
    columnKey: 'FOTO KK',
    folderId: KK_DRIVE_FOLDER_ID,
  },
];

export const REPORT_DRIVE_FOLDER_ID = '1_5iGGZvpeX2oy5ej5JS8DGLCuL3n8rWg';

export interface PhotoUploadItem {
  category: PhotoCategory;
  label: string;
  columnKey?:
    | 'FOTO KEDATANGAN'
    | 'FOTO KONSELING'
    | 'FOTO KEPULANGAN'
    | 'FOTO KTP / SIM / PASPOR'
    | 'FOTO KK';
  folderId?: string;
  fileName?: string;
  mimeType?: string;
  fotoBase64?: string;
  existingUrl?: string;
}

export interface ClientPostPayload extends ClientRecord {
  action?: 'create' | 'update' | 'delete' | 'buatLaporan';
  cancelDischarge?: boolean;
  rowNumber?: number;
  originalNoRekamMedis?: string;
  originalNamaLengkap?: string;
  fileName?: string;
  mimeType?: string;
  fotoBase64?: string;
  folderId?: string;
  driveFolderId?: string;
  photos?: PhotoUploadItem[];
  deletedPhotoUrls?: string[];
  skipResequence?: boolean;
  isRmManual?: boolean;
  rmMode?: 'AUTO' | 'MANUAL';
  createdById?: string;
  createdByName?: string;
  createdByAdmin?: boolean;
  uploadSource?: 'registrasi' | 'form' | 'import';
  dischargedById?: string;
  dischargedByName?: string;
  lockAsstForStaff?: boolean;
}

export interface KonselorFotoItem {
  category: PhotoCategory;
  columnKey:
    | 'FOTO KEDATANGAN'
    | 'FOTO KONSELING'
    | 'FOTO KEPULANGAN'
    | 'FOTO KTP / SIM / PASPOR'
    | 'FOTO KK';
  folderId: string;
  fileName?: string;
  mimeType?: string;
  fotoBase64?: string;
  existingUrl?: string;
}

export interface KonselorSavePayload {
  action: 'saveKonselor';
  rowNumber?: number;
  _rowNumber?: number;
  originalNoRekamMedis?: string;
  originalNamaLengkap?: string;
  deletedPhotoUrls?: string[];
  createdById?: string;
  createdByName?: string;
  dischargedById?: string;
  dischargedByName?: string;
  lockAsstForStaff?: boolean;
  konselor: Record<string, string | number>;
  identitas: Record<string, string | number>;
  alamat: Record<string, string | number>;
  riwayat: Record<string, string | number>;
  foto: {
    datang?: KonselorFotoItem | null;
    konseling?: KonselorFotoItem | null;
    pulang?: KonselorFotoItem | null;
    ktp?: KonselorFotoItem | null;
    kk?: KonselorFotoItem | null;
    deletedPhotoUrls?: string[];
  };
}

export interface ColumnDefinition {
  key: string;
  label: string;
  section: 1 | 2 | 3 | 4 | 5;
  isDate?: boolean;
  isPhoto?: boolean;
}

export const SECTION_METADATA: Array<{
  id: 1 | 2 | 3 | 4 | 5;
  title: string;
  shortTitle: string;
  description: string;
}> = [
  {
    id: 1,
    title: 'Registrasi Klien',
    shortTitle: 'Registrasi',
    description:
      'Diisi oleh Master Admin: nama sementara, penjelasan dari grup WA, tanggal kedatangan, asal kedatangan, konselor, sumber biaya, dan No. RM.',
  },
  {
    id: 2,
    title: 'Konselor, Penjemputan & Kepulangan',
    shortTitle: 'Konselor',
    description:
      'Jika akun Konselor/Admin: menampilkan Nama Konselor saja. Jika akun Asisten: menampilkan Asisten Konselor (otomatis & terkunci sesuai pilihan Konselor). Dilengkapi PJ penjemputan, kepulangan, dan foto kepulangan.',
  },
  {
    id: 3,
    title: 'Identitas & Keluarga Klien',
    shortTitle: 'Identitas',
    description:
      'Nama sesuai KTP, jenis perawatan, TAT, NIK, orang tua, tanggal lahir, pendidikan, pekerjaan, dan kontak keluarga.',
  },
  {
    id: 4,
    title: 'Alamat Klien',
    shortTitle: 'Alamat',
    description: 'Detail alamat domisili dan alamat rumah lengkap otomatis.',
  },
  {
    id: 5,
    title: 'Riwayat & Foto',
    shortTitle: 'Riwayat & Foto',
    description:
      'Riwayat penggunaan zat, kesehatan, perawatan sebelumnya, serta upload Foto Klien, Foto KTP, dan Foto KK.',
  },
];

// Seluruh kolom resmi sesuai tab Data Klien di Google Spreadsheet
export const ALL_55_COLUMNS: ColumnDefinition[] = [
  { key: 'NO', label: 'NO', section: 1 },
  { key: 'NO. 2', label: 'NO. 2', section: 1 },
  { key: 'NO REKAM MEDIS', label: 'NO REKAM MEDIS', section: 1 },
  { key: 'L/P', label: 'L/P', section: 1 },
  { key: 'TANGGAL KEDATANGAN', label: 'TANGGAL KEDATANGAN', section: 1, isDate: true },
  { key: 'BULAN', label: 'BULAN', section: 1 },
  { key: 'SUMBER PASIEN', label: 'ASAL KEDATANGAN', section: 1 },
  { key: 'SUMBER BIAYA', label: 'SUMBER BIAYA', section: 1 },
  { key: 'TAT / TAT MEDIS', label: 'TAT / TAT MEDIS', section: 3 },
  { key: 'NOMOR REKOM', label: 'NOMOR REKOM', section: 3 },
  { key: 'JENIS PERAWATAN', label: 'JENIS PERAWATAN', section: 3 },

  { key: 'NAMA SEMENTARA', label: 'NAMA SEMENTARA', section: 1 },
  { key: 'NAMA LENGKAP', label: 'NAMA SESUAI KTP', section: 3 },
  { key: 'NIK', label: 'NIK', section: 3 },
  { key: 'NAMA IBU', label: 'NAMA IBU', section: 3 },
  { key: 'NAMA AYAH', label: 'NAMA AYAH', section: 3 },
  { key: 'TEMPAT LAHIR', label: 'TEMPAT LAHIR', section: 3 },
  { key: 'TANGGAL LAHIR', label: 'TANGGAL LAHIR', section: 3, isDate: true },
  { key: 'UMUR', label: 'UMUR', section: 3 },
  { key: 'GOL. DARAH', label: 'GOL. DARAH', section: 3 },
  { key: 'AGAMA', label: 'AGAMA', section: 3 },
  { key: 'SUKU', label: 'SUKU', section: 3 },

  { key: 'PJ PENJEMPUTAN', label: 'PJ PENJEMPUTAN', section: 2 },
  { key: 'NAMA KONSELOR', label: 'NAMA KONSELOR', section: 2 },
  { key: 'ASST. KONSELOR', label: 'ASST. KONSELOR', section: 2 },
  { key: 'KONEKSI DENGAN PJ', label: 'KONEKSI DENGAN PJ', section: 2 },
  { key: 'TANGGAL KEPULANGAN', label: 'TANGGAL KEPULANGAN', section: 2, isDate: true },
  { key: '23 HARI', label: '28 HARI', section: 2 },

  { key: 'STATUS MENIKAH', label: 'STATUS MENIKAH', section: 3 },
  { key: 'PENDIDIKAN TERAKHIR', label: 'PENDIDIKAN TERAKHIR', section: 3 },
  { key: 'PEKERJAAN', label: 'PEKERJAAN', section: 3 },
  { key: 'ALAMAT RUMAH', label: 'ALAMAT RUMAH', section: 4 },
  { key: 'JL/DESA - RT/RW', label: 'JL/DESA - RT/RW', section: 4 },
  { key: 'DESA/KELURAHAN', label: 'DESA/KELURAHAN', section: 4 },
  { key: 'KECAMATAN', label: 'KECAMATAN', section: 4 },
  { key: 'KABUPATEN', label: 'KABUPATEN', section: 4 },
  { key: 'PROVINSI', label: 'PROVINSI', section: 4 },
  { key: 'NO TELEPON/ HP', label: 'NO TELEPON/ HP', section: 3 },
  { key: 'NAMA KELUARGA (BS DIHUB)', label: 'NAMA KELUARGA (BS DIHUB)', section: 3 },

  { key: 'USIA PERTAMA KALI MENGGUNAKAN', label: 'USIA PERTAMA KALI MENGGUNAKAN', section: 5 },
  { key: 'RIWAYAT KESEHATAN PENYAKIT', label: 'RIWAYAT KESEHATAN PENYAKIT', section: 5 },
  { key: 'SHABU', label: 'SHABU', section: 5 },
  { key: 'EKSTASI', label: 'EKSTASI', section: 5 },
  { key: 'GANJA', label: 'GANJA', section: 5 },
  { key: 'HEROIN', label: 'HEROIN', section: 5 },
  { key: 'KOKAIN', label: 'KOKAIN', section: 5 },
  { key: 'LAIN-LAIN', label: 'LAIN-LAIN', section: 5 },
  { key: 'RAWAT INAP', label: 'RAWAT INAP', section: 5 },
  { key: 'TEMPAT REHABILITASI (INAP)', label: 'TEMPAT REHABILITASI (INAP)', section: 5 },
  { key: 'RAWAT JALAN', label: 'RAWAT JALAN', section: 5 },
  { key: 'TEMPAT REHABILITASI (JALAN)', label: 'TEMPAT REHABILITASI (JALAN)', section: 5 },
  { key: 'LAMA PERAWATAN', label: 'LAMA PERAWATAN', section: 2 },
  { key: 'JML PULANG', label: 'JML PULANG', section: 2 },
  { key: 'KETERANGAN ZAT LAIN-LAIN', label: 'KETERANGAN ZAT LAIN-LAIN', section: 5 },
  { key: 'BARU', label: 'BARU', section: 5 },
  { key: 'RAWAT ULANG', label: 'RAWAT ULANG', section: 5 },
  { key: 'KETERANGAN PERAWATAN', label: 'KETERANGAN PERAWATAN', section: 5 },
  { key: 'LAMA PERAWATAN SEBELUMNYA', label: 'LAMA PERAWATAN SEBELUMNYA', section: 5 },
  { key: 'NAMA TEMPAT PERAWATAN SEBELUMNYA', label: 'NAMA TEMPAT PERAWATAN SEBELUMNYA', section: 5 },
  { key: 'FOTO KEDATANGAN', label: 'FOTO KEDATANGAN', section: 5, isPhoto: true },
  { key: 'FOTO KONSELING', label: 'FOTO KONSELING', section: 5, isPhoto: true },
  { key: 'FOTO KEPULANGAN', label: 'FOTO KEPULANGAN', section: 5, isPhoto: true },

  // Kolom Tambahan (Appended)
  { key: 'PENJELASAN DARI GRUP', label: 'PENJELASAN DARI GRUP', section: 1 },
  { key: 'FOTO KTP / SIM / PASPOR', label: 'FOTO KTP / SIM / PASPOR', section: 3, isPhoto: true },
  { key: 'FOTO KK', label: 'FOTO KK', section: 3, isPhoto: true },
  { key: 'STATUS KEPULANGAN', label: 'STATUS KEPULANGAN', section: 2 },
  { key: 'TANGGAL SEHARUSNYA PULANG', label: 'TANGGAL SEHARUSNYA PULANG', section: 2, isDate: true },
  { key: 'JUMLAH HARI SEHARUSNYA', label: 'JUMLAH HARI SEHARUSNYA', section: 2 },
  { key: 'ALASAN PULANG', label: 'ALASAN PULANG', section: 2 },
  { key: 'CATATAN KEPULANGAN', label: 'CATATAN KEPULANGAN', section: 2 },
];

export const TEMPLATE_SINGKAT_HEADERS: readonly string[] = [
  'NO. 2',
  'NO REKAM MEDIS',
  'TAT / TAT MEDIS',
  'JENIS PERAWATAN',
  'TANGGAL KEDATANGAN',
  'NAMA LENGKAP',
  'TANGGAL KEPULANGAN',
];

export const BULAN_OPTIONS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const SUMBER_PASIEN_OPTIONS = [
  'BNNK Malang',
  'BNN Kota Malang',
  'BNN Kota Batu',
  'BNNK Pasuruan',
  'BNNPJatim',
  'Mandiri Malang',
  'Mandiri Kota Malang',
  'Mandiri Kota Batu',
  'Mandiri Pasuruan',
  'Mandiri Surabaya',
  'Mandiri/Volountry',
  'lain-lain',
] as const;

export const SUMBER_BIAYA_OPTIONS = ['MANDIRI', 'Lain-lain'] as const;

export const TAT_OPTIONS = ['TAT', 'NON TAT', 'TAT MEDIS', 'MEDIS'] as const;

export const JENIS_PERAWATAN_OPTIONS = ['Rawat Inap', 'Rawat Jalan'] as const;

export const STATUS_MENIKAH_OPTIONS = ['Menikah', 'Belum Menikah', 'Cerai', 'Lain-lain'] as const;

export const SUBSTANCE_KEYS = ['SHABU', 'EKSTASI', 'GANJA', 'HEROIN', 'KOKAIN', 'LAIN-LAIN'] as const;

export const TREATMENT_HISTORY_BOOL_KEYS = [
  'RAWAT INAP',
  'RAWAT JALAN',
  'BARU',
  'RAWAT ULANG',
] as const;

export function createEmptyClientForm(): ClientRecord {
  return {
    'NO': '',
    'NO.': '',
    'NO. 2': '',
    'NO REKAM MEDIS': '',
    'L/P': 'L',
    'TANGGAL KEDATANGAN': '',
    'BULAN': '',
    'SUMBER PASIEN': '',
    'SUMBER BIAYA': '',
    'TAT / TAT MEDIS': '',
    'NOMOR REKOM': '',
    'JENIS PERAWATAN': '',

    'NAMA LENGKAP': '',
    'NIK': '',
    'NAMA IBU': '',
    'NAMA AYAH': '',
    'TEMPAT LAHIR': '',
    'TANGGAL LAHIR': '',
    'UMUR': '',
    'GOL. DARAH': '',
    'AGAMA': '',
    'SUKU': '',
    'STATUS MENIKAH': '',
    'PENDIDIKAN TERAKHIR': '',
    'PEKERJAAN': '',
    'NO TELEPON/ HP': '',
    'NAMA KELUARGA (BS DIHUB)': '',

    'ALAMAT RUMAH': '',
    'JL/DESA - RT/RW': '',
    'DESA/KELURAHAN': '',
    'KECAMATAN': '',
    'KABUPATEN': '',
    'PROVINSI': '',

    'PJ PENJEMPUTAN': '',
    'NAMA KONSELOR': '',
    'ASST. KONSELOR': '',
    'KONEKSI DENGAN PJ': '',
    'TANGGAL KEPULANGAN': '',
    '23 HARI': '',
    'LAMA PERAWATAN': '',
    'JML PULANG': '',

    'USIA PERTAMA KALI MENGGUNAKAN': '',
    'RIWAYAT KESEHATAN PENYAKIT': '',
    'SHABU': 'Tidak',
    'EKSTASI': 'Tidak',
    'GANJA': 'Tidak',
    'HEROIN': 'Tidak',
    'KOKAIN': 'Tidak',
    'LAIN-LAIN': 'Tidak',
    'KETERANGAN ZAT LAIN-LAIN': '',
    'RAWAT INAP': 'Tidak',
    'TEMPAT REHABILITASI (INAP)': '',
    'RAWAT JALAN': 'Tidak',
    'TEMPAT REHABILITASI (JALAN)': '',
    'BARU': 'Tidak',
    'RAWAT ULANG': 'Tidak',
    'KETERANGAN PERAWATAN': '',
    'LAMA PERAWATAN SEBELUMNYA': '',
    'NAMA TEMPAT PERAWATAN SEBELUMNYA': '',
    'FOTO KEDATANGAN': '',
    'FOTO KONSELING': '',
    'FOTO KEPULANGAN': '',
    'FOTO': '',

    'NAMA SEMENTARA': '',
    'PENJELASAN DARI GRUP': '',
    'FOTO KTP / SIM / PASPOR': '',
    'FOTO KK': '',
    'STATUS KEPULANGAN': '',
    'TANGGAL SEHARUSNYA PULANG': '',
    'JUMLAH HARI SEHARUSNYA': '',
    'ALASAN PULANG': '',
    'CATATAN KEPULANGAN': '',
  };
}
