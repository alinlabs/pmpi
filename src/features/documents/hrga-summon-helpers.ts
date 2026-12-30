export type SuratTeguranPriorSpLevel = 'NONE' | 'SP_1' | 'SP_2';

export interface HrgaSummonTimingPreset {
  id: '48h' | '2d' | 'scheduled';
  label: string;
  value: string;
}

export const HRGA_SUMMON_TIMING_PRESETS: readonly HrgaSummonTimingPreset[] = [
  {
    id: '48h',
    label: '1x48 jam dari terbit surat',
    value: '1x48 jam dari tanggal terbit surat',
  },
  {
    id: '2d',
    label: '2 hari dari terbit surat',
    value: 'Maksimal 2 (dua) hari sejak tanggal terbit surat',
  },
  {
    id: 'scheduled',
    label: 'Ditentukan oleh HRGA',
    value: 'Sesuai jadwal yang ditentukan oleh HRGA',
  },
];

export interface SuratTeguranPriorSpOption {
  value: SuratTeguranPriorSpLevel;
  label: string;
  shortLabel: string;
  nextSpLabel: string;
}

export const SURAT_TEGURAN_PRIOR_SP_OPTIONS: readonly SuratTeguranPriorSpOption[] = [
  {
    value: 'NONE',
    label: 'Belum memiliki SP aktif → Bila tidak ada perubahan dijatuhkan SP 1',
    shortLabel: 'Belum ada SP (berlanjut ke SP 1 bila tidak berubah)',
    nextSpLabel: 'Surat Peringatan Pertama (SP 1)',
  },
  {
    value: 'SP_1',
    label: 'Sudah memiliki SP 1 → Bila tidak ada perubahan dijatuhkan SP 2',
    shortLabel: 'Sudah memiliki SP 1 (berlanjut ke SP 2 bila tidak berubah)',
    nextSpLabel: 'Surat Peringatan Kedua (SP 2)',
  },
  {
    value: 'SP_2',
    label: 'Sudah memiliki SP 2 → Bila tidak ada perubahan dijatuhkan SP 3',
    shortLabel: 'Sudah memiliki SP 2 (berlanjut ke SP 3 bila tidak berubah)',
    nextSpLabel: 'Surat Peringatan Ketiga (SP 3)',
  },
];

export const SURAT_TEGURAN_NEXT_CUTOFF_PRESET =
  'Periode evaluasi selanjutnya (mulai cutoff bulan depan)';

export const DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD = SURAT_TEGURAN_NEXT_CUTOFF_PRESET;

export const SURAT_TEGURAN_VALIDITY_PRESETS: readonly string[] = [
  SURAT_TEGURAN_NEXT_CUTOFF_PRESET,
  '14 (empat belas) hari',
  '30 (tiga puluh) hari',
  '3 (tiga) bulan',
];

export function isSuratTeguranCutoffEvaluation(validityPeriod?: string | null): boolean {
  const clean = validityPeriod?.trim() ?? '';
  if (!clean) return false;
  return /\b(periode|cutoff|bulan\s+depan|berikutnya)\b/i.test(clean);
}

export const DEFAULT_SURAT_TEGURAN_CONFIRMATION_DEADLINE =
  '1x48 jam dari tanggal terbit surat';

export interface SuratTeguranConfirmationPreset {
  id: '24h' | '48h' | '2d' | '3d';
  label: string;
  value: string;
}

export const SURAT_TEGURAN_CONFIRMATION_DEADLINE_PRESETS: readonly SuratTeguranConfirmationPreset[] =
  [
    {
      id: '24h',
      label: '1x24 jam sejak diterima',
      value: '1x24 jam sejak surat diterima',
    },
    {
      id: '48h',
      label: '1x48 jam dari terbit surat',
      value: '1x48 jam dari tanggal terbit surat',
    },
    {
      id: '2d',
      label: 'Maksimal 2 hari kerja',
      value: 'Maksimal 2 (dua) hari kerja sejak tanggal terbit surat',
    },
    {
      id: '3d',
      label: 'Maksimal 3 hari kerja',
      value: 'Maksimal 3 (tiga) hari kerja sejak tanggal terbit surat',
    },
  ];

export function resolveSuratTeguranConfirmationDeadlineText(
  confirmationDeadline?: string | null,
  legacyScheduleNote?: string | null,
): string {
  const cleanDeadline = confirmationDeadline?.trim() ?? '';
  if (cleanDeadline) return cleanDeadline;
  const cleanLegacy = legacyScheduleNote?.trim() ?? '';
  if (cleanLegacy) return cleanLegacy;
  return DEFAULT_SURAT_TEGURAN_CONFIRMATION_DEADLINE;
}

export function resolveSuratTeguranConfirmationStatusLabel(
  confirmationDeadline?: string | null,
  directSupervisor?: string | null,
  legacyScheduleNote?: string | null,
): string {
  const deadline = resolveSuratTeguranConfirmationDeadlineText(
    confirmationDeadline,
    legacyScheduleNote,
  );
  const supervisor = directSupervisor?.trim() ?? '';
  return supervisor
    ? `Wajib konfirmasi ke Atasan Langsung (${supervisor}) & HRGA · Tenggat: ${deadline}`
    : `Wajib konfirmasi ke Atasan Langsung & HRGA · Tenggat: ${deadline}`;
}

