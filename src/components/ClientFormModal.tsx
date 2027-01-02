import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getTahapanScheduleFromArrival, normalizeTahapanRm } from '../utils/tahapan';
import { OptionPickerField } from './OptionPickerField';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  FolderOpen,
  Forward,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BULAN_OPTIONS,
  ClientPostPayload,
  ClientRecord,
  createEmptyClientForm,
  DOCUMENT_PHOTO_OPTIONS,
  JENIS_PERAWATAN_OPTIONS,
  KonselorFotoItem,
  KonselorSavePayload,
  PHOTO_CATEGORY_OPTIONS,
  PhotoCategory,
  PhotoUploadItem,
  STATUS_MENIKAH_OPTIONS,
  SUBSTANCE_KEYS,
  SUMBER_BIAYA_OPTIONS,
  SUMBER_PASIEN_OPTIONS,
  TAT_OPTIONS,
  TREATMENT_HISTORY_BOOL_KEYS,
} from '../types/client';
import {
  calculate23HariStatus,
  calculateAgeFromBirthDate,
  calculateDaysBetween,
  composeAlamatRumah,
  CompressedPhotoResult,
  compressImageOnCanvas,
  extractPhonesFromFamilyContacts,
  formatCellValue,
  formatClientPhotosString,
  formatFamilyContactsNamesOnly,
  formatIndonesianName,
  formatIndonesianSentence,
  formatIndonesianTitle,
  formatInputWithCursor,
  formatPjPenjemputanPair,
  generateNextClientNumbers,
  generateNoRekamMedis,
  getClientNoRaw,
  recordAdminUploadedClient,
  getClientPhotoByCategory,
  getClientPhotoRaw,
  getMonthNameFromDate,
  getStaffAssignmentRoleForClient,
  getTanggalKedatanganRaw,
  isAffirmative,
  isClientDischarged,
  parseFamilyContactsString,
  parsePjPenjemputanPair,
  toDateInputValue,
  willRequireChronologicalResequence,
} from '../utils/helpers';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  deleteDriveFileFromGas,
  DrivePhotoItem,
  fetchDrivePhotosFromGas,
  PostClientResponse,
  saveClient,
  saveKonselorClient,
} from '../services/api';
import { ClientAvatar } from './ClientAvatar';
import { StaffMember } from './StaffSettingsView';
import {
  compressDocPhotoToJpegBlob,
  deleteOfflineDraft,
  enqueueSyncItems,
  generateQueueId,
  getOfflineDraft,
  OfflineDocBlobEntry,
  saveOfflineDraft,
  SyncQueueItem,
  validateAndPreparePdfBlob,
} from '../utils/offlineDb';
import { requestBackgroundSync, syncQueue } from '../utils/offlineSync';
import { useOfflineSync } from '../hooks/useOfflineSync';

type FormTabId = 1 | 2 | 3 | 4 | 5;

interface ClientFormModalProps {
  isOpen: boolean;
  editingClient?: ClientRecord | null;
  initialTab?: FormTabId;
  existingClients: ClientRecord[];
  staffMembers: StaffMember[];
  loggedInStaff?: StaffMember | null;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
  onPushBackHistory?: () => void;
  onRecordCreatedByMe?: (info: {
    rowNumber?: number | null;
    noRekamMedis?: string;
    namaLengkap?: string;
  }) => void;
  onNotifyAssignedCounselor?: (info: {
    targetStaffName: string;
    clientName: string;
    noRekamMedis: string;
    tanggalKedatangan: string;
    sumberPasien: string;
    rowNumber?: number;
  }) => void;
  onNotifyAssignedAssistant?: (info: {
    targetStaffName: string;
    clientName: string;
    noRekamMedis: string;
    tanggalKedatangan: string;
    assignedByName: string;
    rowNumber?: number;
  }) => void;
  onNotifyClientDischarged?: (info: {
    client: ClientRecord;
    clientName: string;
    noRekamMedis: string;
    tanggalKedatangan: string;
    tanggalKepulangan: string;
    lamaPerawatan: string;
    actualDays: number | null;
    status23Hari: string;
    rowNumber?: number;
    dischargedById?: string;
    dischargedByName: string;
  }) => void;
  onUndoClientDischarge?: (client: ClientRecord) => void;
  onManageAssistant?: (client: ClientRecord) => void;
  onTakeOverClient?: (client: ClientRecord) => Promise<void> | void;
  onClose: () => void;
  onStepSynced?: () => void;
  onSuccess: (
    savedName: string,
    isEdit?: boolean,
    photoWarning?: string,
    customSuccessMessage?: string,
    savedRecord?: ClientRecord,
    isOfflineQueued?: boolean
  ) => void;
}

const INPUT_CLASS =
  'w-full min-h-[44px] px-3.5 py-2.5 text-[15px] sm:text-sm leading-snug border border-slate-300/90 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5A9718]/25 focus:border-[#5A9718] transition';

const LABEL_CLASS = 'block text-[13px] font-semibold text-slate-800 mb-1.5 leading-snug';

const HUBUNGAN_KELUARGA_OPTIONS = [
  'Ibu Kandung',
  'Ayah Kandung',
  'Istri',
  'Suami',
  'Kakak',
  'Adik',
  'Anak',
  'Wali / Saudara',
] as const;

function buildCustomHubunganMap(
  contacts: Array<{ nama: string; hubungan: string; telp: string }>
): Record<number, boolean> {
  const map: Record<number, boolean> = {};
  contacts.forEach((c, idx) => {
    const hub = c.hubungan.trim();
    if (
      hub &&
      !HUBUNGAN_KELUARGA_OPTIONS.includes(hub as (typeof HUBUNGAN_KELUARGA_OPTIONS)[number])
    ) {
      map[idx] = true;
    }
  });
  return map;
}

interface ClientPhotoSlot {
  id: string;
  category: PhotoCategory;
  photoData: CompressedPhotoResult | null;
  offlineBlob?: OfflineDocBlobEntry | null;
  previewUrl?: string;
  existingUrl: string;
  error: string | null;
  isCompressing: boolean;
}

const ALL_PHOTO_SLOT_OPTIONS = [...PHOTO_CATEGORY_OPTIONS, ...DOCUMENT_PHOTO_OPTIONS];

function getPhotoCategoryMeta(category: PhotoCategory) {
  return (
    ALL_PHOTO_SLOT_OPTIONS.find((opt) => opt.id === category) || PHOTO_CATEGORY_OPTIONS[0]
  );
}

function getPhotoCategoryLabel(category: PhotoCategory): string {
  return getPhotoCategoryMeta(category).label;
}

function buildFixedPhotoSlots(client?: ClientRecord | null): ClientPhotoSlot[] {
  return PHOTO_CATEGORY_OPTIONS.map((opt, idx) => ({
    id: `slot-${opt.id}-${Date.now()}-${idx}`,
    category: opt.id,
    photoData: null,
    existingUrl: client ? getClientPhotoByCategory(client, opt.id) : '',
    error: null,
    isCompressing: false,
  }));
}

function buildDocumentPhotoSlots(client?: ClientRecord | null): ClientPhotoSlot[] {
  return DOCUMENT_PHOTO_OPTIONS.map((opt, idx) => ({
    id: `doc-slot-${opt.id}-${Date.now()}-${idx}`,
    category: opt.id,
    photoData: null,
    existingUrl: client ? getClientPhotoByCategory(client, opt.id) : '',
    error: null,
    isCompressing: false,
  }));
}

function normalizeThreePhotoSlots(
  metaList?: Array<{ category: PhotoCategory; existingUrl: string }>
): ClientPhotoSlot[] {
  return PHOTO_CATEGORY_OPTIONS.map((opt, idx) => {
    const matched = metaList?.find((m) => m.category === opt.id);
    return {
      id: `slot-draft-${opt.id}-${Date.now()}-${idx}`,
      category: opt.id,
      photoData: null,
      existingUrl: matched?.existingUrl || '',
      error: null,
      isCompressing: false,
    };
  });
}

function normalizeDocPhotoSlots(
  metaList?: Array<{ category: PhotoCategory; existingUrl: string }>
): ClientPhotoSlot[] {
  return DOCUMENT_PHOTO_OPTIONS.map((opt, idx) => {
    const matched = metaList?.find((m) => m.category === opt.id);
    return {
      id: `doc-slot-draft-${opt.id}-${Date.now()}-${idx}`,
      category: opt.id,
      photoData: null,
      existingUrl: matched?.existingUrl || '',
      error: null,
      isCompressing: false,
    };
  });
}

interface SavedFormDraft {
  form: ClientRecord;
  genderCode: 'L' | 'P';
  isRmManual: boolean;
  pj1?: string;
  pj2?: string;
  isAlamatManual?: boolean;
  familyContacts: Array<{ nama: string; hubungan: string; telp: string }>;
  photoSlotsMeta?: Array<{ category: PhotoCategory; existingUrl: string }>;
  docPhotoSlotsMeta?: Array<{ category: PhotoCategory; existingUrl: string }>;
  syncedRowNumber?: number | null;
  hasCreatedRowInSession?: boolean;
  syncedOrigRm?: string;
  syncedOrigNama?: string;
  activeTab: FormTabId;
  savedAt: string;
}

const KONSELOR_STEPS: Array<{
  stepNumber: 1 | 2 | 3 | 4;
  tabId: 2 | 3 | 4 | 5;
  label: string;
  tipTitle: string;
  tips: string[];
}> = [
  {
    stepNumber: 1,
    tabId: 2,
    label: 'Konselor',
    tipTitle: 'Tips Langkah 1 · Konselor',
    tips: [
      'Jika akun Konselor/Admin: cukup Nama Konselor (Asisten diatur lewat tombol Ganti/Pilih Asisten di daftar klien).',
      'Jika akun Asisten: hanya Asisten Konselor yang tampil dan terkunci sesuai pilihan Konselor.',
      'Catat PJ Penjemputan 1 & 2 beserta status koneksi penjemputan.',
      'Tanggal Kepulangan & Lama Perawatan diisi jika klien sudah pulang.',
    ],
  },
  {
    stepNumber: 2,
    tabId: 3,
    label: 'Identitas',
    tipTitle: 'Tips Langkah 2 · Identitas',
    tips: [
      'Lengkapi Nama Sesuai KTP bila berbeda dengan Nama Sementara dari Admin.',
      'Pastikan NIK tepat 16 digit atau kosongkan sementara jika belum tersedia.',
      'Umur terisi otomatis setelah memilih Tanggal Lahir.',
      'Tambahkan kontak keluarga yang aktif dan bisa dihubungi.',
    ],
  },
  {
    stepNumber: 3,
    tabId: 4,
    label: 'Alamat',
    tipTitle: 'Tips Langkah 3 · Alamat',
    tips: [
      'Isi Jalan / RT-RW, Desa/Kelurahan, Kecamatan, Kabupaten, dan Provinsi.',
      'Kolom Alamat Rumah akan tersusun otomatis dari detail wilayah di atas.',
    ],
  },
  {
    stepNumber: 4,
    tabId: 5,
    label: 'Riwayat & Foto',
    tipTitle: 'Tips Langkah 4 · Riwayat & Foto',
    tips: [
      'Centang jenis zat yang pernah digunakan dan isi riwayat perawatan.',
      'Seluruh unggahan foto klien (Kedatangan, Konseling, Kepulangan) dan dokumen (Foto KTP, Foto KK) berada di langkah ini.',
      'Semua foto otomatis dikompres sebelum dikirim ke Google Drive.',
    ],
  },
];

function getDraftStorageKey(editing: ClientRecord | null | undefined): string {
  if (!editing) return 'nawasena_client_draft_create_v1';
  const idPart =
    editing._rowNumber ??
    (String(editing['NO REKAM MEDIS'] || '').trim() ||
      String(editing['NAMA LENGKAP'] || '').trim() ||
      'current');
  return `nawasena_client_draft_edit_${idPart}`;
}

