import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { ClientRecord } from '../types/client';
import {
  TahapanClientRow,
  TahapanCukup1xDecision,
  TahapanStepKey,
} from '../types/tahapan';
import {
  canUserSeeCukup1xStatus,
  canUserToggleCukup1x,
  evaluateTahapanSteps,
  findTahapanRowForClient,
  formatIsoToDdMmYyyy,
  getTahapanStatusBadgeMeta,
  getTodayIsoLocal,
  isDelegatedToAssistantForCounselor,
  normalizeTahapanRm,
} from '../utils/tahapan';
import { getStaffAssignmentRoleForClient } from '../utils/helpers';

interface TahapanClientSectionProps {
  client: ClientRecord;
  tahapanRows: TahapanClientRow[];
  tahapanDecisions: Record<string, TahapanCukup1xDecision>;
  loggedInStaff?: {
    id: string;
    name: string;
    roles: { masterAdmin: boolean; konselor: boolean };
  } | null;
  onSaveStep?: (params: {
    client: ClientRecord;
    stepKey: TahapanStepKey;
    date: string;
    checked: boolean;
  }) => Promise<void>;
  onToggleCukup1x?: (params: {
    client: ClientRecord;
    enabled: boolean;
  }) => Promise<void>;
}

export const TahapanClientSection: React.FC<TahapanClientSectionProps> = ({
  client,
  tahapanRows,
  tahapanDecisions,
  loggedInStaff = null,
  onSaveStep,
  onToggleCukup1x,
}) => {
  const [editingDates, setEditingDates] = useState<Record<string, string>>({});
  const [savingStepKey, setSavingStepKey] = useState<string | null>(null);
  const [savingCukup1x, setSavingCukup1x] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const rmKey = normalizeTahapanRm(client['NO REKAM MEDIS']);
  const todayIso = useMemo(() => getTodayIsoLocal(), []);
  const row = useMemo(() => findTahapanRowForClient(client, tahapanRows), [client, tahapanRows]);
  const hideTahap2 = isDelegatedToAssistantForCounselor(client, loggedInStaff);
  const canSeeCukup = canUserSeeCukup1xStatus(client, loggedInStaff);
  const rawDecision = rmKey ? tahapanDecisions[rmKey] || null : null;
  const decision = canSeeCukup ? rawDecision : null;

  const allSteps = useMemo(
    () => evaluateTahapanSteps(client, row, decision, todayIso),
    [client, row, decision, todayIso]
  );
  const hasTahap2Checked = useMemo(
    () => allSteps.some((s) => s.def.isTahap2 && s.checked),
    [allSteps]
  );
  const isTahap2Unlocked = !hideTahap2 && (Boolean(decision) || hasTahap2Checked);
  const steps = useMemo(
    () => (isTahap2Unlocked ? allSteps : allSteps.filter((s) => !s.def.isTahap2)),
    [allSteps, isTahap2Unlocked]
  );

  const assignedRole = loggedInStaff
    ? getStaffAssignmentRoleForClient(client, {
        id: loggedInStaff.id,
        name: loggedInStaff.name,
      })
    : null;
  const isAdmin = Boolean(loggedInStaff?.roles.masterAdmin);
  const canEditSteps = Boolean(onSaveStep && (isAdmin || assignedRole === 'KONSELOR' || assignedRole === 'ASISTEN'));
  const canDecideCukup1x = Boolean(onToggleCukup1x && canUserToggleCukup1x(client, loggedInStaff));

  const completedCount = steps.filter(
    (s) => s.status === 'selesai' || s.status === 'cukup_1x'
  ).length;
  const lateMandatoryCount = steps.filter((s) => s.status === 'terlambat').length;

  const handleMarkDone = async (stepKey: TahapanStepKey, existingDate: string) => {
    if (!onSaveStep) return;
    const pickedDate = editingDates[stepKey] || existingDate || todayIso;
    setSavingStepKey(stepKey);
    setFeedback(null);
    try {
      await onSaveStep({
        client,
        stepKey,
        date: pickedDate,
        checked: true,
      });
      setFeedback({
        type: 'ok',
        text: `Tahapan berhasil ditandai selesai (${formatIsoToDdMmYyyy(pickedDate)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan tahapan.',
      });
    } finally {
      setSavingStepKey(null);
    }
  };

  const handleSaveDateChange = async (stepKey: TahapanStepKey, newDate: string, isChecked: boolean) => {
    setEditingDates((prev) => ({ ...prev, [stepKey]: newDate }));
    if (!onSaveStep || !isChecked) return;
    setSavingStepKey(stepKey);
    setFeedback(null);
    try {
      await onSaveStep({
        client,
        stepKey,
        date: newDate,
        checked: Boolean(newDate),
      });
      setFeedback({
        type: 'ok',
        text: 'Tanggal pelaksanaan tahapan diperbarui.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui tanggal tahapan.',
      });
    } finally {
      setSavingStepKey(null);
    }
  };

  const handleUncheck = async (stepKey: TahapanStepKey) => {
    if (!onSaveStep) return;
    setSavingStepKey(stepKey);
    setFeedback(null);
    try {
      await onSaveStep({
        client,
        stepKey,
        date: stepKey === 'assist' ? '' : '',
        checked: false,
      });
      setEditingDates((prev) => {
        const next = { ...prev };
        delete next[stepKey];
        return next;
      });
      setFeedback({
        type: 'ok',
        text: 'Centang tahapan dibatalkan.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membatalkan tahapan.',
      });
    } finally {
      setSavingStepKey(null);
    }
  };

  const handleCukup1x = async (enabled: boolean) => {
    if (!onToggleCukup1x) return;
    setSavingCukup1x(true);
    setFeedback(null);
    try {
      await onToggleCukup1x({ client, enabled });
      setFeedback({
        type: 'ok',
        text: enabled
          ? 'Tindakan Ke-2 dimunculkan (Rencana Terapi Ke-2, Konseling Ke-2, dan URICA & WHOQOL Ke-2).'
          : 'Tindakan Ke-2 disembunyikan kembali.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status tindakan ke-2.',
      });
    } finally {
      setSavingCukup1x(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-[#8CC63F]/40 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F7F9F2] px-4 py-3 border-b border-[#8CC63F]/30">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5E217A] text-white">
            <CalendarCheck2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#3E1252]">Tahapan Klien</h3>
            <p className="text-[11px] font-medium text-slate-600">
              Sinkron otomatis dengan sheet <span className="font-bold">Tahapan Klien</span>
              {rmKey ? '' : ' (Nomor RM belum diisi)'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-[#8CC63F]/20 border border-[#6AAE1F]/40 px-2.5 py-1 text-xs font-bold text-[#3E1252]">
            {completedCount}/{steps.length} Selesai
          </span>
          {lateMandatoryCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 border border-rose-300 px-2.5 py-1 text-xs font-bold text-rose-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              {lateMandatoryCount} Terlambat
            </span>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`mx-4 mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-[#6AAE1F]/40 bg-[#8CC63F]/15 text-[#3E1252]'
              : 'border-rose-300 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {!rmKey ? (
        <div className="p-4 text-xs font-medium text-slate-600">
          Lengkapi <strong>Nomor RM</strong> klien terlebih dahulu agar tahapan bisa dicatat dan disinkronkan ke sheet Tahapan Klien.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 p-2 sm:p-3">
          {steps.map((step) => {
            const meta = getTahapanStatusBadgeMeta(step.status);
            const isSavingThis = savingStepKey === step.def.key;
            const dateInputVal =
              editingDates[step.def.key] !== undefined
                ? editingDates[step.def.key]
                : step.checked
                  ? step.actualDateIso
                  : step.def.key === 'assist'
                    ? step.actualDateIso || todayIso
                    : step.actualDateIso || todayIso;

            const daysText = (() => {
              if (step.status === 'selesai') {
                return `Dilaksanakan: ${step.actualDateDisplay || '-'}`;
              }
              if (step.status === 'cukup_1x' && decision) {
                return `Cukup 1x oleh ${decision.decidedBy} (${formatIsoToDdMmYyyy(decision.decidedAt)})`;
              }
              if (step.daysDiff === null) return 'Batas menunggu Tgl Kedatangan';
              if (step.daysDiff < 0) {
                return step.def.wajib
                  ? `Terlambat ${Math.abs(step.daysDiff)} hari`
                  : `Lewat batas opsional ${Math.abs(step.daysDiff)} hari`;
              }
              if (step.daysDiff === 0) return 'Batas hari ini';
              return `Sisa ${step.daysDiff} hari`;
            })();

            const isUrica2 = step.def.key === 'urica2';
            const isAutoAssist = step.def.key === 'assist' && Boolean(step.actualDateIso);

            return (
              <div
                key={step.def.key}
                className="flex flex-col gap-2.5 rounded-xl px-3 py-3 transition hover:bg-[#F7F9F2]/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} />
                    <span className="text-sm font-bold text-[#3E1252]">{step.def.label}</span>
                    {!step.def.wajib && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        Opsional
                      </span>
                    )}
                    <span className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold ${meta.className}`}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      Batas: <strong className="text-slate-800">{step.deadlineDisplay || '-'}</strong>
                    </span>
                    <span
                      className={
                        step.status === 'terlambat'
                          ? 'font-bold text-rose-700'
                          : step.status === 'mendekati_batas'
                            ? 'font-bold text-amber-800'
                            : step.status === 'selesai'
                              ? 'font-semibold text-[#6AAE1F]'
                              : step.status === 'cukup_1x'
                                ? 'font-semibold text-[#5E217A]'
                                : 'text-slate-600'
                      }
                    >
                      {daysText}
                    </span>
                  </div>

                  {isUrica2 && step.status === 'cukup_1x' && decision && (
                    <div className="mt-1.5 ml-4 inline-flex flex-wrap items-center gap-2 rounded-lg border border-[#5E217A]/20 bg-[#5E217A]/5 px-2.5 py-1.5 text-[11px] text-[#3E1252]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#5E217A]" />
                      <span>
                        Diputuskan <strong>Cukup 1x</strong> oleh <strong>{decision.decidedBy}</strong> pada{' '}
                        <strong>{formatIsoToDdMmYyyy(decision.decidedAt)}</strong>. Pengingat tahap ke-2 dihentikan.
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-4 sm:pl-0">
                  {isAutoAssist ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#6AAE1F]/35 bg-[#F7F9F2] px-2.5 py-1.5 text-[11px] font-semibold text-[#3E1252]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#6AAE1F]" />
                      Otomatis sama dgn Tgl Kedatangan
                    </span>
                  ) : (
                    <>
                      {canEditSteps && step.status !== 'cukup_1x' && (
                        <input
                          type="date"
                          value={dateInputVal}
                          onChange={(e) => handleSaveDateChange(step.def.key, e.target.value, step.checked)}
                          disabled={isSavingThis}
                          title="Tanggal pelaksanaan tahapan"
                          className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-[#3E1252] focus:border-[#5E217A] focus:outline-none disabled:opacity-60"
                        />
                      )}

                      {canEditSteps && step.status !== 'cukup_1x' && !step.checked && (
                        <button
                          type="button"
                          onClick={() => handleMarkDone(step.def.key, step.actualDateIso)}
                          disabled={isSavingThis}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#6AAE1F] px-3 text-xs font-bold text-white shadow-xs transition hover:bg-[#5c981a] disabled:opacity-60"
                        >
                          {isSavingThis ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Selesai
                        </button>
                      )}

                      {canEditSteps && step.status === 'selesai' && (
                        <button
                          type="button"
                          onClick={() => handleUncheck(step.def.key)}
                          disabled={isSavingThis}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                          title="Batalkan centang selesai"
                        >
                          {isSavingThis ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                          Batalkan
                        </button>
                      )}
                    </>
                  )}

                </div>
              </div>
            );
          })}

          {canDecideCukup1x && (
            <div className="pt-3 mt-1 border-t border-slate-200 px-3 pb-2">
              {isTahap2Unlocked ? (
                !hasTahap2Checked && (
                  <button
                    type="button"
                    onClick={() => handleCukup1x(false)}
                    disabled={savingCukup1x}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#5E217A]/40 bg-white px-4 py-2.5 text-sm font-bold text-[#5E217A] transition hover:bg-[#5E217A]/5 disabled:opacity-60"
                  >
                    {savingCukup1x ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    Sembunyikan Tindakan Ke-2
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => handleCukup1x(true)}
                  disabled={savingCukup1x}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5E217A] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#3E1252] disabled:opacity-60"
                >
                  {savingCukup1x && <Loader2 className="h-4 w-4 animate-spin" />}
                  Lanjutkan Tindakan Ke-2
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
