import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import {
  checkDriveFoldersAccess,
  DEFAULT_GAS_API_URL,
  DriveFolderDiagnosticItem,
  getGasApiUrl,
  setGasApiUrl,
  STAFF_PROFILE_DRIVE_FOLDER_URL,
  StaffMemberRecord,
} from '../services/api';
import {
  compressLogoImageOnCanvas,
  compressProfileAvatarOnCanvas,
  formatIndonesianName,
  formatInputWithCursor,
} from '../utils/helpers';
import { CODE_GS_TEMPLATE } from '../utils/codeGsTemplate';
import { BrandLogoImage } from './BrandLogoImage';
import { StaffAvatar } from './StaffAvatar';
import { PWAInstallBanner } from './PWAInstallBanner';

export type StaffMember = StaffMemberRecord;

export const DEFAULT_STAFF_PASSWORD = '123456';
export const MAX_MASTER_ADMINS = 3;

export const DEFAULT_STAFF_MEMBERS: StaffMember[] = [
  {
    id: 'stf-ma-1',
    name: 'HAKI',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: false, masterAdmin: true },
  },
  {
    id: 'stf-ma-2',
    name: 'IRMA',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: false, asst: true, masterAdmin: true },
  },
  {
    id: 'stf-ma-3',
    name: 'SAMSUL',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: false, pj: true, asst: true, masterAdmin: true },
  },
  {
    id: 'stf-1',
    name: 'Ach. Zamrony',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-2',
    name: 'Al Fajrin',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-3',
    name: 'Jakfar Sodik',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-4',
    name: 'Mizi Hasibuan',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-5',
    name: 'Reihan',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-6',
    name: 'Fikri',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-7',
    name: 'Eko Prasetyo',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-8',
    name: 'Ricki Amos',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
  {
    id: 'stf-9',
    name: 'Liansyah',
    password: DEFAULT_STAFF_PASSWORD,
    roles: { konselor: true, pj: true, asst: true, masterAdmin: false },
  },
];

export function normalizeStaffMembers(rawList: unknown): StaffMember[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return DEFAULT_STAFF_MEMBERS.map((s) => ({ ...s, roles: { ...s.roles } }));
  }

  const normalized: StaffMember[] = rawList
    .filter((item): item is Partial<StaffMember> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id || `stf-mig-${idx + 1}`),
      name: String(item.name || '').trim(),
      password: String(item.password || DEFAULT_STAFF_PASSWORD),
      fotoProfil: String(item.fotoProfil || '').trim() || undefined,
      roles: {
        konselor: Boolean(item.roles?.konselor),
        pj: Boolean(item.roles?.pj),
        asst: Boolean(item.roles?.asst),
        masterAdmin: Boolean(item.roles?.masterAdmin),
      },
    }))
    .filter((item) => item.name !== '');

  if (normalized.length === 0) {
    return DEFAULT_STAFF_MEMBERS.map((s) => ({ ...s, roles: { ...s.roles } }));
  }

  // Pastikan Master Admin default (HAKI, IRMA, SAMSUL) tersedia jika belum ada Master Admin sama sekali
  const hasAnyMasterAdmin = normalized.some((s) => s.roles.masterAdmin);
  if (!hasAnyMasterAdmin) {
    const defaultMasters = DEFAULT_STAFF_MEMBERS.filter((m) => m.roles.masterAdmin);
    const existingNames = new Set(normalized.map((s) => s.name.toUpperCase()));
    const toPrepend: StaffMember[] = [];
    defaultMasters.forEach((dm) => {
      if (existingNames.has(dm.name.toUpperCase())) {
        const target = normalized.find((s) => s.name.toUpperCase() === dm.name.toUpperCase());
        if (target) target.roles.masterAdmin = true;
      } else {
        toPrepend.push({ ...dm, roles: { ...dm.roles } });
      }
    });
    return [...toPrepend, ...normalized];
  }

  return normalized;
}

interface StaffSettingsViewProps {
  staffMembers: StaffMember[];
  loggedInStaff?: StaffMember | null;
  isSyncingStaff?: boolean;
  staffSyncStatus?: string | null;
  brandLogo?: string | null;
  onUpdateBrandLogo?: (nextLogo: string | null) => Promise<void> | void;
  staffAvatars?: Record<string, string>;
  onUpdateStaffAvatar?: (staffId: string, nextAvatar: string | null) => Promise<void> | void;
  onSaveStaff: (next: StaffMember[]) => Promise<void> | void;
  onSyncStaffNow?: () => void;
  onLogoutApp?: () => void;
  onNotify: (message: string) => void;
  onRefreshClients?: () => void;
}

