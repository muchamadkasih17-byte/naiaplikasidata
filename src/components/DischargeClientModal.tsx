import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, LogOut, X } from 'lucide-react';
import { ClientPostPayload, ClientRecord, createEmptyClientForm } from '../types/client';
import { TahapanClientRow, TahapanCukup1xDecision } from '../types/tahapan';
import { saveClient } from '../services/api';
import {
  getClientCardTahapanInfo,
  getDischargeDurationDays,
  getRunningCareDayInfo,
  getTodayIsoLocal,
  MIN_CARE_DAYS,
} from '../utils/tahapan';
import {
  calculate23HariStatus,
  calculateDaysBetween,
  getClientDisplayName,
  getTanggalKedatanganRaw,
  toDateInputValue,
} from '../utils/helpers';

const ALASAN_PULANG_OPTIONS = [
  'Selesai Program',
  'Minta Pulang',
  'Melanggar',
  'Lainnya',
] as const;

interface DischargeClientModalProps {
  client: ClientRecord | null;
  loggedInStaff: {
    id: string;
    name: string;
    roles: { masterAdmin: boolean };
  } | null;
  tahapanRows: TahapanClientRow[];
  tahapanDecisions: Record<string, TahapanCukup1xDecision>;
  onClose: () => void;
  onSuccess: (info: {
    client: ClientRecord;
    clientName: string;
    noRekamMedis: string;
    tanggalKedatangan: string;
    tanggalKepulangan: string;
    lamaPerawatan: string;
    actualDays: number | null;
    status23Hari: string;
    dischargedById?: string;
    dischargedByName: string;
  }) => void;
}

