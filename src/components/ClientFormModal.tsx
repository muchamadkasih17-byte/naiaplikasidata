import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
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
  PHOTO_CATEGORY_OPTIONS,
  PhotoCategory,
  PhotoUploadItem,
  SECTION_METADATA,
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
  formatClientPhotosString,
  formatFamilyContactsNamesOnly,
  formatIndonesianName,
  formatIndonesianSentence,
  formatIndonesianTitle,
  formatInputWithCursor,
  formatPjPenjemputanPair,
  generateNextClientNumbers,
  generateNoRekamMedis,
  getClientDisplayName,
  getClientNoRaw,
  getClientPhotoByCategory,
  getClientPhotoRaw,
  getMonthNameFromDate,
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
  DrivePhotoItem,
  fetchDrivePhotosFromGas,
  PostClientResponse,
  saveClient,
} from '../services/api';
import { ClientAvatar } from './ClientAvatar';
import { StaffMember } from './StaffSettingsView';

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
  onClose: () => void;
  onStepSynced?: () => void;
  onSuccess: (
    savedName: string,
    isEdit?: boolean,
    photoWarning?: string,
    customSuccessMessage?: string
  ) => void;
}

const INPUT_CLASS =
  'w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500';

const LABEL_CLASS = 'block text-xs font-semibold text-slate-700 mb-1';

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

