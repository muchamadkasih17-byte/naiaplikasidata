import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FolderOpen,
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
  UserPlus,
  X,
} from 'lucide-react';
import {
  BULAN_OPTIONS,
  ClientPostPayload,
  ClientRecord,
  createEmptyClientForm,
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
  CompressedPhotoResult,
  compressImageOnCanvas,
  extractPhonesFromFamilyContacts,
  formatClientPhotosString,
  formatFamilyContactsNamesOnly,
  formatIndonesianName,
  formatIndonesianSentence,
  formatIndonesianTitle,
  formatInputWithCursor,
  generateNextClientNumbers,
  generateNoRekamMedis,
  getClientNoRaw,
  getClientPhotoByCategory,
  getClientPhotoRaw,
  getMonthNameFromDate,
  getTanggalKedatanganRaw,
  isAffirmative,
  parseFamilyContactsString,
  toDateInputValue,
  willRequireChronologicalResequence,
} from '../utils/helpers';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  DrivePhotoItem,
  fetchDrivePhotosFromGas,
  saveClient,
} from '../services/api';
import { ClientAvatar } from './ClientAvatar';
import { StaffMember } from './StaffSettingsView';

interface ClientFormModalProps {
  isOpen: boolean;
  editingClient?: ClientRecord | null;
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
  onClose: () => void;
  onStepSynced?: () => void;
  onSuccess: (savedName: string, isEdit?: boolean, photoWarning?: string) => void;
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

function getPhotoCategoryMeta(category: PhotoCategory) {
  return (
    PHOTO_CATEGORY_OPTIONS.find((opt) => opt.id === category) || PHOTO_CATEGORY_OPTIONS[0]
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

interface SavedFormDraft {
  form: ClientRecord;
  genderCode: 'L' | 'P';
  isRmManual: boolean;
  familyContacts: Array<{ nama: string; hubungan: string; telp: string }>;
  photoSlotsMeta?: Array<{ category: PhotoCategory; existingUrl: string }>;
  syncedRowNumber?: number | null;
  hasCreatedRowInSession?: boolean;
  syncedOrigRm?: string;
  syncedOrigNama?: string;
  activeTab: 1 | 2 | 3 | 4 | 5;
  savedAt: string;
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
  existingClients,
  staffMembers,
  loggedInStaff = null,
  onRegisterBackHandler,
  onPushBackHistory,
  onRecordCreatedByMe,
  onClose,
  onStepSynced,
  onSuccess,
}) => {
  const isEditMode = Boolean(editingClient);
  const isSuperAdmin = Boolean(loggedInStaff?.roles.masterAdmin);
  const isCounselorLockedForStaff = isEditMode && !isSuperAdmin;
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
    base['FOTO'] = getClientPhotoRaw(client);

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
        if (!base['23 HARI']) {
          base['23 HARI'] = calculate23HariStatus(
            base['TANGGAL KEDATANGAN'],
            base['TANGGAL KEPULANGAN']
          );
        }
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

  const [activeTab, setActiveTab] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [genderCode, setGenderCode] = useState<'L' | 'P'>('L');
  const [isRmManual, setIsRmManual] = useState(false);
  const [form, setForm] = useState<ClientRecord>(() => buildInitialForm(existingClients));
  const [familyContacts, setFamilyContacts] = useState<
    Array<{ nama: string; hubungan: string; telp: string }>
  >([{ nama: '', hubungan: '', telp: '' }]);
  const [photoSlots, setPhotoSlots] = useState<ClientPhotoSlot[]>(() => buildFixedPhotoSlots(null));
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
  const [isLoadingDrivePhotos, setIsLoadingDrivePhotos] = useState(false);
  const [drivePhotosError, setDrivePhotosError] = useState<string | null>(null);
  const [openDrivePickerSlotId, setOpenDrivePickerSlotId] = useState<string | null>(null);
  const hasInitializedRef = useRef(false);
  const stepHistoryRef = useRef<Array<1 | 2 | 3 | 4 | 5>>([1]);
  const activeTabRef = useRef<1 | 2 | 3 | 4 | 5>(1);
  const isConfirmingSubmitRef = useRef(false);
  const openDrivePickerSlotIdRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const isCompressing = photoSlots.some((s) => s.isCompressing);
  const photoSlotsDraftSignature = photoSlots
    .map((s) => `${s.category}|${s.existingUrl}`)
    .join('||');

  const persistDraftNow = (
    targetTab: 1 | 2 | 3 | 4 | 5,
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
        familyContacts,
        photoSlotsMeta: photoSlots.slice(0, 3).map((s) => ({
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
          const restoredForm =
            isEditMode && !isSuperAdmin && editingClient
              ? {
                  ...parsed.form,
                  'NAMA KONSELOR': String(editingClient['NAMA KONSELOR'] || '').trim(),
                  'ASST. KONSELOR': String(editingClient['ASST. KONSELOR'] || '').trim(),
                }
              : parsed.form;
          setForm(restoredForm);
          setGenderCode(parsed.genderCode === 'P' ? 'P' : 'L');
          setIsRmManual(Boolean(parsed.isRmManual));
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

          const tabVal = parsed.activeTab;
          const safeTab: 1 | 2 | 3 | 4 | 5 = tabVal >= 1 && tabVal <= 5 ? tabVal : 1;
          setActiveTab(safeTab);
          stepHistoryRef.current = Array.from(
            { length: safeTab },
            (_, idx) => (idx + 1) as 1 | 2 | 3 | 4 | 5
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
        setFamilyContacts([{ nama: '', hubungan: '', telp: '' }]);
        setCustomHubunganIdx({});
        setIsRmManual(false);
        setSyncedRowNumber(null);
        setHasCreatedRowInSession(false);
        setSyncedOrigRm('');
        setSyncedOrigNama('');
      }
      setActiveTab(1);
      stepHistoryRef.current = [1];
      setDraftNotice(null);
      setPhotoSlots(buildFixedPhotoSlots(editingClient));
    }

    setErrorMsg(null);
    setStepSyncWarning(null);
    setFieldErrors({});
    setInapCustomSelected(false);
    setJalanCustomSelected(false);
    setOpenDrivePickerSlotId(null);
    setDrivePhotosError(null);
    setIsConfirmingSubmit(false);
    setStepSavedTime(null);
    hasInitializedRef.current = true;
  }, [isOpen, editingClient, draftStorageKey, isEditMode]);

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
        const prevTab = (activeTabRef.current - 1) as 1 | 2 | 3 | 4 | 5;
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
    if (isCounselorLockedForStaff && (key === 'NAMA KONSELOR' || key === 'ASST. KONSELOR')) {
      return;
    }
    let nextValue = value;
    if (key === 'NIK') {
      nextValue = value.replace(/\D/g, '').slice(0, 16);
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
    if (key === 'RAWAT INAP' && nextValue !== 'Ya') {
      setInapCustomSelected(false);
    }
    if (key === 'RAWAT JALAN' && nextValue !== 'Ya') {
      setJalanCustomSelected(false);
    }

    setForm((prev) => {
      const next = { ...prev, [key]: nextValue };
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
            next['LAMA PERAWATAN'] = `${days} Hari`;
            next['23 HARI'] = calculate23HariStatus(
              next['TANGGAL KEDATANGAN'],
              next['TANGGAL KEPULANGAN']
            );
          } else {
            next['LAMA PERAWATAN'] = '';
            next['23 HARI'] = '';
          }
        } else {
          next['LAMA PERAWATAN'] = '';
          next['23 HARI'] = '';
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
    const targetSlot = photoSlots.find((s) => s.id === slotId);
    if (targetSlot) {
      const meta = getPhotoCategoryMeta(targetSlot.category);
      setForm((prev) => ({ ...prev, [meta.columnKey]: url }));
    }
    setPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, existingUrl: url } : s))
    );
  };