export const DischargeClientModal: React.FC<DischargeClientModalProps> = ({
  client,
  loggedInStaff,
  tahapanRows,
  tahapanDecisions,
  onClose,
  onSuccess,
}) => {
  const [step, setStep] = useState<'confirm' | 'form'>('confirm');
  const [dischargeDate, setDischargeDate] = useState<string>(() => getTodayIsoLocal());
  const [expectedDate, setExpectedDate] = useState<string>('');
  const [alasanPulang, setAlasanPulang] = useState<string>('Selesai Program');
  const [catatanPulang, setCatatanPulang] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    setStep('confirm');
    setDischargeDate(
      toDateInputValue(client['TANGGAL KEPULANGAN']) || getTodayIsoLocal()
    );
    setExpectedDate(toDateInputValue(client['TANGGAL SEHARUSNYA PULANG']) || '');
    setAlasanPulang(
      String(client['ALASAN PULANG'] || '').trim() || 'Selesai Program'
    );
    setCatatanPulang(String(client['CATATAN KEPULANGAN'] || '').trim());
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [client, isSubmitting, onClose]);

  const arrivalIso = useMemo(
    () => (client ? toDateInputValue(getTanggalKedatanganRaw(client)) : ''),
    [client]
  );

  const durationDays = useMemo(
    () =>
      arrivalIso && dischargeDate
        ? getDischargeDurationDays(arrivalIso, dischargeDate)
        : null,
    [arrivalIso, dischargeDate]
  );

  const expectedDays = useMemo(
    () =>
      arrivalIso && expectedDate
        ? calculateDaysBetween(arrivalIso, expectedDate)
        : null,
    [arrivalIso, expectedDate]
  );

  const status23Hari = useMemo(
    () =>
      arrivalIso && dischargeDate
        ? calculate23HariStatus(arrivalIso, dischargeDate)
        : '',
    [arrivalIso, dischargeDate]
  );

  const tahapanInfo = useMemo(() => {
    if (!client) return null;
    return getClientCardTahapanInfo({
      client,
      tahapanRows,
      decisionsMap: tahapanDecisions,
      loggedInStaff,
    });
  }, [client, tahapanRows, tahapanDecisions, loggedInStaff]);

  if (!client) return null;

  const clientName =
    getClientDisplayName(client) || String(client['NAMA SEMENTARA'] || 'Klien');
  const rmNumber = String(client['NO REKAM MEDIS'] || '').trim();
  const isUnderMin = durationDays !== null && durationDays < MIN_CARE_DAYS;
  const kurangHari =
    isUnderMin && durationDays !== null ? MIN_CARE_DAYS - durationDays : 0;
  const incompleteMandatory = tahapanInfo?.incompleteMandatoryCount ?? 0;
  const runningCareInfo = arrivalIso
    ? getRunningCareDayInfo(arrivalIso, getTodayIsoLocal())
    : null;
  const lamaPerawatanDisplay =
    durationDays !== null ? `${durationDays} Hari` : '-';
  const expectedDaysDisplay =
    expectedDays !== null ? `${expectedDays} Hari` : '-';

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeDate) {
      setError('Tanggal kepulangan wajib diisi.');
      return;
    }
    if (arrivalIso && dischargeDate < arrivalIso) {
      setError('Tanggal kepulangan tidak boleh lebih awal dari tanggal kedatangan.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const daysVal = durationDays ?? 0;
      const lamaStr = `${daysVal} Hari`;
      const expectedStr = expectedDays !== null ? `${expectedDays} Hari` : '';
      const status23 = calculate23HariStatus(arrivalIso, dischargeDate);
      const dischargedByName =
        loggedInStaff?.name || String(client['NAMA KONSELOR'] || 'Petugas');

      const payload: ClientPostPayload = {
        ...createEmptyClientForm(),
        ...client,
        action: 'update',
        skipResequence: true,
        rowNumber: client._rowNumber,
        _rowNumber: client._rowNumber,
        originalNoRekamMedis: rmNumber,
        originalNamaLengkap: String(client['NAMA LENGKAP'] || '').trim(),
        'TANGGAL KEPULANGAN': dischargeDate,
        'TANGGAL SEHARUSNYA PULANG': expectedDate,
        'JUMLAH HARI SEHARUSNYA': expectedStr,
        'LAMA PERAWATAN': lamaStr,
        'JML PULANG': lamaStr,
        '23 HARI': status23,
        'STATUS KEPULANGAN': 'DIPULANGKAN',
        'ALASAN PULANG': alasanPulang,
        'CATATAN KEPULANGAN': catatanPulang.trim(),
        dischargedById: loggedInStaff?.id,
        dischargedByName,
      };

      await saveClient(payload);

      onSuccess({
        client: {
          ...client,
          'TANGGAL KEPULANGAN': dischargeDate,
          'TANGGAL SEHARUSNYA PULANG': expectedDate,
          'JUMLAH HARI SEHARUSNYA': expectedStr,
          'LAMA PERAWATAN': lamaStr,
          'JML PULANG': lamaStr,
          '23 HARI': status23,
          'STATUS KEPULANGAN': 'DIPULANGKAN',
          'ALASAN PULANG': alasanPulang,
          'CATATAN KEPULANGAN': catatanPulang.trim(),
        },
        clientName,
        noRekamMedis: rmNumber,
        tanggalKedatangan: arrivalIso,
        tanggalKepulangan: dischargeDate,
        lamaPerawatan: lamaStr,
        actualDays: durationDays,
        status23Hari: status23,
        dischargedById: loggedInStaff?.id,
        dischargedByName,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memproses kepulangan klien.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/65 flex items-center justify-center p-3 sm:p-4"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      {step === 'confirm' ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold leading-snug">
                Konfirmasi Pulangkan Klien
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 rounded-lg hover:bg-white/15 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-3">
            <p className="text-sm font-bold text-slate-900 leading-relaxed">
              Apakah Anda yakin ingin memulangkan klien{' '}
              <span className="text-rose-700">{clientName}</span>?
            </p>
            <div className="rounded-xl bg-[#F7F9F2] border border-slate-200 p-3 space-y-1 text-xs text-slate-700">
              <p>
                <span className="text-slate-500">No. RM:</span>{' '}
                <strong className="font-mono text-slate-900">{rmNumber || '-'}</strong>
              </p>
              {runningCareInfo && (
                <p className="font-semibold text-slate-800">{runningCareInfo.label}</p>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Jika benar, tekan <strong>Ya, Lanjutkan</strong> untuk mengisi Informasi Kepulangan dan Lama Perawatan.
            </p>
          </div>

          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => setStep('form')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Ya, Lanjutkan</span>
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleConfirm(e)}
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-lg max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        >
          <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <LogOut className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold leading-snug">
                  Informasi Kepulangan &amp; Lama Perawatan
                </h3>
                <p className="text-[11px] text-rose-100 truncate">
                  {clientName} {rmNumber ? `· ${rmNumber}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 rounded-lg hover:bg-white/15 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {/* Baris Tanggal Kepulangan & Tanggal Seharusnya Pulang */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="pulang-tgl-input"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Tanggal Kepulangan
                </label>
                <input
                  id="pulang-tgl-input"
                  type="date"
                  required
                  value={dischargeDate}
                  onChange={(e) => setDischargeDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label
                  htmlFor="seharusnya-pulang-input"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Tanggal Seharusnya Pulang
                </label>
                <input
                  id="seharusnya-pulang-input"
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
                />
              </div>
            </div>

            {/* Ringkasan otomatis Lama Perawatan, Jml Pulang, 28 Hari, Jml Hari Seharusnya */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-[#F7F9F2] border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Lama Perawatan
                </p>
                <p className="mt-0.5 text-sm font-extrabold font-mono tabular-nums text-slate-900">
                  {lamaPerawatanDisplay}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F9F2] border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Jml Pulang
                </p>
                <p className="mt-0.5 text-sm font-extrabold font-mono tabular-nums text-slate-900">
                  {lamaPerawatanDisplay}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F9F2] border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Status 28 Hari
                </p>
                <p
                  className={`mt-0.5 text-sm font-extrabold font-mono tabular-nums ${
                    status23Hari ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {status23Hari || (durationDays !== null ? 'Memenuhi' : '-')}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F9F2] border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Jml Seharusnya
                </p>
                <p className="mt-0.5 text-sm font-extrabold font-mono tabular-nums text-slate-900">
                  {expectedDaysDisplay}
                </p>
              </div>
            </div>

            {/* Peringatan minimal 28 hari */}
            {durationDays !== null &&
              (isUnderMin ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span className="font-semibold">
                    Belum mencapai minimal 28 hari, kurang {kurangHari} hari
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span className="font-semibold">Memenuhi minimal 28 hari</span>
                </div>
              ))}

            {incompleteMandatory > 0 && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  Perhatian: masih ada <strong>{incompleteMandatory} tahapan wajib</strong> yang belum selesai.
                </span>
              </div>
            )}

            {/* Alasan Pulang */}
            <div>
              <label
                htmlFor="pulang-alasan-select"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Alasan Pulang
              </label>
              <select
                id="pulang-alasan-select"
                value={alasanPulang}
                onChange={(e) => setAlasanPulang(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                {ALASAN_PULANG_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {/* Catatan Kepulangan */}
            <div>
              <label
                htmlFor="pulang-catatan-input"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Catatan Kepulangan
              </label>
              <textarea
                id="pulang-catatan-input"
                rows={3}
                value={catatanPulang}
                onChange={(e) => setCatatanPulang(e.target.value)}
                placeholder="Tambahkan catatan kepulangan klien..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                {error}
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setStep('confirm')}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition disabled:opacity-50"
            >
              Kembali
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Ya, Pulangkan</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