export function buildSuratTeguranConfirmationParagraph(params: {
  confirmationDeadline?: string | null;
  directSupervisor?: string | null;
  legacyScheduleNote?: string | null;
}): string {
  const deadline = resolveSuratTeguranConfirmationDeadlineText(
    params.confirmationDeadline,
    params.legacyScheduleNote,
  );
  const supervisor = params.directSupervisor?.trim() ?? '';
  const targetText = supervisor
    ? `Atasan Langsung (${supervisor}) serta Bagian HRGA`
    : 'Atasan Langsung serta Bagian HRGA';
  return `Sehubungan dengan diterbitkannya Surat Teguran ini, Saudara/i **diwajibkan melakukan konfirmasi dan klarifikasi kepada ${targetText}** dengan tenggat waktu **${deadline}**.`;
}

export function resolveHrgaSummonDeadlineText(scheduleNote?: string | null): string {
  const cleanNote = scheduleNote?.trim() ?? '';
  return cleanNote || 'Sesuai jadwal yang ditentukan oleh HRGA';
}

export function resolveHrgaSummonStatusLabel(
  summonToHrga?: boolean,
  scheduleNote?: string | null,
): string | null {
  if (!summonToHrga) {
    return null;
  }
  const cleanNote = scheduleNote?.trim() ?? '';
  return cleanNote
    ? `Wajib menghadap ke kantor bertemu HRGA (${cleanNote})`
    : 'Wajib menghadap ke kantor bertemu HRGA (sesuai jadwal yang ditentukan HRGA)';
}

export function normalizeSuratTeguranPriorSpLevel(
  value?: string | null,
): SuratTeguranPriorSpLevel | '' {
  if (value === 'NONE' || value === 'SP_1' || value === 'SP_2') {
    return value;
  }
  return '';
}

export function resolveSuratTeguranEscalationSummary(
  priorSpLevel?: string | null,
): string {
  const matched = SURAT_TEGURAN_PRIOR_SP_OPTIONS.find(
    (item) => item.value === priorSpLevel,
  );
  if (matched) {
    return matched.shortLabel;
  }
  return 'Jika tidak ada perubahan di periode berikutnya, dijatuhkan SP sesuai riwayat SP sebelumnya (misalnya SP 1 ke SP 2)';
}

export function buildSuratTeguranValidityAndEscalationParagraph(
  validityPeriod?: string | null,
  priorSpLevel?: string | null,
): string {
  const rawValidity = validityPeriod?.trim() ?? '';
  const validityLabel = rawValidity || DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD;
  const isCutoffPeriod = isSuratTeguranCutoffEvaluation(validityLabel);
  const formattedCutoffLabel =
    validityLabel === SURAT_TEGURAN_NEXT_CUTOFF_PRESET
      ? 'periode evaluasi selanjutnya (mulai cutoff bulan depan)'
      : validityLabel;
  const evaluationPhrase = isCutoffPeriod
    ? `dengan masa evaluasi pada **${formattedCutoffLabel}**`
    : `yang berlaku dalam masa evaluasi selama **${validityLabel}** sejak tanggal diterbitkan`;
  const nextPeriodReference = isCutoffPeriod
    ? 'pada periode evaluasi tersebut'
    : 'pada periode evaluasi selanjutnya';

  const normalizedLevel = normalizeSuratTeguranPriorSpLevel(priorSpLevel);

  if (normalizedLevel === 'NONE') {
    return `Surat Teguran ini merupakan surat pembinaan bertempo ${evaluationPhrase} sebagai tahap awal sebelum penjatuhan Surat Peringatan (SP). Apabila ${nextPeriodReference} tidak terdapat perubahan atau perbaikan yang memadai, maka Perusahaan akan menjatuhkan **Surat Peringatan Pertama (SP 1)** sesuai ketentuan Peraturan Perusahaan.`;
  }

  if (normalizedLevel === 'SP_1') {
    return `Surat Teguran ini merupakan surat pembinaan bertempo ${evaluationPhrase}. Mengingat Saudara/i sebelumnya telah memiliki **Surat Peringatan Pertama (SP 1)**, apabila ${nextPeriodReference} tidak terdapat perubahan atau perbaikan yang memadai, maka Saudara/i akan dijatuhkan peningkatan sanksi menjadi **Surat Peringatan Kedua (SP 2)** sesuai ketentuan Peraturan Perusahaan.`;
  }

  if (normalizedLevel === 'SP_2') {
    return `Surat Teguran ini merupakan surat pembinaan bertempo ${evaluationPhrase}. Mengingat Saudara/i sebelumnya telah memiliki **Surat Peringatan Kedua (SP 2)**, apabila ${nextPeriodReference} tidak terdapat perubahan atau perbaikan yang memadai, maka Saudara/i akan dijatuhkan peningkatan sanksi menjadi **Surat Peringatan Ketiga (SP 3)** sesuai ketentuan Peraturan Perusahaan.`;
  }

  return `Surat Teguran ini merupakan surat pembinaan bertempo ${evaluationPhrase} sebagai tahap sebelum penjatuhan Surat Peringatan (SP). Apabila ${nextPeriodReference} tidak terdapat perubahan atau perbaikan yang memadai, maka Perusahaan akan menjatuhkan sanksi Surat Peringatan (SP) sesuai riwayat SP sebelumnya (apabila belum memiliki SP dijatuhkan SP 1, dan apabila sudah memiliki SP 1 ditingkatkan menjadi SP 2, demikian seterusnya sesuai ketentuan Peraturan Perusahaan).`;
}