  const handleClearSlotPhoto = (slotId: string) => {
    const targetSlot = photoSlots.find((s) => s.id === slotId);
    if (targetSlot) {
      const meta = getPhotoCategoryMeta(targetSlot.category);
      setForm((prev) => ({ ...prev, [meta.columnKey]: '' }));
    }
    setPhotoSlots((prev) =>
      prev.map((s) =>
        s.id === slotId ? { ...s, photoData: null, existingUrl: '', error: null } : s
      )
    );
  };

  const loadDrivePhotosList = async () => {
    setIsLoadingDrivePhotos(true);
    setDrivePhotosError(null);
    try {
      const res = await fetchDrivePhotosFromGas();
      if (!res.supported) {
        setDrivePhotosError(
          'Perbarui Kode.gs & Deploy Versi Baru di Apps Script agar daftar foto dari Google Drive dapat dipilih langsung di sini.'
        );
        setDrivePhotos([]);
      } else {
        setDrivePhotos(res.photos);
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
    const targetSlot = photoSlots.find((s) => s.id === slotId);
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
    setOpenDrivePickerSlotId(null);
  };

  const handleSlotPhotoChange = async (
    slotId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isHeic =
      /\.(heic|heif)$/i.test(file.name) ||
      file.type === 'image/heic' ||
      file.type === 'image/heif';

    if (isHeic) {
      setPhotoSlots((prev) =>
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
      setPhotoSlots((prev) =>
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
    setPhotoSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, error: null, isCompressing: true } : s))
    );

    try {
      const compressed = await compressImageOnCanvas(file, 800, 0.82, 300);
      setPhotoSlots((prev) =>
        prev.map((s) =>
          s.id === slotId ? { ...s, photoData: compressed, isCompressing: false } : s
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses gambar.';
      setPhotoSlots((prev) =>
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
      setFamilyContacts([{ nama: '', hubungan: '', telp: '' }]);
      setCustomHubunganIdx({});
      setSyncedRowNumber(null);
      setHasCreatedRowInSession(false);
      setSyncedOrigRm('');
      setSyncedOrigNama('');
    }
    setPhotoSlots(buildFixedPhotoSlots(editingClient));
    setFieldErrors({});
    setInapCustomSelected(false);
    setJalanCustomSelected(false);
    setErrorMsg(null);
    setStepSyncWarning(null);
    setDraftNotice(null);
    setStepSavedTime(null);
    setIsConfirmingSubmit(false);
    setActiveTab(1);
    stepHistoryRef.current = [1];
  };

  const buildClientPayload = (
    trimmedName: string,
    includeNewPhotoData: boolean,
    options?: { skipResequence?: boolean }
  ): ClientPostPayload => {
    const formattedContacts = formatFamilyContactsNamesOnly(familyContacts);

    const safeClientTag = trimmedName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Klien';
    const safeRmTag = String(form['NO REKAM MEDIS'] || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

    const activePhotoItems: PhotoUploadItem[] = photoSlots
      .slice(0, 3)
      .filter((slot) =>
        includeNewPhotoData
          ? Boolean(slot.photoData || slot.existingUrl.trim())
          : Boolean(slot.existingUrl.trim())
      )
      .map((slot) => {
        const meta = getPhotoCategoryMeta(slot.category);
        const colTag = meta.columnKey.replace(/\s+/g, '_');
        const prefixedFileName = slot.photoData
          ? [safeClientTag, safeRmTag, colTag, slot.photoData.fileName]
              .filter(Boolean)
              .join('_')
          : undefined;
        return {
          category: slot.category,
          label: meta.label,
          columnKey: meta.columnKey,
          folderId: meta.folderId,
          fileName: includeNewPhotoData ? prefixedFileName : undefined,
          mimeType: includeNewPhotoData ? slot.photoData?.mimeType : undefined,
          fotoBase64: includeNewPhotoData ? slot.photoData?.fotoBase64 : undefined,
          existingUrl: slot.existingUrl.trim() || undefined,
        };
      });

    const resolveSlotColumnUrl = (cat: PhotoCategory) => {
      const slot = photoSlots.find((s) => s.category === cat);
      if (!slot) return '';
      const meta = getPhotoCategoryMeta(cat);
      return String(slot.existingUrl || form[meta.columnKey] || '').trim();
    };

    const existingOnlyFotoStr = formatClientPhotosString(
      photoSlots
        .slice(0, 3)
        .filter((slot) => Boolean(slot.existingUrl.trim()))
        .map((slot) => ({
          label: getPhotoCategoryLabel(slot.category),
          url: slot.existingUrl.trim(),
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
      editingClient?._rowNumber ?? syncedRowNumber ?? matchedExistingRowNumber;
    const isExistingRow = isEditMode || Boolean(effectiveRowNumber) || hasCreatedRowInSession;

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

    const payload: ClientPostPayload = {
      ...form,
      action: isExistingRow ? 'update' : 'create',
      'NO': noValue,
      'NO.': noValue,
      'NO. 2': no2Value,
      'L/P': String(form['L/P'] || genderCode).trim() || genderCode,
      'TANGGAL': form['TANGGAL KEDATANGAN'],
      'TANGGAL KEDATANGAN': form['TANGGAL KEDATANGAN'],
      'NAMA LENGKAP': trimmedName,
      'NO TELEPON/ HP': phoneAkValue,
      'NAMA KELUARGA (BS DIHUB)': formattedContacts,
      'NAMA KONSELOR': isCounselorLockedForStaff
        ? String(editingClient?.['NAMA KONSELOR'] ?? form['NAMA KONSELOR'] ?? '').trim()
        : String(form['NAMA KONSELOR'] || '').trim(),
      'ASST. KONSELOR': isCounselorLockedForStaff
        ? String(editingClient?.['ASST. KONSELOR'] ?? form['ASST. KONSELOR'] ?? '').trim()
        : String(form['ASST. KONSELOR'] || '').trim(),
      'FOTO KEDATANGAN': resolveSlotColumnUrl('datang'),
      'FOTO KONSELING': resolveSlotColumnUrl('konseling'),
      'FOTO KEPULANGAN': resolveSlotColumnUrl('pulang'),
      'FOTO': existingOnlyFotoStr,
      folderId: DEFAULT_DRIVE_FOLDER_ID,
      driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
      skipResequence: options?.skipResequence,
      createdById: editingClient?._createdById || loggedInStaff?.id,
      createdByName: editingClient?._createdByName || loggedInStaff?.name,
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

    if (includeNewPhotoData) {
      const firstNewPhoto = activePhotoItems.find((item) => Boolean(item.fotoBase64));
      if (firstNewPhoto?.fotoBase64) {
        payload.fileName = firstNewPhoto.fileName;
        payload.mimeType = firstNewPhoto.mimeType;
        payload.fotoBase64 = firstNewPhoto.fotoBase64;
      }
    }

    return payload;
  };

  const pushStepToHistory = (nextTab: 1 | 2 | 3 | 4 | 5) => {
    const hist = stepHistoryRef.current;
    if (hist[hist.length - 1] !== nextTab) {
      hist.push(nextTab);
      onPushBackHistory?.();
    }
  };

  const handleNavigateToStep = async (nextTab: 1 | 2 | 3 | 4 | 5) => {
    if (isSubmitting || isStepSyncing) return;
    setErrorMsg(null);
    setStepSyncWarning(null);
    setIsConfirmingSubmit(false);

    const trimmedName = String(form['NAMA LENGKAP'] || '').trim();
    if (!trimmedName) {
      persistDraftNow(
        nextTab,
        'Draf tersimpan di perangkat (isi Nama Lengkap di Registrasi/Identitas untuk sinkron otomatis ke Sheet)'
      );
      pushStepToHistory(nextTab);
      setActiveTab(nextTab);
      return;
    }

    persistDraftNow(nextTab, false);
    setIsStepSyncing(true);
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

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      const rowInfo = nextRowNumber ? ` (Baris ${nextRowNumber})` : '';
      persistDraftNow(
        nextTab,
        `Tersimpan ke Spreadsheet${rowInfo} pukul ${timeStr}`,
        {
          rowNumber: nextRowNumber ?? null,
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
      pushStepToHistory(nextTab);
      setActiveTab(nextTab);
    }
  };

  const openConfirmPanel = () => {
    setErrorMsg(null);
    const trimmedName = String(form['NAMA LENGKAP'] || '').trim();
    if (!trimmedName) {
      setFieldErrors({ 'NAMA LENGKAP': 'NAMA LENGKAP wajib diisi sebelum menyimpan.' });
      const targetTab: 1 | 2 = activeTab === 2 ? 2 : 1;
      if (activeTab !== targetTab) {
        pushStepToHistory(targetTab);
        setActiveTab(targetTab);
      }
      setIsConfirmingSubmit(false);
      setErrorMsg(
        'Mohon lengkapi field wajib: NAMA LENGKAP pada bagian Registrasi atau Identitas Klien.'
      );
      return;
    }
    persistDraftNow(activeTab);
    onPushBackHistory?.();
    setIsConfirmingSubmit(true);
  };

  const handleRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab < 5) {
      void handleNavigateToStep((activeTab + 1) as 1 | 2 | 3 | 4 | 5);
      return;
    }
    openConfirmPanel();
  };

  const handleConfirmSaveToServer = async () => {
    setErrorMsg(null);
    setStepSyncWarning(null);
    const trimmedName = String(form['NAMA LENGKAP'] || '').trim();
    if (!trimmedName) {
      setIsConfirmingSubmit(false);
      setActiveTab(1);
      setFieldErrors({ 'NAMA LENGKAP': 'NAMA LENGKAP wajib diisi sebelum menyimpan.' });
      return;
    }

    const hasNewPhotos = photoSlots.some((slot) => Boolean(slot.photoData));
    setIsSubmitting(true);
    try {
      const payload = buildClientPayload(trimmedName, true);
      const res = await saveClient(payload);
      const serverPhotoWarnings = Array.isArray(res.photoErrors)
        ? res.photoErrors.filter(Boolean)
        : [];
      const photoWarning =
        serverPhotoWarnings.length > 0
          ? `Peringatan upload foto gagal: ${serverPhotoWarnings.join('; ')}. Data teks tetap tersimpan ke Spreadsheet.`
          : res.warning || undefined;

      if (!isEditMode) {
        onRecordCreatedByMe?.({
          rowNumber:
            typeof res.rowNumber === 'number' && res.rowNumber >= 2
              ? res.rowNumber
              : syncedRowNumber,
          noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
          namaLengkap: trimmedName,
        });
      }
      clearDraftStorage();
      setIsConfirmingSubmit(false);
      onSuccess(trimmedName, isEditMode, photoWarning);
    } catch (photoSaveErr) {
      const failReason =
        photoSaveErr instanceof Error
          ? photoSaveErr.message
          : 'Gagal mengunggah foto ke Google Drive.';

      if (hasNewPhotos) {
        try {
          const textOnlyPayload = buildClientPayload(trimmedName, false);
          const textRes = await saveClient(textOnlyPayload);
          const fallbackRow =
            typeof textRes.rowNumber === 'number' && textRes.rowNumber >= 2
              ? textRes.rowNumber
              : syncedRowNumber;
          if (typeof textRes.rowNumber === 'number' && textRes.rowNumber >= 2) {
            setSyncedRowNumber(textRes.rowNumber);
          }
          if (!isEditMode) {
            onRecordCreatedByMe?.({
              rowNumber: fallbackRow,
              noRekamMedis: String(form['NO REKAM MEDIS'] || '').trim(),
              namaLengkap: trimmedName,
            });
          }
          clearDraftStorage();
          setIsConfirmingSubmit(false);
          onSuccess(
            trimmedName,
            isEditMode,
            `Data teks klien "${trimmedName}" tetap berhasil disimpan ke Spreadsheet, namun upload foto gagal (${failReason}). Anda dapat mengunggah foto ulang melalui Edit Data.`
          );
          return;
        } catch (textOnlyErr) {
          setErrorMsg(
            textOnlyErr instanceof Error
              ? textOnlyErr.message
              : 'Terjadi kesalahan saat menyimpan data ke server.'
          );
          return;
        }
      }

      setErrorMsg(failReason);
    } finally {
      setIsSubmitting(false);
    }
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
                    ? `Memperbarui data: ${editingClient['NAMA LENGKAP'] || '-'}${
                        editingClient['NO REKAM MEDIS']
                          ? ` · ${editingClient['NO REKAM MEDIS']}`
                          : ''
                      }`
                    : 'Formulir 5 bagian terintegrasi Google Apps Script'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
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
                (sec.id === 1 || sec.id === 2) && Boolean(fieldErrors['NAMA LENGKAP']);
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
                      : hasNameError
                        ? 'border-rose-500 text-rose-700 bg-rose-50/70'
                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/60'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 font-mono tabular-nums ${
                      isActive
                        ? 'bg-nawasena-600 text-white'
                        : hasNameError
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

          <form onSubmit={handleRequestConfirm} className="p-6 max-h-[75vh] overflow-y-auto space-y-5">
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

            {/* TAB 1: REGISTRASI & LAYANAN */}
            {activeTab === 1 && (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-nawasena-50 px-4 py-3 text-xs text-nawasena-900">
                  <Info className="w-4 h-4 text-nawasena-700 shrink-0 mt-0.5" />
                  <p>
                    <strong>NO</strong> (nomor urut berkas keseluruhan mulai 1) dan{' '}
                    <strong>NO. 2</strong> (nomor klien per bulan, otomatis kembali ke{' '}
                    <strong>1</strong> setiap ganti bulan) diisi otomatis di Google Spreadsheet.{' '}
                    <strong>NO REKAM MEDIS</strong> otomatis mengikuti <strong>L/P</strong> &amp;{' '}
                    <strong>TANGGAL KEDATANGAN</strong>.
                  </p>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="m-reg-nama" className={LABEL_CLASS}>
                      NAMA LENGKAP <span className="text-rose-600">*</span>{' '}
                      <span className="text-slate-400 font-normal">
                        (tersinkron otomatis ke Identitas)
                      </span>
                    </label>
                    <input
                      id="m-reg-nama"
                      type="text"
                      required
                      value={form['NAMA LENGKAP']}
                      onChange={(e) => updateField('NAMA LENGKAP', e.target.value, e.target)}
                      placeholder="Nama lengkap klien sesuai KTP"
                      className={`${INPUT_CLASS} ${
                        fieldErrors['NAMA LENGKAP'] ? 'border-rose-500 ring-2 ring-rose-500/20' : ''
                      }`}
                    />
                    {fieldErrors['NAMA LENGKAP'] && (
                      <p className="text-xs text-rose-600 mt-1">{fieldErrors['NAMA LENGKAP']}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="m-gender-code" className={LABEL_CLASS}>
                      L/P <span className="text-slate-400 font-normal">(Jenis Kelamin)</span>
                    </label>
                    <select
                      id="m-gender-code"
                      value={genderCode}
                      onChange={(e) => handleGenderChange(e.target.value as 'L' | 'P')}
                      className={INPUT_CLASS}
                    >
                      <option value="L">L (Laki-laki)</option>
                      <option value="P">P (Perempuan)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="m-tgl-kedatangan" className={LABEL_CLASS}>
                      TANGGAL KEDATANGAN
                    </label>
                    <input
                      id="m-tgl-kedatangan"
                      type="date"
                      value={form['TANGGAL KEDATANGAN']}
                      onChange={(e) => updateField('TANGGAL KEDATANGAN', e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label htmlFor="m-bulan" className={LABEL_CLASS}>
                      BULAN{' '}
                      <span className="text-slate-400 font-normal">(otomatis dari Tgl Kedatangan)</span>
                    </label>
                    <select
                      id="m-bulan"
                      value={form['BULAN']}
                      onChange={(e) => updateField('BULAN', e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">-- Pilih Bulan --</option>
                      {BULAN_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="m-rm" className="text-xs font-semibold text-slate-700">
                        NO REKAM MEDIS
                      </label>
                      {isRmManual && (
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
                      value={form['NO REKAM MEDIS']}
                      onChange={(e) => updateField('NO REKAM MEDIS', e.target.value)}
                      placeholder="NAI/L/1226/01"
                      className={`${INPUT_CLASS} font-mono font-semibold text-nawasena-800 tabular-nums`}
                    />
                  </div>

                  <div>
                    <label htmlFor="m-sumber-pasien" className={LABEL_CLASS}>
                      SUMBER KLIEN
                    </label>
                    <select
                      id="m-sumber-pasien"
                      value={form['SUMBER PASIEN']}
                      onChange={(e) => updateField('SUMBER PASIEN', e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">-- Pilih Sumber Klien --</option>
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

                  <div>
                    <label htmlFor="m-sumber-biaya" className={LABEL_CLASS}>
                      SUMBER BIAYA
                    </label>
                    <select
                      id="m-sumber-biaya"
                      value={form['SUMBER BIAYA']}
                      onChange={(e) => updateField('SUMBER BIAYA', e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">-- Pilih Sumber Biaya --</option>
                      {form['SUMBER BIAYA'] &&
                        !SUMBER_BIAYA_OPTIONS.includes(
                          form['SUMBER BIAYA'] as (typeof SUMBER_BIAYA_OPTIONS)[number]
                        ) && <option value={form['SUMBER BIAYA']}>{form['SUMBER BIAYA']}</option>}
                      {SUMBER_BIAYA_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="m-tat" className={LABEL_CLASS}>
                      TAT / TAT MEDIS
                    </label>
                    <select
                      id="m-tat"
                      value={form['TAT / TAT MEDIS']}
                      onChange={(e) => updateField('TAT / TAT MEDIS', e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">-- Pilih TAT / TAT Medis --</option>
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
                      NOMOR REKOM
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

                  <div>
                    <label htmlFor="m-jenis-perawatan" className={LABEL_CLASS}>
                      JENIS PERAWATAN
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
                </div>
              </div>
            )}

            {/* TAB 2: IDENTITAS KLIEN & KELUARGA */}
            {activeTab === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="m-nama" className={LABEL_CLASS}>
                    NAMA LENGKAP <span className="text-rose-600">*</span>{' '}
                    <span className="text-slate-400 font-normal">
                      (tersinkron otomatis dengan Registrasi)
                    </span>
                  </label>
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

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="m-nik" className="text-xs font-semibold text-slate-700">
                      NIK
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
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
                    placeholder="Maksimal 16 digit NIK"
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="m-ibu" className={LABEL_CLASS}>
                    NAMA IBU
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

                <div>
                  <label htmlFor="m-ayah" className={LABEL_CLASS}>
                    NAMA AYAH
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

                <div>
                  <label htmlFor="m-tempat-lahir" className={LABEL_CLASS}>
                    TEMPAT LAHIR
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

                <div>
                  <label htmlFor="m-tgl-lahir" className={LABEL_CLASS}>
                    TANGGAL LAHIR
                  </label>
                  <input
                    id="m-tgl-lahir"
                    type="date"
                    value={form['TANGGAL LAHIR']}
                    onChange={(e) => updateField('TANGGAL LAHIR', e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="m-umur" className={LABEL_CLASS}>
                    UMUR <span className="text-slate-400 font-normal">(hitung otomatis)</span>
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

                <div>
                  <label htmlFor="m-status-menikah" className={LABEL_CLASS}>
                    STATUS MENIKAH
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

                <div>
                  <label htmlFor="m-pendidikan" className={LABEL_CLASS}>
                    PENDIDIKAN TERAKHIR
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

                <div>
                  <label htmlFor="m-pekerjaan" className={LABEL_CLASS}>
                    PEKERJAAN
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

                <div>
                  <label htmlFor="m-gol-darah" className={LABEL_CLASS}>
                    GOL. DARAH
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

                <div>
                  <label htmlFor="m-agama" className={LABEL_CLASS}>
                    AGAMA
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

                <div>
                  <label htmlFor="m-suku" className={LABEL_CLASS}>
                    SUKU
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

                <div className="sm:col-span-2 lg:col-span-3 p-4 bg-nawasena-50/70 border border-teal-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="block text-xs font-bold text-nawasena-900">
                        NAMA KELUARGA (BS DIHUB) &amp; Nomor Telepon (Bisa Lebih dari 1)
                      </span>
                      <p className="text-[11px] text-nawasena-700">
                        Nama dan status hubungan disimpan di kolom{' '}
                        <strong>NAMA KELUARGA (BS DIHUB)</strong>, sedangkan nomor HP disimpan khusus di kolom{' '}
                        <strong>NO TELEPON/ HP</strong>. Klik <strong>+ Tambah Kontak</strong> untuk menambah kontak lain.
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
            )}

            {/* TAB 3: ALAMAT */}
            {activeTab === 3 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="m-alamat-rumah" className={LABEL_CLASS}>
                    ALAMAT RUMAH
                  </label>
                  <input
                    id="m-alamat-rumah"
                    type="text"
                    value={form['ALAMAT RUMAH']}
                    onChange={(e) => updateField('ALAMAT RUMAH', e.target.value, e.target)}
                    placeholder="Alamat domisili lengkap"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="m-jalan" className={LABEL_CLASS}>
                    JL/DESA - RT/RW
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
                    DESA/KELURAHAN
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
                    KECAMATAN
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
                    KABUPATEN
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
                    PROVINSI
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
              </div>
            )}

            {/* TAB 4: PENJEMPUTAN, KONSELOR & KEPULANGAN */}
            {activeTab === 4 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="m-pj" className={LABEL_CLASS}>
                    PJ PENJEMPUTAN
                  </label>
                  <input
                    id="m-pj"
                    type="text"
                    list="datalist-pj"
                    value={form['PJ PENJEMPUTAN']}
                    onChange={(e) => updateField('PJ PENJEMPUTAN', e.target.value, e.target)}
                    placeholder="Pilih atau ketik nama PJ"
                    className={INPUT_CLASS}
                  />
                  <datalist id="datalist-pj">
                    {pjList.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="m-konselor" className="text-xs font-semibold text-slate-700">
                      NAMA KONSELOR
                    </label>
                    {isCounselorLockedForStaff && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                        <Lock className="w-3 h-3" />
                        <span>Khusus Super Admin</span>
                      </span>
                    )}
                  </div>
                  <input
                    id="m-konselor"
                    type="text"
                    list="datalist-konselor"
                    disabled={isCounselorLockedForStaff}
                    value={form['NAMA KONSELOR']}
                    onChange={(e) => updateField('NAMA KONSELOR', e.target.value, e.target)}
                    placeholder="Pilih atau ketik nama konselor"
                    title={
                      isCounselorLockedForStaff
                        ? 'Data sudah disimpan. Nama Konselor hanya dapat diubah oleh Super Admin.'
                        : undefined
                    }
                    className={`${INPUT_CLASS} ${
                      isCounselorLockedForStaff
                        ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                        : ''
                    }`}
                  />
                  {!isCounselorLockedForStaff && (
                    <datalist id="datalist-konselor">
                      {konselorList.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="m-asst" className="text-xs font-semibold text-slate-700">
                      ASST. KONSELOR
                    </label>
                    {isCounselorLockedForStaff && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                        <Lock className="w-3 h-3" />
                        <span>Khusus Super Admin</span>
                      </span>
                    )}
                  </div>
                  <input
                    id="m-asst"
                    type="text"
                    list="datalist-asst"
                    disabled={isCounselorLockedForStaff}
                    value={form['ASST. KONSELOR']}
                    onChange={(e) => updateField('ASST. KONSELOR', e.target.value, e.target)}
                    placeholder="Pilih atau ketik asisten"
                    title={
                      isCounselorLockedForStaff
                        ? 'Data sudah disimpan. Asisten Konselor hanya dapat diubah oleh Super Admin.'
                        : undefined
                    }
                    className={`${INPUT_CLASS} ${
                      isCounselorLockedForStaff
                        ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                        : ''
                    }`}
                  />
                  {!isCounselorLockedForStaff && (
                    <datalist id="datalist-asst">
                      {asstList.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label htmlFor="m-koneksi" className={LABEL_CLASS}>
                    KONEKSI DENGAN PJ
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

                <div>
                  <label htmlFor="m-tgl-pulang" className={LABEL_CLASS}>
                    TANGGAL KEPULANGAN
                  </label>
                  <input
                    id="m-tgl-pulang"
                    type="date"
                    value={form['TANGGAL KEPULANGAN']}
                    onChange={(e) => updateField('TANGGAL KEPULANGAN', e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="m-23hari" className={LABEL_CLASS}>
                    23 HARI <span className="text-slate-400 font-normal">(hitung otomatis)</span>
                  </label>
                  <input
                    id="m-23hari"
                    type="text"
                    value={form['23 HARI']}
                    onChange={(e) => updateField('23 HARI', e.target.value, e.target)}
                    placeholder="Otomatis: Kurang X Hari / Lengkap"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="m-lama" className={LABEL_CLASS}>
                    LAMA PERAWATAN
                  </label>
                  <input
                    id="m-lama"
                    type="text"
                    value={form['LAMA PERAWATAN']}
                    onChange={(e) => updateField('LAMA PERAWATAN', e.target.value, e.target)}
                    placeholder="Contoh: 30 Hari"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="m-jml-pulang" className={LABEL_CLASS}>
                    JML PULANG
                  </label>
                  <input
                    id="m-jml-pulang"
                    type="text"
                    value={form['JML PULANG']}
                    onChange={(e) => updateField('JML PULANG', e.target.value)}
                    placeholder="Jumlah kepulangan"
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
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

                {/* Upload 3 FOTO Sesuai Kolom Spreadsheet: FOTO KEDATANGAN, FOTO KONSELING, FOTO KEPULANGAN */}
                <div className="p-4 bg-sky-50/60 border border-sky-200/80 rounded-xl space-y-4">
                  <div>
                    <h4 className="text-xs font-bold text-sky-900">
                      Foto Dokumentasi Klien (3 Kolom Spreadsheet · Kompresi Maks. 800px &amp; 300KB)
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Masing-masing foto dikompres otomatis maksimal 800px dan 300KB, lalu masuk ke folder Google Drive &amp; kolom Spreadsheet tersendiri: <strong>FOTO KEDATANGAN</strong>, <strong>FOTO KONSELING</strong>, dan <strong>FOTO KEPULANGAN</strong>.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {photoSlots.map((slot, slotIdx) => {
                      const meta = getPhotoCategoryMeta(slot.category);
                      const labelText = meta.label;
                      const inputId = `m-foto-${slot.id}`;
                      const urlInputId = `m-foto-url-${slot.id}`;
                      return (
                        <div
                          key={slot.id}
                          className="rounded-xl border border-sky-200 bg-white p-3.5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-mono font-bold text-sky-800 bg-sky-100 px-2 py-0.5 rounded-md tabular-nums">
                                {slotIdx + 1}/3
                              </span>
                              <span className="text-xs font-bold text-slate-900">
                                {meta.columnKey}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                ({labelText})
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
                                  onClick={() => handleClearSlotPhoto(slot.id)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Kosongkan</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {openDrivePickerSlotId === slot.id && (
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
                                      Mengompres gambar...
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Upload className="w-5 h-5 text-sky-600 mb-1" />
                                    <span className="text-xs font-semibold text-slate-800">
                                      Pilih {meta.columnKey}
                                    </span>
                                    <span className="text-[11px] text-slate-500 mt-0.5">
                                      JPG / PNG / WebP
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
                                      onClick={() => handleClearSlotPhoto(slot.id)}
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Hapus Foto</span>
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
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => handleClearSlotPhoto(slot.id)}
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>Hapus Tautan</span>
                                      </button>
                                    </div>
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

                          <div>
                            <label htmlFor={urlInputId} className={LABEL_CLASS}>
                              Link Foto Google Drive ({meta.columnKey}){' '}
                              <span className="text-slate-400 font-normal">(otomatis terisi saat upload / bisa tempel link)</span>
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
                    <span className="block text-[11px] font-medium text-slate-500">Nama Lengkap</span>
                    <span className="font-bold text-slate-900">{form['NAMA LENGKAP'] || '-'}</span>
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
                      {form['TANGGAL KEPULANGAN'] || 'Belum pulang'} ·{' '}
                      {SUBSTANCE_KEYS.filter((k) => form[k] === 'Ya').join(', ') || 'Tidak ada zat dicentang'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">Foto Klien</span>
                    <span className="font-medium text-slate-800">
                      {(() => {
                        const attached = photoSlots.filter(
                          (s) => Boolean(s.photoData || s.existingUrl.trim())
                        );
                        if (attached.length === 0) return 'Belum ada foto';
                        return `${attached.length} foto (${attached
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
              <div className="pt-4 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {activeTab > 1 && (
                    <button
                      type="button"
                      disabled={isSubmitting || isStepSyncing}
                      onClick={() => void handleNavigateToStep((activeTab - 1) as 1 | 2 | 3 | 4 | 5)}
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
                        onClick={() => void handleNavigateToStep((activeTab + 1) as 1 | 2 | 3 | 4 | 5)}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition disabled:opacity-60"
                      >
                        {isStepSyncing ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Menyimpan ke Spreadsheet...</span>
                          </>
                        ) : (
                          <>
                            <span>Simpan & Lanjut ke Langkah {activeTab + 1}</span>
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
