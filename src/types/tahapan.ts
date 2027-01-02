export type TahapanStepKey =
  | 'assist'
  | 'asesmen'
  | 'rt1'
  | 'konseling1'
  | 'urica1'
  | 'rt2'
  | 'konseling2'
  | 'urica2';

export type TahapanStepStatus =
  | 'selesai'
  | 'mendekati_batas'
  | 'terlambat'
  | 'opsional_lewat_batas'
  | 'cukup_1x'
  | 'belum';

export interface TahapanStepDefinition {
  key: TahapanStepKey;
  label: string;
  shortLabel: string;
  offsetDays: number;
  wajib: boolean;
  isTahap2: boolean;
  dateColLetter: string;
  checkColLetter: string;
  dateField: keyof TahapanClientRow;
  checkField: keyof TahapanClientRow;
}

export interface TahapanClientRow {
  rowNumber?: number;
  no: number | string;
  nama: string;
  rm: string;
  konselor: string;
  asisten?: string;
  tglKedatangan: string; // yyyy-MM-dd
  tglKepulangan: string; // yyyy-MM-dd
  totalHari: string | number;
  assistDate: string;
  assistDone: boolean;
  asesmenDate: string;
  asesmenDone: boolean;
  rt1Date: string;
  rt1Done: boolean;
  konseling1Date: string;
  konseling1Done: boolean;
  urica1Date: string;
  urica1Done: boolean;
  rt2Date: string;
  rt2Done: boolean;
  konseling2Date: string;
  konseling2Done: boolean;
  urica2Date: string;
  urica2Done: boolean;
}

export interface TahapanCukup1xDecision {
  rm: string;
  decidedBy: string;
  decidedAt: string; // yyyy-MM-dd
  decidedAtIso: string;
}

export interface TahapanEvaluatedStep {
  def: TahapanStepDefinition;
  deadlineIso: string; // yyyy-MM-dd
  deadlineDisplay: string; // dd/mm/yyyy
  actualDateIso: string; // yyyy-MM-dd
  actualDateDisplay: string; // dd/mm/yyyy
  checked: boolean;
  status: TahapanStepStatus;
  daysDiff: number | null; // positif = sisa hari, 0 = hari ini, negatif = terlambat sekian hari
}

export interface AssistantAssignmentNotification {
  id: string;
  targetStaffName: string;
  clientName: string;
  noRekamMedis: string;
  tanggalKedatangan: string;
  assignedByName: string;
  createdAt: string;
  rowNumber?: number;
  acceptedAt?: string;
}

export type ClientHandlingStatus = 'belum_ditangani' | 'tangani_sendiri' | 'diserahkan_asisten' | 'diterima_asisten';

export interface ClientHandlingDecision {
  rm: string;
  clientKey: string;
  status: ClientHandlingStatus;
  decidedBy: string;
  decidedAt: string; // ISO timestamp
  assignedAssistant?: string;
  previousAssistant?: string;
  acceptedByAssistant?: string;
  acceptedAt?: string;
  sharedAt?: string;
  sharedBy?: string;
}

export const TAHAPAN_STEP_DEFINITIONS: ReadonlyArray<TahapanStepDefinition> = [
  {
    key: 'assist',
    label: 'Assist',
    shortLabel: 'Assist',
    offsetDays: 0,
    wajib: true,
    isTahap2: false,
    dateColLetter: 'I',
    checkColLetter: 'J',
    dateField: 'assistDate',
    checkField: 'assistDone',
  },
  {
    key: 'asesmen',
    label: 'Asesmen (3 hari)',
    shortLabel: 'Asesmen',
    offsetDays: 3,
    wajib: true,
    isTahap2: false,
    dateColLetter: 'K',
    checkColLetter: 'L',
    dateField: 'asesmenDate',
    checkField: 'asesmenDone',
  },
  {
    key: 'rt1',
    label: 'Rencana Terapi Ke-1',
    shortLabel: 'Rencana Terapi Ke-1',
    offsetDays: 7,
    wajib: true,
    isTahap2: false,
    dateColLetter: 'M',
    checkColLetter: 'N',
    dateField: 'rt1Date',
    checkField: 'rt1Done',
  },
  {
    key: 'konseling1',
    label: 'Konseling Ke-1',
    shortLabel: 'Konseling Ke-1',
    offsetDays: 7,
    wajib: true,
    isTahap2: false,
    dateColLetter: 'O',
    checkColLetter: 'P',
    dateField: 'konseling1Date',
    checkField: 'konseling1Done',
  },
  {
    key: 'urica1',
    label: 'URICA dan WHOQOL Ke-1 (7 hari)',
    shortLabel: 'URICA dan WHOQOL Ke-1',
    offsetDays: 7,
    wajib: true,
    isTahap2: false,
    dateColLetter: 'Q',
    checkColLetter: 'R',
    dateField: 'urica1Date',
    checkField: 'urica1Done',
  },
  {
    key: 'rt2',
    label: 'Rencana Terapi Ke-2',
    shortLabel: 'Rencana Terapi Ke-2',
    offsetDays: 21,
    wajib: false,
    isTahap2: true,
    dateColLetter: 'S',
    checkColLetter: 'T',
    dateField: 'rt2Date',
    checkField: 'rt2Done',
  },
  {
    key: 'konseling2',
    label: 'Konseling Ke-2',
    shortLabel: 'Konseling Ke-2',
    offsetDays: 21,
    wajib: false,
    isTahap2: true,
    dateColLetter: 'U',
    checkColLetter: 'V',
    dateField: 'konseling2Date',
    checkField: 'konseling2Done',
  },
  {
    key: 'urica2',
    label: 'URICA dan WHOQOL Ke-2 (21 hari)',
    shortLabel: 'URICA dan WHOQOL Ke-2',
    offsetDays: 21,
    wajib: false,
    isTahap2: true,
    dateColLetter: 'W',
    checkColLetter: 'X',
    dateField: 'urica2Date',
    checkField: 'urica2Done',
  },
];

export const TAHAPAN_SHEET_HEADERS: ReadonlyArray<string> = [
  'No',
  'Nama',
  'RM',
  'Konselor',
  'Asisten Konselor',
  'Tgl Kedatangan',
  'Tgl Kepulangan',
  'Total Hari',
  'Assist',
  '✓',
  'Asesmen (3 hari)',
  '✓',
  'Rencana Terapi Ke-1',
  '✓',
  'Konseling Ke-1',
  '✓',
  'URICA dan WHOQOL Ke-1 (7 hari)',
  '✓',
  'Rencana Terapi Ke-2',
  '✓',
  'Konseling Ke-2',
  '✓',
  'URICA dan WHOQOL Ke-2 (21 hari)',
  '✓',
];