function getTodayIsoDate(): string {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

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
  onNotifyClientDischarged,
  onUndoClientDischarge,
  onClose,
  onStepSynced,
  onSuccess,
}) => {
  const isEditMode = Boolean(editingClient);
  const isSuperAdmin = Boolean(loggedInStaff?.roles.masterAdmin);
  const isRegistrationLocked = !isSuperAdmin;
  const isKonselorLocked = !isSuperAdmin;
  const draftStorageKey = useMemo(() => getDraftStorageKey(editingClient), [editingClient]);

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStepSyncing, setIsStepSyncing] = useState(false);
  const [isConfirmingSubmit, setIsConfirmingSubmit] = useState(false);
  const [isConfirmingDischarge, setIsConfirmingDischarge] = useState(false);
  const [isConfirmingUndoDischarge, setIsConfirmingUndoDischarge] = useState(false);
  const [dischargeDateInput, setDischargeDateInput] = useState(() => getTodayIsoDate());
  const [dischargeJmlPulangInput, setDischargeJmlPulangInput] = useState('');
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
  const hasNotifiedDischargeRef = useRef(false);
  const deletedPhotoUrlsRef = useRef<string[]>([]);
  const isCompressing =
    photoSlots.some((s) => s.isCompressing) || docPhotoSlots.some((s) => s.isCompressing);
  const photoSlotsDraftSignature = [...photoSlots, ...docPhotoSlots]
    .map((s) => `${s.category}|${s.existingUrl}`)
    .join('||');

  const assignedKonselorName = String(
    form['NAMA KONSELOR'] || editingClient?.['NAMA KONSELOR'] || ''
  ).trim();
  const isAssignedKonselor = Boolean(
    loggedInStaff &&
      assignedKonselorName &&
      loggedInStaff.name.trim().toLowerCase() === assignedKonselorName.toLowerCase()
  );
  const isAsstLocked = !isSuperAdmin && Boolean(assignedKonselorName) && !isAssignedKonselor;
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
      localStorage.setItem(draftStorageKey, JSON.stringify(draft));
      if (statusLabel !== false) {
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        setStepSavedTime(statusLabel || `Tersimpan otomatis pukul ${hh}:${mm}:${ss}`);
      }
    } catch {
      // Abaikan jika localStorage penuh/tidak tersedia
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
  };

  // Sinkronkan state formulir setiap kali modal dibuka atau berganti mode (Tambah / Edit)
  useEffect(() => {
    if (!isOpen) {
      hasInitializedRef.current = false;
      return;
    }

    let restored = false;
    try {
      const rawDraft = localStorage.getItem(draftStorageKey);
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
          const safeTab: FormTabId = tabVal >= 1 && tabVal <= 5 ? tabVal : 1;
          setActiveTab(safeTab);
          stepHistoryRef.current = Array.from(
            { length: safeTab },
            (_, idx) => (idx + 1) as FormTabId
          );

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
        setIsRmManual(Boolean(rmStr && !/^NAI\/(L|P)\/\d{4}\/\d+/i.test(rmStr)));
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
      const startTab: FormTabId =
        initialTab && initialTab >= 1 && initialTab <= 5
          ? initialTab
          : !isSuperAdmin
            ? 2
            : 1;
      setActiveTab(startTab);
      stepHistoryRef.current = [startTab];
      setDraftNotice(null);
      setPhotoSlots(buildFixedPhotoSlots(editingClient));
      setDocPhotoSlots(buildDocumentPhotoSlots(editingClient));
    }

    setErrorMsg(null);
    setStepSyncWarning(null);
    setFieldErrors({});
    setInapCustomSelected(false);
    setJalanCustomSelected(false);
    setOpenDrivePickerSlotId(null);
    setDrivePhotosError(null);
    setIsConfirmingSubmit(false);
    setIsConfirmingDischarge(false);
    setIsConfirmingUndoDischarge(false);
    const todayIso = getTodayIsoDate();
    setDischargeDateInput(todayIso);
    const arrivalRaw = toDateInputValue(
      editingClient ? getTanggalKedatanganRaw(editingClient) : ''
    );
    const initDays = arrivalRaw ? calculateDaysBetween(arrivalRaw, todayIso) : null;
    const autoLamaOnInit =
      initDays !== null
        ? `${initDays} Hari`
        : String(editingClient?.['LAMA PERAWATAN'] || '').trim();
    setDischargeJmlPulangInput(
      String(editingClient?.['JML PULANG'] || '').trim() || autoLamaOnInit
    );
    setStepSavedTime(null);
    setClearingSlotId(null);
    deletedPhotoUrlsRef.current = [];
    hasNotifiedDischargeRef.current = false;
    hasInitializedRef.current = true;
  }, [isOpen, editingClient, initialTab, draftStorageKey, isEditMode, isSuperAdmin]);

  // Daftarkan handler tombol Back / gestur geser HP saat modal formulir terbuka
  useEffect(() => {
    if (!isOpen || !onRegisterBackHandler) return;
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
      const hist = stepHistoryRef.current;
      if (hist.length > 1) {
        hist.pop();
        const prevTab = hist[hist.length - 1];
        persistDraftNowRef.current(prevTab, false);
        setActiveTab(prevTab);
        return true;
      }
      if (activeTabRef.current > 1) {
        const prevTab = (activeTabRef.current - 1) as FormTabId;
        stepHistoryRef.current = [prevTab];
        persistDraftNowRef.current(prevTab, false);
        setActiveTab(prevTab);
        return true;
      }
      onCloseRef.current();
      return true;
    };
    onRegisterBackHandler(handleBack);
    return () => onRegisterBackHandler(null);
  }, [isOpen, onRegisterBackHandler]);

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
  const asstList = useMemo(
    () => staffMembers.filter((s) => s.roles.asst).map((s) => s.name),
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
    if (isKonselorLocked && key === 'NAMA KONSELOR') {
      return;
    }
    if (isAsstLocked && key === 'ASST. KONSELOR') {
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
      setIsRmManual(Boolean(nextValue.trim()));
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
      const curRm = String(prev['NO REKAM MEDIS'] || '').trim();
      if (/\/(L|P)\//i.test(curRm)) {
        next['NO REKAM MEDIS'] = curRm.replace(/\/(L|P)\//i, `/${nextGender}/`);
      } else if (curRm && /(^|[-_/])(L|P)([-_/]|$)/i.test(curRm)) {
        next['NO REKAM MEDIS'] = curRm.replace(/(^|[-_/])(L|P)([-_/]|$)/i, `$1${nextGender}$3`);
      } else {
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
      }
      return next;
    });
  };

  const handleRegenerateRm = () => {
    setIsRmManual(false);
    const autoRm = generateNoRekamMedis(
      form['TANGGAL KEDATANGAN'],
      genderCode,
      existingClients,
      editingClient
    );
    if (autoRm) {
      setForm((prev) => ({ ...prev, 'NO REKAM MEDIS': autoRm }));
    }
  };

  const handleSlotExistingUrlChange = (slotId: string, url: string) => {
    const targetSlot =
      photoSlots.find((s) => s.id === slotId) || docPhotoSlots.find((s) => s.id === slotId);
    if (targetSlot) {
      const meta = getPhotoCategoryMeta(targetSlot.category);
      setForm((prev) => ({ ...prev, [meta.columnKey]: url }));
    }
    setPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, existingUrl: url } : s))
    );
    setDocPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, existingUrl: url } : s))
    );
  };

  const extractDriveFileIdFromUrl = (rawUrl: string): string => {
    const text = String(rawUrl || '').trim();
    if (!text) return '';
    const matchPath = text.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/i);
    if (matchPath?.[1]) return matchPath[1];
    const matchQuery = text.match(/[?&]id=([a-zA-Z0-9_-]{10,})/i);
    if (matchQuery?.[1]) return matchQuery[1];
    return '';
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
    const oldDriveId = extractDriveFileIdFromUrl(oldUrl);

    setForm((prev) => ({ ...prev, [meta.columnKey]: '' }));
    setPhotoSlots((prev) =>
      prev.map((s) =>
        s.id === slotId ? { ...s, photoData: null, existingUrl: '', error: null } : s
      )
    );
    setDocPhotoSlots((prev) =>
      prev.map((s) =>
        s.id === slotId ? { ...s, photoData: null, existingUrl: '', error: null } : s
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

    if (!oldUrl || !/^https?:\/\//i.test(oldUrl)) {
      return;
    }

    if (!deletedPhotoUrlsRef.current.includes(oldUrl)) {
      deletedPhotoUrlsRef.current.push(oldUrl);
    }

    const hasServerRow = Boolean(
      editingClient?._rowNumber || syncedRowNumber || hasCreatedRowInSession || isEditMode
    );
    if (!hasServerRow) {
      return;
    }

    const trimmedName =
      String(
        form['NAMA LENGKAP'] ||
          form['NAMA SEMENTARA'] ||
          editingClient?.['NAMA LENGKAP'] ||
          editingClient?.['NAMA SEMENTARA'] ||
          ''
      ).trim() || 'Klien';

    setClearingSlotId(slotId);
    setStepSyncWarning(null);
    try {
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

      if (res.trashSupported !== true) {
        setStepSyncWarning(
          `Tautan ${meta.columnKey} dihapus dari Spreadsheet, namun Code.gs di Google Apps Script belum versi terbaru untuk menghapus file di Google Drive. Perbarui Code.gs & Deploy Versi Baru.`
        );
      } else if (Array.isArray(res.driveTrashErrors) && res.driveTrashErrors.length > 0) {
        applySlotUploadError(
          slotId,
          `Tautan dihapus dari Spreadsheet, namun gagal menghapus file di Google Drive: ${res.driveTrashErrors.join('; ')}`
        );
      } else {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const driveSuffix = (res.deletedDriveCount ?? 0) > 0 ? ' & Google Drive' : '';
        setStepSavedTime(
          `${meta.columnKey} dihapus dari Spreadsheet${driveSuffix} pukul ${hh}:${mm}:${ss}`
        );
      }
      onStepSynced?.();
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

  const handlePickDrivePhoto = (slotId: string, item: DrivePhotoItem) => {
    const targetSlot =
      photoSlots.find((s) => s.id === slotId) || docPhotoSlots.find((s) => s.id === slotId);
    if (targetSlot) {
      const meta = getPhotoCategoryMeta(targetSlot.category);
      setForm((prev) => ({ ...prev, [meta.columnKey]: item.url }));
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

    const isImageFile =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|avif|jfif)$/i.test(file.name);

    if (!isImageFile) {
      setTargetSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? { ...s, error: 'Harap pilih file gambar yang valid (JPG, PNG, atau WebP).' }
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
      // Fitur 4: Dokumen KTP/KK dikompres maks lebar/tinggi 1200px, kualitas JPEG 70% agar tulisan tetap jelas terbaca
      const compressed = isDocSlot
        ? await compressImageOnCanvas(file, 1200, 0.7, 420)
        : await compressImageOnCanvas(file, 800, 0.82, 300);
      setTargetSlots((prev) =>
        prev.map((s) =>
          s.id === slotId ? { ...s, photoData: compressed, isCompressing: false } : s
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses gambar.';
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
      setIsRmManual(Boolean(rmStr && !/^NAI\/(L|P)\/\d{4}\/\d+/i.test(rmStr)));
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
    setIsConfirmingDischarge(false);
    const resetTab: FormTabId =
      initialTab && initialTab >= 1 && initialTab <= 5
        ? initialTab
        : !isSuperAdmin
          ? 2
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
    const resolvedNamaSementara =
      String(form['NAMA SEMENTARA'] || editingClient?.['NAMA SEMENTARA'] || trimmedName).trim();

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
      'NAMA KONSELOR': isKonselorLocked
        ? String(editingClient?.['NAMA KONSELOR'] ?? form['NAMA KONSELOR'] ?? '').trim()
        : String(form['NAMA KONSELOR'] || '').trim(),
      'ASST. KONSELOR': isAsstLocked
        ? String(editingClient?.['ASST. KONSELOR'] ?? form['ASST. KONSELOR'] ?? '').trim()
        : String(form['ASST. KONSELOR'] || '').trim(),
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
      folderId: DEFAULT_DRIVE_FOLDER_ID,
      driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
      skipResequence: options?.skipResequence,
      lockKonselorForStaff: !isSuperAdmin,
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
    setErrorMsg(null);
    setStepSyncWarning(null);
    setIsConfirmingSubmit(false);
    setIsConfirmingDischarge(false);

    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();
    if (!trimmedName) {
      persistDraftNow(
        nextTab,
        'Draf tersimpan di perangkat (isi Nama Sementara di Registrasi atau Nama Sesuai KTP untuk sinkron otomatis ke Sheet)'
      );
      pushStepToHistory(nextTab);
      setActiveTab(nextTab);
      return;
    }

    persistDraftNow(nextTab, false);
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
        nextTab,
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
        pushStepToHistory(nextTab);
        setActiveTab(nextTab);
      }
    }
  };

  const validateBeforeSave = (): boolean => {
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();
    if (!trimmedName) {
      setFieldErrors({
        'NAMA LENGKAP': 'Nama Sementara (Registrasi) atau Nama Sesuai KTP wajib diisi sebelum menyimpan.',
      });
      const targetTab: 1 | 3 = isSuperAdmin ? 1 : 3;
      if (activeTab !== targetTab) {
        pushStepToHistory(targetTab);
        setActiveTab(targetTab);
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
      if (activeTab !== 3) {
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

  const openConfirmPanel = () => {
    setErrorMsg(null);
    setIsConfirmingDischarge(false);
    if (!validateBeforeSave()) return;
    persistDraftNow(activeTab);
    onPushBackHistory?.();
    setIsConfirmingSubmit(true);
  };

  const handleRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab < 5) {
      void handleNavigateToStep((activeTab + 1) as FormTabId);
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

  const handleQuickSaveRegistration = async () => {
    if (!isSuperAdmin) return;
    setErrorMsg(null);
    setStepSyncWarning(null);
    if (!validateBeforeSave()) return;
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();

    setIsSubmitting(true);
    try {
      const payload = buildClientPayload(trimmedName, false, { skipResequence: true });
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

      const finalRes = await saveClient(
        buildClientPayload(trimmedName, false, {
          skipResequence: false,
          overrideRowNumber: savedRow,
          forceUpdate: Boolean(savedRow || hasCreatedRowInSession || isEditMode),
          overrideUrls: photoSync.updatedUrls,
        })
      );

      if (!isEditMode) {
        onRecordCreatedByMe?.({
          rowNumber: savedRow,
          noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
          namaLengkap: trimmedName,
        });
      }
      maybeNotifyCounselorAfterSave(trimmedName, savedRow);
      clearDraftStorage();
      onSuccess(trimmedName, isEditMode, finalRes.warning || undefined);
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

  const emitClientDischargeNotification = (
    payload: ClientPostPayload,
    savedRowNumber?: number | null
  ) => {
    if (hasNotifiedDischargeRef.current) return;
    const isNowDischarged =
      String(payload['STATUS KEPULANGAN'] || '').trim().toUpperCase() === 'DIPULANGKAN' ||
      Boolean(toDateInputValue(payload['TANGGAL KEPULANGAN']));
    if (!isNowDischarged) return;

    const wasAlreadyDischarged = isClientDischarged(editingClient);
    if (wasAlreadyDischarged) return;

    hasNotifiedDischargeRef.current = true;
    const arrivalDate = toDateInputValue(payload['TANGGAL KEDATANGAN'] || form['TANGGAL KEDATANGAN']);
    const pulangDate = toDateInputValue(payload['TANGGAL KEPULANGAN']);
    const days =
      arrivalDate && pulangDate ? calculateDaysBetween(arrivalDate, pulangDate) : null;
    const lamaPerawatan =
      String(payload['LAMA PERAWATAN'] || '').trim() ||
      (days !== null ? `${days} Hari` : '');
    const status23Hari =
      String(payload['23 HARI'] || '').trim() ||
      (arrivalDate && pulangDate ? calculate23HariStatus(arrivalDate, pulangDate) : '');
    const clientName =
      String(payload['NAMA LENGKAP'] || payload['NAMA SEMENTARA'] || '').trim();
    const actorName =
      String(payload.dischargedByName || loggedInStaff?.name || form['NAMA KONSELOR'] || 'Konselor').trim();

    onNotifyClientDischarged?.({
      client: editingClient
        ? { ...editingClient, ...payload }
        : (payload as ClientRecord),
      clientName,
      noRekamMedis: String(payload['NO REKAM MEDIS'] || form['NO REKAM MEDIS'] || '').trim(),
      tanggalKedatangan: arrivalDate,
      tanggalKepulangan: pulangDate,
      lamaPerawatan,
      actualDays: days,
      status23Hari,
      rowNumber:
        typeof savedRowNumber === 'number' && savedRowNumber >= 2
          ? savedRowNumber
          : editingClient?._rowNumber,
      dischargedById: String(payload.dischargedById || loggedInStaff?.id || '').trim(),
      dischargedByName: actorName,
    });
  };

  const openQuickDischargePanel = (toggle = false) => {
    if (isDischargedLocked) return;
    setErrorMsg(null);
    setIsConfirmingSubmit(false);
    setIsConfirmingDischarge((prev) => {
      const nextOpen = toggle ? !prev : true;
      if (nextOpen) {
        const cleanDate =
          toDateInputValue(form['TANGGAL KEPULANGAN']) ||
          toDateInputValue(dischargeDateInput) ||
          getTodayIsoDate();
        setDischargeDateInput(cleanDate);
        const days = form['TANGGAL KEDATANGAN']
          ? calculateDaysBetween(form['TANGGAL KEDATANGAN'], cleanDate)
          : null;
        const autoLama =
          days !== null ? `${days} Hari` : String(form['LAMA PERAWATAN'] || '').trim();
        setDischargeJmlPulangInput(autoLama || String(form['JML PULANG'] || '').trim());
        window.requestAnimationFrame(() => {
          formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }
      return nextOpen;
    });
  };

  const handleConfirmDischarge = async () => {
    if (isDischargedLocked) return;
    setErrorMsg(null);
    setStepSyncWarning(null);
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();
    if (!trimmedName) {
      setErrorMsg('Nama klien wajib terisi sebelum memulangkan klien.');
      return;
    }
    const cleanDate = toDateInputValue(dischargeDateInput) || getTodayIsoDate();
    const arrivalDate = form['TANGGAL KEDATANGAN'];
    const days = arrivalDate ? calculateDaysBetween(arrivalDate, cleanDate) : null;
    const nextLama = days !== null ? `${days} Hari` : String(form['LAMA PERAWATAN'] || '').trim();
    const next23Hari =
      arrivalDate && cleanDate
        ? calculate23HariStatus(arrivalDate, cleanDate)
        : '';
    const nextJmlPulang = dischargeJmlPulangInput.trim() || nextLama;
    const actorName = loggedInStaff?.name || String(form['NAMA KONSELOR'] || 'Konselor');

    setIsSubmitting(true);
    try {
      const photoSync = await uploadPendingPhotosSequentially(trimmedName);
      if (photoSync.failedErrors.length > 0) {
        setErrorMsg(
          `Foto gagal diunggah ke Google Drive sebelum memulangkan klien: ${photoSync.failedErrors.join(' | ')}`
        );
        return;
      }

      const basePayload = buildClientPayload(trimmedName, false, {
        overrideRowNumber: photoSync.rowNumber,
        forceUpdate: Boolean(photoSync.rowNumber || hasCreatedRowInSession || isEditMode),
        overrideUrls: photoSync.updatedUrls,
      });
      const dischargePayload: ClientPostPayload = {
        ...basePayload,
        'TANGGAL KEPULANGAN': cleanDate,
        'LAMA PERAWATAN': nextLama,
        '23 HARI': next23Hari,
        'JML PULANG': nextJmlPulang,
        'STATUS KEPULANGAN': 'DIPULANGKAN',
        dischargedById: loggedInStaff?.id,
        dischargedByName: actorName,
      };
      const res = await saveClient(dischargePayload);
      emitClientDischargeNotification(dischargePayload, res.rowNumber);
      const serverPhotoWarnings = Array.isArray(res.photoErrors)
        ? res.photoErrors.filter(Boolean)
        : [];
      const photoWarning =
        serverPhotoWarnings.length > 0
          ? `Klien "${trimmedName}" berhasil dipulangkan (${cleanDate}), namun foto gagal diunggah: ${serverPhotoWarnings.join('; ')}.`
          : res.warning || undefined;
      const dischargeSuccessMsg = isSuperAdmin
        ? `Klien "${trimmedName}" berhasil dipulangkan (${cleanDate}).`
        : `Klien "${trimmedName}" berhasil dipulangkan (${cleanDate}) & notifikasi umpan balik dikirim ke Master Admin.`;
      clearDraftStorage();
      setIsConfirmingDischarge(false);
      onSuccess(trimmedName, true, photoWarning, dischargeSuccessMsg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan status kepulangan klien ke Google Spreadsheet.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmUndoDischarge = async () => {
    if (!isEditMode || !isDischargedLocked) return;
    setErrorMsg(null);
    setStepSyncWarning(null);
    const trimmedName = String(form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '').trim();
    if (!trimmedName) {
      setErrorMsg('Nama klien tidak ditemukan untuk pembatalan kepulangan.');
      return;
    }

    setIsSubmitting(true);
    try {
      const basePayload = buildClientPayload(trimmedName, false);
      const undoPayload: ClientPostPayload = {
        ...basePayload,
        action: 'update',
        cancelDischarge: true,
        'STATUS KEPULANGAN': '',
        'TANGGAL KEPULANGAN': '',
        '23 HARI': '',
        'LAMA PERAWATAN': '',
        'JML PULANG': '',
      };
      await saveClient(undoPayload);
      if (editingClient) {
        onUndoClientDischarge?.(editingClient);
      }
      setForm((prev) => ({
        ...prev,
        'STATUS KEPULANGAN': '',
        'TANGGAL KEPULANGAN': '',
        '23 HARI': '',
        'LAMA PERAWATAN': '',
        'JML PULANG': '',
      }));
      clearDraftStorage();
      setIsConfirmingUndoDischarge(false);
      onSuccess(
        trimmedName,
        true,
        `Kepulangan klien "${trimmedName}" dibatalkan. Klien dikembalikan ke daftar aktif dirawat.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal membatalkan kepulangan klien di Google Spreadsheet.'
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

      if (hasNewPhotos) {
        const textFirstPayload = buildClientPayload(trimmedName, false, {
          skipResequence: true,
        });
        const textFirstRes = await saveClient(textFirstPayload);
        if (typeof textFirstRes.rowNumber === 'number' && textFirstRes.rowNumber >= 2) {
          activeRowNumber = textFirstRes.rowNumber;
          setSyncedRowNumber(textFirstRes.rowNumber);
        }
        const nextRm = String(form['NO REKAM MEDIS'] || '').trim();
        setHasCreatedRowInSession(true);
        setSyncedOrigRm(nextRm);
        setSyncedOrigNama(trimmedName);

        const photoSync = await uploadPendingPhotosSequentially(trimmedName, activeRowNumber);
        activeRowNumber = photoSync.rowNumber ?? activeRowNumber;
        uploadedUrls = photoSync.updatedUrls;

        if (photoSync.failedErrors.length > 0) {
          setIsConfirmingSubmit(false);
          setErrorMsg(
            `Data teks sudah tersimpan di Spreadsheet, namun upload foto ke Google Drive gagal: ${photoSync.failedErrors.join(' | ')}. Periksa hak akses Editor folder Drive tujuan lalu coba simpan ulang.`
          );
          return;
        }
      }

      const finalPayload = buildClientPayload(trimmedName, false, {
        skipResequence: false,
        overrideRowNumber: activeRowNumber,
        forceUpdate: Boolean(activeRowNumber || hasCreatedRowInSession || isEditMode),
        overrideUrls: uploadedUrls,
      });
      const res = await saveClient(finalPayload);
      const serverPhotoWarnings = Array.isArray(res.photoErrors)
        ? res.photoErrors.filter(Boolean)
        : [];
      const photoWarning =
        serverPhotoWarnings.length > 0
          ? `Peringatan upload foto gagal: ${serverPhotoWarnings.join('; ')}. Data teks tetap tersimpan ke Spreadsheet.`
          : res.warning || undefined;

      const savedRow =
        typeof res.rowNumber === 'number' && res.rowNumber >= 2
          ? res.rowNumber
          : activeRowNumber;

      if (!isEditMode) {
        onRecordCreatedByMe?.({
          rowNumber: savedRow,
          noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
          namaLengkap: trimmedName,
        });
      }
      maybeNotifyCounselorAfterSave(trimmedName, savedRow);
      emitClientDischargeNotification(finalPayload, savedRow);
      clearDraftStorage();
      setIsConfirmingSubmit(false);
      onSuccess(trimmedName, isEditMode, photoWarning);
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
      accent?: 'sky' | 'emerald';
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
    const isEmerald = opts.accent === 'emerald';
    const allowUpload = opts.allowUpload !== false;
    const showUrlInput = opts.showUrlInput !== false;

    return (
      <div
        key={`${opts.idPrefix}-${slot.id}`}
        className={`rounded-xl border bg-white p-3.5 space-y-3 ${
          isEmerald ? 'border-emerald-200' : 'border-sky-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {opts.badgeText && (
                <span
                  className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md tabular-nums ${
                    isEmerald
                      ? 'text-emerald-800 bg-emerald-100'
                      : 'text-sky-800 bg-sky-100'
                  }`}
                >
                  {opts.badgeText}
                </span>
              )}
              <span className="text-xs font-bold text-slate-900">{opts.title}</span>
              <span className="text-[11px] text-slate-500">({labelText})</span>
            </div>
            {opts.subtitle && (
              <p className="text-[11px] text-slate-500 mt-1">{opts.subtitle}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {opts.quickAction && (
              <button
                type="button"
                onClick={opts.quickAction.onClick}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition whitespace-nowrap ${
                  isEmerald
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100'
                }`}
              >
                <span>{opts.quickAction.label}</span>
              </button>
            )}
            {allowUpload && (
              <button
                type="button"
                onClick={() => handleToggleDrivePicker(pickerKey)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-nawasena-50 border border-nawasena-200 text-[11px] font-semibold text-nawasena-800 hover:bg-nawasena-100 transition whitespace-nowrap"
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
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline whitespace-nowrap"
            >
              <span>Folder Drive</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            {allowUpload && (slot.photoData || slot.existingUrl) && (
              <button
                type="button"
                disabled={clearingSlotId === slot.id || isSubmitting || isStepSyncing}
                onClick={() => void handleClearSlotPhoto(slot.id)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 disabled:opacity-50"
              >
                {clearingSlotId === slot.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kosongkan</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {allowUpload && openDrivePickerSlotId === pickerKey && (
          <div className="rounded-xl border border-nawasena-200 bg-nawasena-50/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-nawasena-900">
                Foto di Folder Drive ({meta.columnKey})
              </span>
              <button
                type="button"
                disabled={isLoadingDrivePhotos}
                onClick={() => void loadDrivePhotosList()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isLoadingDrivePhotos ? 'animate-spin' : ''}`}
                />
                <span>Muat Ulang Drive</span>
              </button>
            </div>

            {isLoadingDrivePhotos ? (
              <div className="flex items-center gap-2 py-3 text-xs text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin text-nawasena-600" />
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
                        onClick={() => handlePickDrivePhoto(slot.id, item)}
                        className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-white hover:border-nawasena-500 hover:bg-nawasena-50/40 text-left transition"
                      >
                        <ClientAvatar foto={item.url} name={item.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-slate-900 truncate">
                            {item.name}
                          </p>
                          <p className="text-[10px] font-mono text-nawasena-700 truncate">
                            {item.url}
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
                accept="image/*"
                onChange={(e) => void handleSlotPhotoChange(slot.id, e)}
                className="sr-only"
              />
              <label
                htmlFor={inputId}
                className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-4 text-center cursor-pointer transition ${
                  isEmerald
                    ? 'border-emerald-300 bg-emerald-50/35 hover:border-emerald-600'
                    : 'border-sky-300 bg-sky-50/30 hover:border-nawasena-600'
                }`}
              >
                {slot.isCompressing ? (
                  <>
                    <Loader2 className="w-5 h-5 text-nawasena-600 animate-spin mb-1" />
                    <span className="text-xs font-medium text-slate-700">
                      Mengompres gambar...
                    </span>
                  </>
                ) : (
                  <>
                    <Upload
                      className={`w-5 h-5 mb-1 ${
                        isEmerald ? 'text-emerald-600' : 'text-sky-600'
                      }`}
                    />
                    <span className="text-xs font-semibold text-slate-800">
                      Pilih {meta.columnKey}
                    </span>
                    <span className="text-[11px] text-slate-500 mt-0.5">
                      JPG / PNG / WebP · Maks. 800px
                    </span>
                  </>
                )}
              </label>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
            {slot.photoData ? (
              <div className="flex items-center gap-3">
                <img
                  src={slot.photoData.dataUrl}
                  alt={labelText}
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {slot.photoData.fileName}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {slot.photoData.width}×{slot.photoData.height}px ·{' '}
                    {slot.photoData.compressedSizeKB} KB
                  </p>
                  {allowUpload && (
                    <button
                      type="button"
                      disabled={clearingSlotId === slot.id || isSubmitting || isStepSyncing}
                      onClick={() => void handleClearSlotPhoto(slot.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50"
                    >
                      {clearingSlotId === slot.id ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Menghapus...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus Foto</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ) : slot.existingUrl ? (
              <div className="flex items-center gap-3">
                <ClientAvatar foto={slot.existingUrl} name={labelText} size="md" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {meta.columnKey} tersimpan
                  </p>
                  {slot.existingUrl.startsWith('http') && (
                    <a
                      href={slot.existingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-nawasena-700 hover:underline max-w-full truncate"
                      title={slot.existingUrl}
                    >
                      <span className="truncate">{slot.existingUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                  {allowUpload && (
                    <div>
                      <button
                        type="button"
                        disabled={clearingSlotId === slot.id || isSubmitting || isStepSyncing}
                        onClick={() => void handleClearSlotPhoto(slot.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50"
                      >
                        {clearingSlotId === slot.id ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Menghapus...</span>
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus Tautan</span>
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
              <span className="text-slate-400 font-normal">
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
          {/* Modal Header Nawasena */}
          <div className="px-6 py-4 bg-gradient-to-r from-nawasena-700 to-teal-800 text-white flex justify-between items-center gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                {isEditMode ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <h3 id="modal-form-title" className="text-base font-bold truncate">
                  {isEditMode ? 'Edit Data Klien' : 'Tambah Catatan Kedatangan Klien'}
                </h3>
                <p className="text-xs text-nawasena-100 truncate">
                  {isEditMode && editingClient
                    ? `Memperbarui data: ${getClientDisplayName(editingClient)}${
                        editingClient['NO REKAM MEDIS']
                          ? ` · ${editingClient['NO REKAM MEDIS']}`
                          : ''
                      }`
                    : 'Formulir 5 bagian terintegrasi Google Apps Script'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isEditMode && !isDischargedLocked && (
                <button
                  type="button"
                  disabled={isSubmitting || isStepSyncing}
                  onClick={() => openQuickDischargePanel(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-white rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Pulangkan</span>
                </button>
              )}
              {isDischargedLocked && (
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-emerald-500/25 border border-emerald-300/60 text-white rounded-lg">
                    <Lock className="w-3 h-3" />
                    <span>DIPULANGKAN</span>
                  </span>
                  {isEditMode && (
                    <button
                      type="button"
                      disabled={isSubmitting || isStepSyncing}
                      onClick={() => {
                        setIsConfirmingSubmit(false);
                        setIsConfirmingDischarge(false);
                        setIsConfirmingUndoDischarge((prev) => !prev);
                      }}
                      title="Batalkan kepulangan & kembalikan klien ke daftar aktif"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-white rounded-lg shadow-sm transition disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Batalkan Pulang</span>
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={handleResetForm}
                disabled={isSubmitting}
                title="Reset Form"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/15 hover:bg-white/25 text-white rounded-lg transition disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
              <button
                type="button"
                onClick={() => !isSubmitting && onClose()}
                aria-label="Tutup form"
                className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 5 Step Tabs */}
          <div
            role="tablist"
            aria-label="Bagian Formulir Klien"
            className="grid grid-cols-2 sm:grid-cols-5 border-b border-slate-200 bg-slate-50 text-xs font-semibold"
          >
            {SECTION_METADATA.map((sec) => {
              const isActive = activeTab === sec.id;
              const hasNameError =
                (sec.id === 1 || sec.id === 3) && Boolean(fieldErrors['NAMA LENGKAP']);
              const hasNikError = sec.id === 3 && Boolean(fieldErrors['NIK']);
              const hasErr = hasNameError || hasNikError;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  disabled={isSubmitting || isStepSyncing}
                  onClick={() => void handleNavigateToStep(sec.id)}
                  className={`py-3 px-3 border-b-2 flex items-center justify-center gap-2 transition ${
                    isActive
                      ? 'border-nawasena-600 text-nawasena-700 bg-nawasena-50/60'
                      : hasErr
                        ? 'border-rose-500 text-rose-700 bg-rose-50/70'
                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/60'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 font-mono tabular-nums ${
                      isActive
                        ? 'bg-nawasena-600 text-white'
                        : hasErr
                          ? 'bg-rose-200 text-rose-800'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {sec.id}
                  </span>
                  <span className="truncate">{sec.shortTitle}</span>
                </button>
              );
            })}
          </div>

          <form
            ref={formScrollRef}
            onSubmit={handleRequestConfirm}
            className="p-6 max-h-[75vh] overflow-y-auto space-y-5"
          >
            {draftNotice && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs text-emerald-900">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{draftNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="font-semibold text-emerald-800 hover:text-emerald-950 underline"
                >
                  {isEditMode ? 'Kembalikan Data Asli' : 'Hapus Draf & Mulai Baru'}
                </button>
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

            {/* Panel Pulangkan Klien Langsung (Edit Mode) */}
            {isEditMode && isConfirmingDischarge && (
              <div className="rounded-2xl border-2 border-emerald-600 bg-emerald-50/75 p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <LogOut className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-slate-900">
                        Pulangkan Klien Sekarang
                      </h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Atur tanggal pulang asli untuk klien{' '}
                        <strong>{form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '-'}</strong>. Status langsung menjadi{' '}
                        <strong>DIPULANGKAN</strong> dan <strong>dikunci permanen</strong>. Notifikasi umpan balik kepulangan otomatis dikirim ke Master Admin.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingDischarge(false)}
                    className="p-1 text-slate-500 hover:text-slate-800 rounded-lg"
                    aria-label="Tutup panel pulangkan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(() => {
                  const previewDays = form['TANGGAL KEDATANGAN']
                    ? calculateDaysBetween(form['TANGGAL KEDATANGAN'], dischargeDateInput)
                    : null;
                  const preview23 =
                    form['TANGGAL KEDATANGAN'] && dischargeDateInput
                      ? calculate23HariStatus(form['TANGGAL KEDATANGAN'], dischargeDateInput)
                      : '';
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white rounded-xl border border-emerald-200 p-4 text-xs">
                      <div>
                        <label
                          htmlFor="m-quick-discharge-date"
                          className="block text-[11px] font-semibold text-slate-700 mb-1"
                        >
                          Tanggal Kepulangan
                        </label>
                        <input
                          id="m-quick-discharge-date"
                          type="date"
                          value={dischargeDateInput}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            setDischargeDateInput(nextDate);
                            const nextDays = form['TANGGAL KEDATANGAN']
                              ? calculateDaysBetween(form['TANGGAL KEDATANGAN'], nextDate)
                              : null;
                            setDischargeJmlPulangInput(
                              nextDays !== null
                                ? `${nextDays} Hari`
                                : String(form['LAMA PERAWATAN'] || '').trim()
                            );
                          }}
                          className={`${INPUT_CLASS} font-mono tabular-nums py-1.5`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="m-quick-jml-pulang"
                          className="block text-[11px] font-semibold text-slate-700 mb-1"
                        >
                          JML Pulang <span className="text-slate-400 font-normal">(otomatis)</span>
                        </label>
                        <input
                          id="m-quick-jml-pulang"
                          type="text"
                          value={dischargeJmlPulangInput}
                          onChange={(e) => setDischargeJmlPulangInput(e.target.value)}
                          placeholder="Sama dengan lama perawatan"
                          className={`${INPUT_CLASS} font-mono tabular-nums py-1.5`}
                        />
                      </div>
                      <div>
                        <span className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Lama Perawatan (Otomatis)
                        </span>
                        <span className="inline-block font-bold text-slate-900 text-sm py-1.5">
                          {previewDays !== null ? `${previewDays} Hari` : '-'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Kolom 23 Hari (Otomatis)
                        </span>
                        <span
                          className={`inline-block font-bold text-sm py-1.5 font-mono tabular-nums ${
                            preview23 ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {preview23 ? `${preview23} (Notif < 23 Hari)` : 'Kosong (>= 23 hari · Notif Admin)'}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Upload Foto Kepulangan saat memulangkan klien */}
                {(() => {
                  const pulangSlot = photoSlots.find((s) => s.category === 'pulang');
                  if (!pulangSlot) return null;
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h5 className="text-xs font-bold text-emerald-950">
                          Upload Foto Kepulangan Klien (Opsional / Dokumentasi Pulang)
                        </h5>
                        <span className="text-[11px] text-emerald-800">
                          Tersimpan ke FOTO KEPULANGAN &amp; tampil di Bag. 5 Riwayat &amp; Foto
                        </span>
                      </div>
                      {renderClientPhotoCard(pulangSlot, {
                        idPrefix: 'discharge',
                        badgeText: 'FOTO KEPULANGAN',
                        accent: 'emerald',
                        title: 'FOTO KEPULANGAN',
                        subtitle:
                          'Unggah foto dokumentasi saat klien dipulangkan. Otomatis tersimpan ke Google Drive saat klik "Ya, Pulangkan Klien Sekarang".',
                        allowUpload: !isDischargedLocked,
                        showUrlInput: true,
                      })}
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setIsConfirmingDischarge(false)}
                    className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleConfirmDischarge()}
                    className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memproses Kepulangan...</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="w-4 h-4" />
                        <span>Ya, Pulangkan Klien Sekarang</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Panel Konfirmasi Batalkan Kepulangan / Undo (Edit Mode) */}
            {isEditMode && isDischargedLocked && isConfirmingUndoDischarge && (
              <div className="rounded-2xl border-2 border-amber-500 bg-amber-50/85 p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                      <RotateCcw className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-slate-900">
                        Batalkan Kepulangan &amp; Kembalikan ke Daftar Aktif?
                      </h4>
                      <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                        Status <strong>DIPULANGKAN</strong>, tanggal kepulangan, lama perawatan, dan indikator 23 Hari untuk klien{' '}
                        <strong>{form['NAMA LENGKAP'] || form['NAMA SEMENTARA'] || '-'}</strong> akan dikosongkan sehingga klien masuk kembali ke daftar klien aktif dirawat.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingUndoDischarge(false)}
                    className="p-1 text-slate-500 hover:text-slate-800 rounded-lg"
                    aria-label="Tutup panel batalkan pulang"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setIsConfirmingUndoDischarge(false)}
                    className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition disabled:opacity-50"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleConfirmUndoDischarge()}
                    className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm transition inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Mengembalikan ke Daftar Aktif...</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-4 h-4" />
                        <span>Ya, Batalkan Kepulangan</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 1: REGISTRASI (KHUSUS MASTER ADMIN) */}
            {activeTab === 1 && (
              <div className="space-y-4">
                {isRegistrationLocked ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p>
                      <strong>Hanya untuk Master Admin:</strong> Bagian Registrasi (Nama Sementara, Penjelasan Dari Grup, Tanggal Kedatangan, Asal Kedatangan, Konselor, Sumber Biaya, dan No. Rekam Medis) hanya dapat diisi atau diubah oleh Master Admin dan dikunci bagi Konselor. Silakan lanjut ke bagian <strong>Konselor</strong> untuk mengisi <strong>Nama Sesuai KTP</strong> dan data lengkap klien.
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-nawasena-50 px-4 py-3 text-xs text-nawasena-900">
                    <Info className="w-4 h-4 text-nawasena-700 shrink-0 mt-0.5" />
                    <p>
                      <strong>Registrasi Master Admin:</strong> Isi <strong>Nama Sementara</strong> dan <strong>Penjelasan Dari Grup</strong> sesuai info awal grup WhatsApp. Nama Sementara dikunci bagi Konselor, dan Konselor dapat melengkapi <strong>Nama Sesuai KTP</strong> pada form Konselor/Identitas.
                    </p>
                  </div>
                )}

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

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* 1) Nama Sementara + L/P */}
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label htmlFor="m-reg-nama" className="text-xs font-semibold text-slate-700">
                        1. NAMA SEMENTARA <span className="text-rose-600">*</span>{' '}
                        <span className="text-slate-400 font-normal">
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
                      L/P <span className="text-slate-400 font-normal">(untuk No. RM)</span>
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
                  </div>

                  <div>
                    <label htmlFor="m-bulan" className={LABEL_CLASS}>
                      BULAN{' '}
                      <span className="text-slate-400 font-normal">(otomatis dari tanggal)</span>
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
                      <span className="text-slate-400 font-normal">(pilih staf penerima tugas)</span>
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

                  {/* 6) Nomor Rekam Medis */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="m-rm" className="text-xs font-semibold text-slate-700">
                        6. NOMOR REKAM MEDIS
                      </label>
                      {isRmManual && !isRegistrationLocked && (
                        <button
                          type="button"
                          onClick={handleRegenerateRm}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Auto</span>
                        </button>
                      )}
                    </div>
                    <input
                      id="m-rm"
                      type="text"
                      disabled={isRegistrationLocked}
                      value={form['NO REKAM MEDIS']}
                      onChange={(e) => updateField('NO REKAM MEDIS', e.target.value)}
                      placeholder="NAI/L/1226/01"
                      className={`${INPUT_CLASS} font-mono font-semibold text-nawasena-800 tabular-nums ${
                        isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>

                  {/* 7) Penjelasan Dari Grup (WhatsApp) */}
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label htmlFor="m-penjelasan-grup" className={LABEL_CLASS}>
                      7. PENJELASAN DARI GRUP{' '}
                      <span className="text-slate-400 font-normal">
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

                {/* Tombol Simpan Cepat Registrasi oleh Master Admin */}
                {isSuperAdmin && !isConfirmingSubmit && (
                  <div className="rounded-xl border border-nawasena-200 bg-nawasena-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-nawasena-900">
                      <Bell className="w-4 h-4 text-nawasena-700 shrink-0" />
                      <span>
                        {form['NAMA KONSELOR']
                          ? `Registrasi siap disimpan & notifikasi pengisian data klien akan dikirim ke "${form['NAMA KONSELOR']}".`
                          : 'Pilih Konselor di atas jika ingin mengirim notifikasi tugas pengisian data ke akun staf tersebut.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isSubmitting || isStepSyncing}
                      onClick={() => void handleQuickSaveRegistration()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition whitespace-nowrap disabled:opacity-60"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Menyimpan Registrasi...</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          <span>Simpan Registrasi &amp; Kirim Notifikasi</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: KONSELOR & PENJEMPUTAN */}
            {activeTab === 2 && (
              <div className="space-y-5">
                {/* Fitur 5: Banner Hanya Menampilkan Nama dari Admin (Nama Sementara) + Keterangan Asal Grup WA */}
                <div className="rounded-xl border border-teal-200 bg-nawasena-50/75 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-nawasena-800">
                        Nama dari Admin (Nama Sementara)
                      </span>
                      <p className="text-base font-bold text-slate-900 mt-0.5">
                        {form['NAMA SEMENTARA'] || form['NAMA LENGKAP'] || '-'}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg">
                      <Lock className="w-3 h-3" />
                      <span>Data Awal Admin (Dikunci)</span>
                    </span>
                  </div>

                  <p className="text-xs text-nawasena-900 leading-relaxed">
                    <strong>Keterangan:</strong> Nama sementara ini didapatkan dari data awal di{' '}
                    <strong>grup WhatsApp Yayasan</strong> yang dicatat oleh Admin. Untuk mengisi atau menyesuaikan{' '}
                    <strong>Nama Sesuai KTP</strong>, silakan isi pada langkah <strong>3. Identitas</strong>.
                  </p>

                  {form['PENJELASAN DARI GRUP'] && (
                    <div className="rounded-lg bg-white border border-teal-100 px-3 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-nawasena-800">Penjelasan dari Grup WhatsApp: </span>
                      <span>{form['PENJELASAN DARI GRUP']}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* 1) Nama Konselor (Otomatis dari Registrasi, tidak bisa diubah oleh Staf) */}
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
                    <input
                      id="m-konselor"
                      type="text"
                      list="datalist-konselor"
                      disabled={isKonselorLocked}
                      value={form['NAMA KONSELOR']}
                      onChange={(e) => updateField('NAMA KONSELOR', e.target.value, e.target)}
                      placeholder={
                        isKonselorLocked
                          ? 'Otomatis sesuai pilihan Master Admin'
                          : 'Pilih atau ketik nama konselor'
                      }
                      title={
                        isKonselorLocked
                          ? 'Nama Konselor mengikuti Registrasi dan hanya dapat diubah oleh Master Admin.'
                          : undefined
                      }
                      className={`${INPUT_CLASS} ${
                        isKonselorLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    />
                    {!isKonselorLocked && (
                      <datalist id="datalist-konselor">
                        {konselorList.map((n) => (
                          <option key={n} value={n} />
                        ))}
                      </datalist>
                    )}
                  </div>

                  {/* 2) Asisten Konselor (Hanya Konselor Terpilih atau Master Admin) */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label htmlFor="m-asst" className="text-xs font-semibold text-slate-700">
                        2. ASISTEN KONSELOR{' '}
                        <span className="text-slate-400 font-normal">(opsional)</span>
                      </label>
                      {isAsstLocked && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                          <Lock className="w-3 h-3" />
                          <span>Hanya Konselor Terpilih</span>
                        </span>
                      )}
                    </div>
                    <input
                      id="m-asst"
                      type="text"
                      list="datalist-asst"
                      disabled={isAsstLocked}
                      value={form['ASST. KONSELOR']}
                      onChange={(e) => updateField('ASST. KONSELOR', e.target.value, e.target)}
                      placeholder="Pilih atau ketik asisten konselor (boleh kosong)"
                      title={
                        isAsstLocked
                          ? 'Asisten Konselor hanya dapat dipilih oleh Konselor yang ditunjuk Master Admin.'
                          : undefined
                      }
                      className={`${INPUT_CLASS} ${
                        isAsstLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                      }`}
                    />
                    {!isAsstLocked && (
                      <datalist id="datalist-asst">
                        {asstList.map((n) => (
                          <option key={n} value={n} />
                        ))}
                      </datalist>
                    )}
                  </div>

                  {/* 3) PJ Penjemputan 1 */}
                  <div>
                    <label htmlFor="m-pj-1" className={LABEL_CLASS}>
                      3. PJ PENJEMPUTAN 1
                    </label>
                    <input
                      id="m-pj-1"
                      type="text"
                      list="datalist-pj"
                      value={pj1}
                      onChange={(e) => handleUpdatePjSlot(1, e.target.value, e.target)}
                      placeholder="Pilih atau ketik PJ Penjemputan 1"
                      className={INPUT_CLASS}
                    />
                  </div>

                  {/* 4) PJ Penjemputan 2 */}
                  <div>
                    <label htmlFor="m-pj-2" className={LABEL_CLASS}>
                      4. PJ PENJEMPUTAN 2
                    </label>
                    <input
                      id="m-pj-2"
                      type="text"
                      list="datalist-pj"
                      value={pj2}
                      onChange={(e) => handleUpdatePjSlot(2, e.target.value, e.target)}
                      placeholder="Opsional: PJ Penjemputan 2"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <datalist id="datalist-pj">
                    {pjList.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>

                  {/* 5) Koneksi dengan PJ */}
                  <div>
                    <label htmlFor="m-koneksi" className={LABEL_CLASS}>
                      5. KONEKSI DENGAN PJ
                    </label>
                    <input
                      id="m-koneksi"
                      type="text"
                      list="datalist-koneksi"
                      value={form['KONEKSI DENGAN PJ']}
                      onChange={(e) => updateField('KONEKSI DENGAN PJ', e.target.value, e.target)}
                      placeholder="Terhubung / Terkendala / Belum"
                      className={INPUT_CLASS}
                    />
                    <datalist id="datalist-koneksi">
                      <option value="Terhubung" />
                      <option value="Terkendala" />
                      <option value="Belum" />
                    </datalist>
                  </div>
                </div>

                {/* Data Kepulangan & Jadwal Seharusnya (Fitur 6) */}
                <div className="pt-4 border-t border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-nawasena-700">
                        Informasi Kepulangan &amp; Lama Perawatan
                      </h4>
                      {isDischargedLocked && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-md">
                          <Lock className="w-3 h-3" />
                          <span>STATUS: DIPULANGKAN (DIKUNCI)</span>
                        </span>
                      )}
                    </div>
                    {isEditMode && !isDischargedLocked && (
                      <button
                        type="button"
                        onClick={() => openQuickDischargePanel(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Pulangkan Klien</span>
                      </button>
                    )}
                  </div>

                  {isDischargedLocked && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                      <div className="flex items-start gap-2 flex-1 min-w-[220px]">
                        <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>
                          Klien berstatus <strong>DIPULANGKAN</strong> dan tanggal kepulangan terkunci. Jika salah memencet tombol Pulangkan, klik <strong>Batalkan Kepulangan</strong> untuk mengembalikan ke daftar aktif.
                        </span>
                      </div>
                      {isEditMode && (
                        <button
                          type="button"
                          disabled={isSubmitting || isStepSyncing}
                          onClick={() => {
                            setIsConfirmingSubmit(false);
                            setIsConfirmingDischarge(false);
                            setIsConfirmingUndoDischarge(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition shrink-0 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Batalkan Kepulangan</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label htmlFor="m-tgl-pulang" className={LABEL_CLASS}>
                        TANGGAL KEPULANGAN
                      </label>
                      <input
                        id="m-tgl-pulang"
                        type="date"
                        disabled={isDischargedLocked}
                        value={form['TANGGAL KEPULANGAN']}
                        onChange={(e) => updateField('TANGGAL KEPULANGAN', e.target.value)}
                        className={`${INPUT_CLASS} font-mono tabular-nums ${
                          isDischargedLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>

                    <div>
                      <label htmlFor="m-23hari" className={LABEL_CLASS}>
                        23 HARI <span className="text-slate-400 font-normal">(hitung otomatis)</span>
                      </label>
                      <input
                        id="m-23hari"
                        type="text"
                        disabled={isDischargedLocked}
                        value={form['23 HARI']}
                        onChange={(e) => updateField('23 HARI', e.target.value, e.target)}
                        placeholder="Kosong jika >= 23 hari (atau X/23)"
                        className={`${INPUT_CLASS} font-mono tabular-nums ${
                          isDischargedLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>

                    <div>
                      <label htmlFor="m-lama" className={LABEL_CLASS}>
                        LAMA PERAWATAN
                      </label>
                      <input
                        id="m-lama"
                        type="text"
                        disabled={isDischargedLocked}
                        value={form['LAMA PERAWATAN']}
                        onChange={(e) => updateField('LAMA PERAWATAN', e.target.value, e.target)}
                        placeholder="Contoh: 30 Hari"
                        className={`${INPUT_CLASS} ${
                          isDischargedLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>

                    <div>
                      <label htmlFor="m-jml-pulang" className={LABEL_CLASS}>
                        JML PULANG{' '}
                        <span className="text-slate-400 font-normal">(otomatis = lama perawatan)</span>
                      </label>
                      <input
                        id="m-jml-pulang"
                        type="text"
                        disabled={isDischargedLocked}
                        value={form['JML PULANG']}
                        onChange={(e) => updateField('JML PULANG', e.target.value)}
                        placeholder="Otomatis sama dengan lama perawatan"
                        className={`${INPUT_CLASS} font-mono tabular-nums ${
                          isDischargedLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>
                  </div>

                  {/* Tanggal Seharusnya Pulang (Khusus Master Admin) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label htmlFor="m-tgl-seharusnya" className="text-xs font-semibold text-slate-700">
                          TGL SEHARUSNYA PULANG
                        </label>
                        {isRegistrationLocked && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                            <Lock className="w-3 h-3" />
                            <span>Khusus Master Admin</span>
                          </span>
                        )}
                      </div>
                      <input
                        id="m-tgl-seharusnya"
                        type="date"
                        disabled={isRegistrationLocked}
                        value={form['TANGGAL SEHARUSNYA PULANG']}
                        onChange={(e) => updateField('TANGGAL SEHARUSNYA PULANG', e.target.value)}
                        className={`${INPUT_CLASS} font-mono tabular-nums ${
                          isRegistrationLocked ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>

                    <div>
                      <label htmlFor="m-jml-seharusnya" className={LABEL_CLASS}>
                        JUMLAH HARI SEHARUSNYA{' '}
                        <span className="text-slate-400 font-normal">(otomatis)</span>
                      </label>
                      <input
                        id="m-jml-seharusnya"
                        type="text"
                        readOnly
                        value={form['JUMLAH HARI SEHARUSNYA']}
                        placeholder="Otomatis dari tgl datang & tgl seharusnya"
                        className={`${INPUT_CLASS} font-mono tabular-nums bg-slate-100 text-slate-700`}
                      />
                    </div>

                    <div>
                      <label htmlFor="m-status-pulang" className={LABEL_CLASS}>
                        STATUS KEPULANGAN
                      </label>
                      <input
                        id="m-status-pulang"
                        type="text"
                        readOnly
                        value={form['STATUS KEPULANGAN'] || (form['TANGGAL KEPULANGAN'] ? 'PULANG' : 'AKTIF DIRAWAT')}
                        className={`${INPUT_CLASS} font-semibold bg-slate-100 text-slate-700`}
                      />
                    </div>
                  </div>

                  {/* Upload Foto Kepulangan saat mengisi kepulangan di Bagian 2 */}
                  {(() => {
                    const pulangSlot = photoSlots.find((s) => s.category === 'pulang');
                    if (!pulangSlot) return null;
                    return (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        {renderClientPhotoCard(pulangSlot, {
                          idPrefix: 'tab2',
                          badgeText: 'FOTO KEPULANGAN',
                          accent: 'emerald',
                          title: 'FOTO KEPULANGAN',
                          subtitle: isDischargedLocked
                            ? 'Dokumentasi foto saat klien dipulangkan (juga dapat dilihat di Bag. 5 Riwayat & Foto).'
                            : 'Unggah foto kepulangan saat mengisi tanggal kepulangan atau melalui tombol "Pulangkan" di atas. Juga tampil di Bag. 5 Riwayat & Foto.',
                          allowUpload: !isDischargedLocked || isSuperAdmin,
                          showUrlInput: !isDischargedLocked || isSuperAdmin,
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* TAB 3: IDENTITAS KLIEN, KELUARGA & DOKUMEN KLIEN */}
            {activeTab === 3 && (
              <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* 1) Nama Sesuai KTP */}
                <div className="sm:col-span-2 lg:col-span-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label htmlFor="m-nama" className="text-xs font-semibold text-slate-700">
                      1. NAMA SESUAI KTP (NAMA RESMI) <span className="text-rose-600">*</span>{' '}
                      <span className="text-slate-400 font-normal">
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
                    NOMOR REKOM <span className="text-slate-400 font-normal">(jika ada)</span>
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
                      4. NIK <span className="text-slate-400 font-normal">(opsional, 16 digit)</span>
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
                    9. UMUR <span className="text-slate-400 font-normal">(otomatis terisi)</span>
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
                <div className="sm:col-span-2 lg:col-span-3 p-4 bg-nawasena-50/70 border border-teal-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="block text-xs font-bold text-nawasena-900">
                        16. NAMA KELUARGA (BS DIHUB) &amp; Nomor Telepon / HP
                      </span>
                      <p className="text-[11px] text-nawasena-700">
                        Nama keluarga dan hubungan disimpan di kolom{' '}
                        <strong>NAMA KELUARGA (BS DIHUB)</strong>, sedangkan nomor HP disimpan di kolom{' '}
                        <strong>NO TELEPON/ HP</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddFamilyContact}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition whitespace-nowrap shrink-0"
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
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start bg-white p-3 rounded-xl border border-teal-200/80"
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
                    <div className="px-3 py-2 rounded-lg bg-white border border-teal-200 text-xs text-nawasena-900 space-y-1">
                      <div className="text-[11px] font-bold text-nawasena-800">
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
                      <div className="pt-1 border-t border-teal-100 text-[11px] text-teal-800 space-y-0.5">
                        <div>
                          Kolom <strong>NAMA KELUARGA (BS DIHUB)</strong>:{' '}
                          <span className="font-semibold text-nawasena-900">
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

              {/* 17) Dokumen Klien (Foto KTP / SIM / PASPOR & Foto KK) ditempatkan di bagian Identitas */}
              <div className="p-4 bg-sky-50/60 border border-sky-200/80 rounded-xl space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-sky-900">
                    17. Dokumen Identitas Klien (Foto KTP / SIM / PASPOR &amp; Foto KK)
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Unggah <strong>Foto KTP / SIM / PASPOR</strong> dan <strong>Foto KK (Kartu Keluarga)</strong>. Setiap foto otomatis dikompres terlebih dahulu (lebar maks. <strong>1200px</strong>, kualitas JPEG <strong>70%</strong>) agar ukuran ringan namun tulisan tetap jelas terbaca saat dibuka di Detail Klien.
                  </p>
                </div>

                <div className="space-y-3">
                  {docPhotoSlots.map((slot, slotIdx) => {
                    const meta = getPhotoCategoryMeta(slot.category);
                    const labelText = meta.label;
                    const inputId = `m-doc-${slot.id}`;
                    const urlInputId = `m-doc-url-${slot.id}`;
                    return (
                      <div
                        key={slot.id}
                        className="rounded-xl border border-sky-200 bg-white p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold text-sky-800 bg-sky-100 px-2 py-0.5 rounded-md tabular-nums">
                              {slotIdx + 1}/2
                            </span>
                            <span className="text-xs font-bold text-slate-900">
                              {labelText}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleToggleDrivePicker(slot.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-nawasena-50 border border-nawasena-200 text-[11px] font-semibold text-nawasena-800 hover:bg-nawasena-100 transition whitespace-nowrap"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              <span>
                                {openDrivePickerSlotId === slot.id
                                  ? 'Tutup Daftar Drive'
                                  : 'Pilih dari Drive'}
                              </span>
                            </button>
                            <a
                              href={`https://drive.google.com/drive/folders/${meta.folderId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline whitespace-nowrap"
                            >
                              <span>Folder Drive</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            {(slot.photoData || slot.existingUrl) && (
                              <button
                                type="button"
                                disabled={clearingSlotId === slot.id || isSubmitting || isStepSyncing}
                                onClick={() => void handleClearSlotPhoto(slot.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 disabled:opacity-50"
                              >
                                {clearingSlotId === slot.id ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Menghapus...</span>
                                  </>
                                ) : (
                                  <>
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Kosongkan</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {openDrivePickerSlotId === slot.id && (
                          <div className="rounded-xl border border-nawasena-200 bg-nawasena-50/40 p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-nawasena-900">
                                Dokumen di Folder Drive ({meta.columnKey})
                              </span>
                              <button
                                type="button"
                                disabled={isLoadingDrivePhotos}
                                onClick={() => void loadDrivePhotosList()}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3 h-3 ${isLoadingDrivePhotos ? 'animate-spin' : ''}`}
                                />
                                <span>Muat Ulang Drive</span>
                              </button>
                            </div>

                            {isLoadingDrivePhotos ? (
                              <div className="flex items-center gap-2 py-3 text-xs text-slate-600">
                                <Loader2 className="w-4 h-4 animate-spin text-nawasena-600" />
                                <span>Mengambil daftar dokumen dari Google Drive...</span>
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
                                      Belum ada file di folder Drive {meta.columnKey}.
                                    </p>
                                  );
                                }
                                return (
                                  <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {matchingFiles.map((item) => (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handlePickDrivePhoto(slot.id, item)}
                                        className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-white hover:border-nawasena-500 hover:bg-nawasena-50/40 text-left transition"
                                      >
                                        <ClientAvatar foto={item.url} name={item.name} size="sm" />
                                        <div className="min-w-0 flex-1">
                                          <p className="text-[11px] font-semibold text-slate-900 truncate">
                                            {item.name}
                                          </p>
                                          <p className="text-[10px] font-mono text-nawasena-700 truncate">
                                            {item.url}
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

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                          <div>
                            <input
                              id={inputId}
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleSlotPhotoChange(slot.id, e)}
                              className="sr-only"
                            />
                            <label
                              htmlFor={inputId}
                              className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sky-300 bg-sky-50/30 px-4 py-4 text-center cursor-pointer hover:border-nawasena-600 transition"
                            >
                              {slot.isCompressing ? (
                                <>
                                  <Loader2 className="w-5 h-5 text-nawasena-600 animate-spin mb-1" />
                                  <span className="text-xs font-medium text-slate-700">
                                    Mengompres dokumen...
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-5 h-5 text-sky-600 mb-1" />
                                  <span className="text-xs font-semibold text-slate-800">
                                    Upload {labelText}
                                  </span>
                                  <span className="text-[11px] text-slate-500 mt-0.5">
                                    Kompresi maks. 1200px · Kualitas 70%
                                  </span>
                                </>
                              )}
                            </label>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
                            {slot.photoData ? (
                              <div className="flex items-center gap-3">
                                <img
                                  src={slot.photoData.dataUrl}
                                  alt={labelText}
                                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                                />
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p className="text-xs font-semibold text-slate-900 truncate">
                                    {slot.photoData.fileName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                                    {slot.photoData.width}×{slot.photoData.height}px ·{' '}
                                    {slot.photoData.compressedSizeKB} KB
                                  </p>
                                  <button
                                    type="button"
                                    disabled={
                                      clearingSlotId === slot.id || isSubmitting || isStepSyncing
                                    }
                                    onClick={() => void handleClearSlotPhoto(slot.id)}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50"
                                  >
                                    {clearingSlotId === slot.id ? (
                                      <>
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                        <span>Menghapus...</span>
                                      </>
                                    ) : (
                                      <>
                                        <Trash2 className="w-3 h-3" />
                                        <span>Hapus Foto</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            ) : slot.existingUrl ? (
                              <div className="flex items-center gap-3">
                                <ClientAvatar
                                  foto={slot.existingUrl}
                                  name={labelText}
                                  size="md"
                                />
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p className="text-xs font-semibold text-slate-900 truncate">
                                    {labelText} tersimpan
                                  </p>
                                  {slot.existingUrl.startsWith('http') && (
                                    <a
                                      href={slot.existingUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-mono text-nawasena-700 hover:underline max-w-full truncate"
                                      title={slot.existingUrl}
                                    >
                                      <span className="truncate">{slot.existingUrl}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  )}
                                  <div>
                                    <button
                                      type="button"
                                      disabled={
                                        clearingSlotId === slot.id || isSubmitting || isStepSyncing
                                      }
                                      onClick={() => void handleClearSlotPhoto(slot.id)}
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50"
                                    >
                                      {clearingSlotId === slot.id ? (
                                        <>
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                          <span>Menghapus...</span>
                                        </>
                                      ) : (
                                        <>
                                          <Trash2 className="w-3 h-3" />
                                          <span>Hapus Tautan</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-400">
                                <ImageIcon className="w-4 h-4" />
                                <span>Belum ada {labelText}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div>
                          <label htmlFor={urlInputId} className={LABEL_CLASS}>
                            Link Google Drive ({meta.columnKey}){' '}
                            <span className="text-slate-400 font-normal">(otomatis terisi saat upload)</span>
                          </label>
                          <input
                            id={urlInputId}
                            type="url"
                            value={slot.existingUrl}
                            onChange={(e) =>
                              handleSlotExistingUrlChange(slot.id, e.target.value)
                            }
                            placeholder="https://drive.google.com/file/d/.../view"
                            className={`${INPUT_CLASS} font-mono text-xs`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 18) Foto Kedatangan Klien di Bagian Akhir Identitas */}
              {(() => {
                const datangSlot = photoSlots.find((s) => s.category === 'datang');
                if (!datangSlot) return null;
                return (
                  <div className="p-4 bg-sky-50/60 border border-sky-200/80 rounded-xl space-y-3">
                    <div>
                      <h4 className="text-xs font-bold text-sky-900">
                        18. Foto Kedatangan Klien (FOTO KEDATANGAN · Kompresi Maks. 800px &amp; 300KB)
                      </h4>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Unggah foto klien saat pertama kali datang di akhir bagian Identitas. Foto akan masuk ke folder Drive &amp; kolom <strong>FOTO KEDATANGAN</strong> serta tampil di Bagian 5 (Riwayat &amp; Foto).
                      </p>
                    </div>
                    {renderClientPhotoCard(datangSlot, {
                      idPrefix: 'tab3',
                      badgeText: 'FOTO KEDATANGAN',
                      accent: 'sky',
                      title: 'FOTO KEDATANGAN',
                      subtitle: 'Dokumentasi foto saat klien tiba di yayasan.',
                      allowUpload: true,
                      showUrlInput: true,
                    })}
                  </div>
                );
              })()}
              </div>
            )}

            {/* TAB 4: ALAMAT KLIEN */}
            {activeTab === 4 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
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

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="m-alamat-rumah" className="text-xs font-semibold text-slate-700">
                      6. ALAMAT RUMAH{' '}
                      <span className="text-slate-400 font-normal">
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
            )}

            {/* TAB 5: RIWAYAT ZAT, KESEHATAN & FOTO */}
            {activeTab === 5 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

                {/* Bagian 5: Upload Foto Konseling & Riwayat Lengkap 3 Foto Dokumentasi */}
                <div className="p-4 bg-sky-50/60 border border-sky-200/80 rounded-xl space-y-4">
                  <div>
                    <h4 className="text-xs font-bold text-sky-900">
                      Foto Konseling &amp; Riwayat Dokumentasi Klien (Kedatangan · Konseling · Kepulangan)
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Unggah <strong>FOTO KONSELING</strong> di sini. Ketiga foto (<strong>FOTO KEDATANGAN</strong> dari akhir Bagian Identitas, <strong>FOTO KONSELING</strong>, dan <strong>FOTO KEPULANGAN</strong> saat memulangkan klien) ditampilkan lengkap di bawah untuk melihat riwayat klien.
                    </p>
                  </div>

                  {/* Upload Utama: Foto Konseling */}
                  {(() => {
                    const konselingSlot = photoSlots.find((s) => s.category === 'konseling');
                    if (!konselingSlot) return null;
                    return renderClientPhotoCard(konselingSlot, {
                      idPrefix: 'tab5-upload',
                      badgeText: 'UPLOAD KONSELING',
                      accent: 'sky',
                      title: 'FOTO KONSELING',
                      subtitle:
                        'Unggah foto proses asesmen / konseling klien (kompresi otomatis maks. 800px & 300KB).',
                      allowUpload: true,
                      showUrlInput: true,
                    });
                  })()}

                  {/* Galeri Riwayat 3 Foto Klien */}
                  <div className="pt-3 border-t border-sky-200/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h5 className="text-xs font-bold text-slate-900">
                          Riwayat Foto Kedatangan, Konseling &amp; Kepulangan
                        </h5>
                        <p className="text-[11px] text-slate-500">
                          Pratinjau langsung ketiga tahap dokumentasi foto klien.
                        </p>
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-sky-800 bg-sky-100 px-2.5 py-0.5 rounded-md tabular-nums">
                        {
                          photoSlots.filter((s) =>
                            Boolean(s.photoData || s.existingUrl.trim())
                          ).length
                        }
                        /3 Foto Terlampir
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {photoSlots.map((slot, idx) => {
                        const meta = getPhotoCategoryMeta(slot.category);
                        const hasPhoto = Boolean(slot.photoData || slot.existingUrl.trim());
                        const stageLabel =
                          slot.category === 'datang'
                            ? '1. Kedatangan'
                            : slot.category === 'konseling'
                              ? '2. Konseling'
                              : '3. Kepulangan';
                        const sourceHint =
                          slot.category === 'datang'
                            ? 'Diunggah di akhir Bag. 3 Identitas'
                            : slot.category === 'konseling'
                              ? 'Diunggah di Bag. 5 Riwayat & Foto'
                              : 'Diunggah saat memulangkan klien';

                        return (
                          <div
                            key={`history-${slot.id}`}
                            className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-[11px] font-bold text-slate-900">
                                  {stageLabel}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                                    hasPhoto
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {hasPhoto ? 'Tersedia' : 'Belum Ada'}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500">{sourceHint}</p>

                              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 min-h-[112px] flex items-center justify-center">
                                {slot.photoData ? (
                                  <div className="w-full flex flex-col items-center gap-1.5 text-center">
                                    <img
                                      src={slot.photoData.dataUrl}
                                      alt={meta.label}
                                      className="w-full h-28 object-cover rounded-lg border border-slate-200"
                                    />
                                    <span className="text-[10px] font-mono text-slate-600 truncate max-w-full">
                                      Siap unggah · {slot.photoData.compressedSizeKB} KB
                                    </span>
                                  </div>
                                ) : slot.existingUrl.trim() ? (
                                  <div className="w-full flex flex-col items-center gap-2 text-center">
                                    <ClientAvatar
                                      foto={slot.existingUrl}
                                      name={`${idx + 1} ${meta.label}`}
                                      size="lg"
                                    />
                                    {slot.existingUrl.startsWith('http') && (
                                      <a
                                        href={slot.existingUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-nawasena-700 hover:underline"
                                      >
                                        <span>Buka Foto di Drive</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex flex-col items-center gap-1 text-slate-400 text-center py-2">
                                    <ImageIcon className="w-5 h-5" />
                                    <span className="text-[11px]">
                                      Belum ada {meta.columnKey}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                              <span className="text-[10px] font-mono font-semibold text-slate-500">
                                {meta.columnKey}
                              </span>
                              {slot.category === 'datang' && (
                                <button
                                  type="button"
                                  onClick={() => void handleNavigateToStep(3)}
                                  className="text-[11px] font-semibold text-sky-700 hover:underline"
                                >
                                  Atur di Bag. Identitas →
                                </button>
                              )}
                              {slot.category === 'pulang' && !isDischargedLocked && isEditMode && (
                                <button
                                  type="button"
                                  onClick={() => openQuickDischargePanel(false)}
                                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                                >
                                  Upload saat Pulangkan →
                                </button>
                              )}
                              {slot.category === 'pulang' && !isEditMode && (
                                <button
                                  type="button"
                                  onClick={() => void handleNavigateToStep(2)}
                                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                                >
                                  Atur di Bag. Kepulangan →
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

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
                    <span className="block text-[11px] font-medium text-slate-500">Konselor & PJ Penjemput</span>
                    <span className="font-medium text-slate-800">
                      {form['NAMA KONSELOR'] || '-'} / {form['PJ PENJEMPUTAN'] || '-'}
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
            {!isConfirmingSubmit && !isConfirmingDischarge && !isConfirmingUndoDischarge && (
              <div className="pt-4 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {activeTab > 1 && (
                    <button
                      type="button"
                      disabled={isSubmitting || isStepSyncing}
                      onClick={() => void handleNavigateToStep((activeTab - 1) as FormTabId)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition disabled:opacity-60"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Sebelumnya</span>
                    </button>
                  )}

                  {stepSavedTime && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{stepSavedTime}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={isSubmitting || isStepSyncing}
                    onClick={onClose}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition disabled:opacity-60"
                  >
                    Tutup
                  </button>

                  {isEditMode && !isDischargedLocked && (
                    <button
                      type="button"
                      disabled={isSubmitting || isStepSyncing || isCompressing}
                      onClick={() => openQuickDischargePanel(false)}
                      className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Pulangkan</span>
                    </button>
                  )}

                  {activeTab < 5 ? (
                    <>
                      {isEditMode && (
                        <button
                          type="button"
                          disabled={isSubmitting || isStepSyncing || isCompressing}
                          onClick={openConfirmPanel}
                          className="px-4 py-2 text-sm font-semibold text-nawasena-700 bg-nawasena-50 hover:bg-nawasena-100 rounded-xl transition inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          <Save className="w-4 h-4" />
                          <span>Simpan Perubahan</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSubmitting || isStepSyncing}
                        onClick={() => void handleNavigateToStep((activeTab + 1) as FormTabId)}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition disabled:opacity-60"
                      >
                        {isStepSyncing ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Menyimpan ke Spreadsheet...</span>
                          </>
                        ) : (
                          <>
                            <span>Lanjut ke Langkah {activeTab + 1}</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <button
                      type="submit"
                      disabled={isSubmitting || isStepSyncing || isCompressing}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition flex items-center gap-2 disabled:opacity-60"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {isEditMode ? 'Konfirmasi & Simpan Perubahan' : 'Konfirmasi & Simpan Data'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
