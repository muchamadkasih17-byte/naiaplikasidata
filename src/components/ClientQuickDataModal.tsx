import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  LogOut,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import {
  ClientPostPayload,
  ClientRecord,
  createEmptyClientForm,
  SUMBER_BIAYA_OPTIONS,
  SUMBER_PASIEN_OPTIONS,
  TAT_OPTIONS,
} from '../types/client';
import { saveClient, StaffMemberRecord } from '../services/api';
import { getClientData10FieldsCompleteness } from '../utils/tahapan';
import {
  getClientDisplayName,
  getMonthNameFromDate,
  getStaffAssignmentRoleForClient,
  getTanggalKedatanganRaw,
  isClientDischarged,
  toDateInputValue,
} from '../utils/helpers';

interface ClientQuickDataModalProps {
  client: ClientRecord | null;
  staffMembers: StaffMemberRecord[];
  loggedInStaff: {
    id: string;
    name: string;
    roles: { masterAdmin: boolean; konselor?: boolean; asst?: boolean };
  } | null;
  onClose: () => void;
  onSaved: (updatedClient: ClientRecord, message: string, previousClient?: ClientRecord) => void;
  onRequestDischarge: (client: ClientRecord) => void;
  onUndoDischarge: (client: ClientRecord) => Promise<void>;
  onOpenFullForm: (client: ClientRecord) => void;
}

interface QuickFormState {
  nama: string;
  rm: string;
  lp: string;
  tglKedatangan: string;
  asalKedatangan: string;
  statusTat: string;
  sumberBiaya: string;
  konselor: string;
  asisten: string;
  penjelasanGrup: string;
}