export const StaffSettingsView: React.FC<StaffSettingsViewProps> = ({
  staffMembers,
  loggedInStaff = null,
  isSyncingStaff = false,
  staffSyncStatus = null,
  brandLogo = null,
  onUpdateBrandLogo,
  staffAvatars = {},
  onUpdateStaffAvatar,
  onSaveStaff,
  onSyncStaffNow,
  onLogoutApp,
  onNotify,
  onRefreshClients,
}) => {
  const [gasUrl, setGasUrl] = useState<string>(() => getGasApiUrl());
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [showCodeGs, setShowCodeGs] = useState(false);
  const [copiedCodeGs, setCopiedCodeGs] = useState(false);
  const [isCheckingDrive, setIsCheckingDrive] = useState(false);
  const [driveDiagAccount, setDriveDiagAccount] = useState<string>('');
  const [driveDiagFolders, setDriveDiagFolders] = useState<DriveFolderDiagnosticItem[] | null>(null);
  const [driveDiagError, setDriveDiagError] = useState<string | null>(null);

  // Sesi Verifikasi Karyawan & Master Admin (tersinkron dengan akun login aplikasi)
  const [activeStaffId, setActiveStaffId] = useState<string>(() => loggedInStaff?.id || '');
  const [loginStaffId, setLoginStaffId] = useState<string>(() => {
    const firstMaster = staffMembers.find((s) => s.roles.masterAdmin) || staffMembers[0];
    return firstMaster?.id || '';
  });
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Ubah Password Karyawan
  const [pwStaffId, setPwStaffId] = useState<string>(
    () => loggedInStaff?.id || staffMembers[0]?.id || ''
  );
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showChangePass, setShowChangePass] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  // Form Tambah / Edit Karyawan
  const [editId, setEditId] = useState<string>('');
  const [name, setName] = useState('');
  const [staffPassword, setStaffPassword] = useState(DEFAULT_STAFF_PASSWORD);
  const [showFormPass, setShowFormPass] = useState(false);
  const [roleKonselor, setRoleKonselor] = useState(true);
  const [rolePj, setRolePj] = useState(true);
  const [roleAsst, setRoleAsst] = useState(true);
  const [roleMasterAdmin, setRoleMasterAdmin] = useState(false);
  const [formAvatarPreview, setFormAvatarPreview] = useState<string | null>(null);
  const [isUploadingFormAvatar, setIsUploadingFormAvatar] = useState(false);
  const [uploadingRowStaffId, setUploadingRowStaffId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<
    'ALL' | 'konselor' | 'pj' | 'asst' | 'masterAdmin'
  >('ALL');

  const effectiveActiveStaffId = activeStaffId || loggedInStaff?.id || '';

  const activeStaff = useMemo(
    () => staffMembers.find((s) => s.id === effectiveActiveStaffId) || null,
    [staffMembers, effectiveActiveStaffId]
  );
  const isMasterAdminVerified = Boolean(activeStaff?.roles.masterAdmin);

  const masterAdmins = useMemo(
    () => staffMembers.filter((s) => s.roles.masterAdmin),
    [staffMembers]
  );

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const target = staffMembers.find((s) => s.id === loginStaffId);
    if (!target) {
      setAuthError('Pilih nama karyawan terlebih dahulu.');
      return;
    }
    const storedPw = target.password || DEFAULT_STAFF_PASSWORD;
    if (loginPassword !== storedPw) {
      setAuthError(`Password salah untuk ${target.name}. (Password awal default: 123456)`);
      return;
    }
    setActiveStaffId(target.id);
    setPwStaffId(target.id);
    setLoginPassword('');
    onNotify(
      target.roles.masterAdmin
        ? `Terverifikasi sebagai Master Admin (${target.name}). Akses kelola karyawan dibuka.`
        : `Terverifikasi sebagai ${target.name}. Anda dapat mengubah password Anda.`
    );
  };

  const handleLogoutStaff = () => {
    setActiveStaffId('');
    setAuthError(null);
    if (onLogoutApp) {
      onLogoutApp();
      return;
    }
    onNotify('Sesi verifikasi karyawan ditutup.');
  };

  const handleChangePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);

    const target = staffMembers.find((s) => s.id === pwStaffId);
    if (!target) {
      setPwError('Pilih karyawan yang akan diubah passwordnya.');
      return;
    }
    const currentStored = target.password || DEFAULT_STAFF_PASSWORD;
    if (oldPassword !== currentStored) {
      setPwError(`Password lama tidak cocok untuk ${target.name}. (Default awal: 123456)`);
      return;
    }
    const cleanNewPassword = newPassword.replace(/\D/g, '');
    if (cleanNewPassword.length < 4) {
      setPwError('Password baru minimal 4 angka.');
      return;
    }
    if (cleanNewPassword !== confirmPassword.replace(/\D/g, '')) {
      setPwError('Konfirmasi password baru tidak sama.');
      return;
    }

    const next = staffMembers.map((s) =>
      s.id === target.id ? { ...s, password: cleanNewPassword } : s
    );
    onSaveStaff(next);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    onNotify(`Password terbaru untuk "${target.name}" berhasil disimpan.`);
  };

  const handleSaveGasUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = gasUrl.trim();
    if (!trimmed.startsWith('https://script.google.com/')) {
      onNotify('URL harus berawalan https://script.google.com/...');
      return;
    }
    setGasApiUrl(trimmed);
    onNotify('URL Web App Google Apps Script berhasil diperbarui.');
    onRefreshClients?.();
  };

  const handleResetGasUrl = () => {
    setGasUrl(DEFAULT_GAS_API_URL);
    setGasApiUrl(DEFAULT_GAS_API_URL);
    onNotify('URL Web App dikembalikan ke pengaturan awal.');
    onRefreshClients?.();
  };

  const handleCheckDriveAccess = async () => {
    setIsCheckingDrive(true);
    setDriveDiagError(null);
    try {
      const res = await checkDriveFoldersAccess();
      if (!res.supported) {
        setDriveDiagFolders(null);
        setDriveDiagError(
          'Code.gs yang aktif di Google Apps Script belum mendukung diagnostik folder Drive. Salin Code.gs terbaru di bawah, jalankan Deploy -> Manage deployments -> Edit -> New version.'
        );
      } else {
        setDriveDiagAccount(res.accountEmail);
        setDriveDiagFolders(res.folders);
      }
    } catch (err) {
      setDriveDiagError(
        err instanceof Error ? err.message : 'Gagal memeriksa koneksi 6 folder Google Drive.'
      );
    } finally {
      setIsCheckingDrive(false);
    }
  };

  const resetForm = () => {
    setEditId('');
    setName('');
    setStaffPassword(DEFAULT_STAFF_PASSWORD);
    setRoleKonselor(true);
    setRolePj(true);
    setRoleAsst(true);
    setRoleMasterAdmin(false);
    setFormAvatarPreview(null);
    setIsUploadingFormAvatar(false);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isMasterAdminVerified) {
      setFormError(
        'Verifikasi akun Master Admin (HAKI, IRMA, atau SAMSUL) di atas terlebih dahulu untuk menambah atau mengubah data karyawan.'
      );
      return;
    }

    const trimmed = name.trim();
    if (!trimmed) return;

    if (!roleKonselor && !rolePj && !roleAsst && !roleMasterAdmin) {
      setFormError('Pilih minimal satu peran / jabatan untuk karyawan.');
      return;
    }

    const otherMastersCount = staffMembers.filter(
      (s) => s.roles.masterAdmin && s.id !== editId
    ).length;
    if (roleMasterAdmin && otherMastersCount >= MAX_MASTER_ADMINS) {
      setFormError(
        `Maksimal ${MAX_MASTER_ADMINS} orang dapat ditugaskan sebagai Master Admin (${masterAdmins
          .map((m) => m.name)
          .join(', ')}). Hapus centang salah satu terlebih dahulu.`
      );
      return;
    }

    const cleanPassword = staffPassword.replace(/\D/g, '') || DEFAULT_STAFF_PASSWORD;
    if (cleanPassword.length < 4) {
      setFormError('Password karyawan minimal 4 angka.');
      return;
    }

    if (editId) {
      const next = staffMembers.map((s) =>
        s.id === editId
          ? {
              ...s,
              name: trimmed,
              password: cleanPassword,
              fotoProfil: formAvatarPreview || undefined,
              roles: {
                konselor: roleKonselor,
                pj: rolePj,
                asst: roleAsst,
                masterAdmin: roleMasterAdmin,
              },
            }
          : s
      );
      await onSaveStaff(next);
      onNotify(`Data & password karyawan "${trimmed}" berhasil diperbarui.`);
    } else {
      const duplicate = staffMembers.some(
        (s) => s.name.trim().toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        setFormError(`Karyawan dengan nama "${trimmed}" sudah terdaftar.`);
        return;
      }
      const newStaffId = `stf-${Date.now()}`;
      const pendingAvatar = formAvatarPreview;
      const next: StaffMember[] = [
        ...staffMembers,
        {
          id: newStaffId,
          name: trimmed,
          password: cleanPassword,
          fotoProfil: pendingAvatar || undefined,
          roles: {
            konselor: roleKonselor,
            pj: rolePj,
            asst: roleAsst,
            masterAdmin: roleMasterAdmin,
          },
        },
      ];
      await onSaveStaff(next);
      if (pendingAvatar) {
        void onUpdateStaffAvatar?.(newStaffId, pendingAvatar);
      }
      onNotify(`Karyawan "${trimmed}" berhasil ditambahkan (password awal: ${cleanPassword}).`);
    }
    resetForm();
  };

  const handleEdit = (staff: StaffMember) => {
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin (HAKI / IRMA / SAMSUL) dulu untuk mengedit karyawan.');
      return;
    }
    setEditId(staff.id);
    setName(staff.name);
    setStaffPassword(staff.password || DEFAULT_STAFF_PASSWORD);
    setRoleKonselor(staff.roles.konselor);
    setRolePj(staff.roles.pj);
    setRoleAsst(staff.roles.asst);
    setRoleMasterAdmin(staff.roles.masterAdmin);
    setFormAvatarPreview(staffAvatars[staff.id] || staff.fotoProfil || null);
    setFormError(null);
  };

  const handleToggleRole = (
    id: string,
    key: 'konselor' | 'pj' | 'asst' | 'masterAdmin'
  ) => {
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin (HAKI / IRMA / SAMSUL) dulu untuk mengubah peran jabatan.');
      return;
    }

    const target = staffMembers.find((s) => s.id === id);
    if (!target) return;

    if (key === 'masterAdmin' && !target.roles.masterAdmin) {
      const currentMasterCount = staffMembers.filter((s) => s.roles.masterAdmin).length;
      if (currentMasterCount >= MAX_MASTER_ADMINS) {
        onNotify(
          `Maksimal ${MAX_MASTER_ADMINS} Master Admin aktif (${masterAdmins
            .map((m) => m.name)
            .join(', ')}).`
        );
        return;
      }
    }

    const next = staffMembers.map((s) =>
      s.id === id ? { ...s, roles: { ...s.roles, [key]: !s.roles[key] } } : s
    );
    onSaveStaff(next);
  };

  const handleResetStaffPassword = (staff: StaffMember) => {
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin dulu untuk mereset password karyawan.');
      return;
    }
    const next = staffMembers.map((s) =>
      s.id === staff.id ? { ...s, password: DEFAULT_STAFF_PASSWORD } : s
    );
    onSaveStaff(next);
    onNotify(`Password "${staff.name}" direset ke awal (${DEFAULT_STAFF_PASSWORD}).`);
  };

  const handleDelete = (staff: StaffMember) => {
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin (HAKI / IRMA / SAMSUL) dulu untuk menghapus karyawan.');
      return;
    }
    if (staff.id === effectiveActiveStaffId) {
      onNotify('Tidak dapat menghapus akun Master Admin yang sedang aktif digunakan.');
      return;
    }
    const next = staffMembers.filter((s) => s.id !== staff.id);
    onSaveStaff(next);
    if (editId === staff.id) resetForm();
    onNotify(`Karyawan "${staff.name}" dihapus dari daftar.`);
  };

  const handleResetDefault = () => {
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin (HAKI / IRMA / SAMSUL) dulu untuk mereset daftar default.');
      return;
    }
    onSaveStaff(DEFAULT_STAFF_MEMBERS.map((s) => ({ ...s, roles: { ...s.roles } })));
    resetForm();
    onNotify('Daftar karyawan & 3 Master Admin (HAKI, IRMA, SAMSUL) dikembalikan ke default.');
  };

  const filteredStaff = staffMembers.filter((s) => {
    if (roleFilter === 'ALL') return true;
    return s.roles[roleFilter];
  });

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin (Super Admin) dulu untuk mengubah logo yayasan.');
      return;
    }
    setLogoError(null);
    setIsUploadingLogo(true);
    try {
      const compressedDataUrl = await compressLogoImageOnCanvas(file);
      await onUpdateBrandLogo?.(compressedDataUrl);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memproses foto logo yayasan.');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleRemoveBrandLogo = async () => {
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin (Super Admin) dulu untuk menghapus logo yayasan.');
      return;
    }
    setLogoError(null);
    setIsUploadingLogo(true);
    try {
      await onUpdateBrandLogo?.(null);
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleCopyCodeGs = async () => {
    try {
      await navigator.clipboard.writeText(CODE_GS_TEMPLATE);
      setCopiedCodeGs(true);
      onNotify('Kode Code.gs terbaru berhasil disalin ke clipboard.');
      window.setTimeout(() => setCopiedCodeGs(false), 3000);
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan sorot lalu salin manual dari kotak kode di bawah.');
    }
  };

  const handleDownloadCodeGs = () => {
    try {
      const blob = new Blob([CODE_GS_TEMPLATE], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Code.gs';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify('File Code.gs terbaru berhasil diunduh.');
    } catch {
      onNotify('Gagal mengunduh file Code.gs. Silakan gunakan tombol Salin Kode Code.gs.');
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!activeStaff) {
      onNotify('Silakan masuk atau verifikasi akun pegawai terlebih dahulu.');
      return;
    }
    setAvatarError(null);
    setIsUploadingAvatar(true);
    try {
      const compressedAvatar = await compressProfileAvatarOnCanvas(file);
      await onUpdateStaffAvatar?.(activeStaff.id, compressedAvatar);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Gagal memproses foto profil pegawai.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!activeStaff) return;
    setAvatarError(null);
    setIsUploadingAvatar(true);
    try {
      await onUpdateStaffAvatar?.(activeStaff.id, null);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleFormStaffAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin terlebih dahulu untuk mengatur foto staff.');
      return;
    }
    setFormError(null);
    setIsUploadingFormAvatar(true);
    try {
      const compressedAvatar = await compressProfileAvatarOnCanvas(file);
      setFormAvatarPreview(compressedAvatar);
      if (editId) {
        await onUpdateStaffAvatar?.(editId, compressedAvatar);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto staff.');
    } finally {
      setIsUploadingFormAvatar(false);
    }
  };

  const handleRemoveFormStaffAvatar = async () => {
    if (!isMasterAdminVerified) return;
    setFormError(null);
    setIsUploadingFormAvatar(true);
    try {
      setFormAvatarPreview(null);
      if (editId) {
        await onUpdateStaffAvatar?.(editId, null);
      }
    } finally {
      setIsUploadingFormAvatar(false);
    }
  };

  const handleQuickRowAvatarChange = async (
    staff: StaffMember,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isMasterAdminVerified) {
      onNotify('Verifikasi Master Admin dulu untuk mengubah foto staff lain.');
      return;
    }
    setUploadingRowStaffId(staff.id);
    try {
      const compressedAvatar = await compressProfileAvatarOnCanvas(file);
      await onUpdateStaffAvatar?.(staff.id, compressedAvatar);
      if (editId === staff.id) {
        setFormAvatarPreview(compressedAvatar);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses foto staff.');
    } finally {
      setUploadingRowStaffId(null);
    }
  };

  const activeStaffAvatar = activeStaff
    ? staffAvatars[activeStaff.id] || activeStaff.fotoProfil
    : undefined;

  return (
    <div className="space-y-6">
      {/* Header Pengaturan */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-nawasena-50 text-nawasena-600 flex items-center justify-center shrink-0">
            <UsersRound className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Pengaturan Data Karyawan, Keamanan Password &amp; Tim Rehabilitasi
            </h2>
            <p className="text-xs text-slate-500">
              Setiap karyawan memiliki password masing-masing (password awal: <span className="font-mono font-semibold text-slate-700">123456</span>). Maksimal {MAX_MASTER_ADMINS} orang dapat ditugaskan sebagai <strong>Master Admin</strong> (default: <strong>HAKI</strong>, <strong>IRMA</strong>, <strong>SAMSUL</strong>).
            </p>
          </div>
        </div>
        {isMasterAdminVerified && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSyncStaffNow && (
              <button
                type="button"
                disabled={isSyncingStaff}
                onClick={onSyncStaffNow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5E217A] bg-purple-50 border border-purple-200 hover:bg-purple-100 rounded-xl transition whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingStaff ? 'animate-spin' : ''}`} />
                <span>Sinkron ke Spreadsheet</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
          </div>
        )}
      </div>

      {/* Kartu Foto Profil Sendiri untuk Setiap Pegawai */}
      {activeStaff && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-nawasena-50 text-nawasena-700 flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Foto Profil Saya</h3>
                <p className="text-xs text-slate-500">
                  Foto profil yang diunggah atau diubah di sini otomatis disinkronkan dan tampil juga untuk staf lainnya.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
              {activeStaff.roles.masterAdmin ? 'Super Admin / Master Admin' : 'Pegawai / Staf'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-4">
              <StaffAvatar
                foto={activeStaffAvatar}
                name={activeStaff.name}
                sizeClass="w-16 h-16"
                textClass="text-lg"
                className="border-2 border-white shadow-sm"
              />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">{activeStaff.name}</p>
                <p className="text-[11px] text-slate-500">
                  {activeStaffAvatar
                    ? 'Foto profil aktif di bilah atas aplikasi, halaman masuk, & daftar staf untuk semua pengguna.'
                    : 'Belum ada foto profil. Unggah foto JPG, PNG, atau WebP (otomatis sinkron ke Google Drive & staf lainnya).'}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  {activeStaff.fotoProfil && activeStaff.fotoProfil.startsWith('http') && (
                    <a
                      href={activeStaff.fotoProfil}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-nawasena-700 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Lihat foto di Drive</span>
                    </a>
                  )}
                  <a
                    href={STAFF_PROFILE_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-nawasena-700 hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Buka Folder Foto Karyawan</span>
                  </a>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:ml-auto shrink-0">
              <label
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition cursor-pointer ${
                  isUploadingAvatar ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {isUploadingAvatar
                    ? 'Memproses...'
                    : activeStaffAvatar
                      ? 'Ganti Foto Profil'
                      : 'Upload Foto Profil'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  disabled={isUploadingAvatar}
                  className="hidden"
                />
              </label>

              {activeStaffAvatar && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Foto</span>
                </button>
              )}
            </div>
          </div>

          {avatarError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{avatarError}</span>
            </div>
          )}
        </div>
      )}

      {/* Status Sinkronisasi Apps Script & Master Admin Aktif */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel Verifikasi Akun / Master Admin */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isMasterAdminVerified
                    ? 'bg-[#8CC63F]/20 text-[#6AAE1F]'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {isMasterAdminVerified ? (
                  <Unlock className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Verifikasi Akun Karyawan &amp; Master Admin
                </h3>
                <p className="text-xs text-slate-500">
                  Master Admin aktif saat ini:{' '}
                  <strong>
                    {masterAdmins.length > 0
                      ? masterAdmins.map((m) => m.name).join(', ')
                      : 'Belum ada'}
                  </strong>{' '}
                  ({masterAdmins.length}/{MAX_MASTER_ADMINS})
                </p>
              </div>
            </div>
          </div>

          {activeStaff ? (
            <div className="rounded-xl border border-[#8CC63F]/40 bg-[#8CC63F]/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#6AAE1F] shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[#3E1252]">
                    Masuk sebagai: {activeStaff.name}
                  </div>
                  <div className="text-[11px] text-slate-700">
                    {activeStaff.roles.masterAdmin
                      ? 'Master Admin — Akses penuh kelola karyawan, password, & peran jabatan'
                      : 'Karyawan — Anda dapat mengubah password pribadi pada panel di samping'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogoutStaff}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar / Ganti Akun</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="login-staff-select"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Pilih Karyawan
                  </label>
                  <select
                    id="login-staff-select"
                    value={loginStaffId}
                    onChange={(e) => {
                      setLoginStaffId(e.target.value);
                      setAuthError(null);
                    }}
                    className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-nawasena-500 focus:outline-none"
                  >
                    {staffMembers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.roles.masterAdmin ? '(Master Admin)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="login-staff-pw"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Password (awal: 123456)
                  </label>
                  <div className="relative">
                    <input
                      id="login-staff-pw"
                      type={showLoginPass ? 'text' : 'password'}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value.replace(/\D/g, ''))}
                      placeholder="Masukkan password angka..."
                      className="w-full pl-3 pr-9 py-2 text-xs font-mono tabular-nums tracking-wider border border-slate-300 rounded-xl focus:ring-2 focus:ring-nawasena-500 focus:outline-none placeholder:font-sans placeholder:tracking-normal"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((v) => !v)}
                      aria-label="Tampilkan atau sembunyikan password"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showLoginPass ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {authError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Verifikasi &amp; Buka Akses</span>
              </button>
            </form>
          )}
        </div>

        {/* Panel Ubah Password Sendiri oleh Karyawan */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-[#5E217A] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Ubah &amp; Simpan Password Terbaru Karyawan
                </h3>
                <p className="text-xs text-slate-500">
                  Setiap karyawan dapat mengganti password awal (<span className="font-mono">123456</span>) dengan password pribadi masing-masing.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowChangePass((v) => !v)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
            >
              {showChangePass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showChangePass ? 'Sembunyikan' : 'Tampilkan'}</span>
            </button>
          </div>

          <form onSubmit={handleChangePasswordSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pw-staff-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nama Karyawan
                </label>
                <select
                  id="pw-staff-select"
                  value={pwStaffId}
                  onChange={(e) => {
                    setPwStaffId(e.target.value);
                    setPwError(null);
                  }}
                  className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-nawasena-500 focus:outline-none"
                >
                  {staffMembers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pw-old"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Password Lama
                </label>
                <input
                  id="pw-old"
                  type={showChangePass ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value.replace(/\D/g, ''))}
                  placeholder="Awal: 123456"
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums tracking-wider border border-slate-300 rounded-xl focus:ring-2 focus:ring-nawasena-500 focus:outline-none placeholder:font-sans placeholder:tracking-normal"
                />
              </div>

              <div>
                <label
                  htmlFor="pw-new"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Password Baru
                </label>
                <input
                  id="pw-new"
                  type={showChangePass ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value.replace(/\D/g, ''))}
                  placeholder="Minimal 4 angka"
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums tracking-wider border border-slate-300 rounded-xl focus:ring-2 focus:ring-nawasena-500 focus:outline-none placeholder:font-sans placeholder:tracking-normal"
                />
              </div>

              <div>
                <label
                  htmlFor="pw-confirm"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Ulangi Password Baru
                </label>
                <input
                  id="pw-confirm"
                  type={showChangePass ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  minLength={4}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ketik ulang password angka"
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums tracking-wider border border-slate-300 rounded-xl focus:ring-2 focus:ring-nawasena-500 focus:outline-none placeholder:font-sans placeholder:tracking-normal"
                />
              </div>
            </div>

            {pwError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                <span>{pwError}</span>
              </div>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#5E217A] hover:bg-[#3E1252] rounded-xl transition"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Password Baru</span>
            </button>
          </form>
        </div>
      </div>

      {/* Form Tambah/Edit Karyawan + Tabel Daftar Karyawan */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Tambah / Edit Karyawan (Hanya untuk Master Admin) */}
        {isMasterAdminVerified && (
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 h-fit">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {editId ? 'Edit Data & Password Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Dikelola oleh Master Admin (<strong>HAKI</strong>, <strong>IRMA</strong>, atau{' '}
                <strong>SAMSUL</strong>).
              </p>
            </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="staff-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap Karyawan *
              </label>
              <input
                id="staff-name"
                type="text"
                required
                value={name}
                onChange={(e) =>
                  setName(formatInputWithCursor(e.target, formatIndonesianName))
                }
                placeholder="Contoh: Ahmad Hidayat"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Foto Profil Staff{' '}
                <span className="text-slate-400 font-normal">(tampil di semua akun staf)</span>
              </span>
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <StaffAvatar
                  foto={formAvatarPreview}
                  name={name || 'Staff'}
                  sizeClass="w-11 h-11"
                  textClass="text-xs"
                  className="border border-white shadow-sm"
                />
                <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                  <label
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-lg transition cursor-pointer ${
                      isUploadingFormAvatar ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {isUploadingFormAvatar
                        ? 'Memproses...'
                        : formAvatarPreview
                          ? 'Ganti Foto'
                          : 'Upload Foto'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFormStaffAvatarChange}
                      disabled={isUploadingFormAvatar}
                      className="hidden"
                    />
                  </label>
                  {formAvatarPreview && (
                    <button
                      type="button"
                      disabled={isUploadingFormAvatar}
                      onClick={() => void handleRemoveFormStaffAvatar()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="staff-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Password Karyawan{' '}
                <span className="text-slate-400 font-normal">(default: 123456)</span>
              </label>
              <div className="relative">
                <input
                  id="staff-password"
                  type={showFormPass ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full pl-3.5 pr-9 py-2 text-sm font-mono tabular-nums tracking-wider border border-slate-300 rounded-xl focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowFormPass((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password form"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showFormPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Peran / Jabatan dalam Sistem *
              </span>
              <div className="space-y-2">
                <label className="flex items-center gap-2.5 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition">
                  <input
                    type="checkbox"
                    checked={roleKonselor}
                    onChange={(e) => setRoleKonselor(e.target.checked)}
                    className="w-4 h-4 text-nawasena-600 rounded focus:ring-nawasena-500"
                  />
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">Konselor</span>
                    <span className="block text-[11px] text-slate-500">
                      Pilihan Nama Konselor &amp; rekap bulanan
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition">
                  <input
                    type="checkbox"
                    checked={rolePj}
                    onChange={(e) => setRolePj(e.target.checked)}
                    className="w-4 h-4 text-nawasena-600 rounded focus:ring-nawasena-500"
                  />
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">PJ Penjemput</span>
                    <span className="block text-[11px] text-slate-500">
                      Pilihan PJ Penjemputan
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition">
                  <input
                    type="checkbox"
                    checked={roleAsst}
                    onChange={(e) => setRoleAsst(e.target.checked)}
                    className="w-4 h-4 text-nawasena-600 rounded focus:ring-nawasena-500"
                  />
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">
                      Asisten Konselor
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Pilihan Asst. Konselor pendamping
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 border border-purple-200 bg-purple-50/50 rounded-xl cursor-pointer hover:bg-purple-50 transition">
                  <input
                    type="checkbox"
                    checked={roleMasterAdmin}
                    onChange={(e) => setRoleMasterAdmin(e.target.checked)}
                    className="w-4 h-4 text-nawasena-600 rounded focus:ring-nawasena-500"
                  />
                  <div>
                    <span className="block text-xs font-bold text-nawasena-900">
                      Master Admin ({masterAdmins.length}/{MAX_MASTER_ADMINS})
                    </span>
                    <span className="block text-[11px] text-nawasena-800/80">
                      Hak penuh manajemen karyawan &amp; keamanan (maks. 3 orang)
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {formError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={!isMasterAdminVerified}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl shadow-sm transition disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                <span>{editId ? 'Simpan Perubahan' : 'Simpan Karyawan'}</span>
              </button>
              {editId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3.5 py-2.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                >
                  Batal
                </button>
              )}
            </div>
            </form>
          </div>
        )}

        {/* Tabel Daftar Karyawan */}
        <div
          className={`${
            isMasterAdminVerified ? 'lg:col-span-2' : 'lg:col-span-3'
          } bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Daftar Karyawan Terdaftar</h3>
              <p className="text-xs text-slate-500 tabular-nums">
                Menampilkan {filteredStaff.length} dari {staffMembers.length} karyawan ·{' '}
                {masterAdmins.length}/{MAX_MASTER_ADMINS} Master Admin
              </p>
            </div>
            <select
              value={roleFilter}
              onChange={(e) =>
                setRoleFilter(
                  e.target.value as 'ALL' | 'konselor' | 'pj' | 'asst' | 'masterAdmin'
                )
              }
              aria-label="Filter peran karyawan"
              className="text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-nawasena-500"
            >
              <option value="ALL">Semua Peran</option>
              <option value="masterAdmin">Peran: Master Admin</option>
              <option value="konselor">Peran: Konselor</option>
              <option value="pj">Peran: PJ Penjemput</option>
              <option value="asst">Peran: Asisten Konselor</option>
            </select>
          </div>

          <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
            <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 text-center w-12">No</th>
                  <th className="py-3 px-4">Nama Karyawan</th>
                  <th className="py-3 px-3">Status Password</th>
                  <th className="py-3 px-3 text-center">Master Admin</th>
                  <th className="py-3 px-3 text-center">Konselor</th>
                  <th className="py-3 px-3 text-center">PJ Penjemput</th>
                  <th className="py-3 px-3 text-center">Asisten</th>
                  {isMasterAdminVerified && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isMasterAdminVerified ? 8 : 7}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      Belum ada karyawan pada kategori peran ini.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((s, idx) => {
                    const isDefaultPw = (s.password || DEFAULT_STAFF_PASSWORD) === DEFAULT_STAFF_PASSWORD;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50 transition">
                        <td className="py-2.5 px-4 text-center font-medium text-slate-500 font-mono tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {(() => {
                            const rowAvatar = staffAvatars[s.id] || s.fotoProfil;
                            return (
                              <div className="flex items-center gap-2.5">
                                <StaffAvatar
                                  foto={rowAvatar}
                                  name={s.name}
                                  sizeClass="w-7 h-7"
                                  textClass="text-[10px]"
                                />
                                <div className="flex items-center gap-1.5">
                                  <span>{s.name}</span>
                                  {rowAvatar && rowAvatar.startsWith('http') && (
                                    <a
                                      href={rowAvatar}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Buka foto profil di Google Drive"
                                      className="text-nawasena-600 hover:text-nawasena-800"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-3 text-[11px]">
                          {isDefaultPw ? (
                            <span className="font-mono text-amber-700">Default (123456)</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-[#6AAE1F]">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Kustom (Diubah)</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!isMasterAdminVerified}
                            checked={s.roles.masterAdmin}
                            onChange={() => handleToggleRole(s.id, 'masterAdmin')}
                            aria-label={`Peran Master Admin untuk ${s.name}`}
                            className="w-4 h-4 text-nawasena-600 rounded border-slate-300 focus:ring-nawasena-500 cursor-pointer disabled:cursor-default disabled:opacity-75"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!isMasterAdminVerified}
                            checked={s.roles.konselor}
                            onChange={() => handleToggleRole(s.id, 'konselor')}
                            aria-label={`Peran Konselor untuk ${s.name}`}
                            className="w-4 h-4 text-nawasena-600 rounded border-slate-300 focus:ring-nawasena-500 cursor-pointer disabled:cursor-default disabled:opacity-75"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!isMasterAdminVerified}
                            checked={s.roles.pj}
                            onChange={() => handleToggleRole(s.id, 'pj')}
                            aria-label={`Peran PJ Penjemput untuk ${s.name}`}
                            className="w-4 h-4 text-nawasena-600 rounded border-slate-300 focus:ring-nawasena-500 cursor-pointer disabled:cursor-default disabled:opacity-75"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!isMasterAdminVerified}
                            checked={s.roles.asst}
                            onChange={() => handleToggleRole(s.id, 'asst')}
                            aria-label={`Peran Asisten Konselor untuk ${s.name}`}
                            className="w-4 h-4 text-nawasena-600 rounded border-slate-300 focus:ring-nawasena-500 cursor-pointer disabled:cursor-default disabled:opacity-75"
                          />
                        </td>
                        {isMasterAdminVerified && (
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <label
                                title="Upload / Ganti Foto Staff"
                                className={`p-1.5 text-slate-500 hover:text-nawasena-700 hover:bg-nawasena-50 rounded-lg transition cursor-pointer ${
                                  uploadingRowStaffId === s.id ? 'opacity-50 pointer-events-none' : ''
                                }`}
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => void handleQuickRowAvatarChange(s, e)}
                                  disabled={uploadingRowStaffId === s.id}
                                  className="hidden"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => handleResetStaffPassword(s)}
                                title="Reset Password ke 123456"
                                className="p-1.5 text-slate-500 hover:text-[#5E217A] hover:bg-purple-50 rounded-lg transition"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEdit(s)}
                                title="Edit Karyawan"
                                className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(s)}
                                title="Hapus Karyawan"
                                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Pengaturan Foto Logo Yayasan (Hanya untuk Master Admin) */}
      {isMasterAdminVerified && (
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#8CC63F]/15 text-[#6AAE1F] flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Logo Yayasan</h3>
              <p className="text-xs text-slate-500">
                Ditampilkan pada bilah atas aplikasi &amp; halaman masuk. Foto logo disimpan ke{' '}
                <a
                  href={STAFF_PROFILE_DRIVE_FOLDER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#5E217A] hover:underline"
                >
                  Folder Drive Yayasan &amp; Karyawan
                </a>{' '}
                agar langsung sinkron tanpa perlu login ulang.
              </p>
            </div>
          </div>

          {!isMasterAdminVerified && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Khusus Super Admin / Master Admin</span>
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-3.5">
            <BrandLogoImage
              logo={brandLogo}
              alt="Preview Logo Yayasan"
              wrapperClassName="w-16 h-16 rounded-2xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 shadow-sm overflow-hidden"
              fallbackWrapperClassName="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#8CC63F] to-[#6AAE1F] flex items-center justify-center text-white shadow-sm shrink-0"
              iconClassName="w-8 h-8"
            />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-800">
                {brandLogo ? 'Logo kustom sedang aktif' : 'Menggunakan ikon bawaan aplikasi'}
              </p>
              <p className="text-[11px] text-slate-500">
                Disarankan PNG latar transparan, JPG, atau WebP (dikompres otomatis maks. 320px).
              </p>
            </div>
          </div>

          {isMasterAdminVerified && (
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto shrink-0">
              <label
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition cursor-pointer ${
                  isUploadingLogo ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {isUploadingLogo
                    ? 'Memproses...'
                    : brandLogo
                      ? 'Ganti Logo'
                      : 'Upload Logo Yayasan'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  disabled={isUploadingLogo}
                  className="hidden"
                />
              </label>

              {brandLogo && (
                <button
                  type="button"
                  disabled={isUploadingLogo}
                  onClick={() => void handleRemoveBrandLogo()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Pakai Ikon Bawaan</span>
                </button>
              )}
            </div>
          )}
        </div>

        {logoError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{logoError}</span>
          </div>
        )}
      </div>
      )}

      {/* Pengaturan URL Web App Google Apps Script (Hanya untuk Master Admin / Super Admin) */}
      {isMasterAdminVerified && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#5E217A] flex items-center justify-center shrink-0">
                <Link2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Koneksi URL Web App Google Apps Script
                </h3>
                <p className="text-xs text-slate-500">
                  Terhubung ke tab <strong>Data Klien</strong> &amp; <strong>Data Karyawan</strong> pada Google Spreadsheet Anda.
                </p>
              </div>
            </div>

            {staffSyncStatus && (
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg">
                <Cloud className="w-3.5 h-3.5 text-nawasena-600 shrink-0" />
                <span>{staffSyncStatus}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSaveGasUrl} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              placeholder={DEFAULT_GAS_API_URL}
              aria-label="URL Web App Google Apps Script"
              className="flex-1 px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-nawasena-500 focus:border-nawasena-500 focus:outline-none"
            />
            <div className="flex gap-2 shrink-0">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan URL</span>
              </button>
              <button
                type="button"
                onClick={handleResetGasUrl}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Default</span>
              </button>
              <button
                type="button"
                disabled={isCheckingDrive}
                onClick={() => void handleCheckDriveAccess()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#5E217A] bg-purple-50 border border-purple-200 hover:bg-purple-100 rounded-xl transition disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingDrive ? 'animate-spin' : ''}`} />
                <span>{isCheckingDrive ? 'Mengecek...' : 'Cek 6 Folder Drive'}</span>
              </button>
            </div>
          </form>

          {driveDiagError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
            >
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{driveDiagError}</span>
            </div>
          )}

          {driveDiagFolders && driveDiagFolders.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  Hasil Pengecekan 6 Folder Google Drive
                </span>
                {driveDiagAccount && (
                  <span className="text-[11px] font-mono text-slate-600">
                    Akun Apps Script: <strong>{driveDiagAccount}</strong>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {driveDiagFolders.map((item) => {
                  const ok = item.accessible && item.canEdit;
                  return (
                    <div
                      key={item.key}
                      className={`rounded-lg border px-3 py-2 text-[11px] ${
                        ok
                          ? 'bg-[#8CC63F]/15 border-[#8CC63F]/40 text-[#3E1252]'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>{item.label}</span>
                        <span className="font-mono text-[10px]">
                          {ok ? item.permission : item.accessible ? item.permission : 'NO ACCESS'}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] opacity-80 truncate mt-0.5">
                        {item.folderName || item.folderId}
                      </p>
                      {!ok && (
                        <p className="text-[10px] mt-1 font-medium">
                          {item.error ||
                            'Hanya bisa lihat (Viewer). Bagikan folder ini sebagai Editor ke akun Apps Script.'}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pasang Aplikasi di HP Android & iPhone (Tersedia untuk semua akun) */}
      <PWAInstallBanner variant="settings-section" />

      {/* Panel Salin Code.gs Terbaru untuk Update Apps Script (Hanya untuk Master Admin) */}
      {isMasterAdminVerified && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#5E217A] flex items-center justify-center shrink-0">
                <FileCode2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Kode Code.gs Terbaru (5 Menu • 28 Hari • Sinkron Tahapan Klien)
                </h3>
                <p className="text-xs text-slate-500">
                  Salin seluruh kode ini ke file <strong>Code.gs</strong> di Editor Google Apps Script (pastikan tidak ada file cadangan lain yang punya fungsi <strong>onOpen</strong>), klik <strong>Simpan</strong>, <strong>Refresh (F5)</strong> Spreadsheet, lalu jalankan <strong>Nawasena Admin → Perbarui Semua</strong>. Terakhir klik <strong>Deploy → Manage deployments → Edit → New version → Deploy</strong>.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyCodeGs()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-nawasena-600 hover:bg-nawasena-700 rounded-xl transition"
              >
                {copiedCodeGs ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Kode Code.gs</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadCodeGs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-nawasena-800 bg-nawasena-50 border border-nawasena-200 hover:bg-nawasena-100 rounded-xl transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Code.gs</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCodeGs((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                <span>{showCodeGs ? 'Sembunyikan Kode' : 'Lihat Kode'}</span>
              </button>
            </div>
          </div>

          {showCodeGs && (
            <textarea
              readOnly
              rows={14}
              value={CODE_GS_TEMPLATE}
              aria-label="Isi file Code.gs terbaru"
              className="w-full p-3.5 text-[11px] font-mono bg-slate-900 text-slate-100 rounded-xl border border-slate-700 focus:outline-none"
            />
          )}
        </div>
      )}
    </div>
  );
};