export const ClientFormModal: React.FC<ClientFormModalProps> = ({
  isOpen,
  editingClient = null,
  initialTab,
  existingClients,
  staffMembers,
  loggedInStaff = null,
  onRegisterBackHandler,
  onPushBackHistory,
  onRecordCreatedByMe,
  onNotifyAssignedCounselor,
  onNotifyAssignedAssistant,
  onManageAssistant,
  onTakeOverClient,
  onClose,
  onStepSynced,
  onSuccess,
}) => {
  const [confirmTakeOverInForm, setConfirmTakeOverInForm] = useState(false);
  const [isTakingOverInForm, setIsTakingOverInForm] = useState(false);
  const isEditMode = Boolean(editingClient);
  const isSuperAdmin = Boolean(loggedInStaff?.roles.masterAdmin);
  const isRegistrationLocked = !isSuperAdmin;
  const isKonselorLocked = !isSuperAdmin;
  const draftStorageKey = useMemo(() => getDraftStorageKey(editingClient), [editingClient]);
  const { getClientStatus } = useOfflineSync(false);

  const buildInitialForm = (clientsList: ClientRecord[]): ClientRecord => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayIso = `${yyyy}-${mm}-${dd}`;
    const base = createEmptyClientForm();
    base['L/P'] = 'L';
    base['TANGGAL KEDATANGAN'] = todayIso;
    base['BULAN'] = getMonthNameFromDate(todayIso);
    base['NO REKAM MEDIS'] = generateNoRekamMedis(todayIso, 'L', clientsList);
    const nums = generateNextClientNumbers(todayIso, base['BULAN'], clientsList);
    base['NO'] = nums.no;
    base['NO.'] = nums.no;
    base['NO. 2'] = nums.no2;
    return base;
  };

  const buildFormFromClient = (client: ClientRecord): {
    form: ClientRecord;
    gender: 'L' | 'P';
    contacts: Array<{ nama: string; hubungan: string; telp: string }>;
  } => {
    const base = createEmptyClientForm();
    (Object.keys(base) as Array<keyof ClientRecord>).forEach((key) => {
      if (key === '_rowNumber') return;
      const rawVal = client[key];
      if (rawVal !== undefined && rawVal !== null) {
        base[key] = String(rawVal).trim();
      }
    });

    const noVal = getClientNoRaw(client);
    base['NO'] = noVal;
    base['NO.'] = noVal;
    base['TANGGAL KEDATANGAN'] = toDateInputValue(getTanggalKedatanganRaw(client));
    base['TANGGAL LAHIR'] = toDateInputValue(client['TANGGAL LAHIR']);
    base['TANGGAL KEPULANGAN'] = toDateInputValue(client['TANGGAL KEPULANGAN']);
    base['TANGGAL SEHARUSNYA PULANG'] = toDateInputValue(client['TANGGAL SEHARUSNYA PULANG']);
    base['FOTO'] = getClientPhotoRaw(client);

    if (!base['NAMA LENGKAP'] && base['NAMA SEMENTARA']) {
      base['NAMA LENGKAP'] = base['NAMA SEMENTARA'];
    }

    if (!base['BULAN'] && base['TANGGAL KEDATANGAN']) {
      base['BULAN'] = getMonthNameFromDate(base['TANGGAL KEDATANGAN']);
    }

    if (!base['NO'] || !base['NO. 2']) {
      const fallbackNums = generateNextClientNumbers(
        base['TANGGAL KEDATANGAN'],
        base['BULAN'],
        existingClients,
        client
      );
      if (!base['NO']) {
        base['NO'] = fallbackNums.no;
        base['NO.'] = fallbackNums.no;
      }
      if (!base['NO. 2']) {
        base['NO. 2'] = fallbackNums.no2;
      }
    }

    if (base['TANGGAL KEDATANGAN'] && base['TANGGAL KEPULANGAN']) {
      const days = calculateDaysBetween(base['TANGGAL KEDATANGAN'], base['TANGGAL KEPULANGAN']);
      if (days !== null) {
        if (!base['LAMA PERAWATAN']) {
          base['LAMA PERAWATAN'] = `${days} Hari`;
        }
        if (!base['JML PULANG']) {
          base['JML PULANG'] = base['LAMA PERAWATAN'];
        }
        base['23 HARI'] = calculate23HariStatus(
          base['TANGGAL KEDATANGAN'],
          base['TANGGAL KEPULANGAN']
        );
      }
    } else if (base['LAMA PERAWATAN'] && !base['JML PULANG']) {
      base['JML PULANG'] = base['LAMA PERAWATAN'];
    }

    if (base['TANGGAL KEDATANGAN'] && base['TANGGAL SEHARUSNYA PULANG']) {
      const expDays = calculateDaysBetween(
        base['TANGGAL KEDATANGAN'],
        base['TANGGAL SEHARUSNYA PULANG']
      );
      if (expDays !== null && !base['JUMLAH HARI SEHARUSNYA']) {
        base['JUMLAH HARI SEHARUSNYA'] = `${expDays} Hari`;
      }
    }

    SUBSTANCE_KEYS.forEach((key) => {
      base[key] = isAffirmative(client[key]) ? 'Ya' : 'Tidak';
    });
    TREATMENT_HISTORY_BOOL_KEYS.forEach((key) => {
      base[key] = isAffirmative(client[key]) ? 'Ya' : 'Tidak';
    });

    const rmUpper = String(base['NO REKAM MEDIS'] || '').toUpperCase();
    const lpRaw = String(base['L/P'] || '').trim().toUpperCase();
    const gender: 'L' | 'P' =
      lpRaw === 'P' || lpRaw === 'PEREMPUAN'
        ? 'P'
        : lpRaw === 'L' || lpRaw === 'LAKI-LAKI'
          ? 'L'
          : rmUpper.includes('/P/')
            ? 'P'
            : 'L';
    base['L/P'] = gender;
    base['FOTO KEDATANGAN'] = getClientPhotoByCategory(client, 'datang');
    base['FOTO KONSELING'] = getClientPhotoByCategory(client, 'konseling');
    base['FOTO KEPULANGAN'] = getClientPhotoByCategory(client, 'pulang');
    base['FOTO KTP / SIM / PASPOR'] = getClientPhotoByCategory(client, 'ktp');
    base['FOTO KK'] = getClientPhotoByCategory(client, 'kk');
    const contacts = parseFamilyContactsString(client['NAMA KELUARGA (BS DIHUB)']);
    const existingPhoneAk = String(base['NO TELEPON/ HP'] || '').trim();
    const contactPhones = extractPhonesFromFamilyContacts(contacts);
    if (contactPhones) {
      base['NO TELEPON/ HP'] = existingPhoneAk || contactPhones;
    } else if (existingPhoneAk && contacts.length > 0) {
      const splitPhones = existingPhoneAk
        .split(/\s*\/\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (splitPhones.length <= 1 || contacts.length === 1) {
        contacts[0] = { ...contacts[0], telp: existingPhoneAk };
      } else {
        contacts.forEach((c, idx) => {
          if (idx < contacts.length - 1) {
            c.telp = splitPhones[idx] || '';
          } else {
            c.telp = splitPhones.slice(idx).join(' / ');
          }
        });
      }
    }

    return { form: base, gender, contacts };
  };

  const [activeTab, setActiveTab] = useState<FormTabId>(1);
  const [genderCode, setGenderCode] = useState<'L' | 'P'>('L');
  const [isRmManual, setIsRmManual] = useState(false);
  const [form, setForm] = useState<ClientRecord>(() => buildInitialForm(existingClients));
  const [pj1, setPj1] = useState('');
  const [pj2, setPj2] = useState('');
  const [sumberBiayaCustomSelected, setSumberBiayaCustomSelected] = useState(false);
  const [isAlamatManual, setIsAlamatManual] = useState(false);
  const [familyContacts, setFamilyContacts] = useState<
    Array<{ nama: string; hubungan: string; telp: string }>
  >([{ nama: '', hubungan: '', telp: '' }]);
  const [photoSlots, setPhotoSlots] = useState<ClientPhotoSlot[]>(() => buildFixedPhotoSlots(null));
  const [docPhotoSlots, setDocPhotoSlots] = useState<ClientPhotoSlot[]>(() =>
    buildDocumentPhotoSlots(null)
  );
  // 3 variabel foto & File ID Google Drive terpisah total (tidak saling menimpa)
  const [fotoKlien, setFotoKlien] = useState<string>('');
  const [fileIdFotoKlien, setFileIdFotoKlien] = useState<string>('');
  const [fotoKTP, setFotoKTP] = useState<string>('');
  const [fileIdFotoKTP, setFileIdFotoKTP] = useState<string>('');
  const [fotoKK, setFotoKK] = useState<string>('');
  const [fileIdFotoKK, setFileIdFotoKK] = useState<string>('');
  const [driveDeleteNoticeBySlot, setDriveDeleteNoticeBySlot] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStepSyncing, setIsStepSyncing] = useState(false);
  const [isConfirmingSubmit, setIsConfirmingSubmit] = useState(false);
  const [syncedRowNumber, setSyncedRowNumber] = useState<number | null>(null);
  const [hasCreatedRowInSession, setHasCreatedRowInSession] = useState(false);
  const [syncedOrigRm, setSyncedOrigRm] = useState('');
  const [syncedOrigNama, setSyncedOrigNama] = useState('');
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [stepSavedTime, setStepSavedTime] = useState<string | null>(null);
  const [stepSyncWarning, setStepSyncWarning] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [inapCustomSelected, setInapCustomSelected] = useState(false);
  const [jalanCustomSelected, setJalanCustomSelected] = useState(false);
  const [customHubunganIdx, setCustomHubunganIdx] = useState<Record<number, boolean>>({});
  const [drivePhotos, setDrivePhotos] = useState<DrivePhotoItem[]>([]);
  const [driveFolderErrors, setDriveFolderErrors] = useState<string[]>([]);
  const [isLoadingDrivePhotos, setIsLoadingDrivePhotos] = useState(false);
  const [drivePhotosError, setDrivePhotosError] = useState<string | null>(null);
  const [openDrivePickerSlotId, setOpenDrivePickerSlotId] = useState<string | null>(null);
  const [clearingSlotId, setClearingSlotId] = useState<string | null>(null);
  const hasInitializedRef = useRef(false);
  const stepHistoryRef = useRef<Array<FormTabId>>([1]);
  const activeTabRef = useRef<FormTabId>(1);
  const isConfirmingSubmitRef = useRef(false);
  const openDrivePickerSlotIdRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const formScrollRef = useRef<HTMLFormElement | null>(null);
  const deletedPhotoUrlsRef = useRef<string[]>([]);
  const isCompressing =
    photoSlots.some((s) => s.isCompressing) || docPhotoSlots.some((s) => s.isCompressing);
  const photoSlotsDraftSignature = [...photoSlots, ...docPhotoSlots]
    .map(
      (s) =>
        `${s.category}|${s.existingUrl}|${s.offlineBlob?.fileName || ''}|${s.offlineBlob?.sizeKB || 0}`
    )
    .join('||');

  const assignedRoleForClient =
    editingClient && loggedInStaff
      ? getStaffAssignmentRoleForClient(editingClient, loggedInStaff)
      : null;
  const isEditingAsAsisten = Boolean(
    !isSuperAdmin &&
      (assignedRoleForClient === 'ASISTEN' ||
        (loggedInStaff && !loggedInStaff.roles.konselor && Boolean(loggedInStaff.roles.asst)))
  );
  const resolvedLockedAsstName = String(
    editingClient?.['ASST. KONSELOR'] || form['ASST. KONSELOR'] || (isEditingAsAsisten ? loggedInStaff?.name : '') || ''
  ).trim();
  const isAsstLocked = true; // Field Asisten tidak diubah di form utama (terkunci untuk Asisten, dikelola via pilih/ganti Asisten untuk Konselor/Admin)
  const isDischargedLocked =
    isClientDischarged(editingClient) ||
    String(form['STATUS KEPULANGAN'] || '').trim().toUpperCase() === 'DIPULANGKAN';

  const persistDraftNow = (
    targetTab: FormTabId,
    statusLabel?: string | false,
    syncOverrides?: {
      rowNumber?: number | null;
      created?: boolean;
      origRm?: string;
      origNama?: string;
    }
  ) => {
    try {
      const now = new Date();
      const draft: SavedFormDraft = {
        form,
        genderCode,
        isRmManual,
        pj1,
        pj2,
        isAlamatManual,
        familyContacts,
        photoSlotsMeta: photoSlots.slice(0, 3).map((s) => ({
          category: s.category,
          existingUrl: s.existingUrl,
        })),
        docPhotoSlotsMeta: docPhotoSlots.slice(0, 2).map((s) => ({
          category: s.category,
          existingUrl: s.existingUrl,
        })),
        syncedRowNumber:
          syncOverrides?.rowNumber !== undefined ? syncOverrides.rowNumber : syncedRowNumber,
        hasCreatedRowInSession:
          syncOverrides?.created !== undefined
            ? syncOverrides.created
            : hasCreatedRowInSession,
        syncedOrigRm:
          syncOverrides?.origRm !== undefined ? syncOverrides.origRm : syncedOrigRm,
        syncedOrigNama:
          syncOverrides?.origNama !== undefined ? syncOverrides.origNama : syncedOrigNama,
        activeTab: targetTab,
        savedAt: now.toISOString(),
      };
      if (!isSuperAdmin) {
        const docBlobs: Partial<Record<PhotoCategory, OfflineDocBlobEntry>> = {};
        [...photoSlots, ...docPhotoSlots].forEach((s) => {
          if (s.offlineBlob) {
            docBlobs[s.category] = s.offlineBlob;
          }
        });
        void saveOfflineDraft({
          draftKey: draftStorageKey,
          payload: draft as unknown as Record<string, unknown>,
          docBlobs,
          savedAt: now.toISOString(),
        }).catch(() => {});
      } else {
        localStorage.setItem(draftStorageKey, JSON.stringify(draft));
      }
      if (statusLabel !== false) {
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        setStepSavedTime(statusLabel || `Tersimpan otomatis pukul ${hh}:${mm}:${ss}`);
      }
    } catch {
      // Abaikan jika penyimpanan penuh/tidak tersedia
    }
  };

  const persistDraftNowRef = useRef(persistDraftNow);
  persistDraftNowRef.current = persistDraftNow;
  activeTabRef.current = activeTab;
  isConfirmingSubmitRef.current = isConfirmingSubmit;
  openDrivePickerSlotIdRef.current = openDrivePickerSlotId;
  isSubmittingRef.current = isSubmitting;
  onCloseRef.current = onClose;

  const clearDraftStorage = () => {
    deletedPhotoUrlsRef.current = [];
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // Abaikan error localStorage
    }
    if (!isSuperAdmin) {
      void deleteOfflineDraft(draftStorageKey).catch(() => {});
    }
  };

  // Sinkronkan state formulir setiap kali modal dibuka atau berganti mode (Tambah / Edit)
  useEffect(() => {
    if (!isOpen) {
      hasInitializedRef.current = false;
      return;
    }

    let restored = false;
    try {
      const rawDraft = isSuperAdmin ? localStorage.getItem(draftStorageKey) : null;
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft) as SavedFormDraft;
        if (parsed && parsed.form) {
          const restoredForm = { ...parsed.form };
          if (!isSuperAdmin) {
            if (editingClient) {
              restoredForm['NAMA KONSELOR'] = String(editingClient['NAMA KONSELOR'] || '').trim();
              if (String(editingClient['NAMA SEMENTARA'] || '').trim()) {
                restoredForm['NAMA SEMENTARA'] = String(editingClient['NAMA SEMENTARA'] || '').trim();
              }
              if (String(editingClient['PENJELASAN DARI GRUP'] || '').trim()) {
                restoredForm['PENJELASAN DARI GRUP'] = String(editingClient['PENJELASAN DARI GRUP'] || '').trim();
              }
              if (isClientDischarged(editingClient)) {
                restoredForm['STATUS KEPULANGAN'] = 'DIPULANGKAN';
                restoredForm['TANGGAL KEPULANGAN'] = toDateInputValue(editingClient['TANGGAL KEPULANGAN']);
                restoredForm['LAMA PERAWATAN'] = String(editingClient['LAMA PERAWATAN'] || '').trim();
                restoredForm['JML PULANG'] = String(editingClient['JML PULANG'] || '').trim();
                restoredForm['23 HARI'] = String(editingClient['23 HARI'] || '').trim();
              }
            } else {
              restoredForm['NAMA KONSELOR'] = '';
            }
          }
          setForm(restoredForm);
          setGenderCode(parsed.genderCode === 'P' ? 'P' : 'L');
          setIsRmManual(Boolean(parsed.isRmManual));
          const parsedPj = parsePjPenjemputanPair(restoredForm['PJ PENJEMPUTAN']);
          setPj1(parsed.pj1 !== undefined ? parsed.pj1 : parsedPj.pj1);
          setPj2(parsed.pj2 !== undefined ? parsed.pj2 : parsedPj.pj2);
          const biayaVal = String(restoredForm['SUMBER BIAYA'] || '').trim();
          setSumberBiayaCustomSelected(Boolean(biayaVal && biayaVal.toUpperCase() !== 'MANDIRI'));
          if (parsed.isAlamatManual !== undefined) {
            setIsAlamatManual(Boolean(parsed.isAlamatManual));
          } else {
            const composed = composeAlamatRumah(restoredForm);
            const existingAddr = String(restoredForm['ALAMAT RUMAH'] || '').trim();
            setIsAlamatManual(Boolean(existingAddr && existingAddr !== composed));
          }
          const restoredContacts =
            Array.isArray(parsed.familyContacts) && parsed.familyContacts.length > 0
              ? parsed.familyContacts
              : [{ nama: '', hubungan: '', telp: '' }];
          setFamilyContacts(restoredContacts);
          setCustomHubunganIdx(buildCustomHubunganMap(restoredContacts));
          if (Array.isArray(parsed.photoSlotsMeta) && parsed.photoSlotsMeta.length > 0) {
            setPhotoSlots(normalizeThreePhotoSlots(parsed.photoSlotsMeta));
          } else {
            setPhotoSlots(buildFixedPhotoSlots(editingClient || parsed.form));
          }
          if (Array.isArray(parsed.docPhotoSlotsMeta) && parsed.docPhotoSlotsMeta.length > 0) {
            setDocPhotoSlots(normalizeDocPhotoSlots(parsed.docPhotoSlotsMeta));
          } else {
            setDocPhotoSlots(buildDocumentPhotoSlots(editingClient || parsed.form));
          }

          setSyncedRowNumber(
            typeof parsed.syncedRowNumber === 'number'
              ? parsed.syncedRowNumber
              : editingClient?._rowNumber ?? null
          );
          setHasCreatedRowInSession(
            Boolean(parsed.hasCreatedRowInSession || editingClient)
          );
          setSyncedOrigRm(
            parsed.syncedOrigRm ?? String(editingClient?.['NO REKAM MEDIS'] || '').trim()
          );
          setSyncedOrigNama(
            parsed.syncedOrigNama ?? String(editingClient?.['NAMA LENGKAP'] || '').trim()
          );

          const tabVal = initialTab ?? parsed.activeTab;
          const minTab: FormTabId = isSuperAdmin ? 1 : 2;
          const safeTab: FormTabId =
            tabVal >= minTab && tabVal <= 5 ? tabVal : minTab;
          setActiveTab(safeTab);
          stepHistoryRef.current = [safeTab];

          const savedDate = parsed.savedAt ? new Date(parsed.savedAt) : null;
          const timeLabel =
            savedDate && !Number.isNaN(savedDate.getTime())
              ? ` (tersimpan pukul ${String(savedDate.getHours()).padStart(2, '0')}:${String(
                  savedDate.getMinutes()
                ).padStart(2, '0')})`
              : '';
          setDraftNotice(
            isEditMode
              ? `Melanjutkan draf perubahan yang belum dikirim${timeLabel}.`
              : `Draf pengisian sebelumnya dipulihkan otomatis${timeLabel}.`
          );
          restored = true;
        }
      }
    } catch {
      // Abaikan draf corrupt
    }

    if (!restored) {
      if (editingClient) {
        const prefilled = buildFormFromClient(editingClient);
        setForm(prefilled.form);
        setGenderCode(prefilled.gender);
        const parsedPj = parsePjPenjemputanPair(prefilled.form['PJ PENJEMPUTAN']);
        setPj1(parsedPj.pj1);
        setPj2(parsedPj.pj2);
        const biayaVal = String(prefilled.form['SUMBER BIAYA'] || '').trim();
        setSumberBiayaCustomSelected(Boolean(biayaVal && biayaVal.toUpperCase() !== 'MANDIRI'));
        const composed = composeAlamatRumah(prefilled.form);
        const existingAddr = String(prefilled.form['ALAMAT RUMAH'] || '').trim();
        setIsAlamatManual(Boolean(existingAddr && existingAddr !== composed));
        setFamilyContacts(prefilled.contacts);
        setCustomHubunganIdx(buildCustomHubunganMap(prefilled.contacts));
        const rmStr = String(prefilled.form['NO REKAM MEDIS'] || '').trim();
        const savedRmMode = String(editingClient['MODE NO RM'] || '').trim().toUpperCase();
        setIsRmManual(
          savedRmMode === 'MANUAL'
            ? true
            : savedRmMode === 'AUTO'
              ? false
              : Boolean(rmStr)
        );
        setSyncedRowNumber(editingClient._rowNumber ?? null);
        setHasCreatedRowInSession(true);
        setSyncedOrigRm(String(editingClient['NO REKAM MEDIS'] || '').trim());
        setSyncedOrigNama(String(editingClient['NAMA LENGKAP'] || '').trim());
      } else {
        setForm(buildInitialForm(existingClients));
        setGenderCode('L');
        setPj1('');
        setPj2('');
        setSumberBiayaCustomSelected(false);
        setIsAlamatManual(false);
        setFamilyContacts([{ nama: '', hubungan: '', telp: '' }]);
        setCustomHubunganIdx({});
        setIsRmManual(false);
        setSyncedRowNumber(null);
        setHasCreatedRowInSession(false);
        setSyncedOrigRm('');
        setSyncedOrigNama('');
      }
      const minTab: FormTabId = isSuperAdmin ? 1 : 2;
      const startTab: FormTabId =
        initialTab && initialTab >= minTab && initialTab <= 5 ? initialTab : minTab;
      setActiveTab(startTab);
      stepHistoryRef.current = [startTab];
      setDraftNotice(null);
      setPhotoSlots(buildFixedPhotoSlots(editingClient));
      setDocPhotoSlots(buildDocumentPhotoSlots(editingClient));
    }

    // Sinkronkan 3 variabel terpisah fotoKlien, fotoKTP, fotoKK + File ID Drive
    const initKlienUrl = editingClient ? getClientPhotoByCategory(editingClient, 'datang') : '';
    const initKtpUrl = editingClient ? getClientPhotoByCategory(editingClient, 'ktp') : '';
    const initKkUrl = editingClient ? getClientPhotoByCategory(editingClient, 'kk') : '';
    setFotoKlien(initKlienUrl);
    setFileIdFotoKlien(extractDriveFileIdFromUrl(initKlienUrl));
    setFotoKTP(initKtpUrl);
    setFileIdFotoKTP(extractDriveFileIdFromUrl(initKtpUrl));
    setFotoKK(initKkUrl);
    setFileIdFotoKK(extractDriveFileIdFromUrl(initKkUrl));
    setDriveDeleteNoticeBySlot({});

    setErrorMsg(null);
    setStepSyncWarning(null);
    setFieldErrors({});
    setInapCustomSelected(false);
    setJalanCustomSelected(false);
    setOpenDrivePickerSlotId(null);
    setDrivePhotosError(null);
    setIsConfirmingSubmit(false);
    setStepSavedTime(null);
    setClearingSlotId(null);
    deletedPhotoUrlsRef.current = [];
    hasInitializedRef.current = true;

    // Untuk Konselor: pulihkan draf teks + Blob dokumen dari IndexedDB jika aplikasi sempat tertutup
    let cancelled = false;
    if (!isSuperAdmin) {
      void getOfflineDraft(draftStorageKey)
        .then((idbDraft) => {
          if (cancelled || !idbDraft || !idbDraft.payload) return;
          const parsed = idbDraft.payload as unknown as SavedFormDraft;
          if (!parsed || !parsed.form) return;

          const restoredForm = { ...parsed.form };
          if (editingClient) {
            restoredForm['NAMA KONSELOR'] = String(editingClient['NAMA KONSELOR'] || '').trim();
            if (String(editingClient['NAMA SEMENTARA'] || '').trim()) {
              restoredForm['NAMA SEMENTARA'] = String(editingClient['NAMA SEMENTARA'] || '').trim();
            }
            if (String(editingClient['PENJELASAN DARI GRUP'] || '').trim()) {
              restoredForm['PENJELASAN DARI GRUP'] = String(editingClient['PENJELASAN DARI GRUP'] || '').trim();
            }
            if (isClientDischarged(editingClient)) {
              restoredForm['STATUS KEPULANGAN'] = 'DIPULANGKAN';
              restoredForm['TANGGAL KEPULANGAN'] = toDateInputValue(editingClient['TANGGAL KEPULANGAN']);
              restoredForm['LAMA PERAWATAN'] = String(editingClient['LAMA PERAWATAN'] || '').trim();
              restoredForm['JML PULANG'] = String(editingClient['JML PULANG'] || '').trim();
              restoredForm['23 HARI'] = String(editingClient['23 HARI'] || '').trim();
            }
          }

          setForm(restoredForm);
          setGenderCode(parsed.genderCode === 'P' ? 'P' : 'L');
          setIsRmManual(Boolean(parsed.isRmManual));
          const parsedPj = parsePjPenjemputanPair(restoredForm['PJ PENJEMPUTAN']);
          setPj1(parsed.pj1 !== undefined ? parsed.pj1 : parsedPj.pj1);
          setPj2(parsed.pj2 !== undefined ? parsed.pj2 : parsedPj.pj2);
          const biayaVal = String(restoredForm['SUMBER BIAYA'] || '').trim();
          setSumberBiayaCustomSelected(Boolean(biayaVal && biayaVal.toUpperCase() !== 'MANDIRI'));
          if (parsed.isAlamatManual !== undefined) {
            setIsAlamatManual(Boolean(parsed.isAlamatManual));
          }
          if (Array.isArray(parsed.familyContacts) && parsed.familyContacts.length > 0) {
            setFamilyContacts(parsed.familyContacts);
            setCustomHubunganIdx(buildCustomHubunganMap(parsed.familyContacts));
          }

          const docBlobs = idbDraft.docBlobs || {};
          const hydrateSlots = (baseSlots: ClientPhotoSlot[]) =>
            baseSlots.map((slot) => {
              const bEntry = docBlobs[slot.category];
              if (!bEntry || !bEntry.blob) return slot;
              const isImg = String(bEntry.mimeType || '').startsWith('image/');
              return {
                ...slot,
                photoData: null,
                offlineBlob: bEntry,
                previewUrl: isImg ? URL.createObjectURL(bEntry.blob) : undefined,
              };
            });

          const basePhotoSlots =
            Array.isArray(parsed.photoSlotsMeta) && parsed.photoSlotsMeta.length > 0
              ? normalizeThreePhotoSlots(parsed.photoSlotsMeta)
              : buildFixedPhotoSlots(editingClient || parsed.form);
          const baseDocSlots =
            Array.isArray(parsed.docPhotoSlotsMeta) && parsed.docPhotoSlotsMeta.length > 0
              ? normalizeDocPhotoSlots(parsed.docPhotoSlotsMeta)
              : buildDocumentPhotoSlots(editingClient || parsed.form);
          setPhotoSlots(hydrateSlots(basePhotoSlots));
          setDocPhotoSlots(hydrateSlots(baseDocSlots));

          const tabVal = initialTab ?? parsed.activeTab;
          const safeTab: FormTabId = tabVal >= 2 && tabVal <= 5 ? tabVal : 2;
          setActiveTab(safeTab);
          stepHistoryRef.current = [safeTab];

          const savedDate = idbDraft.savedAt ? new Date(idbDraft.savedAt) : null;
          const timeLabel =
            savedDate && !Number.isNaN(savedDate.getTime())
              ? ` (tersimpan pukul ${String(savedDate.getHours()).padStart(2, '0')}:${String(
                  savedDate.getMinutes()
                ).padStart(2, '0')})`
              : '';
          setDraftNotice(
            isEditMode
              ? `Melanjutkan draf perubahan dari HP${timeLabel}.`
              : `Draf pengisian sebelumnya dipulihkan dari HP${timeLabel}.`
          );
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [isOpen, editingClient, initialTab, draftStorageKey, isEditMode, isSuperAdmin]);

  // Daftarkan handler tombol Back / gestur geser HP saat modal formulir terbuka
  useEffect(() => {
    if (!isOpen || !onRegisterBackHandler) return;
    const minTab: FormTabId = isSuperAdmin ? 1 : 2;
    const handleBack = (): boolean => {
      if (isSubmittingRef.current) return true;
      if (openDrivePickerSlotIdRef.current) {
        setOpenDrivePickerSlotId(null);
        return true;
      }
      if (isConfirmingSubmitRef.current) {
        setIsConfirmingSubmit(false);
        return true;
      }
      if (!isSuperAdmin) {
        const hist = stepHistoryRef.current;
        if (hist.length > 1) {
          hist.pop();
          const prevTab = hist[hist.length - 1];
          persistDraftNowRef.current(prevTab, false);
          setActiveTab(prevTab);
          return true;
        }
        if (activeTabRef.current > minTab) {
          const prevTab = (activeTabRef.current - 1) as FormTabId;
          stepHistoryRef.current = [prevTab];
          persistDraftNowRef.current(prevTab, false);
          setActiveTab(prevTab);
          return true;
        }
      }
      onCloseRef.current();
      return true;
    };
    onRegisterBackHandler(handleBack);
    return () => onRegisterBackHandler(null);
  }, [isOpen, isSuperAdmin, onRegisterBackHandler]);

  // Auto-save draf berkala saat pengguna mengisi kolom di setiap langkah
  useEffect(() => {
    if (!isOpen || !hasInitializedRef.current) return;
    const timer = window.setTimeout(() => {
      persistDraftNow(activeTab, false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    form,
    genderCode,
    isRmManual,
    pj1,
    pj2,
    isAlamatManual,
    familyContacts,
    photoSlotsDraftSignature,
    syncedRowNumber,
    hasCreatedRowInSession,
    syncedOrigRm,
    syncedOrigNama,
    activeTab,
  ]);

  // Perbarui nomor RM, NO, dan NO. 2 otomatis saat modal baru dibuka jika user belum menyinkronkan ke Sheet
  useEffect(() => {
    if (
      isOpen &&
      !isEditMode &&
      !hasCreatedRowInSession &&
      !syncedRowNumber &&
      form['TANGGAL KEDATANGAN']
    ) {
      const nums = generateNextClientNumbers(
        form['TANGGAL KEDATANGAN'],
        form['BULAN'],
        existingClients
      );
      const autoRm = !isRmManual
        ? generateNoRekamMedis(form['TANGGAL KEDATANGAN'], genderCode, existingClients)
        : '';

      setForm((prev) => {
        const nextRm = autoRm || prev['NO REKAM MEDIS'];
        if (
          prev['NO REKAM MEDIS'] === nextRm &&
          String(prev['NO'] || '') === nums.no &&
          String(prev['NO.'] || '') === nums.no &&
          String(prev['NO. 2'] || '') === nums.no2
        ) {
          return prev;
        }
        return {
          ...prev,
          'NO REKAM MEDIS': nextRm,
          'NO': nums.no,
          'NO.': nums.no,
          'NO. 2': nums.no2,
        };
      });
    }
  }, [
    isOpen,
    isEditMode,
    existingClients,
    genderCode,
    isRmManual,
    hasCreatedRowInSession,
    syncedRowNumber,
    form['TANGGAL KEDATANGAN'],
    form['BULAN'],
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        if (isConfirmingSubmit) {
          setIsConfirmingSubmit(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, isConfirmingSubmit, onClose]);

  const konselorList = useMemo(
    () => staffMembers.filter((s) => s.roles.konselor).map((s) => s.name),
    [staffMembers]
  );
  const pjList = useMemo(
    () => staffMembers.filter((s) => s.roles.pj).map((s) => s.name),
    [staffMembers]
  );
  const staffExactNameSet = useMemo(
    () => new Set(staffMembers.map((s) => s.name)),
    [staffMembers]
  );

  if (!isOpen) return null;

  const getFieldFormatter = (key: keyof ClientRecord): ((v: string) => string) | null => {
    switch (key) {
      case 'NAMA SEMENTARA':
      case 'NAMA LENGKAP':
      case 'NAMA IBU':
      case 'NAMA AYAH':
        return formatIndonesianName;
      case 'PJ PENJEMPUTAN':
      case 'NAMA KONSELOR':
      case 'ASST. KONSELOR':
        return (val: string) => (staffExactNameSet.has(val) ? val : formatIndonesianName(val));
      case 'TEMPAT LAHIR':
      case 'PENDIDIKAN TERAKHIR':
      case 'PEKERJAAN':
      case 'AGAMA':
      case 'SUKU':
      case 'ALAMAT RUMAH':
      case 'JL/DESA - RT/RW':
      case 'DESA/KELURAHAN':
      case 'KECAMATAN':
      case 'KABUPATEN':
      case 'PROVINSI':
      case 'TEMPAT REHABILITASI (INAP)':
      case 'TEMPAT REHABILITASI (JALAN)':
      case 'NAMA TEMPAT PERAWATAN SEBELUMNYA':
        return formatIndonesianTitle;
      case 'UMUR':
      case 'KONEKSI DENGAN PJ':
      case '23 HARI':
      case 'LAMA PERAWATAN':
      case 'PENJELASAN DARI GRUP':
      case 'USIA PERTAMA KALI MENGGUNAKAN':
      case 'RIWAYAT KESEHATAN PENYAKIT':
      case 'KETERANGAN ZAT LAIN-LAIN':
      case 'LAMA PERAWATAN SEBELUMNYA':
      case 'KETERANGAN PERAWATAN':
        return formatIndonesianSentence;
      default:
        return null;
    }
  };

  const updateField = (
    key: keyof ClientRecord,
    value: string,
    inputEl?: HTMLInputElement | HTMLTextAreaElement
  ) => {
    if ((isKonselorLocked || isEditingAsAsisten) && key === 'NAMA KONSELOR') {
      return;
    }
    if ((isAsstLocked || isEditingAsAsisten) && key === 'ASST. KONSELOR') {
      return;
    }
    const dischargedLockedKeys: Array<keyof ClientRecord> = [
      'TANGGAL KEPULANGAN',
      '23 HARI',
      'LAMA PERAWATAN',
      'JML PULANG',
      'STATUS KEPULANGAN',
    ];
    if (isDischargedLocked && dischargedLockedKeys.includes(key)) {
      return;
    }
    const regOnlyKeys: Array<keyof ClientRecord> = [
      'NAMA SEMENTARA',
      'PENJELASAN DARI GRUP',
      'L/P',
      'TANGGAL KEDATANGAN',
      'BULAN',
      'SUMBER PASIEN',
      'SUMBER BIAYA',
      'NO REKAM MEDIS',
      'TANGGAL SEHARUSNYA PULANG',
      'JUMLAH HARI SEHARUSNYA',
    ];
    if (isRegistrationLocked && regOnlyKeys.includes(key)) {
      return;
    }
    let nextValue = value;
    if (key === 'NIK') {
      nextValue = value.replace(/\D/g, '').slice(0, 16);
    } else if (key === 'SUMBER BIAYA') {
      const upper = value.trim().toUpperCase();
      nextValue = upper === 'MANDIRI' ? 'MANDIRI' : value;
    } else {
      const formatter = getFieldFormatter(key);
      if (formatter) {
        nextValue = inputEl ? formatInputWithCursor(inputEl, formatter) : formatter(nextValue);
      }
    }
    if (key === 'NO REKAM MEDIS') {
      if (/\/P(\/|$)/i.test(nextValue)) {
        setGenderCode('P');
      } else if (/\/L(\/|$)/i.test(nextValue)) {
        setGenderCode('L');
      }
    }
    if (key === 'ALAMAT RUMAH') {
      setIsAlamatManual(Boolean(nextValue.trim()));
    }
    if (key === 'RAWAT INAP' && nextValue !== 'Ya') {
      setInapCustomSelected(false);
    }
    if (key === 'RAWAT JALAN' && nextValue !== 'Ya') {
      setJalanCustomSelected(false);
    }

    const addressPartKeys: Array<keyof ClientRecord> = [
      'JL/DESA - RT/RW',
      'DESA/KELURAHAN',
      'KECAMATAN',
      'KABUPATEN',
      'PROVINSI',
    ];

    setForm((prev) => {
      const next = { ...prev, [key]: nextValue };
      if (key === 'NAMA SEMENTARA') {
        const prevNama = String(prev['NAMA LENGKAP'] || '').trim();
        const prevSementara = String(prev['NAMA SEMENTARA'] || '').trim();
        if (!prevNama || prevNama === prevSementara) {
          next['NAMA LENGKAP'] = nextValue;
        }
      }
      if (key === 'NO REKAM MEDIS') {
        if (/\/P(\/|$)/i.test(nextValue)) {
          next['L/P'] = 'P';
        } else if (/\/L(\/|$)/i.test(nextValue)) {
          next['L/P'] = 'L';
        }
      }
      if (key === 'NO.' || key === 'NO') {
        next['NO'] = nextValue;
        next['NO.'] = nextValue;
      }
      if (addressPartKeys.includes(key) && !isAlamatManual) {
        next['ALAMAT RUMAH'] = composeAlamatRumah(next);
      }
      if (key === 'RAWAT INAP' && nextValue !== 'Ya') {
        next['TEMPAT REHABILITASI (INAP)'] = '';
      }
      if (key === 'RAWAT JALAN' && nextValue !== 'Ya') {
        next['TEMPAT REHABILITASI (JALAN)'] = '';
      }

      if (key === 'TANGGAL KEDATANGAN' && value) {
        const autoMonth = getMonthNameFromDate(value);
        if (autoMonth) {
          next['BULAN'] = autoMonth;
        }
        const allowAutoUpdate =
          isEditMode || (!hasCreatedRowInSession && !syncedRowNumber);
        if (allowAutoUpdate) {
          if (!isRmManual) {
            const autoRm = generateNoRekamMedis(
              value,
              genderCode,
              existingClients,
              editingClient
            );
            if (autoRm) {
              next['NO REKAM MEDIS'] = autoRm;
            }
          }
          const nums = generateNextClientNumbers(
            value,
            autoMonth || next['BULAN'],
            existingClients,
            editingClient
          );
          next['NO'] = nums.no;
          next['NO.'] = nums.no;
          next['NO. 2'] = nums.no2;
        }
      }

      if (
        key === 'BULAN' &&
        (isEditMode || (!hasCreatedRowInSession && !syncedRowNumber))
      ) {
        const nums = generateNextClientNumbers(
          next['TANGGAL KEDATANGAN'],
          nextValue,
          existingClients,
          editingClient
        );
        next['NO'] = nums.no;
        next['NO.'] = nums.no;
        next['NO. 2'] = nums.no2;
      }

      if (key === 'TANGGAL LAHIR') {
        const autoAge = calculateAgeFromBirthDate(value);
        if (autoAge) {
          next['UMUR'] = autoAge;
        } else if (!value) {
          next['UMUR'] = '';
        }
      }

      if (key === 'TANGGAL KEDATANGAN' || key === 'TANGGAL KEPULANGAN') {
        if (next['TANGGAL KEDATANGAN'] && next['TANGGAL KEPULANGAN']) {
          const days = calculateDaysBetween(
            next['TANGGAL KEDATANGAN'],
            next['TANGGAL KEPULANGAN']
          );
          if (days !== null) {
            const autoLama = `${days} Hari`;
            next['LAMA PERAWATAN'] = autoLama;
            next['JML PULANG'] = autoLama;
            next['23 HARI'] = calculate23HariStatus(
              next['TANGGAL KEDATANGAN'],
              next['TANGGAL KEPULANGAN']
            );
          } else {
            next['LAMA PERAWATAN'] = '';
            next['JML PULANG'] = '';
            next['23 HARI'] = '';
          }
        } else {
          next['LAMA PERAWATAN'] = '';
          next['JML PULANG'] = '';
          next['23 HARI'] = '';
        }
      }

      if (key === 'LAMA PERAWATAN') {
        next['JML PULANG'] = nextValue;
      }

      if (key === 'TANGGAL KEDATANGAN' || key === 'TANGGAL SEHARUSNYA PULANG') {
        if (next['TANGGAL KEDATANGAN'] && next['TANGGAL SEHARUSNYA PULANG']) {
          const expDays = calculateDaysBetween(
            next['TANGGAL KEDATANGAN'],
            next['TANGGAL SEHARUSNYA PULANG']
          );
          next['JUMLAH HARI SEHARUSNYA'] = expDays !== null ? `${expDays} Hari` : '';
        } else if (key === 'TANGGAL SEHARUSNYA PULANG' && !next['TANGGAL SEHARUSNYA PULANG']) {
          next['JUMLAH HARI SEHARUSNYA'] = '';
        }
      }

      return next;
    });

    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const handleUpdatePjSlot = (
    slotIndex: 1 | 2,
    rawVal: string,
    inputEl?: HTMLInputElement
  ) => {
    const formatted = inputEl
      ? formatInputWithCursor(inputEl, (v) =>
          staffExactNameSet.has(v) ? v : formatIndonesianName(v)
        )
      : staffExactNameSet.has(rawVal)
        ? rawVal
        : formatIndonesianName(rawVal);

    const nextPj1 = slotIndex === 1 ? formatted : pj1;
    const nextPj2 = slotIndex === 2 ? formatted : pj2;
    if (slotIndex === 1) setPj1(formatted);
    else setPj2(formatted);

    setForm((prev) => ({
      ...prev,
      'PJ PENJEMPUTAN': formatPjPenjemputanPair(nextPj1, nextPj2),
    }));
  };

  const handleRegenerateAlamatRumah = () => {
    setIsAlamatManual(false);
    setForm((prev) => ({
      ...prev,
      'ALAMAT RUMAH': composeAlamatRumah(prev),
    }));
  };

  const handleGenderChange = (nextGender: 'L' | 'P') => {
    setGenderCode(nextGender);
    setForm((prev) => {
      const next = { ...prev, 'L/P': nextGender };
      // Jika mode Manual, jangan timpa Nomor Rekam Medis yang diedit pengguna
      if (isRmManual) {
        return next;
      }
      const today = new Date();
      const fallbackIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(today.getDate()).padStart(2, '0')}`;
      const autoRm = generateNoRekamMedis(
        prev['TANGGAL KEDATANGAN'] || fallbackIso,
        nextGender,
        existingClients,
        editingClient
      );
      if (autoRm) {
        next['NO REKAM MEDIS'] = autoRm;
      }
      return next;
    });
  };

  const handleSetRmMode = (mode: 'AUTO' | 'MANUAL') => {
    if (isRegistrationLocked) return;
    if (mode === 'MANUAL') {
      setIsRmManual(true);
      setForm((prev) => ({ ...prev, 'MODE NO RM': 'MANUAL' }));
      return;
    }
    setIsRmManual(false);
    const today = new Date();
    const fallbackIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(today.getDate()).padStart(2, '0')}`;
    const autoRm = generateNoRekamMedis(
      form['TANGGAL KEDATANGAN'] || fallbackIso,
      genderCode,
      existingClients,
      editingClient
    );
    setForm((prev) => ({
      ...prev,
      'MODE NO RM': 'AUTO',
      'NO REKAM MEDIS': autoRm || prev['NO REKAM MEDIS'],
    }));
  };

  const handleRegenerateRm = () => {
    handleSetRmMode('AUTO');
  };

  const extractDriveFileIdFromUrl = (rawUrl: string): string => {
    const text = String(rawUrl || '').trim();
    if (!text) return '';
    const matchPath = text.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/i);
    if (matchPath?.[1]) return matchPath[1];
    const matchShort = text.match(/\/d\/([a-zA-Z0-9_-]{10,})/i);
    if (matchShort?.[1]) return matchShort[1];
    const matchQuery = text.match(/[?&]id=([a-zA-Z0-9_-]{10,})/i);
    if (matchQuery?.[1]) return matchQuery[1];
    return '';
  };

  // Sinkronkan hanya ke variabel milik kategori tersebut (strictly isolated)
  const syncIndependentPhotoState = (
    category: PhotoCategory,
    valueOrDataUrl: string,
    explicitDriveUrl?: string
  ) => {
    const id = explicitDriveUrl ? extractDriveFileIdFromUrl(explicitDriveUrl) : '';
    if (category === 'datang') {
      setFotoKlien(valueOrDataUrl);
      setFileIdFotoKlien(id);
    } else if (category === 'ktp') {
      setFotoKTP(valueOrDataUrl);
      setFileIdFotoKTP(id);
    } else if (category === 'kk') {
      setFotoKK(valueOrDataUrl);
      setFileIdFotoKK(id);
    }
  };

  const getStoredDriveFileIdForCategory = (category: PhotoCategory, fallbackUrl: string): string => {
    if (category === 'datang' && fileIdFotoKlien) return fileIdFotoKlien;
    if (category === 'ktp' && fileIdFotoKTP) return fileIdFotoKTP;
    if (category === 'kk' && fileIdFotoKK) return fileIdFotoKK;
    return extractDriveFileIdFromUrl(fallbackUrl);
  };

  const handleSlotExistingUrlChange = (slotId: string, url: string) => {
    const targetSlot =
      photoSlots.find((s) => s.id === slotId) || docPhotoSlots.find((s) => s.id === slotId);
    if (targetSlot) {
      const meta = getPhotoCategoryMeta(targetSlot.category);
      setForm((prev) => ({ ...prev, [meta.columnKey]: url }));
      syncIndependentPhotoState(targetSlot.category, url, url);
    }
    setPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, existingUrl: url } : s))
    );
    setDocPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, existingUrl: url } : s))
    );
  };

  const syncClearedSlotToLocalDraft = (columnKey: keyof ClientRecord, slotId: string) => {
    try {
      const rawDraft = localStorage.getItem(draftStorageKey);
      if (!rawDraft) return;
      const parsed = JSON.parse(rawDraft) as SavedFormDraft;
      if (!parsed || !parsed.form) return;
      parsed.form[columnKey] = '';
      if (Array.isArray(parsed.photoSlotsMeta)) {
        parsed.photoSlotsMeta = parsed.photoSlotsMeta.map((s) =>
          `slot-${s.category}` === slotId || `doc-${s.category}` === slotId
            ? { ...s, existingUrl: '' }
            : s
        );
      }
      if (Array.isArray(parsed.docPhotoSlotsMeta)) {
        parsed.docPhotoSlotsMeta = parsed.docPhotoSlotsMeta.map((s) =>
          `doc-${s.category}` === slotId || `slot-${s.category}` === slotId
            ? { ...s, existingUrl: '' }
            : s
        );
      }
      localStorage.setItem(draftStorageKey, JSON.stringify(parsed));
    } catch {
      // Abaikan error localStorage
    }
  };

  const handleClearSlotPhoto = async (slotId: string) => {
    if (clearingSlotId === slotId || isSubmitting || isStepSyncing) return;

    const targetSlot =
      photoSlots.find((s) => s.id === slotId) || docPhotoSlots.find((s) => s.id === slotId);
    if (!targetSlot) return;
    if (isDischargedLocked && targetSlot.category === 'pulang') return;

    const meta = getPhotoCategoryMeta(targetSlot.category);
    const oldUrl = String(targetSlot.existingUrl || form[meta.columnKey] || '').trim();
    const oldDriveId = getStoredDriveFileIdForCategory(targetSlot.category, oldUrl);

    setClearingSlotId(slotId);
    setStepSyncWarning(null);

    try {
      // Mode Konselor: simpan penghapusan di state lokal & antrekan penghapusan Drive untuk dikirim 1x saat Simpan
      if (isSuperAdmin && (oldDriveId || /^https?:\/\//i.test(oldUrl))) {
        const activeRow =
          editingClient?._rowNumber ?? syncedRowNumber ?? undefined;
        try {
          const delRes = await deleteDriveFileFromGas({
            fileId: oldDriveId,
            fileUrl: oldUrl,
            rowNumber: activeRow ?? undefined,
            columnKey: meta.columnKey,
          });
          if (delRes.deleted) {
            setDriveDeleteNoticeBySlot((prev) => ({
              ...prev,
              [slotId]: 'Foto lama sudah dihapus dari Drive.',
            }));
            setStepSavedTime('Foto lama sudah dihapus dari Drive.');
          }
        } catch (errDel) {
          applySlotUploadError(
            slotId,
            errDel instanceof Error ? errDel.message : 'Gagal menghapus file lama di Google Drive.'
          );
        }
      }

      if (targetSlot.previewUrl) {
        URL.revokeObjectURL(targetSlot.previewUrl);
      }
      setForm((prev) => ({ ...prev, [meta.columnKey]: '' }));
      syncIndependentPhotoState(targetSlot.category, '', '');
      setPhotoSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? { ...s, photoData: null, offlineBlob: null, previewUrl: undefined, existingUrl: '', error: null }
            : s
        )
      );
      setDocPhotoSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? { ...s, photoData: null, offlineBlob: null, previewUrl: undefined, existingUrl: '', error: null }
            : s
        )
      );
      syncClearedSlotToLocalDraft(meta.columnKey, slotId);

      if (oldUrl) {
        setDrivePhotos((prev) =>
          prev.filter((item) => {
            if (item.url === oldUrl) return false;
            if (oldDriveId && item.id === oldDriveId) return false;
            return true;
          })
        );
      }

      if (oldUrl && /^https?:\/\//i.test(oldUrl)) {
        if (!deletedPhotoUrlsRef.current.includes(oldUrl)) {
          deletedPhotoUrlsRef.current.push(oldUrl);
        }

        if (isSuperAdmin) {
          const hasServerRow = Boolean(
            editingClient?._rowNumber || syncedRowNumber || hasCreatedRowInSession || isEditMode
          );
          if (hasServerRow) {
            const trimmedName =
              String(
                form['NAMA LENGKAP'] ||
                  form['NAMA SEMENTARA'] ||
                  editingClient?.['NAMA LENGKAP'] ||
                  editingClient?.['NAMA SEMENTARA'] ||
                  ''
              ).trim() || 'Klien';

            const clearPayload = buildClientPayload(trimmedName, false, {
              skipResequence: true,
              forceUpdate: true,
              overrideUrls: { [targetSlot.category]: '' },
            });
            clearPayload.deletedPhotoUrls = Array.from(
              new Set([...(clearPayload.deletedPhotoUrls || []), oldUrl])
            );
            const res = await saveClient(clearPayload);
            deletedPhotoUrlsRef.current = deletedPhotoUrlsRef.current.filter((u) => u !== oldUrl);
            if ((res.deletedDriveCount ?? 0) > 0 || res.trashSupported) {
              setDriveDeleteNoticeBySlot((prev) => ({
                ...prev,
                [slotId]: 'Foto lama sudah dihapus dari Drive.',
              }));
            }
            onStepSynced?.();
          }
        }
      }
    } catch (err) {
      applySlotUploadError(
        slotId,
        err instanceof Error ? err.message : `Gagal menghapus ${meta.columnKey} di server.`
      );
    } finally {
      setClearingSlotId(null);
    }
  };

  const loadDrivePhotosList = async () => {
    setIsLoadingDrivePhotos(true);
    setDrivePhotosError(null);
    setDriveFolderErrors([]);
    try {
      const res = await fetchDrivePhotosFromGas();
      if (!res.supported) {
        setDrivePhotosError(
          'Perbarui Kode.gs & Deploy Versi Baru di Apps Script agar daftar foto dari Google Drive dapat dipilih langsung di sini.'
        );
        setDrivePhotos([]);
      } else {
        setDrivePhotos(res.photos);
        setDriveFolderErrors(res.folderErrors || []);
      }
    } catch (err) {
      setDrivePhotosError(
        err instanceof Error ? err.message : 'Gagal memuat daftar foto dari Google Drive.'
      );
    } finally {
      setIsLoadingDrivePhotos(false);
    }
  };

  const handleToggleDrivePicker = (slotId: string) => {
    if (openDrivePickerSlotId === slotId) {
      setOpenDrivePickerSlotId(null);
      return;
    }
    onPushBackHistory?.();
    setOpenDrivePickerSlotId(slotId);
    if (drivePhotos.length === 0 && !isLoadingDrivePhotos) {
      void loadDrivePhotosList();
    }
  };

  const handlePickDrivePhoto = async (slotId: string, item: DrivePhotoItem) => {
    const targetSlot =
      photoSlots.find((s) => s.id === slotId) || docPhotoSlots.find((s) => s.id === slotId);
    if (targetSlot) {
      const meta = getPhotoCategoryMeta(targetSlot.category);
      const oldUrl = String(targetSlot.existingUrl || form[meta.columnKey] || '').trim();
      const oldId = getStoredDriveFileIdForCategory(targetSlot.category, oldUrl);
      if (oldId && oldId !== item.id) {
        if (!isSuperAdmin) {
          if (/^https?:\/\//i.test(oldUrl) && !deletedPhotoUrlsRef.current.includes(oldUrl)) {
            deletedPhotoUrlsRef.current.push(oldUrl);
          }
        } else {
          try {
            const delRes = await deleteDriveFileFromGas({
              fileId: oldId,
              fileUrl: oldUrl,
            });
            if (delRes.deleted) {
              setDriveDeleteNoticeBySlot((prev) => ({
                ...prev,
                [slotId]: 'Foto lama sudah dihapus dari Drive.',
              }));
            }
          } catch {
            // Abaikan jika gagal hapus otomatis saat ganti
          }
        }
      }
      setForm((prev) => ({ ...prev, [meta.columnKey]: item.url }));
      syncIndependentPhotoState(targetSlot.category, item.url, item.url);
    }
    setPhotoSlots((prev) =>
      prev.map((s) =>
        s.id === slotId
          ? { ...s, photoData: null, existingUrl: item.url, error: null }
          : s
      )
    );
    setDocPhotoSlots((prev) =>
      prev.map((s) =>
        s.id === slotId
          ? { ...s, photoData: null, existingUrl: item.url, error: null }
          : s
      )
    );
    setOpenDrivePickerSlotId(null);
  };

  const handleSlotPhotoChange = async (
    slotId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isDocSlot = docPhotoSlots.some((s) => s.id === slotId);
    const targetSlot = (isDocSlot ? docPhotoSlots : photoSlots).find((s) => s.id === slotId);
    const setTargetSlots = isDocSlot ? setDocPhotoSlots : setPhotoSlots;

    const isHeic =
      /\.(heic|heif)$/i.test(file.name) ||
      file.type === 'image/heic' ||
      file.type === 'image/heif';

    if (isHeic) {
      setTargetSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                error:
                  'Format foto HEIC/HEIF dari iPhone belum didukung langsung oleh browser. Silakan ubah ke JPG atau PNG terlebih dahulu.',
              }
            : s
        )
      );
      e.target.value = '';
      return;
    }

    const isPdfFile =
      file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isImageFile =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|avif|jfif)$/i.test(file.name);

    if (!isImageFile && !(!isSuperAdmin && isPdfFile)) {
      setTargetSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                error: !isSuperAdmin
                  ? 'Harap pilih file gambar (JPG, PNG, WebP) atau PDF (maks. 5 MB).'
                  : 'Harap pilih file gambar yang valid (JPG, PNG, atau WebP).',
              }
            : s
        )
      );
      e.target.value = '';
      return;
    }

    setErrorMsg(null);
    setTargetSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, error: null, isCompressing: true } : s))
    );

    try {
      // ATURAN GANTI FOTO DRIVE: pada Mode Konselor antrekan penghapusan di lokal lalu kirim 1x saat Simpan
      if (targetSlot) {
        const meta = getPhotoCategoryMeta(targetSlot.category);
        const oldUrl = String(targetSlot.existingUrl || form[meta.columnKey] || '').trim();
        const oldDriveId = getStoredDriveFileIdForCategory(targetSlot.category, oldUrl);
        if (oldDriveId || /^https?:\/\//i.test(oldUrl)) {
          if (!isSuperAdmin) {
            if (/^https?:\/\//i.test(oldUrl) && !deletedPhotoUrlsRef.current.includes(oldUrl)) {
              deletedPhotoUrlsRef.current.push(oldUrl);
            }
          } else {
            try {
              const delRes = await deleteDriveFileFromGas({
                fileId: oldDriveId,
                fileUrl: oldUrl,
                rowNumber: (editingClient?._rowNumber ?? syncedRowNumber) || undefined,
                columnKey: meta.columnKey,
              });
              if (delRes.deleted || delRes.supported) {
                setDriveDeleteNoticeBySlot((prev) => ({
                  ...prev,
                  [slotId]: 'Foto lama sudah dihapus dari Drive.',
                }));
                setStepSavedTime('Foto lama sudah dihapus dari Drive.');
              }
            } catch {
              if (!deletedPhotoUrlsRef.current.includes(oldUrl)) {
                deletedPhotoUrlsRef.current.push(oldUrl);
              }
            }
          }
          setForm((prev) => ({ ...prev, [meta.columnKey]: '' }));
          syncIndependentPhotoState(targetSlot.category, '', '');
        }
      }

      if (!isSuperAdmin) {
        // Mode Konselor Offline-First: simpan sebagai Blob (BUKAN base64)
        // Foto dikompres maks lebar 1200px JPEG 0.75; PDF maks 5 MB
        const docEntry = isPdfFile
          ? validateAndPreparePdfBlob(file)
          : await compressDocPhotoToJpegBlob(file, 1200, 0.75);
        const previewUrl =
          docEntry.mimeType.startsWith('image/') ? URL.createObjectURL(docEntry.blob) : undefined;
        if (targetSlot?.previewUrl) {
          URL.revokeObjectURL(targetSlot.previewUrl);
        }
        setTargetSlots((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  photoData: null,
                  offlineBlob: docEntry,
                  previewUrl,
                  existingUrl: '',
                  isCompressing: false,
                }
              : s
          )
        );
      } else {
        // Mode Admin tidak diubah
        const compressed = isDocSlot
          ? await compressImageOnCanvas(file, 1200, 0.7, 420)
          : await compressImageOnCanvas(file, 800, 0.7, 300);

        if (targetSlot) {
          syncIndependentPhotoState(targetSlot.category, compressed.dataUrl, '');
        }
        setTargetSlots((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? { ...s, photoData: compressed, existingUrl: '', isCompressing: false }
              : s
          )
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses file dokumen.';
      setTargetSlots((prev) =>
        prev.map((s) => (s.id === slotId ? { ...s, error: msg, isCompressing: false } : s))
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleAddFamilyContact = () => {
    setFamilyContacts((prev) => [...prev, { nama: '', hubungan: '', telp: '' }]);
  };

  const handleRemoveFamilyContact = (idx: number) => {
    setFamilyContacts((prev) => {
      const isSingle = prev.length <= 1;
      setCustomHubunganIdx((mapPrev) => {
        if (isSingle) return {};
        const nextMap: Record<number, boolean> = {};
        Object.entries(mapPrev).forEach(([k, val]) => {
          const num = Number(k);
          if (num < idx) nextMap[num] = val;
          else if (num > idx) nextMap[num - 1] = val;
        });
        return nextMap;
      });
      const updated = isSingle
        ? [{ nama: '', hubungan: '', telp: '' }]
        : prev.filter((_, i) => i !== idx);
      const syncedPhones = extractPhonesFromFamilyContacts(updated);
      setForm((formPrev) => ({ ...formPrev, 'NO TELEPON/ HP': syncedPhones }));
      return updated;
    });
  };

  const handleUpdateFamilyContact = (
    idx: number,
    field: 'nama' | 'hubungan' | 'telp',
    value: string,
    inputEl?: HTMLInputElement
  ) => {
    let formattedValue = value;
    if (field === 'nama') {
      formattedValue = inputEl
        ? formatInputWithCursor(inputEl, formatIndonesianName)
        : formatIndonesianName(value);
    } else if (field === 'hubungan') {
      formattedValue = inputEl
        ? formatInputWithCursor(inputEl, formatIndonesianTitle)
        : formatIndonesianTitle(value);
    }
    setFamilyContacts((prev) => {
      const updated = prev.map((item, i) =>
        i === idx ? { ...item, [field]: formattedValue } : item
      );
      if (field === 'telp') {
        const syncedPhones = extractPhonesFromFamilyContacts(updated);
        setForm((formPrev) => ({ ...formPrev, 'NO TELEPON/ HP': syncedPhones }));
      }
      return updated;
    });
  };

  const handleResetForm = () => {
    clearDraftStorage();
    if (editingClient) {
      const prefilled = buildFormFromClient(editingClient);
      setForm(prefilled.form);
      setGenderCode(prefilled.gender);
      const parsedPj = parsePjPenjemputanPair(prefilled.form['PJ PENJEMPUTAN']);
      setPj1(parsedPj.pj1);
      setPj2(parsedPj.pj2);
      const biayaVal = String(prefilled.form['SUMBER BIAYA'] || '').trim();
      setSumberBiayaCustomSelected(Boolean(biayaVal && biayaVal.toUpperCase() !== 'MANDIRI'));
      const composed = composeAlamatRumah(prefilled.form);
      const existingAddr = String(prefilled.form['ALAMAT RUMAH'] || '').trim();
      setIsAlamatManual(Boolean(existingAddr && existingAddr !== composed));
      setFamilyContacts(prefilled.contacts);
      setCustomHubunganIdx(buildCustomHubunganMap(prefilled.contacts));
      const rmStr = String(prefilled.form['NO REKAM MEDIS'] || '').trim();
      const savedRmMode = String(editingClient['MODE NO RM'] || '').trim().toUpperCase();
      setIsRmManual(
        savedRmMode === 'MANUAL'
          ? true
          : savedRmMode === 'AUTO'
            ? false
            : Boolean(rmStr)
      );
      setSyncedRowNumber(editingClient._rowNumber ?? null);
      setHasCreatedRowInSession(true);
      setSyncedOrigRm(String(editingClient['NO REKAM MEDIS'] || '').trim());
      setSyncedOrigNama(String(editingClient['NAMA LENGKAP'] || '').trim());
    } else {
      setGenderCode('L');
      setIsRmManual(false);
      setForm(buildInitialForm(existingClients));
      setPj1('');
      setPj2('');
      setSumberBiayaCustomSelected(false);
      setIsAlamatManual(false);
      setFamilyContacts([{ nama: '', hubungan: '', telp: '' }]);
      setCustomHubunganIdx({});
      setSyncedRowNumber(null);
      setHasCreatedRowInSession(false);
      setSyncedOrigRm('');
      setSyncedOrigNama('');
    }
    setPhotoSlots(buildFixedPhotoSlots(editingClient));
    setDocPhotoSlots(buildDocumentPhotoSlots(editingClient));
    setFieldErrors({});
    setInapCustomSelected(false);
    setJalanCustomSelected(false);
    setErrorMsg(null);
    setStepSyncWarning(null);
    setDraftNotice(null);
    setStepSavedTime(null);
    setClearingSlotId(null);
    deletedPhotoUrlsRef.current = [];
    setIsConfirmingSubmit(false);
    const resetTab: FormTabId = !isSuperAdmin
      ? initialTab && initialTab >= 2 && initialTab <= 5
        ? initialTab
        : 2
      : 1;
    setActiveTab(resetTab);
    stepHistoryRef.current = [resetTab];
  };

  const buildClientPayload = (
    trimmedName: string,
    includeNewPhotoData: boolean,
    options?: {
      skipResequence?: boolean;
      overrideRowNumber?: number | null;
      forceUpdate?: boolean;
      overrideUrls?: Partial<Record<PhotoCategory, string>>;
      onlyPhotoCategories?: PhotoCategory[];
    }
  ): ClientPostPayload => {
    const formattedContacts = formatFamilyContactsNamesOnly(familyContacts);

    const safeClientTag =
      trimmedName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Klien';
    const safeRmTag = String(form['NO REKAM MEDIS'] || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

    const combinedSlots = [...photoSlots.slice(0, 3), ...docPhotoSlots.slice(0, 2)];

    const resolveSlotColumnUrl = (cat: PhotoCategory) => {
      const overridden = options?.overrideUrls?.[cat];
      if (overridden !== undefined) return String(overridden).trim();
      const slot = combinedSlots.find((s) => s.category === cat);
      if (!slot) return '';
      const meta = getPhotoCategoryMeta(cat);
      return String(slot.existingUrl || form[meta.columnKey] || '').trim();
    };

    const allowedCats = options?.onlyPhotoCategories
      ? new Set<PhotoCategory>(options.onlyPhotoCategories)
      : null;

    const activePhotoItems: PhotoUploadItem[] = combinedSlots
      .filter((slot) => {
        if (allowedCats && !allowedCats.has(slot.category)) return false;
        const resolvedUrl = resolveSlotColumnUrl(slot.category);
        return includeNewPhotoData
          ? Boolean(slot.photoData || resolvedUrl)
          : Boolean(resolvedUrl);
      })
      .map((slot) => {
        const meta = getPhotoCategoryMeta(slot.category);
        const colTag = meta.columnKey.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        const prefixedFileName = slot.photoData
          ? [safeClientTag, safeRmTag, colTag, slot.photoData.fileName]
              .filter(Boolean)
              .join('_')
          : undefined;
        const resolvedUrl = resolveSlotColumnUrl(slot.category);
        return {
          category: slot.category,
          label: meta.label,
          columnKey: meta.columnKey,
          folderId: meta.folderId,
          fileName: includeNewPhotoData ? prefixedFileName : undefined,
          mimeType: includeNewPhotoData ? slot.photoData?.mimeType : undefined,
          fotoBase64: includeNewPhotoData ? slot.photoData?.fotoBase64 : undefined,
          existingUrl: resolvedUrl || undefined,
        };
      });

    const existingOnlyFotoStr = formatClientPhotosString(
      photoSlots
        .slice(0, 3)
        .map((slot) => ({
          category: slot.category,
          url: resolveSlotColumnUrl(slot.category),
        }))
        .filter((item) => Boolean(item.url))
        .map((item) => ({
          label: getPhotoCategoryLabel(item.category),
          url: item.url,
        }))
    );

    const matchedExistingRowNumber =
      !editingClient && !syncedRowNumber && hasCreatedRowInSession
        ? existingClients.find(
            (c) =>
              (syncedOrigRm && String(c['NO REKAM MEDIS'] || '').trim() === syncedOrigRm) ||
              (syncedOrigNama && String(c['NAMA LENGKAP'] || '').trim() === syncedOrigNama)
          )?._rowNumber
        : undefined;

    const effectiveRowNumber =
      options?.overrideRowNumber ??
      editingClient?._rowNumber ??
      syncedRowNumber ??
      matchedExistingRowNumber;
    const isExistingRow =
      Boolean(options?.forceUpdate) ||
      isEditMode ||
      Boolean(effectiveRowNumber) ||
      hasCreatedRowInSession;

    const fallbackNums = generateNextClientNumbers(
      form['TANGGAL KEDATANGAN'],
      form['BULAN'],
      existingClients,
      editingClient
    );
    const noValue = String(form['NO.'] || form['NO'] || '').trim() || fallbackNums.no;
    const no2Value = String(form['NO. 2'] || '').trim() || fallbackNums.no2;
    const contactPhones = extractPhonesFromFamilyContacts(familyContacts);
    const phoneAkValue = contactPhones || String(form['NO TELEPON/ HP'] || '').trim();

    const combinedPj = formatPjPenjemputanPair(pj1, pj2) || String(form['PJ PENJEMPUTAN'] || '').trim();
    const resolvedAlamatRumah =
      String(form['ALAMAT RUMAH'] || '').trim() || composeAlamatRumah(form);
    const resolvedNamaSementara = isEditMode
      ? String(form['NAMA SEMENTARA'] ?? editingClient?.['NAMA SEMENTARA'] ?? '').trim()
      : String(form['NAMA SEMENTARA'] || trimmedName).trim();

    const manualPulangDate = toDateInputValue(form['TANGGAL KEPULANGAN']);
    const wasDischargedBefore = isClientDischarged(editingClient);
    const resolvedStatusKepulangan = isDischargedLocked
      ? 'DIPULANGKAN'
      : !wasDischargedBefore && manualPulangDate
        ? 'DIPULANGKAN'
        : String(form['STATUS KEPULANGAN'] || '').trim();

    const payload: ClientPostPayload = {
      ...form,
      action: isExistingRow ? 'update' : 'create',
      'NO': noValue,
      'NO.': noValue,
      'NO. 2': no2Value,
      'L/P': String(form['L/P'] || genderCode).trim() || genderCode,
      'TANGGAL': form['TANGGAL KEDATANGAN'],
      'TANGGAL KEDATANGAN': form['TANGGAL KEDATANGAN'],
      'NAMA SEMENTARA': isRegistrationLocked
        ? String(editingClient?.['NAMA SEMENTARA'] ?? resolvedNamaSementara).trim()
        : resolvedNamaSementara,
      'PENJELASAN DARI GRUP': isRegistrationLocked
        ? String(editingClient?.['PENJELASAN DARI GRUP'] ?? form['PENJELASAN DARI GRUP'] ?? '').trim()
        : String(form['PENJELASAN DARI GRUP'] || '').trim(),
      'NAMA LENGKAP': trimmedName,
      'PJ PENJEMPUTAN': combinedPj,
      'ALAMAT RUMAH': resolvedAlamatRumah,
      'NO TELEPON/ HP': phoneAkValue,
      'NAMA KELUARGA (BS DIHUB)': formattedContacts,
      'NAMA KONSELOR': isKonselorLocked || isEditingAsAsisten
        ? String(editingClient?.['NAMA KONSELOR'] ?? form['NAMA KONSELOR'] ?? '').trim()
        : String(form['NAMA KONSELOR'] || '').trim(),
      'ASST. KONSELOR': String(
        editingClient?.['ASST. KONSELOR'] ?? form['ASST. KONSELOR'] ?? ''
      ).trim(),
      'FOTO KEDATANGAN': resolveSlotColumnUrl('datang'),
      'FOTO KONSELING': resolveSlotColumnUrl('konseling'),
      'FOTO KEPULANGAN': resolveSlotColumnUrl('pulang'),
      'FOTO KTP / SIM / PASPOR': resolveSlotColumnUrl('ktp'),
      'FOTO KK': resolveSlotColumnUrl('kk'),
      'STATUS KEPULANGAN': resolvedStatusKepulangan,
      'TANGGAL SEHARUSNYA PULANG': isRegistrationLocked
        ? String(editingClient?.['TANGGAL SEHARUSNYA PULANG'] ?? form['TANGGAL SEHARUSNYA PULANG'] ?? '').trim()
        : String(form['TANGGAL SEHARUSNYA PULANG'] || '').trim(),
      'JUMLAH HARI SEHARUSNYA': isRegistrationLocked
        ? String(editingClient?.['JUMLAH HARI SEHARUSNYA'] ?? form['JUMLAH HARI SEHARUSNYA'] ?? '').trim()
        : String(form['JUMLAH HARI SEHARUSNYA'] || '').trim(),
      'FOTO': existingOnlyFotoStr,
      'MODE NO RM': isRmManual ? 'MANUAL' : 'AUTO',
      folderId: DEFAULT_DRIVE_FOLDER_ID,
      driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
      skipResequence: options?.skipResequence,
      isRmManual,
      rmMode: isRmManual ? 'MANUAL' : 'AUTO',
      lockKonselorForStaff: !isSuperAdmin,
      lockAsstForStaff: isEditingAsAsisten,
      createdById: editingClient?._createdById || loggedInStaff?.id,
      createdByName: editingClient?._createdByName || loggedInStaff?.name,
      createdByAdmin: isSuperAdmin && !isEditMode,
      uploadSource: options?.onlyPhotoCategories ? undefined : 'form',
      dischargedById:
        !wasDischargedBefore && resolvedStatusKepulangan === 'DIPULANGKAN'
          ? loggedInStaff?.id
          : undefined,
      dischargedByName:
        !wasDischargedBefore && resolvedStatusKepulangan === 'DIPULANGKAN'
          ? loggedInStaff?.name || String(form['NAMA KONSELOR'] || 'Konselor')
          : undefined,
    };

    if (isExistingRow) {
      if (effectiveRowNumber) {
        payload.rowNumber = effectiveRowNumber;
        payload._rowNumber = effectiveRowNumber;
      }
      payload.originalNoRekamMedis =
        syncedOrigRm ||
        String(editingClient?.['NO REKAM MEDIS'] || form['NO REKAM MEDIS'] || '').trim();
      payload.originalNamaLengkap =
        syncedOrigNama || String(editingClient?.['NAMA LENGKAP'] || trimmedName).trim();
    }

    if (activePhotoItems.length > 0) {
      payload.photos = activePhotoItems;
    }

    if (deletedPhotoUrlsRef.current.length > 0) {
      const keptUrls = new Set(
        [
          payload['FOTO KEDATANGAN'],
          payload['FOTO KONSELING'],
          payload['FOTO KEPULANGAN'],
          payload['FOTO KTP / SIM / PASPOR'],
          payload['FOTO KK'],
        ]
          .map((u) => String(u || '').trim())
          .filter(Boolean)
      );
      const pendingDeletes = deletedPhotoUrlsRef.current.filter((u) => !keptUrls.has(u));
      if (pendingDeletes.length > 0) {
        payload.deletedPhotoUrls = pendingDeletes;
      }
    }

    return payload;
  };

  const extractUploadedPhotoUrl = (
    res: PostClientResponse,
    category: PhotoCategory
  ): string => {
    switch (category) {
      case 'datang':
        return String(res.fotoKedatanganUrl || res.fotoUrl || '').trim();
      case 'konseling':
        return String(res.fotoKonselingUrl || '').trim();
      case 'pulang':
        return String(res.fotoKepulanganUrl || '').trim();
      case 'ktp':
        return String(res.fotoKtpUrl || '').trim();
      case 'kk':
        return String(res.fotoKkUrl || '').trim();
      default:
        return String(res.fotoUrl || '').trim();
    }
  };

  const applySlotUploadSuccess = (
    slotId: string,
    category: PhotoCategory,
    uploadedUrl: string
  ) => {
    const meta = getPhotoCategoryMeta(category);
    setForm((prev) => ({ ...prev, [meta.columnKey]: uploadedUrl }));
    syncIndependentPhotoState(category, uploadedUrl, uploadedUrl);
    setPhotoSlots((prev) =>
      prev.map((s) =>
        s.id === slotId ? { ...s, photoData: null, existingUrl: uploadedUrl, error: null } : s
      )
    );
    setDocPhotoSlots((prev) =>
      prev.map((s) =>
        s.id === slotId ? { ...s, photoData: null, existingUrl: uploadedUrl, error: null } : s
      )
    );
  };

  const applySlotUploadError = (slotId: string, errorMessage: string) => {
    setPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, error: errorMessage } : s))
    );
    setDocPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, error: errorMessage } : s))
    );
  };

  const uploadPendingPhotosSequentially = async (
    trimmedName: string,
    initialRowNumber?: number | null
  ): Promise<{
    rowNumber: number | null;
    uploadedCount: number;
    failedErrors: string[];
    updatedUrls: Partial<Record<PhotoCategory, string>>;
  }> => {
    const pendingSlots = [...photoSlots.slice(0, 3), ...docPhotoSlots.slice(0, 2)].filter(
      (s) => Boolean(s.photoData)
    );
    let activeRowNumber: number | null =
      initialRowNumber ?? syncedRowNumber ?? editingClient?._rowNumber ?? null;
    const updatedUrls: Partial<Record<PhotoCategory, string>> = {};
    const failedErrors: string[] = [];
    let uploadedCount = 0;

    if (pendingSlots.length === 0) {
      return { rowNumber: activeRowNumber, uploadedCount: 0, failedErrors: [], updatedUrls };
    }

    if (!activeRowNumber && !hasCreatedRowInSession && !isEditMode) {
      const initPayload = buildClientPayload(trimmedName, false, { skipResequence: true });
      const initRes = await saveClient(initPayload);
      if (typeof initRes.rowNumber === 'number' && initRes.rowNumber >= 2) {
        activeRowNumber = initRes.rowNumber;
        setSyncedRowNumber(initRes.rowNumber);
      }
      const nextRm = String(form['NO REKAM MEDIS'] || '').trim();
      setHasCreatedRowInSession(true);
      setSyncedOrigRm(nextRm);
      setSyncedOrigNama(trimmedName);
      onRecordCreatedByMe?.({
        rowNumber: activeRowNumber,
        noRekamMedis: nextRm,
        namaLengkap: trimmedName,
      });
    }

    for (const slot of pendingSlots) {
      const meta = getPhotoCategoryMeta(slot.category);
      try {
        const singlePayload = buildClientPayload(trimmedName, true, {
          skipResequence: true,
          overrideRowNumber: activeRowNumber,
          forceUpdate: Boolean(activeRowNumber || hasCreatedRowInSession || isEditMode),
          overrideUrls: updatedUrls,
          onlyPhotoCategories: [slot.category],
        });
        const res = await saveClient(singlePayload);
        if (typeof res.rowNumber === 'number' && res.rowNumber >= 2) {
          activeRowNumber = res.rowNumber;
          setSyncedRowNumber(res.rowNumber);
        }
        const serverErrs = Array.isArray(res.photoErrors)
          ? res.photoErrors.filter(Boolean)
          : [];
        const uploadedUrl = extractUploadedPhotoUrl(res, slot.category);
        if (serverErrs.length > 0 || !uploadedUrl) {
          const reason =
            serverErrs.join('; ') ||
            `Server tidak mengembalikan link Drive untuk ${meta.columnKey}. Pastikan akun pemilik Apps Script memiliki akses Editor ke folder Drive (${meta.folderId}).`;
          applySlotUploadError(slot.id, reason);
          failedErrors.push(`${meta.columnKey}: ${reason}`);
        } else {
          updatedUrls[slot.category] = uploadedUrl;
          applySlotUploadSuccess(slot.id, slot.category, uploadedUrl);
          uploadedCount++;
        }
      } catch (err) {
        const reason =
          err instanceof Error
            ? err.message
            : `Gagal mengunggah ${meta.columnKey} ke Google Drive.`;
        applySlotUploadError(slot.id, reason);
        failedErrors.push(`${meta.columnKey}: ${reason}`);
      }
    }

    return { rowNumber: activeRowNumber, uploadedCount, failedErrors, updatedUrls };
  };

  const pushStepToHistory = (nextTab: FormTabId) => {
    const hist = stepHistoryRef.current;
    if (hist[hist.length - 1] !== nextTab) {
      hist.push(nextTab);
      onPushBackHistory?.();
    }
  };

  const handleNavigateToStep = async (nextTab: FormTabId) => {
    if (isSubmitting || isStepSyncing) return;
    const safeNextTab: FormTabId = !isSuperAdmin && nextTab < 2 ? 2 : nextTab;
    setErrorMsg(null);
    setStepSyncWarning(null);
    setIsConfirmingSubmit(false);

    // Mode Konselor: JANGAN kirim ke Spreadsheet saat pindah Bagian 1-3; simpan di state lokal & memori HP dulu
    if (!isSuperAdmin) {
      persistDraftNow(safeNextTab, false);
      pushStepToHistory(safeNextTab);
      setActiveTab(safeNextTab);
      return;
    }

    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();
    if (!trimmedName) {
      persistDraftNow(
        safeNextTab,
        'Draf tersimpan di perangkat (isi Nama Sementara di Registrasi atau Nama Sesuai KTP untuk sinkron otomatis ke Sheet)'
      );
      pushStepToHistory(safeNextTab);
      setActiveTab(safeNextTab);
      return;
    }

    persistDraftNow(safeNextTab, false);
    setIsStepSyncing(true);
    let stayOnCurrentTab = false;
    try {
      const payload = buildClientPayload(trimmedName, false, { skipResequence: true });
      const res = await saveClient(payload);
      const nextRowNumber =
        typeof res.rowNumber === 'number' && res.rowNumber >= 2
          ? res.rowNumber
          : syncedRowNumber;
      const nextRm = String(form['NO REKAM MEDIS'] || '').trim();

      setSyncedRowNumber(nextRowNumber ?? null);
      setHasCreatedRowInSession(true);
      setSyncedOrigRm(nextRm);
      setSyncedOrigNama(trimmedName);
      if (!isEditMode) {
        onRecordCreatedByMe?.({
          rowNumber: nextRowNumber ?? null,
          noRekamMedis: nextRm,
          namaLengkap: trimmedName,
        });
      }

      const photoSync = await uploadPendingPhotosSequentially(trimmedName, nextRowNumber);
      const finalRowNumber = photoSync.rowNumber ?? nextRowNumber;

      if (photoSync.failedErrors.length > 0) {
        stayOnCurrentTab = true;
        setStepSyncWarning(
          `Data teks tersimpan ke Spreadsheet, namun upload foto ke Google Drive gagal: ${photoSync.failedErrors.join(' | ')}`
        );
        return;
      }

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      const rowInfo = finalRowNumber ? ` (Baris ${finalRowNumber})` : '';
      const photoInfo =
        photoSync.uploadedCount > 0 ? ` + ${photoSync.uploadedCount} foto ke Drive` : '';
      persistDraftNow(
        safeNextTab,
        `Tersimpan ke Spreadsheet${rowInfo}${photoInfo} pukul ${timeStr}`,
        {
          rowNumber: finalRowNumber ?? null,
          created: true,
          origRm: nextRm,
          origNama: trimmedName,
        }
      );
      onStepSynced?.();
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : 'Gagal menyinkronkan langkah ke Google Spreadsheet.';
      setStepSyncWarning(
        `Draf tersimpan lokal, namun sinkronisasi langkah ke Spreadsheet tertunda: ${reason}`
      );
    } finally {
      setIsStepSyncing(false);
      if (!stayOnCurrentTab) {
        pushStepToHistory(safeNextTab);
        setActiveTab(safeNextTab);
      }
    }
  };

  const validateBeforeSave = (): boolean => {
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();
    if (!trimmedName) {
      setFieldErrors({
        'NAMA LENGKAP': 'Nama Sementara (Registrasi) atau Nama Sesuai KTP wajib diisi sebelum menyimpan.',
      });
      if (!isSuperAdmin && activeTab !== 3) {
        pushStepToHistory(3);
        setActiveTab(3);
      }
      setIsConfirmingSubmit(false);
      setErrorMsg(
        'Mohon lengkapi Nama Sementara pada Registrasi atau Nama Sesuai KTP pada bagian Identitas.'
      );
      return false;
    }

    const nikDigits = String(form['NIK'] || '').trim();
    if (nikDigits.length > 0 && nikDigits.length !== 16) {
      setFieldErrors({
        NIK: `NIK harus 16 digit (saat ini ${nikDigits.length} digit), atau kosongkan jika belum ada.`,
      });
      if (!isSuperAdmin && activeTab !== 3) {
        pushStepToHistory(3);
        setActiveTab(3);
      }
      setIsConfirmingSubmit(false);
      setErrorMsg(
        `NIK harus tepat 16 digit atau dikosongkan (saat ini terisi ${nikDigits.length} digit).`
      );
      return false;
    }

    return true;
  };

  const clearFormStateAfterSave = () => {
    clearDraftStorage();
    setGenderCode('L');
    setIsRmManual(false);
    setForm(createEmptyClientForm());
    setPj1('');
    setPj2('');
    setSumberBiayaCustomSelected(false);
    setIsAlamatManual(false);
    setFamilyContacts([{ nama: '', hubungan: '', telp: '' }]);
    setCustomHubunganIdx({});
    [...photoSlots, ...docPhotoSlots].forEach((s) => {
      if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
    });
    setPhotoSlots(buildFixedPhotoSlots(null));
    setDocPhotoSlots(buildDocumentPhotoSlots(null));
    setFotoKlien('');
    setFileIdFotoKlien('');
    setFotoKTP('');
    setFileIdFotoKTP('');
    setFotoKK('');
    setFileIdFotoKK('');
    setSyncedRowNumber(null);
    setHasCreatedRowInSession(false);
    setSyncedOrigRm('');
    setSyncedOrigNama('');
    setFieldErrors({});
    setInapCustomSelected(false);
    setJalanCustomSelected(false);
    setErrorMsg(null);
    setStepSyncWarning(null);
    setDraftNotice(null);
    setStepSavedTime(null);
    setClearingSlotId(null);
    setIsConfirmingSubmit(false);
    const baseTab: FormTabId = !isSuperAdmin ? 2 : 1;
    setActiveTab(baseTab);
    stepHistoryRef.current = [baseTab];
  };

  const buildKonselorSavePayload = (trimmedName: string): KonselorSavePayload => {
    const formattedContacts = formatFamilyContactsNamesOnly(familyContacts);
    const contactPhones = extractPhonesFromFamilyContacts(familyContacts);
    const phoneAkValue = contactPhones || String(form['NO TELEPON/ HP'] || '').trim();
    const combinedPj =
      formatPjPenjemputanPair(pj1, pj2) || String(form['PJ PENJEMPUTAN'] || '').trim();
    const resolvedAlamatRumah =
      String(form['ALAMAT RUMAH'] || '').trim() || composeAlamatRumah(form);
    const resolvedNamaSementara =
      String(form['NAMA SEMENTARA'] || editingClient?.['NAMA SEMENTARA'] || trimmedName).trim();

    const fallbackNums = generateNextClientNumbers(
      form['TANGGAL KEDATANGAN'],
      form['BULAN'],
      existingClients,
      editingClient
    );
    const noValue = String(form['NO.'] || form['NO'] || '').trim() || fallbackNums.no;
    const no2Value = String(form['NO. 2'] || '').trim() || fallbackNums.no2;

    const manualPulangDate = toDateInputValue(form['TANGGAL KEPULANGAN']);
    const wasDischargedBefore = isClientDischarged(editingClient);
    const resolvedStatusKepulangan = isDischargedLocked
      ? 'DIPULANGKAN'
      : !wasDischargedBefore && manualPulangDate
        ? 'DIPULANGKAN'
        : String(form['STATUS KEPULANGAN'] || '').trim();

    const effectiveRowNumber =
      editingClient?._rowNumber ?? syncedRowNumber ?? undefined;

    const safeClientTag =
      trimmedName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Klien';
    const safeRmTag = String(form['NO REKAM MEDIS'] || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

    const combinedSlots = [...photoSlots.slice(0, 3), ...docPhotoSlots.slice(0, 2)];
    const buildFotoSlot = (cat: PhotoCategory): KonselorFotoItem | null => {
      const slot = combinedSlots.find((s) => s.category === cat);
      const meta = getPhotoCategoryMeta(cat);
      if (slot?.photoData) {
        const colTag = meta.columnKey.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        const prefixedFileName = [safeClientTag, safeRmTag, colTag, slot.photoData.fileName]
          .filter(Boolean)
          .join('_');
        return {
          category: cat,
          columnKey: meta.columnKey,
          folderId: meta.folderId,
          fileName: prefixedFileName,
          mimeType: 'image/jpeg',
          fotoBase64: slot.photoData.fotoBase64,
        };
      }
      const existingUrl = String(slot?.existingUrl || form[meta.columnKey] || '').trim();
      if (existingUrl) {
        return {
          category: cat,
          columnKey: meta.columnKey,
          folderId: meta.folderId,
          existingUrl,
        };
      }
      return null;
    };

    const fotoPayload: KonselorSavePayload['foto'] = {
      datang: buildFotoSlot('datang'),
      konseling: buildFotoSlot('konseling'),
      pulang: buildFotoSlot('pulang'),
      ktp: buildFotoSlot('ktp'),
      kk: buildFotoSlot('kk'),
    };

    const keptUrls = new Set(
      [
        fotoPayload.datang?.existingUrl,
        fotoPayload.konseling?.existingUrl,
        fotoPayload.pulang?.existingUrl,
        fotoPayload.ktp?.existingUrl,
        fotoPayload.kk?.existingUrl,
      ]
        .map((u) => String(u || '').trim())
        .filter(Boolean)
    );
    const pendingDeletes = deletedPhotoUrlsRef.current.filter((u) => !keptUrls.has(u));
    if (pendingDeletes.length > 0) {
      fotoPayload.deletedPhotoUrls = pendingDeletes;
    }

    return {
      action: 'saveKonselor',
      rowNumber: effectiveRowNumber,
      _rowNumber: effectiveRowNumber,
      originalNoRekamMedis:
        syncedOrigRm ||
        String(editingClient?.['NO REKAM MEDIS'] || form['NO REKAM MEDIS'] || '').trim(),
      originalNamaLengkap:
        syncedOrigNama || String(editingClient?.['NAMA LENGKAP'] || trimmedName).trim(),
      deletedPhotoUrls: pendingDeletes.length > 0 ? pendingDeletes : undefined,
      createdById: editingClient?._createdById || loggedInStaff?.id,
      createdByName: editingClient?._createdByName || loggedInStaff?.name,
      dischargedById:
        !wasDischargedBefore && resolvedStatusKepulangan === 'DIPULANGKAN'
          ? loggedInStaff?.id
          : undefined,
      dischargedByName:
        !wasDischargedBefore && resolvedStatusKepulangan === 'DIPULANGKAN'
          ? loggedInStaff?.name || String(form['NAMA KONSELOR'] || 'Konselor')
          : undefined,
      lockAsstForStaff: isEditingAsAsisten,
      konselor: {
        'NAMA SEMENTARA': isRegistrationLocked
          ? String(editingClient?.['NAMA SEMENTARA'] ?? resolvedNamaSementara).trim()
          : resolvedNamaSementara,
        'PENJELASAN DARI GRUP': isRegistrationLocked
          ? String(editingClient?.['PENJELASAN DARI GRUP'] ?? form['PENJELASAN DARI GRUP'] ?? '').trim()
          : String(form['PENJELASAN DARI GRUP'] || '').trim(),
        'NAMA KONSELOR': isKonselorLocked || isEditingAsAsisten
          ? String(editingClient?.['NAMA KONSELOR'] ?? form['NAMA KONSELOR'] ?? '').trim()
          : String(form['NAMA KONSELOR'] || '').trim(),
        'ASST. KONSELOR': String(
          editingClient?.['ASST. KONSELOR'] ?? form['ASST. KONSELOR'] ?? ''
        ).trim(),
        'PJ PENJEMPUTAN': combinedPj,
        'KONEKSI DENGAN PJ': String(form['KONEKSI DENGAN PJ'] || '').trim(),
        'STATUS KEPULANGAN': resolvedStatusKepulangan,
        'TANGGAL KEPULANGAN': String(form['TANGGAL KEPULANGAN'] || '').trim(),
        'LAMA PERAWATAN': String(form['LAMA PERAWATAN'] || '').trim(),
        'JML PULANG': String(form['JML PULANG'] || form['LAMA PERAWATAN'] || '').trim(),
        '23 HARI': String(form['23 HARI'] || '').trim(),
        'ALASAN PULANG': String(form['ALASAN PULANG'] || '').trim(),
        'CATATAN KEPULANGAN': String(form['CATATAN KEPULANGAN'] || '').trim(),
        'TANGGAL SEHARUSNYA PULANG': isRegistrationLocked
          ? String(editingClient?.['TANGGAL SEHARUSNYA PULANG'] ?? form['TANGGAL SEHARUSNYA PULANG'] ?? '').trim()
          : String(form['TANGGAL SEHARUSNYA PULANG'] || '').trim(),
        'JUMLAH HARI SEHARUSNYA': isRegistrationLocked
          ? String(editingClient?.['JUMLAH HARI SEHARUSNYA'] ?? form['JUMLAH HARI SEHARUSNYA'] ?? '').trim()
          : String(form['JUMLAH HARI SEHARUSNYA'] || '').trim(),
      },
      identitas: {
        'NO': noValue,
        'NO.': noValue,
        'NO. 2': no2Value,
        'NO REKAM MEDIS': String(form['NO REKAM MEDIS'] || '').trim(),
        'L/P': String(form['L/P'] || genderCode).trim() || genderCode,
        'TANGGAL': String(form['TANGGAL KEDATANGAN'] || '').trim(),
        'TANGGAL KEDATANGAN': String(form['TANGGAL KEDATANGAN'] || '').trim(),
        'BULAN': String(form['BULAN'] || '').trim(),
        'SUMBER PASIEN': String(form['SUMBER PASIEN'] || '').trim(),
        'SUMBER BIAYA': String(form['SUMBER BIAYA'] || '').trim(),
        'NAMA LENGKAP': trimmedName,
        'TAT / TAT MEDIS': String(form['TAT / TAT MEDIS'] || '').trim(),
        'NOMOR REKOM': String(form['NOMOR REKOM'] || '').trim(),
        'JENIS PERAWATAN': String(form['JENIS PERAWATAN'] || '').trim(),
        'NIK': String(form['NIK'] || '').trim(),
        'NAMA IBU': String(form['NAMA IBU'] || '').trim(),
        'NAMA AYAH': String(form['NAMA AYAH'] || '').trim(),
        'TEMPAT LAHIR': String(form['TEMPAT LAHIR'] || '').trim(),
        'TANGGAL LAHIR': String(form['TANGGAL LAHIR'] || '').trim(),
        'UMUR': String(form['UMUR'] || '').trim(),
        'GOL. DARAH': String(form['GOL. DARAH'] || '').trim(),
        'AGAMA': String(form['AGAMA'] || '').trim(),
        'SUKU': String(form['SUKU'] || '').trim(),
        'STATUS MENIKAH': String(form['STATUS MENIKAH'] || '').trim(),
        'PENDIDIKAN TERAKHIR': String(form['PENDIDIKAN TERAKHIR'] || '').trim(),
        'PEKERJAAN': String(form['PEKERJAAN'] || '').trim(),
        'NO TELEPON/ HP': phoneAkValue,
        'NAMA KELUARGA (BS DIHUB)': formattedContacts,
      },
      alamat: {
        'ALAMAT RUMAH': resolvedAlamatRumah,
        'JL/DESA - RT/RW': String(form['JL/DESA - RT/RW'] || '').trim(),
        'DESA/KELURAHAN': String(form['DESA/KELURAHAN'] || '').trim(),
        'KECAMATAN': String(form['KECAMATAN'] || '').trim(),
        'KABUPATEN': String(form['KABUPATEN'] || '').trim(),
        'PROVINSI': String(form['PROVINSI'] || '').trim(),
      },
      riwayat: {
        'USIA PERTAMA KALI MENGGUNAKAN': String(form['USIA PERTAMA KALI MENGGUNAKAN'] || '').trim(),
        'RIWAYAT KESEHATAN PENYAKIT': String(form['RIWAYAT KESEHATAN PENYAKIT'] || '').trim(),
        'SHABU': String(form['SHABU'] || 'Tidak'),
        'EKSTASI': String(form['EKSTASI'] || 'Tidak'),
        'GANJA': String(form['GANJA'] || 'Tidak'),
        'HEROIN': String(form['HEROIN'] || 'Tidak'),
        'KOKAIN': String(form['KOKAIN'] || 'Tidak'),
        'LAIN-LAIN': String(form['LAIN-LAIN'] || 'Tidak'),
        'KETERANGAN ZAT LAIN-LAIN': String(form['KETERANGAN ZAT LAIN-LAIN'] || '').trim(),
        'RAWAT INAP': String(form['RAWAT INAP'] || 'Tidak'),
        'TEMPAT REHABILITASI (INAP)': String(form['TEMPAT REHABILITASI (INAP)'] || '').trim(),
        'RAWAT JALAN': String(form['RAWAT JALAN'] || 'Tidak'),
        'TEMPAT REHABILITASI (JALAN)': String(form['TEMPAT REHABILITASI (JALAN)'] || '').trim(),
        'BARU': String(form['BARU'] || 'Tidak'),
        'RAWAT ULANG': String(form['RAWAT ULANG'] || 'Tidak'),
        'KETERANGAN PERAWATAN': String(form['KETERANGAN PERAWATAN'] || '').trim(),
        'LAMA PERAWATAN SEBELUMNYA': String(form['LAMA PERAWATAN SEBELUMNYA'] || '').trim(),
        'NAMA TEMPAT PERAWATAN SEBELUMNYA': String(form['NAMA TEMPAT PERAWATAN SEBELUMNYA'] || '').trim(),
      },
      foto: fotoPayload,
    };
  };

  const handleSaveKonselorSingleRequest = async () => {
    if (isSubmitting || isCompressing) return;
    setErrorMsg(null);
    setStepSyncWarning(null);
    if (!validateBeforeSave()) return;
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();
    const waktuInput = new Date().toISOString();

    try {
      const konselorPayload = buildKonselorSavePayload(trimmedName);
      const noRekamMedis = String(
        konselorPayload.identitas['NO REKAM MEDIS'] || editingClient?.['NO REKAM MEDIS'] || ''
      ).trim();
      const namaKonselor = String(
        konselorPayload.konselor['NAMA KONSELOR'] ||
          editingClient?.['NAMA KONSELOR'] ||
          loggedInStaff?.name ||
          ''
      ).trim();

      // Hitung hanya data teks yang berubah dibanding snapshot editingClient (jangan kirim ulang data lama)
      const allTextFields: Record<string, string | number> = {
        ...konselorPayload.konselor,
        ...konselorPayload.identitas,
        ...konselorPayload.alamat,
        ...konselorPayload.riwayat,
      };
      const changedFields: Record<string, string | number> = {};
      const normalizeCmp = (val: unknown) => {
        if (val === undefined || val === null) return '';
        return String(val).replace(/\s+/g, ' ').trim();
      };
      Object.entries(allTextFields).forEach(([key, nextVal]) => {
        if (!editingClient) {
          if (normalizeCmp(nextVal) !== '') {
            changedFields[key] = nextVal;
          }
          return;
        }
        const prevRaw =
          key === 'TANGGAL'
            ? editingClient['TANGGAL'] || editingClient['TANGGAL KEDATANGAN']
            : editingClient[key];
        const prevCmp =
          key === 'TANGGAL KEDATANGAN' ||
          key === 'TANGGAL' ||
          key === 'TANGGAL LAHIR' ||
          key === 'TANGGAL KEPULANGAN' ||
          key === 'TANGGAL SEHARUSNYA PULANG'
            ? toDateInputValue(prevRaw as string)
            : normalizeCmp(prevRaw);
        const nextCmp =
          key === 'TANGGAL KEDATANGAN' ||
          key === 'TANGGAL' ||
          key === 'TANGGAL LAHIR' ||
          key === 'TANGGAL KEPULANGAN' ||
          key === 'TANGGAL SEHARUSNYA PULANG'
            ? toDateInputValue(nextVal as string)
            : normalizeCmp(nextVal);
        if (nextCmp !== prevCmp) {
          changedFields[key] = nextVal;
        }
      });

      const queueItems: SyncQueueItem[] = [];
      const hasDeletes =
        Array.isArray(konselorPayload.deletedPhotoUrls) &&
        konselorPayload.deletedPhotoUrls.length > 0;

      // 1. Antrian TEKS (selalu dikirim duluan)
      if (Object.keys(changedFields).length > 0 || hasDeletes) {
        queueItems.push({
          idAntrian: generateQueueId(),
          type: 'text',
          status: 'pending',
          noRekamMedis,
          namaKlien: trimmedName,
          namaKonselor,
          waktuInput,
          rowNumber: konselorPayload.rowNumber,
          originalNamaLengkap: konselorPayload.originalNamaLengkap,
          changedFields,
          deletedPhotoUrls: konselorPayload.deletedPhotoUrls,
          createdById: konselorPayload.createdById,
          createdByName: konselorPayload.createdByName,
          dischargedById: konselorPayload.dischargedById,
          dischargedByName: konselorPayload.dischargedByName,
          attempts: 0,
          createdAt: waktuInput,
        });
      }

      // 2. Antrian DOKUMEN terpisah per file sebagai Blob (BUKAN base64)
      const safeClientTag =
        trimmedName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Klien';
      const safeRmTag = noRekamMedis
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');

      const allSlots = [...photoSlots.slice(0, 3), ...docPhotoSlots.slice(0, 2)];
      allSlots.forEach((slot, idx) => {
        if (!slot.offlineBlob || !slot.offlineBlob.blob) return;
        const meta = getPhotoCategoryMeta(slot.category);
        const colTag = meta.columnKey.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        const prefixedFileName = [safeClientTag, safeRmTag, colTag, slot.offlineBlob.fileName]
          .filter(Boolean)
          .join('_');
        queueItems.push({
          idAntrian: generateQueueId(),
          type: 'document',
          status: 'pending',
          noRekamMedis,
          namaKlien: trimmedName,
          namaKonselor,
          waktuInput,
          rowNumber: konselorPayload.rowNumber,
          jenisDokumen: slot.category,
          columnKey: meta.columnKey,
          folderId: meta.folderId,
          fileName: prefixedFileName,
          mimeType: slot.offlineBlob.mimeType,
          fileBlob: slot.offlineBlob.blob,
          attempts: 0,
          createdAt: new Date(Date.now() + idx + 1).toISOString(),
        });
      });

      const updatedRecord: ClientRecord = {
        ...form,
        ...konselorPayload.konselor,
        ...konselorPayload.identitas,
        ...konselorPayload.alamat,
        ...konselorPayload.riwayat,
        _rowNumber: konselorPayload.rowNumber,
        _createdById: editingClient?._createdById || loggedInStaff?.id,
        _createdByName: editingClient?._createdByName || loggedInStaff?.name,
      };

      if (queueItems.length > 0) {
        await enqueueSyncItems(queueItems);
      }

      if (!isEditMode) {
        onRecordCreatedByMe?.({
          rowNumber: konselorPayload.rowNumber ?? null,
          noRekamMedis,
          namaLengkap: trimmedName,
        });
      }
      maybeNotifyAssistantAfterSave(trimmedName, konselorPayload.rowNumber ?? null);

      clearDraftStorage();
      clearFormStateAfterSave();

      // Langsung tutup form tanpa menunggu upload/loading!
      onSuccess(
        trimmedName,
        isEditMode,
        undefined,
        queueItems.length > 0
          ? 'Tersimpan, menunggu terkirim'
          : 'Tidak ada perubahan baru untuk dikirim.',
        updatedRecord,
        true
      );

      if (queueItems.length > 0) {
        // Trigger sinkronisasi otomatis di belakang layar (fire-and-forget)
        void requestBackgroundSync();
        void syncQueue();
      }
    } catch (saveErr) {
      setErrorMsg(
        saveErr instanceof Error
          ? saveErr.message
          : 'Gagal menyimpan data ke penyimpanan HP. Coba lagi.'
      );
    }
  };

  const openConfirmPanel = () => {
    setErrorMsg(null);
    if (!validateBeforeSave()) return;
    persistDraftNow(activeTab);
    onPushBackHistory?.();
    setIsConfirmingSubmit(true);
  };

  const handleRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      if (activeTab < 5) {
        void handleNavigateToStep((activeTab + 1) as FormTabId);
      } else {
        void handleSaveKonselorSingleRequest();
      }
      return;
    }
    openConfirmPanel();
  };

  const maybeNotifyCounselorAfterSave = (
    savedName: string,
    savedRowNumber?: number | null
  ) => {
    if (!isSuperAdmin) return;
    const assignedCounselor = String(form['NAMA KONSELOR'] || '').trim();
    if (!assignedCounselor) return;
    const prevCounselor = String(editingClient?.['NAMA KONSELOR'] || '').trim();
    const shouldNotify =
      !isEditMode || assignedCounselor.toLowerCase() !== prevCounselor.toLowerCase();
    if (shouldNotify) {
      onNotifyAssignedCounselor?.({
        targetStaffName: assignedCounselor,
        clientName: savedName,
        noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
        tanggalKedatangan: String(form['TANGGAL KEDATANGAN'] || '').trim(),
        sumberPasien: String(form['SUMBER PASIEN'] || '').trim(),
        rowNumber: typeof savedRowNumber === 'number' ? savedRowNumber : undefined,
      });
    }
  };

  const maybeNotifyAssistantAfterSave = (
    savedName: string,
    savedRowNumber?: number | null
  ) => {
    const assignedAssistant = String(form['ASST. KONSELOR'] || '').trim();
    if (!assignedAssistant) return;
    const prevAssistant = String(editingClient?.['ASST. KONSELOR'] || '').trim();
    const shouldNotify =
      !isEditMode || assignedAssistant.toLowerCase() !== prevAssistant.toLowerCase();
    if (shouldNotify) {
      onNotifyAssignedAssistant?.({
        targetStaffName: assignedAssistant,
        clientName: savedName,
        noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
        tanggalKedatangan: String(form['TANGGAL KEDATANGAN'] || '').trim(),
        assignedByName: String(loggedInStaff?.name || form['NAMA KONSELOR'] || 'Konselor').trim(),
        rowNumber: typeof savedRowNumber === 'number' ? savedRowNumber : undefined,
      });
    }
  };

  const handleQuickSaveRegistration = async () => {
    if (!isSuperAdmin) return;
    setErrorMsg(null);
    setStepSyncWarning(null);
    if (!validateBeforeSave()) return;
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();

    setIsSubmitting(true);
    try {
      const payload: ClientPostPayload = {
        ...buildClientPayload(trimmedName, false, { skipResequence: true }),
        uploadSource: 'registrasi',
      };
      const res = await saveClient(payload);
      let savedRow =
        typeof res.rowNumber === 'number' && res.rowNumber >= 2
          ? res.rowNumber
          : syncedRowNumber;

      const photoSync = await uploadPendingPhotosSequentially(trimmedName, savedRow);
      savedRow = photoSync.rowNumber ?? savedRow;

      if (photoSync.failedErrors.length > 0) {
        setErrorMsg(
          `Data registrasi tersimpan ke Spreadsheet, namun gagal mengunggah foto ke Google Drive: ${photoSync.failedErrors.join(' | ')}`
        );
        return;
      }

      const savedPhotoFields: Partial<ClientRecord> = {};
      Object.entries(photoSync.updatedUrls).forEach(([cat, url]) => {
        if (!url) return;
        const meta = getPhotoCategoryMeta(cat as PhotoCategory);
        savedPhotoFields[meta.columnKey] = url;
      });

      const savedRecord: ClientRecord = {
        ...form,
        ...savedPhotoFields,
        _rowNumber: savedRow ?? undefined,
        _createdById: editingClient?._createdById || loggedInStaff?.id,
        _createdByName: editingClient?._createdByName || loggedInStaff?.name,
      };

      if (!isEditMode) {
        onRecordCreatedByMe?.({
          rowNumber: savedRow,
          noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
          namaLengkap: trimmedName,
        });
        recordAdminUploadedClient({
          noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
          namaLengkap: trimmedName,
          namaSementara: String(form['NAMA SEMENTARA'] || trimmedName).trim(),
          tanggalKedatangan: String(form['TANGGAL KEDATANGAN'] || '').trim(),
          rowNumber: savedRow,
          source: 'registrasi',
        });
      }
      maybeNotifyCounselorAfterSave(trimmedName, savedRow);
      maybeNotifyAssistantAfterSave(trimmedName, savedRow);
      clearDraftStorage();
      const counselorTarget = String(form['NAMA KONSELOR'] || '').trim();
      const successMsg = counselorTarget
        ? `Registrasi "${trimmedName}" disimpan & notifikasi dikirim ke Konselor ${counselorTarget}.`
        : `Registrasi "${trimmedName}" berhasil disimpan.`;
      onSuccess(trimmedName, isEditMode, res.warning || undefined, successMsg, savedRecord);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan registrasi klien ke Google Spreadsheet.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmSaveToServer = async () => {
    setErrorMsg(null);
    setStepSyncWarning(null);
    if (!validateBeforeSave()) return;
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();

    const hasNewPhotos =
      photoSlots.some((slot) => Boolean(slot.photoData)) ||
      docPhotoSlots.some((slot) => Boolean(slot.photoData));

    setIsSubmitting(true);
    try {
      let activeRowNumber: number | null =
        syncedRowNumber ?? editingClient?._rowNumber ?? null;
      let uploadedUrls: Partial<Record<PhotoCategory, string>> = {};

      let savedRow: number | null = activeRowNumber;
      let photoWarning: string | undefined;

      if (hasNewPhotos) {
        const textFirstPayload = buildClientPayload(trimmedName, false, {
          skipResequence: true,
        });
        const textFirstRes = await saveClient(textFirstPayload);
        if (typeof textFirstRes.rowNumber === 'number' && textFirstRes.rowNumber >= 2) {
          activeRowNumber = textFirstRes.rowNumber;
          savedRow = textFirstRes.rowNumber;
          setSyncedRowNumber(textFirstRes.rowNumber);
        }
        const nextRm = String(form['NO REKAM MEDIS'] || '').trim();
        setHasCreatedRowInSession(true);
        setSyncedOrigRm(nextRm);
        setSyncedOrigNama(trimmedName);

        const photoSync = await uploadPendingPhotosSequentially(trimmedName, activeRowNumber);
        activeRowNumber = photoSync.rowNumber ?? activeRowNumber;
        savedRow = activeRowNumber;
        uploadedUrls = photoSync.updatedUrls;

        if (photoSync.failedErrors.length > 0) {
          setIsConfirmingSubmit(false);
          setErrorMsg(
            `Data teks sudah tersimpan di Spreadsheet, namun upload foto ke Google Drive gagal: ${photoSync.failedErrors.join(' | ')}. Periksa hak akses Editor folder Drive tujuan lalu coba simpan ulang.`
          );
          return;
        }
        photoWarning = textFirstRes.warning || undefined;
      } else {
        const finalPayload = buildClientPayload(trimmedName, false, {
          skipResequence: true,
          overrideRowNumber: activeRowNumber,
          forceUpdate: Boolean(activeRowNumber || hasCreatedRowInSession || isEditMode),
          overrideUrls: uploadedUrls,
        });
        const res = await saveClient(finalPayload);
        const serverPhotoWarnings = Array.isArray(res.photoErrors)
          ? res.photoErrors.filter(Boolean)
          : [];
        photoWarning =
          serverPhotoWarnings.length > 0
            ? `Peringatan upload foto gagal: ${serverPhotoWarnings.join('; ')}. Data teks tetap tersimpan ke Spreadsheet.`
            : res.warning || undefined;

        savedRow =
          typeof res.rowNumber === 'number' && res.rowNumber >= 2
            ? res.rowNumber
            : activeRowNumber;
      }

      const savedPhotoFields: Partial<ClientRecord> = {};
      Object.entries(uploadedUrls).forEach(([cat, url]) => {
        if (!url) return;
        const meta = getPhotoCategoryMeta(cat as PhotoCategory);
        savedPhotoFields[meta.columnKey] = url;
      });
      const savedRecord: ClientRecord = {
        ...form,
        ...savedPhotoFields,
        _rowNumber: savedRow ?? undefined,
        _createdById: editingClient?._createdById || loggedInStaff?.id,
        _createdByName: editingClient?._createdByName || loggedInStaff?.name,
      };

      if (!isEditMode) {
        onRecordCreatedByMe?.({
          rowNumber: savedRow,
          noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
          namaLengkap: trimmedName,
        });
        if (isSuperAdmin) {
          recordAdminUploadedClient({
            noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
            namaLengkap: trimmedName,
            namaSementara: String(form['NAMA SEMENTARA'] || trimmedName).trim(),
            tanggalKedatangan: String(form['TANGGAL KEDATANGAN'] || '').trim(),
            rowNumber: savedRow,
            source: 'form',
          });
        }
      }
      maybeNotifyCounselorAfterSave(trimmedName, savedRow);
      maybeNotifyAssistantAfterSave(trimmedName, savedRow);
      clearDraftStorage();
      setIsConfirmingSubmit(false);
      onSuccess(trimmedName, isEditMode, photoWarning, undefined, savedRecord);
    } catch (saveErr) {
      setErrorMsg(
        saveErr instanceof Error
          ? saveErr.message
          : 'Terjadi kesalahan saat menyimpan data ke server.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderClientPhotoCard = (
    slot: ClientPhotoSlot,
    opts: {
      idPrefix: string;
      badgeText?: string;
      accent?: 'green' | 'purple';
      title: string;
      subtitle?: string;
      allowUpload?: boolean;
      showUrlInput?: boolean;
      quickAction?: { label: string; onClick: () => void };
    }
  ) => {
    const meta = getPhotoCategoryMeta(slot.category);
    const labelText = meta.label;
    const pickerKey = `${opts.idPrefix}-${slot.id}`;
    const inputId = `m-foto-${opts.idPrefix}-${slot.id}`;
    const urlInputId = `m-foto-url-${opts.idPrefix}-${slot.id}`;
    const isPurple = opts.accent === 'purple';
    const allowUpload = opts.allowUpload !== false;
    const showUrlInput = opts.showUrlInput !== false;
    const activeDriveId = getStoredDriveFileIdForCategory(slot.category, slot.existingUrl);
    const hasPhoto = Boolean(slot.photoData || slot.offlineBlob || slot.existingUrl.trim());
    const driveDeletedNotice = driveDeleteNoticeBySlot[slot.id];
    const clientRmForBadge = String(
      form['NO REKAM MEDIS'] || editingClient?.['NO REKAM MEDIS'] || ''
    ).trim();
    const docQueueStatus = !isSuperAdmin ? getClientStatus(clientRmForBadge) : null;
    const isThisDocPending = Boolean(
      docQueueStatus?.pendingDocs.includes(slot.category)
    );
    const isThisDocSent = Boolean(
      !isThisDocPending &&
        (docQueueStatus?.sentDocs.includes(slot.category) ||
          (!slot.offlineBlob && slot.existingUrl.trim()))
    );

    return (
      <div
        key={`${opts.idPrefix}-${slot.id}`}
        className={`rounded-xl border bg-white p-3.5 space-y-3 ${
          isPurple ? 'border-[#5E217A]/30' : 'border-[#8CC63F]/50'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {opts.badgeText && (
                <span
                  className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md tabular-nums ${
                    isPurple
                      ? 'text-[#3E1252] bg-[#5E217A]/10'
                      : 'text-[#437012] bg-[#8CC63F]/20'
                  }`}
                >
                  {opts.badgeText}
                </span>
              )}
              <span className="text-xs font-bold text-slate-900">{opts.title}</span>
              <span className="text-[11px] text-slate-500">({labelText})</span>
              {!isSuperAdmin && isThisDocPending && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                  <Clock className="w-3 h-3" />
                  Pending
                </span>
              )}
              {!isSuperAdmin && isThisDocSent && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#8CC63F]/20 text-[#3E1252] border border-[#6AAE1F]/40 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3 text-[#6AAE1F]" />
                  Terkirim
                </span>
              )}
            </div>
            {opts.subtitle && (
              <p className="text-[11px] text-slate-500 mt-1">{opts.subtitle}</p>
            )}
            {activeDriveId && (
              <p className="text-[10px] font-mono text-[#5E217A] mt-1">
                File ID Drive: <span className="font-bold">{activeDriveId}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {opts.quickAction && (
              <button
                type="button"
                onClick={opts.quickAction.onClick}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition whitespace-nowrap ${
                  isPurple
                    ? 'bg-[#5E217A]/10 border-[#5E217A]/30 text-[#3E1252] hover:bg-[#5E217A]/20'
                    : 'bg-[#F7F9F2] border-[#8CC63F] text-[#437012] hover:bg-[#eef6df]'
                }`}
              >
                <span>{opts.quickAction.label}</span>
              </button>
            )}
            {allowUpload && (
              <button
                type="button"
                onClick={() => handleToggleDrivePicker(pickerKey)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F9F2] border border-[#8CC63F]/60 text-[11px] font-semibold text-[#437012] hover:bg-[#eef6df] transition whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>
                  {openDrivePickerSlotId === pickerKey
                    ? 'Tutup Daftar Drive'
                    : 'Pilih dari Drive'}
                </span>
              </button>
            )}
            <a
              href={`https://drive.google.com/drive/folders/${meta.folderId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5E217A] hover:underline whitespace-nowrap"
            >
              <span>Folder Drive</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {driveDeletedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-[#8CC63F]/50 bg-[#F7F9F2] px-3 py-2 text-xs font-semibold text-[#437012]">
            <CheckCircle2 className="w-4 h-4 text-[#6AAE1F] shrink-0" />
            <span>{driveDeletedNotice}</span>
          </div>
        )}

        {allowUpload && openDrivePickerSlotId === pickerKey && (
          <div className="rounded-xl border border-[#8CC63F]/50 bg-[#F7F9F2] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#3E1252]">
                Foto di Folder Drive ({meta.columnKey})
              </span>
              <button
                type="button"
                disabled={isLoadingDrivePhotos}
                onClick={() => void loadDrivePhotosList()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5E217A] hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isLoadingDrivePhotos ? 'animate-spin' : ''}`}
                />
                <span>Muat Ulang Drive</span>
              </button>
            </div>

            {isLoadingDrivePhotos ? (
              <div className="flex items-center gap-2 py-3 text-xs text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin text-[#6AAE1F]" />
                <span>Mengambil daftar foto dari folder Google Drive...</span>
              </div>
            ) : drivePhotosError ? (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                {drivePhotosError}
              </p>
            ) : (
              (() => {
                const matchingFiles = drivePhotos.filter(
                  (f) => f.category === slot.category
                );
                const folderErr = driveFolderErrors.find((errText) =>
                  errText.includes(meta.folderId) || errText.includes(meta.columnKey)
                );
                if (folderErr) {
                  return (
                    <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2">
                      Akses folder Drive ditolak/bermasalah: {folderErr}
                    </p>
                  );
                }
                if (matchingFiles.length === 0) {
                  return (
                    <p className="text-[11px] text-slate-500 py-1">
                      Belum ada file foto di folder Drive {meta.columnKey}.
                    </p>
                  );
                }
                return (
                  <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matchingFiles.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void handlePickDrivePhoto(slot.id, item)}
                        className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-white hover:border-[#8CC63F] hover:bg-[#F7F9F2] text-left transition"
                      >
                        <ClientAvatar foto={item.url} name={item.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-slate-900 truncate">
                            {item.name}
                          </p>
                          <p className="text-[10px] font-mono text-[#5E217A] truncate">
                            ID: {item.id}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })()
            )}
          </div>
        )}

        {slot.error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{slot.error}</span>
          </div>
        )}

        <div
          className={`grid grid-cols-1 ${
            allowUpload ? 'sm:grid-cols-2' : ''
          } gap-3 items-center`}
        >
          {allowUpload && (
            <div>
              <input
                id={inputId}
                type="file"
                accept={!isSuperAdmin ? 'image/*,application/pdf,.pdf' : 'image/*'}
                onChange={(e) => void handleSlotPhotoChange(slot.id, e)}
                className="sr-only"
              />
              <label
                htmlFor={inputId}
                className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-4 text-center cursor-pointer transition ${
                  isPurple
                    ? 'border-[#5E217A]/40 bg-[#5E217A]/5 hover:border-[#5E217A]'
                    : 'border-[#8CC63F] bg-[#F7F9F2] hover:border-[#6AAE1F]'
                }`}
              >
                {slot.isCompressing ? (
                  <>
                    <Loader2 className="w-5 h-5 text-[#6AAE1F] animate-spin mb-1" />
                    <span className="text-xs font-medium text-slate-700">
                      Memproses file...
                    </span>
                  </>
                ) : (
                  <>
                    <Upload
                      className={`w-5 h-5 mb-1 ${
                        isPurple ? 'text-[#5E217A]' : 'text-[#6AAE1F]'
                      }`}
                    />
                    <span className="text-xs font-semibold text-slate-800">
                      {hasPhoto ? `Ganti ${meta.columnKey}` : `Pilih ${meta.columnKey}`}
                    </span>
                    <span className="text-[11px] text-slate-500 mt-0.5">
                      {!isSuperAdmin
                        ? 'Foto maks. 1200px (JPEG 0.75) · PDF maks. 5 MB'
                        : slot.category === 'ktp' || slot.category === 'kk'
                          ? 'Kompresi maks. 1200px · Kualitas 70%'
                          : 'JPG / PNG / WebP · Maks. 800px'}
                    </span>
                  </>
                )}
              </label>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-[#F7F9F2]/60 p-2.5">
            {slot.offlineBlob ? (
              <div className="flex items-center gap-3">
                {slot.offlineBlob.mimeType === 'application/pdf' ? (
                  <div className="w-16 h-16 rounded-xl bg-[#5E217A]/10 border border-[#5E217A]/25 flex flex-col items-center justify-center shrink-0 text-[#5E217A]">
                    <FileText className="w-7 h-7" />
                    <span className="text-[9px] font-bold">PDF</span>
                  </div>
                ) : (
                  <img
                    src={slot.previewUrl || ''}
                    alt={labelText}
                    className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {slot.offlineBlob.fileName}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {slot.offlineBlob.width && slot.offlineBlob.height
                      ? `${slot.offlineBlob.width}×${slot.offlineBlob.height}px · `
                      : 'PDF · '}
                    {slot.offlineBlob.sizeKB} KB · Siap dikirim
                  </p>
                  {allowUpload && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={inputId}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5E217A] hover:bg-[#3E1252] text-white text-[11px] font-semibold cursor-pointer transition"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Ganti</span>
                      </label>
                      <button
                        type="button"
                        disabled={clearingSlotId === slot.id || isSubmitting || isStepSyncing}
                        onClick={() => void handleClearSlotPhoto(slot.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : slot.photoData ? (
              <div className="flex items-center gap-3">
                <img
                  src={slot.photoData.dataUrl}
                  alt={labelText}
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {slot.photoData.fileName}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {slot.photoData.width}×{slot.photoData.height}px ·{' '}
                    {slot.photoData.compressedSizeKB} KB
                  </p>
                  {allowUpload && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={inputId}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5E217A] hover:bg-[#3E1252] text-white text-[11px] font-semibold cursor-pointer transition"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Ganti</span>
                      </label>
                      <button
                        type="button"
                        disabled={clearingSlotId === slot.id || isSubmitting || isStepSyncing}
                        onClick={() => void handleClearSlotPhoto(slot.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition disabled:opacity-50"
                      >
                        {clearingSlotId === slot.id ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Menghapus...</span>
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : slot.existingUrl ? (
              <div className="flex items-center gap-3">
                <ClientAvatar foto={slot.existingUrl} name={labelText} size="md" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {meta.columnKey} tersimpan
                  </p>
                  {slot.existingUrl.startsWith('http') && (
                    <a
                      href={slot.existingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5E217A] hover:underline max-w-full truncate"
                      title={slot.existingUrl}
                    >
                      <span className="truncate">{slot.existingUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                  {allowUpload && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={inputId}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5E217A] hover:bg-[#3E1252] text-white text-[11px] font-semibold cursor-pointer transition"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Ganti</span>
                      </label>
                      <button
                        type="button"
                        disabled={clearingSlotId === slot.id || isSubmitting || isStepSyncing}
                        onClick={() => void handleClearSlotPhoto(slot.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition disabled:opacity-50"
                      >
                        {clearingSlotId === slot.id ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Menghapus...</span>
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-400">
                <ImageIcon className="w-4 h-4" />
                <span>Belum ada {meta.columnKey}</span>
              </div>
            )}
          </div>
        </div>

        {showUrlInput && allowUpload && (
          <div>
            <label htmlFor={urlInputId} className={LABEL_CLASS}>
              Link Foto Google Drive ({meta.columnKey}){' '}
              <span className="text-slate-500 font-normal">
                (otomatis terisi saat upload / bisa tempel link)
              </span>
            </label>
            <input
              id={urlInputId}
              type="url"
              value={slot.existingUrl}
              onChange={(e) => handleSlotExistingUrlChange(slot.id, e.target.value)}
              placeholder="https://drive.google.com/file/d/.../view"
              className={`${INPUT_CLASS} font-mono text-xs`}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-form-title"
      className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
      onClick={() => !isSubmitting && onClose()}
    >
      <div className="min-h-screen px-4 py-6 flex items-center justify-center">
        <div
          className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header NAI */}
          <div className="px-4 sm:px-6 py-4 bg-[#4E8416] text-white flex justify-between items-center gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                {isEditMode ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 id="modal-form-title" className="text-sm sm:text-base font-bold truncate">
                    {isSuperAdmin
                      ? isEditMode
                        ? 'Edit Data Klien - Mode Admin'
                        : 'Tambah Catatan Kedatangan Klien - Mode Admin'
                      : isEditMode
                        ? 'Edit Data Klien - Mode Konselor'
                        : 'Tambah Catatan Kedatangan Klien - Mode Konselor'}
                  </h3>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-[#5E217A] text-white shrink-0">
                    {isSuperAdmin ? '5 Fitur - Bebas Edit Semua' : '4 Fitur'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetForm}
                disabled={isSubmitting}
                title="Reset Form"
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium bg-white/15 hover:bg-white/25 text-white rounded-lg transition disabled:opacity-50 min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
              <button
                type="button"
                onClick={() => !isSubmitting && onClose()}
                aria-label="Tutup form"
                className="p-2 text-white/85 hover:text-white rounded-lg hover:bg-white/15 transition min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 4 Langkah Khusus Mode Konselor (Tanpa Registrasi) */}
          {!isSuperAdmin && (
            <div
              role="tablist"
              aria-label="Langkah Formulir Konselor"
              className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 bg-white text-xs font-semibold"
            >
              {KONSELOR_STEPS.map((step) => {
                const isActive = activeTab === step.tabId;
                const hasNameError =
                  step.tabId === 3 && Boolean(fieldErrors['NAMA LENGKAP']);
                const hasNikError = step.tabId === 3 && Boolean(fieldErrors['NIK']);
                const hasErr = hasNameError || hasNikError;
                return (
                  <button
                    key={step.tabId}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    disabled={isSubmitting || isStepSyncing}
                    onClick={() => void handleNavigateToStep(step.tabId)}
                    className={`py-3 px-3 border-b-2 flex items-center justify-center gap-2 transition min-h-[46px] text-[13px] ${
                      isActive
                        ? 'border-[#5E217A] text-[#3E1252] bg-[#F5EEF8]/65 font-bold'
                        : hasErr
                          ? 'border-rose-500 text-rose-700 bg-rose-50/70'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 font-mono tabular-nums ${
                        isActive
                          ? 'bg-[#5E217A] text-white'
                          : hasErr
                            ? 'bg-rose-200 text-rose-800'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {step.stepNumber}
                    </span>
                    <span className="truncate">{step.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <form
            ref={formScrollRef}
            onSubmit={handleRequestConfirm}
            className="p-4 sm:p-6 pb-20 sm:pb-10 max-h-[78vh] overflow-y-auto space-y-5 bg-[#f5f7f3]"
          >
            {/* Keterangan Penanggung Jawab & Tombol Limpahkan ke Asisten / Ambil Alih / Ganti Asisten
                Diletakkan di dalam area scroll tepat di bawah 4 pilihan agar ikut bergeser ke atas tertutup 4 pilihan saat di-scroll */}
            {isEditMode &&
              editingClient &&
              !isDischargedLocked &&
              !isEditingAsAsisten &&
              (isSuperAdmin || assignedRoleForClient === 'KONSELOR') &&
              (onManageAssistant || onTakeOverClient) &&
              (() => {
                const editRmNorm = normalizeTahapanRm(editingClient['NO REKAM MEDIS']);
                const latestClient =
                  existingClients.find((c) => {
                    if (editingClient._rowNumber && c._rowNumber === editingClient._rowNumber) {
                      return true;
                    }
                    return Boolean(editRmNorm) && normalizeTahapanRm(c['NO REKAM MEDIS']) === editRmNorm;
                  }) || editingClient;
                const liveKonselor = String(
                  latestClient['NAMA KONSELOR'] || form['NAMA KONSELOR'] || loggedInStaff?.name || '-'
                ).trim();
                const liveAsisten = String(latestClient['ASST. KONSELOR'] || '').trim();
                const hasAsst = Boolean(liveAsisten);

                return (
                  <div
                    className={`rounded-2xl border px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-2.5 ${
                      hasAsst
                        ? 'bg-[#F5EEF8]/90 border-[#5E217A]/25'
                        : 'bg-[#EEF6DF]/90 border-[#8CC63F]/45'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            hasAsst
                              ? 'bg-[#5E217A]/12 text-[#5E217A]'
                              : 'bg-[#6AAE1F]/15 text-[#437012]'
                          }`}
                        >
                          <UserCheck className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 leading-tight">
                          <span
                            className={`text-[11px] font-semibold block ${
                              hasAsst ? 'text-[#5E217A]/80' : 'text-[#437012]/80'
                            }`}
                          >
                            Ditangani
                          </span>
                          <strong className="text-xs sm:text-sm font-semibold text-slate-900 truncate block">
                            {hasAsst ? liveAsisten : liveKonselor}
                          </strong>
                        </div>
                      </div>

                      {!hasAsst && onManageAssistant && (
                        <button
                          type="button"
                          onClick={() => onManageAssistant(latestClient)}
                          className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#5E217A] hover:bg-[#4A1862] rounded-full transition shrink-0"
                        >
                          <Forward className="w-3.5 h-3.5 shrink-0" />
                          <span>Limpahkan</span>
                        </button>
                      )}

                      {hasAsst && !confirmTakeOverInForm && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onTakeOverClient && (
                            <button
                              type="button"
                              onClick={() => setConfirmTakeOverInForm(true)}
                              className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#3F6B0E] bg-[#6AAE1F]/12 hover:bg-[#6AAE1F]/20 rounded-full transition"
                            >
                              <UserCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Ambil Alih</span>
                            </button>
                          )}
                          {onManageAssistant && (
                            <button
                              type="button"
                              onClick={() => onManageAssistant(latestClient)}
                              className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#5E217A] bg-slate-50 hover:bg-[#5E217A]/8 border border-slate-200/90 rounded-full transition"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                              <span>Ganti</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {hasAsst && confirmTakeOverInForm && (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-2.5 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-slate-700 leading-snug">
                          Ambil alih dari <strong className="text-slate-900">{liveAsisten}</strong>? Data tetap utuh.
                        </p>
                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            disabled={isTakingOverInForm}
                            onClick={() => setConfirmTakeOverInForm(false)}
                            className="min-h-[32px] px-3 py-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-full transition disabled:opacity-60"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={isTakingOverInForm}
                            onClick={async () => {
                              if (!onTakeOverClient) return;
                              setIsTakingOverInForm(true);
                              try {
                                await onTakeOverClient(latestClient);
                                setConfirmTakeOverInForm(false);
                              } finally {
                                setIsTakingOverInForm(false);
                              }
                            }}
                            className="min-h-[32px] inline-flex items-center justify-center gap-1 px-3 py-1 text-[11px] font-semibold text-white bg-[#6AAE1F] hover:bg-[#5B9819] rounded-full transition disabled:opacity-60"
                          >
                            {isTakingOverInForm ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>Ya</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

            {/* Gabungan 1 Kotak: Nama Sementara, Tanggal Kedatangan & Kembalikan Data Asli */}
            {(!isSuperAdmin || draftNotice) && (
              <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-2.5">
                {!isSuperAdmin && (
                  <div className="text-[13px] text-slate-700 space-y-0.5 leading-snug">
                    <p className="font-semibold text-slate-900 truncate">
                      Nama Sementara: {form['NAMA SEMENTARA'] || form['NAMA LENGKAP'] || '-'}
                    </p>
                    <p className="font-mono tabular-nums text-slate-600 truncate">
                      Tanggal Kedatangan: {formatCellValue(form['TANGGAL KEDATANGAN'], true) || '-'}
                    </p>
                  </div>
                )}

                {draftNotice && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 text-xs text-[#437012] ${
                      !isSuperAdmin ? 'pt-2.5 border-t border-slate-100' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-[#6AAE1F] shrink-0" />
                      <span>{draftNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="font-semibold text-[#5E217A] hover:underline shrink-0"
                    >
                      {isEditMode ? 'Kembalikan Data Asli' : 'Hapus Draf & Mulai Baru'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {stepSyncWarning && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{stepSyncWarning}</span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-800"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div
              className={
                !isSuperAdmin && !isConfirmingSubmit
                  ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                  : 'space-y-5'
              }
            >
              <div
                className={
                  !isSuperAdmin && !isConfirmingSubmit
                    ? 'lg:col-span-8 space-y-5'
                    : 'space-y-5'
                }
              >
            {/* BAGIAN 1: REGISTRASI (KHUSUS MODE ADMIN - 1 HALAMAN PENUH) */}
            {isSuperAdmin && !isConfirmingSubmit && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h4 className="text-sm font-bold text-[#3E1252]">1. Registrasi</h4>
                  <span className="text-[11px] font-medium text-slate-500">
                    Data awal masuk &amp; pembagian konselor
                  </span>
                </div>

                {(() => {
                  const reseq = willRequireChronologicalResequence(
                    form['TANGGAL KEDATANGAN'],
                    existingClients,
                    editingClient
                  );
                  if (!reseq.needsResequence) return null;
                  return (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                      <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <p>
                        <strong>Data lama / tanggal mundur terdeteksi:</strong> Terdapat{' '}
                        {reseq.shiftedLaterCount} data dengan tanggal kedatangan lebih baru
                        {reseq.sameMonthShiftedCount > 0
                          ? ` (${reseq.sameMonthShiftedCount} di bulan yang sama)`
                          : ''}
                        . Saat disimpan, urutan <strong>No.</strong>, <strong>No. 2</strong>,{' '}
                        <strong>No. Rekam Medis</strong> di Spreadsheet, serta nama file foto di Google Drive akan disesuaikan otomatis secara kronologis.
                      </p>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* 1) Nama Sementara + L/P */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label htmlFor="m-reg-nama" className="text-xs font-semibold text-slate-700">
                        1. NAMA SEMENTARA <span className="text-rose-600">*</span>{' '}
                        <span className="text-slate-500 font-normal">
                          (sesuai info awal Grup WhatsApp)
                        </span>
                      </label>
                      {isRegistrationLocked && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                          <Lock className="w-3 h-3" />
                          <span>Dikunci Admin</span>
                        </span>
                      )}
                    </div>
                    <input
                      id="m-reg-nama"
                      type="text"
                      required
                      disabled={isRegistrationLocked}
                      value={form['NAMA SEMENTARA']}
                      onChange={(e) => updateField('NAMA SEMENTARA', e.target.value, e.target)}
                      placeholder="Nama awal klien sesuai info Grup WhatsApp"
                      className={`${INPUT_CLASS} ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      } ${
                        fieldErrors['NAMA LENGKAP'] ? 'border-rose-500 ring-2 ring-rose-500/20' : ''
                      }`}
                    />
                    {fieldErrors['NAMA LENGKAP'] && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors['NAMA LENGKAP']}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="m-gender-code" className={LABEL_CLASS}>
                      L/P <span className="text-slate-500 font-normal">(untuk No. RM)</span>
                    </label>
                    <select
                      id="m-gender-code"
                      disabled={isRegistrationLocked}
                      value={genderCode}
                      onChange={(e) => handleGenderChange(e.target.value as 'L' | 'P')}
                      className={`${INPUT_CLASS} ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    >
                      <option value="L">L (Laki-laki)</option>
                      <option value="P">P (Perempuan)</option>
                    </select>
                  </div>

                  {/* 2) Tanggal Kedatangan & Bulan */}
                  <div>
                    <label htmlFor="m-tgl-kedatangan" className={LABEL_CLASS}>
                      2. TANGGAL KEDATANGAN
                    </label>
                    <input
                      id="m-tgl-kedatangan"
                      type="date"
                      disabled={isRegistrationLocked}
                      value={form['TANGGAL KEDATANGAN']}
                      onChange={(e) => updateField('TANGGAL KEDATANGAN', e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    />
                    {isSuperAdmin && (() => {
                      const sched = getTahapanScheduleFromArrival(form['TANGGAL KEDATANGAN']);
                      return (
                        <div className="mt-2.5 rounded-xl border border-[#8CC63F]/50 bg-[#F7F9F2] p-3 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#3E1252]">
                            <Clock className="w-3.5 h-3.5 text-[#6AAE1F]" />
                            <span>Jadwal Tahapan Otomatis</span>
                          </div>
                          {sched.asesmen ? (
                            <div className="grid grid-cols-1 gap-1 text-xs text-slate-700">
                              <div className="flex items-center justify-between gap-2">
                                <span>Asesmen (+3 hari)</span>
                                <strong className="font-mono text-[#3E1252]">{sched.asesmen}</strong>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span>URICA dan WHOQOL Ke-1 (+7 hari)</span>
                                <strong className="font-mono text-[#3E1252]">{sched.urica1}</strong>
                              </div>
                              <div className="flex items-center justify-between gap-2 text-slate-500">
                                <span>URICA dan WHOQOL Ke-2 (opsional)</span>
                                <strong className="font-mono text-slate-700">{sched.urica2}</strong>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-500">
                              Pilih Tanggal Kedatangan untuk menghitung batas tahapan otomatis.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <label htmlFor="m-bulan" className={LABEL_CLASS}>
                      BULAN{' '}
                      <span className="text-slate-500 font-normal">(otomatis dari tanggal)</span>
                    </label>
                    <select
                      id="m-bulan"
                      disabled={isRegistrationLocked}
                      value={form['BULAN']}
                      onChange={(e) => updateField('BULAN', e.target.value)}
                      className={`${INPUT_CLASS} ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    >
                      <option value="">-- Pilih Bulan --</option>
                      {BULAN_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 3) Asal Kedatangan */}
                  <div>
                    <label htmlFor="m-sumber-pasien" className={LABEL_CLASS}>
                      3. ASAL KEDATANGAN
                    </label>
                    <select
                      id="m-sumber-pasien"
                      disabled={isRegistrationLocked}
                      value={form['SUMBER PASIEN']}
                      onChange={(e) => updateField('SUMBER PASIEN', e.target.value)}
                      className={`${INPUT_CLASS} ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    >
                      <option value="">-- Pilih Asal Kedatangan --</option>
                      {form['SUMBER PASIEN'] &&
                        !SUMBER_PASIEN_OPTIONS.includes(
                          form['SUMBER PASIEN'] as (typeof SUMBER_PASIEN_OPTIONS)[number]
                        ) && <option value={form['SUMBER PASIEN']}>{form['SUMBER PASIEN']}</option>}
                      {SUMBER_PASIEN_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 4) Konselor (Khusus Master Admin) */}
                  <div>
                    <label htmlFor="m-reg-konselor" className={LABEL_CLASS}>
                      4. KONSELOR{' '}
                      <span className="text-slate-500 font-normal">(pilih staf penerima tugas)</span>
                    </label>
                    <select
                      id="m-reg-konselor"
                      disabled={isRegistrationLocked}
                      value={form['NAMA KONSELOR']}
                      onChange={(e) => updateField('NAMA KONSELOR', e.target.value)}
                      className={`${INPUT_CLASS} ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    >
                      <option value="">-- Pilih Nama Konselor --</option>
                      {form['NAMA KONSELOR'] &&
                        !konselorList.includes(form['NAMA KONSELOR']) && (
                          <option value={form['NAMA KONSELOR']}>{form['NAMA KONSELOR']}</option>
                        )}
                      {konselorList.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 5) Sumber Biaya (MANDIRI / Isi sendiri) */}
                  <div className="space-y-2">
                    <label htmlFor="m-sumber-biaya" className={LABEL_CLASS}>
                      5. SUMBER BIAYA
                    </label>
                    {(() => {
                      const curBiaya = String(form['SUMBER BIAYA'] || '').trim();
                      const selectBiayaVal =
                        curBiaya.toUpperCase() === 'MANDIRI'
                          ? 'MANDIRI'
                          : sumberBiayaCustomSelected || curBiaya !== ''
                            ? 'Lain-lain'
                            : '';
                      return (
                        <>
                          <select
                            id="m-sumber-biaya"
                            disabled={isRegistrationLocked}
                            value={selectBiayaVal}
                            onChange={(e) => {
                              const picked = e.target.value;
                              if (picked === 'MANDIRI') {
                                setSumberBiayaCustomSelected(false);
                                updateField('SUMBER BIAYA', 'MANDIRI');
                              } else if (picked === 'Lain-lain') {
                                setSumberBiayaCustomSelected(true);
                                if (curBiaya.toUpperCase() === 'MANDIRI') {
                                  updateField('SUMBER BIAYA', '');
                                }
                              } else {
                                setSumberBiayaCustomSelected(false);
                                updateField('SUMBER BIAYA', '');
                              }
                            }}
                            className={`${INPUT_CLASS} ${
                              isRegistrationLocked
                                ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                                : ''
                            }`}
                          >
                            <option value="">-- Pilih Sumber Biaya --</option>
                            {SUMBER_BIAYA_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt === 'Lain-lain' ? 'Lain-lain (Isi Sendiri)' : opt}
                              </option>
                            ))}
                          </select>
                          {selectBiayaVal === 'Lain-lain' && (
                            <input
                              id="m-sumber-biaya-custom"
                              type="text"
                              disabled={isRegistrationLocked}
                              value={form['SUMBER BIAYA']}
                              onChange={(e) => updateField('SUMBER BIAYA', e.target.value)}
                              placeholder="Ketik sumber biaya (mis. BPJS / BNN / Gratis)..."
                              className={`${INPUT_CLASS} ${
                                isRegistrationLocked
                                  ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                                  : ''
                              }`}
                            />
                          )}
                        </>
                      );
                    })()}
                  </div>

                  {/* 6) Nomor Rekam Medis (Otomatis per Bulan / Manual Bebas Edit) */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                      <label htmlFor="m-rm" className="text-xs font-semibold text-slate-700">
                        6. NOMOR REKAM MEDIS
                      </label>
                      {!isRegistrationLocked && (
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={handleRegenerateRm}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition ${
                              !isRmManual
                                ? 'bg-[#6AAE1F] text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <RefreshCw className="w-2.5 h-2.5" />
                            <span>Otomatis</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetRmMode('MANUAL')}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition ${
                              isRmManual
                                ? 'bg-[#5E217A] text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Edit3 className="w-2.5 h-2.5" />
                            <span>Manual</span>
                          </button>
                        </div>
                      )}
                    </div>
                    <input
                      id="m-rm"
                      type="text"
                      disabled={isRegistrationLocked}
                      readOnly={!isRegistrationLocked && !isRmManual}
                      value={form['NO REKAM MEDIS']}
                      onChange={(e) => {
                        if (!isRmManual) return;
                        updateField('NO REKAM MEDIS', e.target.value);
                      }}
                      placeholder="NAI/L/1226/01"
                      className={`${INPUT_CLASS} font-mono font-semibold tabular-nums ${
                        isRegistrationLocked
                          ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                          : !isRmManual
                            ? 'bg-[#F7F9F2] border-[#8CC63F]/60 text-[#3E1252] cursor-default'
                            : 'bg-white border-[#5E217A]/50 text-[#5E217A] focus:ring-[#5E217A]'
                      }`}
                    />
                    {!isRegistrationLocked && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        {isRmManual
                          ? 'Mode Manual: nomor bebas diedit dan tidak akan tertimpa otomatis.'
                          : 'Mode Otomatis: berurutan per bulan dan otomatis reset ke 01 saat ganti bulan.'}
                      </p>
                    )}
                  </div>

                  {/* 7) Penjelasan Dari Grup (WhatsApp) */}
                  <div className="lg:col-span-2">
                    <label htmlFor="m-penjelasan-grup" className={LABEL_CLASS}>
                      7. PENJELASAN DARI GRUP{' '}
                      <span className="text-slate-500 font-normal">
                        (keterangan awal dari grup WhatsApp Yayasan)
                      </span>
                    </label>
                    <textarea
                      id="m-penjelasan-grup"
                      rows={3}
                      disabled={isRegistrationLocked}
                      value={form['PENJELASAN DARI GRUP']}
                      onChange={(e) => updateField('PENJELASAN DARI GRUP', e.target.value, e.target)}
                      placeholder="Tuliskan keterangan dari grup WhatsApp mengenai klien baru ini..."
                      className={`${INPUT_CLASS} ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>
                </div>

                {/* WAJIB: Tombol Hijau Besar #8CC63F Simpan Registrasi & Kirim Notifikasi di bawah Bagian 1 Registrasi */}
                <div className="pt-2 space-y-1.5 text-center sm:text-left">
                  <button
                    type="button"
                    disabled={isSubmitting || isStepSyncing}
                    onClick={() => void handleQuickSaveRegistration()}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-sm transition disabled:opacity-60 min-h-[48px]"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Menyimpan Registrasi...</span>
                      </>
                    ) : (
                      <>
                        <Bell className="w-4 h-4" />
                        <span>Simpan Registrasi &amp; Kirim Notifikasi</span>
                      </>
                    )}
                  </button>
                  <p className="text-xs text-slate-500 text-center">
                    Kirim ke Konselor yang dipilih
                  </p>
                </div>
              </section>
            )}

            {/* BAGIAN 2: KONSELOR */}
            {(isSuperAdmin || activeTab === 2) && !isConfirmingSubmit && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h4 className="text-sm font-bold text-[#3E1252]">
                    {isEditingAsAsisten
                      ? '1. Asisten Konselor'
                      : isSuperAdmin
                        ? '2. Konselor'
                        : '1. Konselor'}
                  </h4>
                  <span className="text-[11px] font-medium text-slate-500">
                    {isEditingAsAsisten
                      ? 'Asisten konselor (terkunci), PJ penjemputan & kepulangan'
                      : 'Konselor, PJ penjemputan & kepulangan'}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* 1) Jika Asisten: tampilkan HANYA Asisten Konselor (otomatis & terkunci). Jika Konselor/Admin: tampilkan HANYA Nama Konselor */}
                  {isEditingAsAsisten ? (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label htmlFor="m-asst" className="text-xs font-semibold text-slate-700">
                          1. ASISTEN KONSELOR
                        </label>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                          <Lock className="w-3 h-3" />
                          <span>Dikunci · Pilihan Konselor</span>
                        </span>
                      </div>
                      <input
                        id="m-asst"
                        type="text"
                        disabled
                        value={resolvedLockedAsstName}
                        placeholder="Otomatis terisi sesuai pilihan Konselor"
                        title="Nama Asisten Konselor otomatis mengikuti pilihan Konselor dan terkunci."
                        className={`${INPUT_CLASS} bg-slate-100 text-slate-600 cursor-not-allowed`}
                      />
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label htmlFor="m-konselor" className="text-xs font-semibold text-slate-700">
                          1. NAMA KONSELOR
                        </label>
                        {isKonselorLocked && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                            <Lock className="w-3 h-3" />
                            <span>Dikunci · Pilihan Admin</span>
                          </span>
                        )}
                      </div>
                      <OptionPickerField
                        id="m-konselor"
                        disabled={isKonselorLocked}
                        value={form['NAMA KONSELOR']}
                        options={konselorList}
                        onChange={(val, el) =>
                          updateField(
                            'NAMA KONSELOR',
                            val,
                            el instanceof HTMLInputElement ? el : undefined
                          )
                        }
                        placeholder={
                          isKonselorLocked
                            ? 'Otomatis sesuai pilihan Master Admin'
                            : 'Pilih nama konselor'
                        }
                        customPlaceholder="Ketik nama konselor"
                        title={
                          isKonselorLocked
                            ? 'Nama Konselor mengikuti Registrasi dan hanya dapat diubah oleh Master Admin.'
                            : undefined
                        }
                        className={`${INPUT_CLASS} ${
                          isKonselorLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>
                  )}

                  {/* 2) PJ Penjemputan 1 */}
                  <div>
                    <label htmlFor="m-pj-1" className={LABEL_CLASS}>
                      2. PJ PENJEMPUTAN 1
                    </label>
                    <OptionPickerField
                      id="m-pj-1"
                      value={pj1}
                      options={pjList}
                      onChange={(val, el) =>
                        handleUpdatePjSlot(
                          1,
                          val,
                          el instanceof HTMLInputElement ? el : undefined
                        )
                      }
                      placeholder="Pilih PJ Penjemputan 1"
                      customPlaceholder="Ketik nama PJ Penjemputan 1"
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* 3) PJ Penjemputan 2 */}
                  <div>
                    <label htmlFor="m-pj-2" className={LABEL_CLASS}>
                      3. PJ PENJEMPUTAN 2
                    </label>
                    <OptionPickerField
                      id="m-pj-2"
                      value={pj2}
                      options={pjList}
                      onChange={(val, el) =>
                        handleUpdatePjSlot(
                          2,
                          val,
                          el instanceof HTMLInputElement ? el : undefined
                        )
                      }
                      placeholder="Opsional: Pilih PJ Penjemputan 2"
                      customPlaceholder="Ketik nama PJ Penjemputan 2"
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* 4) Koneksi dengan PJ */}
                  <div>
                    <label htmlFor="m-koneksi" className={LABEL_CLASS}>
                      4. KONEKSI DENGAN PJ
                    </label>
                    <OptionPickerField
                      id="m-koneksi"
                      value={form['KONEKSI DENGAN PJ']}
                      options={['Terhubung', 'Terkendala', 'Belum']}
                      onChange={(val, el) =>
                        updateField(
                          'KONEKSI DENGAN PJ',
                          val,
                          el instanceof HTMLInputElement ? el : undefined
                        )
                      }
                      placeholder="Pilih koneksi dengan PJ"
                      customPlaceholder="Ketik keterangan koneksi"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </section>
            )}

            {/* BAGIAN 3: IDENTITAS KLIEN (TANPA FOTO) */}
            {(isSuperAdmin || activeTab === 3) && !isConfirmingSubmit && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h4 className="text-sm font-bold text-[#3E1252]">
                    {isSuperAdmin ? '3. Identitas' : '2. Identitas'}
                  </h4>
                  <span className="text-[11px] font-medium text-slate-500">
                    Data KTP, kependudukan &amp; kontak keluarga
                  </span>
                </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1) Nama Sesuai KTP */}
                <div className="lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label htmlFor="m-nama" className="text-xs font-semibold text-slate-700">
                      1. NAMA SESUAI KTP (NAMA RESMI) <span className="text-rose-600">*</span>{' '}
                      <span className="text-slate-500 font-normal">
                        (jika sama dengan Nama Sementara Admin, biarkan saja; Nama Sementara tetap tersimpan sebagai riwayat awal)
                      </span>
                    </label>
                    {form['NAMA SEMENTARA'] && (
                      <span className="text-[11px] font-medium text-slate-500">
                        Nama Sementara Admin: <strong>{form['NAMA SEMENTARA']}</strong>
                      </span>
                    )}
                  </div>
                  <input
                    id="m-nama"
                    type="text"
                    required
                    value={form['NAMA LENGKAP']}
                    onChange={(e) => updateField('NAMA LENGKAP', e.target.value, e.target)}
                    placeholder="Nama lengkap sesuai KTP"
                    className={`${INPUT_CLASS} ${
                      fieldErrors['NAMA LENGKAP'] ? 'border-rose-500 ring-2 ring-rose-500/20' : ''
                    }`}
                  />
                  {fieldErrors['NAMA LENGKAP'] && (
                    <p className="text-xs text-rose-600 mt-1">{fieldErrors['NAMA LENGKAP']}</p>
                  )}
                </div>

                {/* 2) Jenis Perawatan */}
                <div>
                  <label htmlFor="m-jenis-perawatan" className={LABEL_CLASS}>
                    2. JENIS PERAWATAN
                  </label>
                  <select
                    id="m-jenis-perawatan"
                    value={form['JENIS PERAWATAN']}
                    onChange={(e) => updateField('JENIS PERAWATAN', e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">-- Pilih Jenis Perawatan --</option>
                    {form['JENIS PERAWATAN'] &&
                      !JENIS_PERAWATAN_OPTIONS.includes(
                        form['JENIS PERAWATAN'] as (typeof JENIS_PERAWATAN_OPTIONS)[number]
                      ) && (
                        <option value={form['JENIS PERAWATAN']}>{form['JENIS PERAWATAN']}</option>
                      )}
                    {JENIS_PERAWATAN_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3) TAT */}
                <div>
                  <label htmlFor="m-tat" className={LABEL_CLASS}>
                    3. TAT / TAT MEDIS
                  </label>
                  <select
                    id="m-tat"
                    value={form['TAT / TAT MEDIS']}
                    onChange={(e) => updateField('TAT / TAT MEDIS', e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">-- Pilih TAT --</option>
                    {form['TAT / TAT MEDIS'] &&
                      !TAT_OPTIONS.includes(
                        form['TAT / TAT MEDIS'] as (typeof TAT_OPTIONS)[number]
                      ) && <option value={form['TAT / TAT MEDIS']}>{form['TAT / TAT MEDIS']}</option>}
                    {TAT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="m-rekom" className={LABEL_CLASS}>
                    NOMOR REKOM <span className="text-slate-500 font-normal">(jika ada)</span>
                  </label>
                  <input
                    id="m-rekom"
                    type="text"
                    value={form['NOMOR REKOM']}
                    onChange={(e) => updateField('NOMOR REKOM', e.target.value)}
                    placeholder="Nomor surat rekomendasi"
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                {/* 4) NIK (16 digit, bisa dikosongi, max 16 digit) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="m-nik" className="text-xs font-semibold text-slate-700">
                      4. NIK <span className="text-slate-500 font-normal">(opsional, 16 digit)</span>
                    </label>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        String(form['NIK'] || '').length > 0 &&
                        String(form['NIK'] || '').length !== 16
                          ? 'text-rose-600 font-semibold'
                          : 'text-slate-500'
                      }`}
                    >
                      {String(form['NIK'] || '').length}/16 digit
                    </span>
                  </div>
                  <input
                    id="m-nik"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    value={form['NIK']}
                    onChange={(e) => updateField('NIK', e.target.value)}
                    placeholder="16 digit NIK (atau kosongkan)"
                    className={`${INPUT_CLASS} font-mono tabular-nums ${
                      fieldErrors['NIK'] ? 'border-rose-500 ring-2 ring-rose-500/20' : ''
                    }`}
                  />
                  {fieldErrors['NIK'] && (
                    <p className="text-xs text-rose-600 mt-1">{fieldErrors['NIK']}</p>
                  )}
                </div>

                {/* 5) Ibu */}
                <div>
                  <label htmlFor="m-ibu" className={LABEL_CLASS}>
                    5. NAMA IBU
                  </label>
                  <input
                    id="m-ibu"
                    type="text"
                    value={form['NAMA IBU']}
                    onChange={(e) => updateField('NAMA IBU', e.target.value, e.target)}
                    placeholder="Nama ibu kandung"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* 6) Ayah */}
                <div>
                  <label htmlFor="m-ayah" className={LABEL_CLASS}>
                    6. NAMA AYAH
                  </label>
                  <input
                    id="m-ayah"
                    type="text"
                    value={form['NAMA AYAH']}
                    onChange={(e) => updateField('NAMA AYAH', e.target.value, e.target)}
                    placeholder="Nama ayah kandung"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* 7) Tempat Lahir */}
                <div>
                  <label htmlFor="m-tempat-lahir" className={LABEL_CLASS}>
                    7. TEMPAT LAHIR
                  </label>
                  <input
                    id="m-tempat-lahir"
                    type="text"
                    value={form['TEMPAT LAHIR']}
                    onChange={(e) => updateField('TEMPAT LAHIR', e.target.value, e.target)}
                    placeholder="Kota/Kabupaten lahir"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* 8) Tanggal Lahir */}
                <div>
                  <label htmlFor="m-tgl-lahir" className={LABEL_CLASS}>
                    8. TANGGAL LAHIR
                  </label>
                  <input
                    id="m-tgl-lahir"
                    type="date"
                    value={form['TANGGAL LAHIR']}
                    onChange={(e) => updateField('TANGGAL LAHIR', e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                {/* 9) Umur Otomatis */}
                <div>
                  <label htmlFor="m-umur" className={LABEL_CLASS}>
                    9. UMUR <span className="text-slate-500 font-normal">(otomatis terisi)</span>
                  </label>
                  <input
                    id="m-umur"
                    type="text"
                    value={String(form['UMUR'])}
                    onChange={(e) => updateField('UMUR', e.target.value, e.target)}
                    placeholder="Otomatis dari tgl lahir"
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                {/* 10) Status Menikah */}
                <div>
                  <label htmlFor="m-status-menikah" className={LABEL_CLASS}>
                    10. STATUS MENIKAH
                  </label>
                  <select
                    id="m-status-menikah"
                    value={form['STATUS MENIKAH']}
                    onChange={(e) => updateField('STATUS MENIKAH', e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">-- Pilih Status --</option>
                    {form['STATUS MENIKAH'] &&
                      !STATUS_MENIKAH_OPTIONS.includes(
                        form['STATUS MENIKAH'] as (typeof STATUS_MENIKAH_OPTIONS)[number]
                      ) && <option value={form['STATUS MENIKAH']}>{form['STATUS MENIKAH']}</option>}
                    {STATUS_MENIKAH_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 11) Pendidikan Terakhir */}
                <div>
                  <label htmlFor="m-pendidikan" className={LABEL_CLASS}>
                    11. PENDIDIKAN TERAKHIR
                  </label>
                  <input
                    id="m-pendidikan"
                    type="text"
                    value={form['PENDIDIKAN TERAKHIR']}
                    onChange={(e) => updateField('PENDIDIKAN TERAKHIR', e.target.value, e.target)}
                    placeholder="SD / SMP / SMA / S1"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* 12) Pekerjaan */}
                <div>
                  <label htmlFor="m-pekerjaan" className={LABEL_CLASS}>
                    12. PEKERJAAN
                  </label>
                  <input
                    id="m-pekerjaan"
                    type="text"
                    value={form['PEKERJAAN']}
                    onChange={(e) => updateField('PEKERJAAN', e.target.value, e.target)}
                    placeholder="Wiraswasta / Karyawan / Pelajar"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* 13) Gol. Darah */}
                <div>
                  <label htmlFor="m-gol-darah" className={LABEL_CLASS}>
                    13. GOL. DARAH
                  </label>
                  <select
                    id="m-gol-darah"
                    value={form['GOL. DARAH']}
                    onChange={(e) => updateField('GOL. DARAH', e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">-- Pilih Gol. Darah --</option>
                    {form['GOL. DARAH'] &&
                      !['A', 'B', 'AB', 'O'].includes(form['GOL. DARAH']) && (
                        <option value={form['GOL. DARAH']}>{form['GOL. DARAH']}</option>
                      )}
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="AB">AB</option>
                    <option value="O">O</option>
                  </select>
                </div>

                {/* 14) Agama */}
                <div>
                  <label htmlFor="m-agama" className={LABEL_CLASS}>
                    14. AGAMA
                  </label>
                  <input
                    id="m-agama"
                    type="text"
                    value={form['AGAMA']}
                    onChange={(e) => updateField('AGAMA', e.target.value, e.target)}
                    placeholder="Islam / Kristen / Katolik / Hindu / Buddha"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* 15) Suku */}
                <div>
                  <label htmlFor="m-suku" className={LABEL_CLASS}>
                    15. SUKU
                  </label>
                  <input
                    id="m-suku"
                    type="text"
                    value={form['SUKU']}
                    onChange={(e) => updateField('SUKU', e.target.value, e.target)}
                    placeholder="Jawa / Madura / Sunda / dll"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* 16) Nama Keluarga yang Bisa Dihubungi beserta No HP */}
                <div className="sm:col-span-2 lg:col-span-3 p-4 bg-[#F7F9F2] border border-[#8CC63F]/50 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="block text-xs font-bold text-[#3E1252]">
                        16. NAMA KELUARGA (BS DIHUB) &amp; Nomor Telepon / HP
                      </span>
                      <p className="text-[11px] text-[#558e16]">
                        Nama keluarga dan hubungan disimpan di kolom{' '}
                        <strong>NAMA KELUARGA (BS DIHUB)</strong>, sedangkan nomor HP disimpan di kolom{' '}
                        <strong>NO TELEPON/ HP</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddFamilyContact}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-sm transition whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Kontak</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {familyContacts.map((contact, idx) => {
                      const trimmedHub = contact.hubungan.trim();
                      const isKnownHubungan = HUBUNGAN_KELUARGA_OPTIONS.includes(
                        trimmedHub as (typeof HUBUNGAN_KELUARGA_OPTIONS)[number]
                      );
                      const isLainnyaHubungan =
                        Boolean(customHubunganIdx[idx]) || (Boolean(trimmedHub) && !isKnownHubungan);

                      return (
                        <div
                          key={idx}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start bg-white p-3 rounded-xl border border-[#8CC63F]/40"
                        >
                          <div className="sm:col-span-4">
                            <label
                              htmlFor={`m-kel-nama-${idx}`}
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Kontak {idx + 1}: Nama Keluarga
                            </label>
                            <input
                              id={`m-kel-nama-${idx}`}
                              type="text"
                              value={contact.nama}
                              onChange={(e) =>
                                handleUpdateFamilyContact(idx, 'nama', e.target.value, e.target)
                              }
                              placeholder="Contoh: Siti Aminah"
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                            />
                          </div>

                          <div className="sm:col-span-4">
                            <label
                              htmlFor={`m-kel-hub-${idx}`}
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              Hubungan
                            </label>
                            <select
                              id={`m-kel-hub-${idx}`}
                              value={isLainnyaHubungan ? '__LAINNYA__' : contact.hubungan}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '__LAINNYA__') {
                                  setCustomHubunganIdx((prev) => ({ ...prev, [idx]: true }));
                                  if (isKnownHubungan) {
                                    handleUpdateFamilyContact(idx, 'hubungan', '');
                                  }
                                } else {
                                  setCustomHubunganIdx((prev) => {
                                    const copy = { ...prev };
                                    delete copy[idx];
                                    return copy;
                                  });
                                  handleUpdateFamilyContact(idx, 'hubungan', val);
                                }
                              }}
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                            >
                              <option value="">-- Pilih Hubungan --</option>
                              {HUBUNGAN_KELUARGA_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                              <option value="__LAINNYA__">Lainnya (Ketik Sendiri)</option>
                            </select>
                            {isLainnyaHubungan && (
                              <input
                                id={`m-kel-hub-custom-${idx}`}
                                type="text"
                                value={contact.hubungan}
                                onChange={(e) =>
                                  handleUpdateFamilyContact(idx, 'hubungan', e.target.value, e.target)
                                }
                                placeholder="Ketik hubungan (mis. Paman / Bibi / Teman)"
                                className="mt-1.5 w-full px-3 py-2 text-xs border border-nawasena-300 rounded-lg bg-nawasena-50/40 focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                              />
                            )}
                          </div>

                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`m-kel-telp-${idx}`}
                              className="block text-[11px] font-semibold text-slate-700 mb-1"
                            >
                              No. Telepon / HP
                            </label>
                            <input
                              id={`m-kel-telp-${idx}`}
                              type="tel"
                              value={contact.telp}
                              onChange={(e) =>
                                handleUpdateFamilyContact(idx, 'telp', e.target.value)
                              }
                              placeholder="0812xxxxxxxx"
                              className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-nawasena-500"
                            />
                          </div>

                          <div className="sm:col-span-1 flex justify-end sm:pt-5">
                            <button
                              type="button"
                              onClick={() => handleRemoveFamilyContact(idx)}
                              title="Hapus Kontak"
                              aria-label={`Hapus kontak ${idx + 1}`}
                              className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {familyContacts.some((c) => c.nama.trim() || c.hubungan.trim() || c.telp.trim()) && (
                    <div className="px-3 py-2 rounded-lg bg-white border border-[#8CC63F]/40 text-xs text-slate-900 space-y-1">
                      <div className="text-[11px] font-bold text-[#3E1252]">
                        Ringkasan Kontak Terhubung:
                      </div>
                      {familyContacts
                        .filter((c) => c.nama.trim() || c.hubungan.trim() || c.telp.trim())
                        .map((c, idx) => (
                          <div key={idx} className="font-medium">
                            {idx + 1}. <strong>{c.nama.trim() || 'Keluarga'}</strong>
                            {c.hubungan.trim() ? ` (${c.hubungan.trim()})` : ''}
                            {c.telp.trim() ? (
                              <>
                                {' '}
                                — <span className="font-mono tabular-nums">{c.telp.trim()}</span>
                              </>
                            ) : null}
                          </div>
                        ))}
                      <div className="pt-1 border-t border-slate-100 text-[11px] text-[#437012] space-y-0.5">
                        <div>
                          Kolom <strong>NAMA KELUARGA (BS DIHUB)</strong>:{' '}
                          <span className="font-semibold text-slate-900">
                            {formatFamilyContactsNamesOnly(familyContacts) || '-'}
                          </span>
                        </div>
                        <div>
                          Kolom <strong>NO TELEPON/ HP</strong>:{' '}
                          <span className="font-mono font-semibold tabular-nums">
                            {extractPhonesFromFamilyContacts(familyContacts) ||
                              String(form['NO TELEPON/ HP'] || '').trim() ||
                              '-'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              </section>
            )}

            {/* BAGIAN 4: ALAMAT KLIEN (TANPA FOTO) */}
            {(isSuperAdmin || activeTab === 4) && !isConfirmingSubmit && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h4 className="text-sm font-bold text-[#3E1252]">
                    {isSuperAdmin ? '4. Alamat' : '3. Alamat'}
                  </h4>
                  <span className="text-[11px] font-medium text-slate-500">
                    Alamat domisili klien
                  </span>
                </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="lg:col-span-2">
                  <label htmlFor="m-jalan" className={LABEL_CLASS}>
                    1. JL – RT/RW
                  </label>
                  <input
                    id="m-jalan"
                    type="text"
                    value={form['JL/DESA - RT/RW']}
                    onChange={(e) => updateField('JL/DESA - RT/RW', e.target.value, e.target)}
                    placeholder="Jl. Contoh No. 123, RT 01 / RW 02"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="m-desa" className={LABEL_CLASS}>
                    2. DESA/KELURAHAN
                  </label>
                  <input
                    id="m-desa"
                    type="text"
                    value={form['DESA/KELURAHAN']}
                    onChange={(e) => updateField('DESA/KELURAHAN', e.target.value, e.target)}
                    placeholder="Nama Desa / Kelurahan"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="m-kecamatan" className={LABEL_CLASS}>
                    3. KECAMATAN
                  </label>
                  <input
                    id="m-kecamatan"
                    type="text"
                    value={form['KECAMATAN']}
                    onChange={(e) => updateField('KECAMATAN', e.target.value, e.target)}
                    placeholder="Nama Kecamatan"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="m-kabupaten" className={LABEL_CLASS}>
                    4. KABUPATEN
                  </label>
                  <input
                    id="m-kabupaten"
                    type="text"
                    value={form['KABUPATEN']}
                    onChange={(e) => updateField('KABUPATEN', e.target.value, e.target)}
                    placeholder="Nama Kabupaten / Kota"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="m-provinsi" className={LABEL_CLASS}>
                    5. PROVINSI
                  </label>
                  <input
                    id="m-provinsi"
                    type="text"
                    value={form['PROVINSI']}
                    onChange={(e) => updateField('PROVINSI', e.target.value, e.target)}
                    placeholder="Jawa Timur"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="lg:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="m-alamat-rumah" className="text-xs font-semibold text-slate-700">
                      6. ALAMAT RUMAH{' '}
                      <span className="text-slate-500 font-normal">
                        (terisi otomatis dari isian alamat di atas)
                      </span>
                    </label>
                    {isAlamatManual && (
                      <button
                        type="button"
                        onClick={handleRegenerateAlamatRumah}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Auto Susun Ulang</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="m-alamat-rumah"
                    type="text"
                    value={form['ALAMAT RUMAH']}
                    onChange={(e) => updateField('ALAMAT RUMAH', e.target.value, e.target)}
                    placeholder="Terisi otomatis berdasarkan Jalan/RT-RW, Desa, Kecamatan, Kabupaten, Provinsi"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              </section>
            )}

            {/* BAGIAN 5: RIWAYAT & FOTO (SEMUA UPLOAD FOTO KLIEN, KTP, KK HANYA DI SINI) */}
            {(isSuperAdmin || activeTab === 5) && !isConfirmingSubmit && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-6 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h4 className="text-sm font-bold text-[#3E1252]">
                    {isSuperAdmin ? '5. Riwayat & Foto' : '4. Riwayat & Foto'}
                  </h4>
                  <span className="text-[11px] font-medium text-slate-500">
                    Riwayat kesehatan, zat &amp; semua dokumen foto
                  </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="m-usia-zat" className={LABEL_CLASS}>
                      USIA PERTAMA KALI MENGGUNAKAN
                    </label>
                    <input
                      id="m-usia-zat"
                      type="text"
                      value={form['USIA PERTAMA KALI MENGGUNAKAN']}
                      onChange={(e) =>
                        updateField('USIA PERTAMA KALI MENGGUNAKAN', e.target.value, e.target)
                      }
                      placeholder="Contoh: 17 Tahun"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label htmlFor="m-penyakit" className={LABEL_CLASS}>
                      RIWAYAT KESEHATAN PENYAKIT
                    </label>
                    <input
                      id="m-penyakit"
                      type="text"
                      value={form['RIWAYAT KESEHATAN PENYAKIT']}
                      onChange={(e) =>
                        updateField('RIWAYAT KESEHATAN PENYAKIT', e.target.value, e.target)
                      }
                      placeholder="Asma / Maag / Tidak Ada"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Jenis Zat */}
                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-nawasena-700 mb-3">
                    Jenis Zat yang Digunakan
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {SUBSTANCE_KEYS.map((key) => {
                      const checked = form[key] === 'Ya';
                      return (
                        <label
                          key={key}
                          className={`flex items-center justify-between gap-2 p-2.5 border rounded-xl cursor-pointer transition ${
                            checked
                              ? 'border-nawasena-600 bg-nawasena-50 text-nawasena-900'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span className="text-xs font-semibold">{key}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => updateField(key, e.target.checked ? 'Ya' : 'Tidak')}
                            className="w-4 h-4 text-nawasena-600 rounded focus:ring-nawasena-500"
                          />
                        </label>
                      );
                    })}
                  </div>

                  <div className="mt-3">
                    <label htmlFor="m-ket-zat-lain" className={LABEL_CLASS}>
                      KETERANGAN ZAT LAIN-LAIN
                    </label>
                    <input
                      id="m-ket-zat-lain"
                      type="text"
                      value={form['KETERANGAN ZAT LAIN-LAIN']}
                      onChange={(e) =>
                        updateField('KETERANGAN ZAT LAIN-LAIN', e.target.value, e.target)
                      }
                      placeholder="Contoh: Alkohol, Obat-obatan daftar G, Lem"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Riwayat Perawatan */}
                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-nawasena-700 mb-3">
                    Riwayat Perawatan
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="m-rawat-inap" className={LABEL_CLASS}>
                        RAWAT INAP
                      </label>
                      <select
                        id="m-rawat-inap"
                        value={form['RAWAT INAP']}
                        onChange={(e) => updateField('RAWAT INAP', e.target.value)}
                        className={INPUT_CLASS}
                      >
                        <option value="Tidak">Tidak</option>
                        <option value="Ya">Ya</option>
                      </select>
                    </div>

                    {form['RAWAT INAP'] === 'Ya' && (() => {
                      const currentInap = String(form['TEMPAT REHABILITASI (INAP)'] || '').trim();
                      const selectInapVal =
                        currentInap === 'Nawasena Arsa Indonesia'
                          ? 'Nawasena Arsa Indonesia'
                          : inapCustomSelected || currentInap !== ''
                            ? 'Lain-lain'
                            : '';
                      return (
                        <div className="sm:col-span-2 space-y-2">
                          <label htmlFor="m-tempat-inap-select" className={LABEL_CLASS}>
                            TEMPAT REHABILITASI (INAP)
                          </label>
                          <select
                            id="m-tempat-inap-select"
                            value={selectInapVal}
                            onChange={(e) => {
                              const picked = e.target.value;
                              if (picked === 'Nawasena Arsa Indonesia') {
                                setInapCustomSelected(false);
                                updateField('TEMPAT REHABILITASI (INAP)', 'Nawasena Arsa Indonesia');
                              } else if (picked === 'Lain-lain') {
                                setInapCustomSelected(true);
                                if (currentInap === 'Nawasena Arsa Indonesia') {
                                  updateField('TEMPAT REHABILITASI (INAP)', '');
                                }
                              } else {
                                setInapCustomSelected(false);
                                updateField('TEMPAT REHABILITASI (INAP)', '');
                              }
                            }}
                            className={INPUT_CLASS}
                          >
                            <option value="">-- Pilih Tempat Rehabilitasi (Inap) --</option>
                            <option value="Nawasena Arsa Indonesia">Nawasena Arsa Indonesia</option>
                            <option value="Lain-lain">Lain-lain (Isi Manual)</option>
                          </select>

                          {selectInapVal === 'Lain-lain' && (
                            <input
                              id="m-tempat-inap"
                              type="text"
                              value={form['TEMPAT REHABILITASI (INAP)']}
                              onChange={(e) =>
                                updateField('TEMPAT REHABILITASI (INAP)', e.target.value, e.target)
                              }
                              placeholder="Ketik nama yayasan / tempat rehabilitasi rawat inap..."
                              className={INPUT_CLASS}
                            />
                          )}
                        </div>
                      );
                    })()}

                    <div>
                      <label htmlFor="m-rawat-jalan" className={LABEL_CLASS}>
                        RAWAT JALAN
                      </label>
                      <select
                        id="m-rawat-jalan"
                        value={form['RAWAT JALAN']}
                        onChange={(e) => updateField('RAWAT JALAN', e.target.value)}
                        className={INPUT_CLASS}
                      >
                        <option value="Tidak">Tidak</option>
                        <option value="Ya">Ya</option>
                      </select>
                    </div>

                    {form['RAWAT JALAN'] === 'Ya' && (() => {
                      const currentJalan = String(form['TEMPAT REHABILITASI (JALAN)'] || '').trim();
                      const selectJalanVal =
                        currentJalan === 'Nawasena Arsa Indonesia'
                          ? 'Nawasena Arsa Indonesia'
                          : jalanCustomSelected || currentJalan !== ''
                            ? 'Lain-lain'
                            : '';
                      return (
                        <div className="sm:col-span-2 space-y-2">
                          <label htmlFor="m-tempat-jalan-select" className={LABEL_CLASS}>
                            TEMPAT REHABILITASI (JALAN)
                          </label>
                          <select
                            id="m-tempat-jalan-select"
                            value={selectJalanVal}
                            onChange={(e) => {
                              const picked = e.target.value;
                              if (picked === 'Nawasena Arsa Indonesia') {
                                setJalanCustomSelected(false);
                                updateField('TEMPAT REHABILITASI (JALAN)', 'Nawasena Arsa Indonesia');
                              } else if (picked === 'Lain-lain') {
                                setJalanCustomSelected(true);
                                if (currentJalan === 'Nawasena Arsa Indonesia') {
                                  updateField('TEMPAT REHABILITASI (JALAN)', '');
                                }
                              } else {
                                setJalanCustomSelected(false);
                                updateField('TEMPAT REHABILITASI (JALAN)', '');
                              }
                            }}
                            className={INPUT_CLASS}
                          >
                            <option value="">-- Pilih Tempat Rehabilitasi (Jalan) --</option>
                            <option value="Nawasena Arsa Indonesia">Nawasena Arsa Indonesia</option>
                            <option value="Lain-lain">Lain-lain (Isi Manual)</option>
                          </select>

                          {selectJalanVal === 'Lain-lain' && (
                            <input
                              id="m-tempat-jalan"
                              type="text"
                              value={form['TEMPAT REHABILITASI (JALAN)']}
                              onChange={(e) =>
                                updateField('TEMPAT REHABILITASI (JALAN)', e.target.value, e.target)
                              }
                              placeholder="Ketik nama yayasan / tempat rehabilitasi rawat jalan..."
                              className={INPUT_CLASS}
                            />
                          )}
                        </div>
                      );
                    })()}

                    <div>
                      <label htmlFor="m-baru" className={LABEL_CLASS}>
                        BARU
                      </label>
                      <select
                        id="m-baru"
                        value={form['BARU']}
                        onChange={(e) => updateField('BARU', e.target.value)}
                        className={INPUT_CLASS}
                      >
                        <option value="Tidak">Tidak</option>
                        <option value="Ya">Ya</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="m-rawat-ulang" className={LABEL_CLASS}>
                        RAWAT ULANG
                      </label>
                      <select
                        id="m-rawat-ulang"
                        value={form['RAWAT ULANG']}
                        onChange={(e) => updateField('RAWAT ULANG', e.target.value)}
                        className={INPUT_CLASS}
                      >
                        <option value="Tidak">Tidak</option>
                        <option value="Ya">Ya</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="m-lama-sebelumnya" className={LABEL_CLASS}>
                        LAMA PERAWATAN SEBELUMNYA
                      </label>
                      <input
                        id="m-lama-sebelumnya"
                        type="text"
                        value={form['LAMA PERAWATAN SEBELUMNYA']}
                        onChange={(e) =>
                          updateField('LAMA PERAWATAN SEBELUMNYA', e.target.value, e.target)
                        }
                        placeholder="Contoh: 2 Bulan"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="m-ket-perawatan" className={LABEL_CLASS}>
                        KETERANGAN PERAWATAN
                      </label>
                      <input
                        id="m-ket-perawatan"
                        type="text"
                        value={form['KETERANGAN PERAWATAN']}
                        onChange={(e) =>
                          updateField('KETERANGAN PERAWATAN', e.target.value, e.target)
                        }
                        placeholder="Catatan klinis / rencana perawatan"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label htmlFor="m-nama-tempat-sebelumnya" className={LABEL_CLASS}>
                        NAMA TEMPAT PERAWATAN SEBELUMNYA
                      </label>
                      <input
                        id="m-nama-tempat-sebelumnya"
                        type="text"
                        value={form['NAMA TEMPAT PERAWATAN SEBELUMNYA']}
                        onChange={(e) =>
                          updateField('NAMA TEMPAT PERAWATAN SEBELUMNYA', e.target.value, e.target)
                        }
                        placeholder="Nama fasilitas sebelumnya"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {/* Semua Upload Foto & Dokumen Hanya Di Bagian Riwayat & Foto (3 Variabel Terpisah) */}
                <div className="pt-4 border-t border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#3E1252]">
                        Foto Dokumentasi Klien &amp; Dokumen Identitas (3 Field Terpisah)
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Seluruh unggahan <strong>Foto Klien</strong> (Kedatangan, Konseling, Kepulangan), <strong>Foto KTP</strong>, dan <strong>Foto KK</strong> dikelola terpisah hanya di bagian ini.
                      </p>
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-[#437012] bg-[#F7F9F2] border border-[#8CC63F] px-2.5 py-0.5 rounded-md tabular-nums">
                      {[...photoSlots, ...docPhotoSlots].filter((s) =>
                        Boolean(s.photoData || s.existingUrl.trim())
                      ).length}
                      /5 Berkas Terlampir
                    </span>
                  </div>

                  {/* Ringkasan Status 3 Variabel Terpisah */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                    <div className="rounded-xl border border-[#8CC63F]/50 bg-[#F7F9F2] px-3 py-2">
                      <span className="block font-bold text-[#437012]">1. fotoKlien</span>
                      <span className="font-mono text-slate-600 truncate block">
                        ID: {fileIdFotoKlien || (fotoKlien ? 'Siap Upload' : 'Kosong')}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#5E217A]/30 bg-white px-3 py-2">
                      <span className="block font-bold text-[#3E1252]">2. fotoKTP</span>
                      <span className="font-mono text-slate-600 truncate block">
                        ID: {fileIdFotoKTP || (fotoKTP ? 'Siap Upload' : 'Kosong')}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#5E217A]/30 bg-white px-3 py-2">
                      <span className="block font-bold text-[#3E1252]">3. fotoKK</span>
                      <span className="font-mono text-slate-600 truncate block">
                        ID: {fileIdFotoKK || (fotoKK ? 'Siap Upload' : 'Kosong')}
                      </span>
                    </div>
                  </div>

                  {/* 1. Foto Klien */}
                  <div className="p-4 bg-[#F7F9F2] border border-[#8CC63F]/40 rounded-xl space-y-3">
                    <h5 className="text-xs font-bold text-slate-900">
                      1. Foto Klien (Kedatangan · Konseling · Kepulangan)
                    </h5>
                    <div className="space-y-3">
                      {photoSlots.map((slot) => {
                        const titleMap: Record<string, string> = {
                          datang: 'FOTO KEDATANGAN',
                          konseling: 'FOTO KONSELING',
                          pulang: 'FOTO KEPULANGAN',
                        };
                        const subtitleMap: Record<string, string> = {
                          datang: 'Dokumentasi foto saat klien tiba di yayasan.',
                          konseling: 'Foto proses asesmen / konseling klien.',
                          pulang: 'Foto dokumentasi saat klien dipulangkan.',
                        };
                        return renderClientPhotoCard(slot, {
                          idPrefix: 'riwayat',
                          badgeText: 'FOTO KLIEN',
                          accent: 'green',
                          title: titleMap[slot.category] || 'FOTO KLIEN',
                          subtitle: subtitleMap[slot.category],
                          allowUpload:
                            slot.category === 'pulang' ? !isDischargedLocked || isSuperAdmin : true,
                          showUrlInput:
                            slot.category === 'pulang' ? !isDischargedLocked || isSuperAdmin : true,
                        });
                      })}
                    </div>
                  </div>

                  {/* 2. Foto KTP & 3. Foto KK */}
                  <div className="p-4 bg-[#F7F9F2] border border-[#5E217A]/25 rounded-xl space-y-3">
                    <h5 className="text-xs font-bold text-[#3E1252]">
                      2. Foto KTP &amp; 3. Foto KK (Terpisah)
                    </h5>
                    <div className="space-y-3">
                      {docPhotoSlots.map((slot) =>
                        renderClientPhotoCard(slot, {
                          idPrefix: 'riwayat-doc',
                          badgeText: slot.category === 'ktp' ? 'FOTO KTP' : 'FOTO KK',
                          accent: 'purple',
                          title:
                            slot.category === 'ktp'
                              ? 'Foto KTP / SIM / PASPOR'
                              : 'Foto KK (Kartu Keluarga)',
                          subtitle:
                            'Otomatis dikompres maks. 1200px (kualitas 70%) agar tulisan jelas terbaca.',
                          allowUpload: true,
                          showUrlInput: true,
                        })
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

              </div>

              {/* Panel Tips Kanan Khusus Laptop Mode Konselor */}
              {!isSuperAdmin && !isConfirmingSubmit && (() => {
                const activeStepInfo =
                  KONSELOR_STEPS.find((s) => s.tabId === activeTab) || KONSELOR_STEPS[0];
                return (
                  <aside className="hidden lg:block lg:col-span-4 rounded-2xl border border-[#8CC63F]/50 bg-white p-4 space-y-3 sticky top-0 shadow-xs">
                    <div className="flex items-center gap-2 text-[#3E1252] border-b border-slate-100 pb-2.5">
                      <Info className="w-4 h-4 text-[#5E217A] shrink-0" />
                      <h4 className="text-xs font-bold uppercase tracking-wider">
                        Tips
                      </h4>
                    </div>
                    <p className="text-xs font-semibold text-slate-900">
                      {activeStepInfo.tipTitle}
                    </p>
                    <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                      {activeStepInfo.tips.map((tip, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#6AAE1F] shrink-0" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </aside>
                );
              })()}
            </div>

            {/* Panel Konfirmasi Penyimpanan Akhir (Langkah Terakhir) */}
            {isConfirmingSubmit && (
              <div className="rounded-2xl border-2 border-nawasena-600 bg-nawasena-50/60 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-nawasena-600 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">
                      {isEditMode
                        ? 'Konfirmasi Simpan Perubahan Data Klien'
                        : 'Konfirmasi Penyimpanan Data Catatan Kedatangan'}
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Periksa kembali ringkasan data berikut sebelum dikirim dan disimpan permanen ke Google Spreadsheet.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-white rounded-xl border border-nawasena-200 p-4 text-xs">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">Nama Sesuai KTP</span>
                    <span className="font-bold text-slate-900">
                      {form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '-'}
                    </span>
                    {form['NAMA SEMENTARA'] &&
                      form['NAMA SEMENTARA'] !== form['NAMA LENGKAP'] && (
                        <span className="block text-[11px] text-slate-500 mt-0.5">
                          Nama Sementara Admin: {form['NAMA SEMENTARA']}
                        </span>
                      )}
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">No. Rekam Medis</span>
                    <span className="font-mono font-semibold text-nawasena-700 tabular-nums">
                      {form['NO REKAM MEDIS'] || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">Tanggal Kedatangan</span>
                    <span className="font-medium text-slate-800">
                      {form['TANGGAL KEDATANGAN'] || '-'} {form['BULAN'] ? `(${form['BULAN']})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">Sumber & Perawatan</span>
                    <span className="font-medium text-slate-800">
                      {form['SUMBER PASIEN'] || '-'} · {form['JENIS PERAWATAN'] || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">Alamat Domisili</span>
                    <span className="font-medium text-slate-800">
                      {[form['JL/DESA - RT/RW'], form['DESA/KELURAHAN'], form['KECAMATAN'], form['KABUPATEN']]
                        .map((v) => String(v || '').trim())
                        .filter(Boolean)
                        .join(', ') || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">
                      {isEditingAsAsisten ? 'Asisten Konselor & PJ Penjemput' : 'Konselor & PJ Penjemput'}
                    </span>
                    <span className="font-medium text-slate-800">
                      {(isEditingAsAsisten ? resolvedLockedAsstName : form['NAMA KONSELOR']) || '-'} /{' '}
                      {form['PJ PENJEMPUTAN'] || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">Kepulangan & Riwayat Zat</span>
                    <span className="font-medium text-slate-800">
                      {form['STATUS KEPULANGAN'] ? `${form['STATUS KEPULANGAN']} · ` : ''}
                      {form['TANGGAL KEPULANGAN'] || 'Belum pulang'} ·{' '}
                      {SUBSTANCE_KEYS.filter((k) => form[k] === 'Ya').join(', ') || 'Tidak ada zat dicentang'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">Foto & Dokumen Klien</span>
                    <span className="font-medium text-slate-800">
                      {(() => {
                        const attached = [...photoSlots, ...docPhotoSlots].filter((s) =>
                          Boolean(s.photoData || s.existingUrl.trim())
                        );
                        if (attached.length === 0) return 'Belum ada foto / dokumen';
                        return `${attached.length} berkas (${attached
                          .map((s) => getPhotoCategoryLabel(s.category).replace(/^Foto\s+/i, ''))
                          .join(', ')})`;
                      })()}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setIsConfirmingSubmit(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition disabled:opacity-50"
                  >
                    Kembali Periksa Data
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || isCompressing}
                    onClick={() => void handleConfirmSaveToServer()}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Menyimpan ke Spreadsheet...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>
                          {isEditMode
                            ? 'Ya, Simpan Perubahan ke Spreadsheet'
                            : 'Ya, Simpan Data ke Spreadsheet'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Modal Footer Controls */}
            {!isConfirmingSubmit && (
              <div className="pt-4 border-t border-slate-200">
                {isSuperAdmin ? (
                  <div className="space-y-2">
                    {stepSavedTime && (
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#437012] bg-[#eef6df] px-3 py-1.5 rounded-lg w-fit">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#6AAE1F] shrink-0" />
                        <span>{stepSavedTime}</span>
                      </div>
                    )}
                    {/* HP Footer: Simpan Draf + Simpan Semua */}
                    <div className="flex sm:hidden items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isSubmitting || isStepSyncing}
                        onClick={() => persistDraftNow(1, 'Draf tersimpan di perangkat')}
                        className="flex-1 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition disabled:opacity-60"
                      >
                        Simpan Draf
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting || isStepSyncing || isCompressing}
                        onClick={openConfirmPanel}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-sm transition disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        <span>Simpan Semua</span>
                      </button>
                    </div>
                    {/* Laptop Footer: Batal + Simpan Semua */}
                    <div className="hidden sm:flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        disabled={isSubmitting || isStepSyncing}
                        onClick={onClose}
                        className="min-h-[44px] px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition disabled:opacity-60"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting || isStepSyncing || isCompressing}
                        onClick={openConfirmPanel}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-sm transition disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        <span>Simpan Semua</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-between items-center gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSubmitting || isStepSyncing || activeTab <= 2}
                        onClick={() => void handleNavigateToStep((activeTab - 1) as FormTabId)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition disabled:opacity-40"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Sebelumnya</span>
                      </button>
                      {stepSavedTime && (
                        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#437012] bg-[#eef6df] px-2.5 py-1 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#6AAE1F] shrink-0" />
                          <span>{stepSavedTime}</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting || isStepSyncing || isCompressing}
                      onClick={() => {
                        if (activeTab < 5) {
                          void handleNavigateToStep((activeTab + 1) as FormTabId);
                        } else {
                          void handleSaveKonselorSingleRequest();
                        }
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-sm transition disabled:opacity-60"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Menyimpan...</span>
                        </>
                      ) : activeTab < 5 ? (
                        <>
                          <span>Selanjutnya</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          <span>Simpan</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