export const ClientQuickDataModal: React.FC<ClientQuickDataModalProps> = ({
  client,
  staffMembers,
  loggedInStaff,
  onClose,
  onSaved,
  onRequestDischarge,
  onUndoDischarge,
  onOpenFullForm,
}) => {
  const [form, setForm] = useState<QuickFormState>({
    nama: '',
    rm: '',
    lp: '',
    tglKedatangan: '',
    asalKedatangan: '',
    statusTat: '',
    sumberBiaya: '',
    konselor: '',
    asisten: '',
    penjelasanGrup: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    setForm({
      nama: String(client['NAMA LENGKAP'] || client['NAMA SEMENTARA'] || '').trim(),
      rm: String(client['NO REKAM MEDIS'] || '').trim(),
      lp: String(client['L/P'] || '').trim().toUpperCase(),
      tglKedatangan: toDateInputValue(getTanggalKedatanganRaw(client)),
      asalKedatangan: String(client['SUMBER PASIEN'] || '').trim(),
      statusTat: String(client['TAT / TAT MEDIS'] || '').trim(),
      sumberBiaya: String(client['SUMBER BIAYA'] || '').trim(),
      konselor: String(client['NAMA KONSELOR'] || '').trim(),
      asisten: String(client['ASST. KONSELOR'] || '').trim(),
      penjelasanGrup: String(client['PENJELASAN DARI GRUP'] || '').trim(),
    });
    setError(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving && !isUndoing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [client, isSaving, isUndoing, onClose]);

  const draftRecord = useMemo<ClientRecord>(() => {
    const base = client ? { ...client } : createEmptyClientForm();
    return {
      ...base,
      'NAMA LENGKAP': form.nama,
      'NAMA SEMENTARA': client?.['NAMA SEMENTARA'] || form.nama,
      'NO REKAM MEDIS': form.rm,
      'L/P': form.lp,
      'TANGGAL KEDATANGAN': form.tglKedatangan,
      'SUMBER PASIEN': form.asalKedatangan,
      'TAT / TAT MEDIS': form.statusTat,
      'SUMBER BIAYA': form.sumberBiaya,
      'NAMA KONSELOR': form.konselor,
      'ASST. KONSELOR': form.asisten,
      'PENJELASAN DARI GRUP': form.penjelasanGrup,
    };
  }, [client, form]);

  const isAdminRole = Boolean(loggedInStaff?.roles.masterAdmin);
  const assignedRoleForDraft =
    client && loggedInStaff ? getStaffAssignmentRoleForClient(client, loggedInStaff) : null;
  const isAsistenView = Boolean(
    !isAdminRole &&
      (assignedRoleForDraft === 'ASISTEN' ||
        (loggedInStaff && !loggedInStaff.roles.konselor && Boolean(loggedInStaff.roles.asst)))
  );

  const completeness = useMemo(
    () =>
      getClientData10FieldsCompleteness(draftRecord, {
        roleView: isAdminRole ? 'admin' : isAsistenView ? 'asisten' : 'konselor',
      }),
    [draftRecord, isAdminRole, isAsistenView]
  );

  const konselorOptions = useMemo(() => {
    const list = staffMembers
      .filter((s) => s.roles.konselor)
      .map((s) => s.name.trim())
      .filter(Boolean);
    if (form.konselor && !list.includes(form.konselor)) list.push(form.konselor);
    return list;
  }, [staffMembers, form.konselor]);

  const asistenOptions = useMemo(() => {
    const list = staffMembers
      .filter((s) => s.roles.asst)
      .map((s) => s.name.trim())
      .filter(Boolean);
    if (form.asisten && !list.includes(form.asisten)) list.push(form.asisten);
    return list;
  }, [staffMembers, form.asisten]);

  if (!client) return null;

  const isAdmin = Boolean(loggedInStaff?.roles.masterAdmin);
  const assignedRole = loggedInStaff
    ? getStaffAssignmentRoleForClient(client, loggedInStaff)
    : null;
  const canEdit = isAdmin || assignedRole === 'KONSELOR' || assignedRole === 'ASISTEN';
  const canManageDischarge = canEdit;
  const discharged = isClientDischarged(client);

  const fieldCls = (value: string) =>
    `w-full px-3 py-2 text-sm rounded-xl border bg-white focus:outline-none focus:ring-2 transition ${
      !value.trim()
        ? 'border-amber-400 bg-amber-50/40 focus:ring-amber-400'
        : 'border-slate-300 focus:ring-[#5E217A]'
    } ${!canEdit ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : ''}`;

  const renderMissingLabel = (value: string) =>
    !value.trim() ? (
      <span className="text-[11px] font-bold text-amber-700 ml-1.5">Belum diisi</span>
    ) : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setIsSaving(true);
    setError(null);
    try {
      const originalRm = String(client['NO REKAM MEDIS'] || '').trim();
      const nextRm = form.rm.trim();
      const rmChangedManually = nextRm !== originalRm && nextRm !== '';
      const updatedBulan = form.tglKedatangan
        ? getMonthNameFromDate(form.tglKedatangan)
        : String(client['BULAN'] || '').trim();

      const prevAsst = String(client['ASST. KONSELOR'] || '').trim();
      const nextAsst = isAsistenView
        ? String(client['ASST. KONSELOR'] || form.asisten || loggedInStaff?.name || '').trim()
        : form.asisten.trim();
      const nextKonselor = isAdmin
        ? form.konselor.trim()
        : String(client['NAMA KONSELOR'] || form.konselor || '').trim();

      const updatedClient: ClientRecord = {
        ...client,
        'NAMA LENGKAP': form.nama.trim(),
        'NAMA SEMENTARA': String(client['NAMA SEMENTARA'] || '').trim() || form.nama.trim(),
        'NO REKAM MEDIS': nextRm,
        'L/P': form.lp.trim().toUpperCase(),
        'TANGGAL KEDATANGAN': form.tglKedatangan,
        'BULAN': updatedBulan,
        'SUMBER PASIEN': form.asalKedatangan.trim(),
        'TAT / TAT MEDIS': form.statusTat.trim(),
        'SUMBER BIAYA': form.sumberBiaya.trim(),
        'NAMA KONSELOR': nextKonselor,
        'ASST. KONSELOR': nextAsst,
        'PENJELASAN DARI GRUP': form.penjelasanGrup.trim(),
        'MODE NO RM': rmChangedManually ? 'MANUAL' : client['MODE NO RM'] || 'AUTO',
      };

      const payload: ClientPostPayload = {
        ...createEmptyClientForm(),
        ...updatedClient,
        action: 'update',
        skipResequence: true,
        lockAsstForStaff: isAsistenView,
        isRmManual: rmChangedManually || client['MODE NO RM'] === 'MANUAL',
        rmMode: rmChangedManually ? 'MANUAL' : (client['MODE NO RM'] as 'AUTO' | 'MANUAL') || 'AUTO',
        rowNumber: client._rowNumber,
        _rowNumber: client._rowNumber,
        originalNoRekamMedis: originalRm,
        originalNamaLengkap: String(client['NAMA LENGKAP'] || '').trim(),
      };

      await saveClient(payload);
      const savedMsg =
        !isAsistenView && prevAsst && nextAsst && prevAsst.toLowerCase() !== nextAsst.toLowerCase()
          ? `Asisten diganti ke ${nextAsst}. Seluruh data sebelumnya tetap utuh dan berpindah ke ${nextAsst}.`
          : !isAsistenView && prevAsst && !nextAsst
            ? `Asisten dilepas. Seluruh data sebelumnya tetap utuh dan kembali ke Konselor.`
            : 'Data klien berhasil diperbarui.';
      onSaved(updatedClient, savedMsg, client);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data klien.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUndo = async () => {
    setIsUndoing(true);
    setError(null);
    try {
      await onUndoDischarge(client);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan kepulangan.');
    } finally {
      setIsUndoing(false);
    }
  };

  const clientTitle = getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || 'Klien');

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!isSaving && !isUndoing) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-xl max-h-[92vh] sm:rounded-2xl rounded-t-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#5E217A] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold truncate">Data Klien</h3>
            <p className="text-xs text-purple-100 truncate mt-0.5">{clientTitle}</p>
          </div>
          <button
            type="button"
            disabled={isSaving || isUndoing}
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-lg hover:bg-white/15 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status kelengkapan */}
        <div className="px-5 py-3 border-b border-slate-200 bg-[#F7F9F2] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {completeness.isComplete ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Data klien lengkap
            </span>
          ) : (
            <span className="text-xs font-bold text-amber-800">
              Data klien: {completeness.filledCount}/{completeness.totalCount} lengkap
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullForm(client);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E217A] hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Buka Form Rekam Medis Lengkap</span>
          </button>
        </div>

        {/* 10 Field */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="qk-nama" className="block text-xs font-bold text-slate-700 mb-1">
                Nama{renderMissingLabel(form.nama)}
              </label>
              <input
                id="qk-nama"
                type="text"
                disabled={!canEdit}
                value={form.nama}
                onChange={(e) => setForm((p) => ({ ...p, nama: e.target.value }))}
                placeholder="Nama klien"
                className={fieldCls(form.nama)}
              />
            </div>

            <div>
              <label htmlFor="qk-rm" className="block text-xs font-bold text-slate-700 mb-1">
                Nomor RM{renderMissingLabel(form.rm)}
              </label>
              <input
                id="qk-rm"
                type="text"
                disabled={!canEdit}
                value={form.rm}
                onChange={(e) => setForm((p) => ({ ...p, rm: e.target.value }))}
                placeholder="Contoh: 00123 atau NAI/L/..."
                className={`${fieldCls(form.rm)} font-mono`}
              />
            </div>

            <div>
              <label htmlFor="qk-lp" className="block text-xs font-bold text-slate-700 mb-1">
                Jenis Kelamin{renderMissingLabel(form.lp)}
              </label>
              <select
                id="qk-lp"
                disabled={!canEdit}
                value={form.lp}
                onChange={(e) => setForm((p) => ({ ...p, lp: e.target.value }))}
                className={fieldCls(form.lp)}
              >
                <option value="">-- Pilih --</option>
                <option value="L">L (Laki-laki)</option>
                <option value="P">P (Perempuan)</option>
              </select>
            </div>

            <div>
              <label htmlFor="qk-tgl" className="block text-xs font-bold text-slate-700 mb-1">
                Tgl Kedatangan{renderMissingLabel(form.tglKedatangan)}
              </label>
              <input
                id="qk-tgl"
                type="date"
                disabled={!canEdit}
                value={form.tglKedatangan}
                onChange={(e) => setForm((p) => ({ ...p, tglKedatangan: e.target.value }))}
                className={`${fieldCls(form.tglKedatangan)} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="qk-asal" className="block text-xs font-bold text-slate-700 mb-1">
                Asal Kedatangan{renderMissingLabel(form.asalKedatangan)}
              </label>
              <input
                id="qk-asal"
                type="text"
                list="qk-asal-list"
                disabled={!canEdit}
                value={form.asalKedatangan}
                onChange={(e) => setForm((p) => ({ ...p, asalKedatangan: e.target.value }))}
                placeholder="Pilih / ketik asal kedatangan"
                className={fieldCls(form.asalKedatangan)}
              />
              <datalist id="qk-asal-list">
                {SUMBER_PASIEN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="qk-status" className="block text-xs font-bold text-slate-700 mb-1">
                Status{renderMissingLabel(form.statusTat)}
              </label>
              <input
                id="qk-status"
                type="text"
                list="qk-status-list"
                disabled={!canEdit}
                value={form.statusTat}
                onChange={(e) => setForm((p) => ({ ...p, statusTat: e.target.value }))}
                placeholder="TAT / NON TAT / MEDIS"
                className={fieldCls(form.statusTat)}
              />
              <datalist id="qk-status-list">
                {TAT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="qk-biaya" className="block text-xs font-bold text-slate-700 mb-1">
                Sumber Biaya{renderMissingLabel(form.sumberBiaya)}
              </label>
              <input
                id="qk-biaya"
                type="text"
                list="qk-biaya-list"
                disabled={!canEdit}
                value={form.sumberBiaya}
                onChange={(e) => setForm((p) => ({ ...p, sumberBiaya: e.target.value }))}
                placeholder="MANDIRI / Lain-lain"
                className={fieldCls(form.sumberBiaya)}
              />
              <datalist id="qk-biaya-list">
                {SUMBER_BIAYA_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            {isAsistenView ? (
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="qk-asisten-locked" className="block text-xs font-bold text-slate-700">
                    Asisten Konselor
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                    <Lock className="w-3 h-3" />
                    <span>Dikunci · Pilihan Konselor</span>
                  </span>
                </div>
                <input
                  id="qk-asisten-locked"
                  type="text"
                  disabled
                  value={String(client['ASST. KONSELOR'] || form.asisten || loggedInStaff?.name || '').trim()}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-slate-100 text-slate-600 cursor-not-allowed"
                />
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="qk-konselor" className="block text-xs font-bold text-slate-700 mb-1">
                    Konselor{renderMissingLabel(form.konselor)}
                  </label>
                  <select
                    id="qk-konselor"
                    disabled={!canEdit || !isAdmin}
                    value={form.konselor}
                    onChange={(e) => setForm((p) => ({ ...p, konselor: e.target.value }))}
                    className={`${fieldCls(form.konselor)} ${!isAdmin ? 'bg-slate-100 text-slate-600' : ''}`}
                  >
                    <option value="">-- Pilih Konselor --</option>
                    {konselorOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="qk-asisten" className="block text-xs font-bold text-slate-700 mb-1">
                    Asisten Konselor
                  </label>
                  <select
                    id="qk-asisten"
                    disabled={!canEdit}
                    value={form.asisten}
                    onChange={(e) => setForm((p) => ({ ...p, asisten: e.target.value }))}
                    className={fieldCls(form.asisten)}
                  >
                    <option value="">-- Tanpa Asisten (Ditangani Sendiri) --</option>
                    {asistenOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  {String(client['ASST. KONSELOR'] || '').trim() &&
                    form.asisten.trim().toLowerCase() !==
                      String(client['ASST. KONSELOR'] || '').trim().toLowerCase() && (
                      <p className="text-[11px] font-medium text-[#5E217A] mt-1">
                        {form.asisten.trim()
                          ? `Data yang sudah diisi asisten sebelumnya tetap utuh dan berpindah ke ${form.asisten.trim()}.`
                          : 'Data yang sudah diisi asisten sebelumnya tetap utuh dan dapat dilanjutkan oleh Konselor atau asisten baru.'}
                      </p>
                    )}
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label htmlFor="qk-penjelasan" className="block text-xs font-bold text-slate-700 mb-1">
                Penjelasan dari Grup{renderMissingLabel(form.penjelasanGrup)}
              </label>
              <textarea
                id="qk-penjelasan"
                rows={4}
                disabled={!canEdit}
                value={form.penjelasanGrup}
                onChange={(e) => setForm((p) => ({ ...p, penjelasanGrup: e.target.value }))}
                placeholder="Catatan atau penjelasan lengkap dari grup..."
                className={fieldCls(form.penjelasanGrup)}
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {/* Tombol Pulangkan Klien / Batalkan Kepulangan */}
          {canManageDischarge && (
            <div className="pt-4 border-t border-slate-200">
              {!discharged ? (
                <button
                  type="button"
                  disabled={isSaving || isUndoing}
                  onClick={() => onRequestDischarge(client)}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Pulangkan Klien</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSaving || isUndoing}
                  onClick={() => void handleUndo()}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-amber-800 bg-amber-50 border border-amber-400 hover:bg-amber-100 rounded-xl transition disabled:opacity-50"
                >
                  {isUndoing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                  <span>Batalkan Kepulangan</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isSaving || isUndoing}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition"
          >
            Tutup
          </button>
          {canEdit && (
            <button
              type="submit"
              disabled={isSaving || isUndoing}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-bold text-white bg-[#6AAE1F] hover:bg-[#5B9819] rounded-xl shadow-xs transition disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Simpan</span>
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
