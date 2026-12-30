import { formatDateOnlyId, parseDateOnly } from '../../lib/date-only';

export type SuratTeguranTemplateCode =
  | 'KETERLAMBATAN'
  | 'TIDAK_MASUK'
  | 'PELANGGARAN_SOP'
  | 'UMUM';

export interface SuratTeguranIncidentEntry {
  date: string;
  scheduledTime?: string;
  actualTime?: string;
  lateMinutes?: number;
  note?: string;
}

export interface SuratTeguranIncidentDraftRow {
  id: string;
  date: string;
  scheduledTime: string;
  actualTime: string;
  lateMinutes: string;
  note: string;
}

export interface SuratTeguranTemplateMeta {
  code: SuratTeguranTemplateCode;
  label: string;
  shortDescription: string;
  ruleReference: string;
  attachmentTitle: string;
  attachmentLabel: string;
  correctiveExpectation: string;
  defaultIncludeAttachment: boolean;
}

export const SURAT_TEGURAN_TEMPLATES: readonly SuratTeguranTemplateMeta[] = [
  {
    code: 'KETERLAMBATAN',
    label: 'Keterlambatan Hadir',
    shortDescription:
      'Teguran disiplin jam masuk kerja; tanggal & jam terlambat dicetak di Lampiran.',
    ruleReference: 'Peraturan Perusahaan & Ketentuan Jam Masuk Kerja',
    attachmentTitle: 'Lampiran Detail Keterlambatan',
    attachmentLabel: '1 (satu) berkas rincian keterlambatan masuk kerja',
    correctiveExpectation:
      'Saudara/i diharapkan segera memperbaiki kedisiplinan waktu hadir, datang tepat waktu sesuai jadwal kerja yang berlaku, dan memastikan tidak mengulangi keterlambatan pada periode evaluasi berikutnya.',
    defaultIncludeAttachment: true,
  },
  {
    code: 'TIDAK_MASUK',
    label: 'Ketidakhadiran / Mangkir',
    shortDescription:
      'Teguran tidak masuk kerja tanpa keterangan sah dengan lampiran daftar tanggal.',
    ruleReference: 'Peraturan Perusahaan & Ketentuan Kehadiran Kerja',
    attachmentTitle: 'Lampiran Detail Ketidakhadiran',
    attachmentLabel: '1 (satu) berkas rincian tanggal ketidakhadiran',
    correctiveExpectation:
      'Saudara/i diharapkan mematuhi prosedur perizinan serta cuti perusahaan dan menyampaikan pemberitahuan kepada atasan langsung maupun HRGA apabila berhalangan hadir.',
    defaultIncludeAttachment: true,
  },
  {
    code: 'PELANGGARAN_SOP',
    label: 'Kepatuhan SOP / Tata Tertib',
    shortDescription:
      'Teguran ketidaksesuaian pelaksanaan SOP atau tata tertib operasional kerja.',
    ruleReference: 'Standar Operasional Prosedur (SOP) & Tata Tertib Kerja',
    attachmentTitle: 'Lampiran Detail Pelanggaran SOP',
    attachmentLabel: '1 (satu) berkas rincian kejadian',
    correctiveExpectation:
      'Saudara/i diharapkan melaksanakan pekerjaan sesuai Standar Operasional Prosedur (SOP) dan tata tertib yang berlaku serta berkoordinasi aktif dengan atasan langsung.',
    defaultIncludeAttachment: true,
  },
  {
    code: 'UMUM',
    label: 'Teguran Umum (Custom)',
    shortDescription:
      'Isian bebas sesuai temuan kedisiplinan atau kinerja dengan lampiran opsional.',
    ruleReference: 'Peraturan Perusahaan & Tata Tertib Kerja',
    attachmentTitle: 'Lampiran Detail Surat Teguran',
    attachmentLabel: '1 (satu) berkas rincian kejadian',
    correctiveExpectation:
      'Saudara/i diharapkan segera melakukan perbaikan disiplin, mematuhi jam kerja serta Standar Operasional Prosedur (SOP) yang berlaku, dan berkoordinasi aktif dengan atasan langsung.',
    defaultIncludeAttachment: false,
  },
];

export function getSuratTeguranTemplateMeta(
  code?: SuratTeguranTemplateCode | null,
): SuratTeguranTemplateMeta {
  return (
    SURAT_TEGURAN_TEMPLATES.find((item) => item.code === code) ??
    SURAT_TEGURAN_TEMPLATES[SURAT_TEGURAN_TEMPLATES.length - 1]
  );
}

export function createEmptyTeguranIncidentRow(
  id: string,
  scheduledTime = '08:00',
  date = '',
): SuratTeguranIncidentDraftRow {
  return {
    id,
    date,
    scheduledTime,
    actualTime: '',
    lateMinutes: '',
    note: '',
  };
}

function parseClockMinutes(clock?: string | null): number | null {
  const clean = clock?.trim() ?? '';
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(clean);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function calculateLateMinutesFromTimes(
  scheduledTime?: string | null,
  actualTime?: string | null,
): number | null {
  const sched = parseClockMinutes(scheduledTime);
  const actual = parseClockMinutes(actualTime);
  if (sched === null || actual === null) return null;
  if (actual <= sched) return 0;
  return actual - sched;
}

export function sanitizeSuratTeguranIncidentEntries(
  rows: readonly SuratTeguranIncidentDraftRow[],
  template?: SuratTeguranTemplateCode,
): SuratTeguranIncidentEntry[] {
  const isLateTemplate = template === 'KETERLAMBATAN';
  const valid: SuratTeguranIncidentEntry[] = [];
  for (const row of rows) {
    const cleanDate = row.date.trim();
    if (!parseDateOnly(cleanDate)) continue;

    const cleanScheduled = row.scheduledTime.trim() || undefined;
    const cleanActual = row.actualTime.trim() || undefined;
    const computedLate = calculateLateMinutesFromTimes(cleanScheduled, cleanActual);
    const parsedLate = isLateTemplate
      ? computedLate
      : row.lateMinutes.trim() !== '' && /^\d+$/.test(row.lateMinutes.trim())
        ? Number(row.lateMinutes.trim())
        : computedLate;
    const cleanNote = isLateTemplate ? undefined : row.note.trim() || undefined;

    valid.push({
      date: cleanDate,
      ...(cleanScheduled ? { scheduledTime: cleanScheduled } : {}),
      ...(cleanActual ? { actualTime: cleanActual } : {}),
      ...(parsedLate !== null && parsedLate >= 0 ? { lateMinutes: parsedLate } : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
    });
  }

  return valid.sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    return (a.actualTime ?? '').localeCompare(b.actualTime ?? '');
  });
}

export function buildSuratTeguranTemplateSummary(
  template: SuratTeguranTemplateCode,
  entriesCount: number,
  totalLateMinutes = 0,
): string {
  if (template === 'KETERLAMBATAN') {
    if (entriesCount > 0) {
      const minutesSuffix =
        totalLateMinutes > 0
          ? ` dengan total akumulasi keterlambatan ${totalLateMinutes} menit`
          : '';
      return `Tercatat melakukan keterlambatan hadir masuk kerja sebanyak ${entriesCount} kali${minutesSuffix} (rincian tanggal dan waktu keterlambatan tercantum pada Lampiran Surat Teguran).`;
    }
    return 'Tercatat melakukan keterlambatan hadir masuk kerja melebihi ketentuan jam masuk yang berlaku (rincian keterlambatan tercantum pada Lampiran Surat Teguran).';
  }

  if (template === 'TIDAK_MASUK') {
    if (entriesCount > 0) {
      return `Tercatat tidak masuk kerja tanpa keterangan atau izin yang sah sebanyak ${entriesCount} hari kerja (rincian tanggal tercantum pada Lampiran Surat Teguran).`;
    }
    return 'Tercatat tidak masuk kerja tanpa keterangan atau izin yang sah sesuai prosedur perusahaan.';
  }

  if (template === 'PELANGGARAN_SOP') {
    if (entriesCount > 1) {
      return `Tercatat ketidaksesuaian pelaksanaan Standar Operasional Prosedur (SOP) dan tata tertib kerja sebanyak ${entriesCount} kali kejadian (rincian tanggal dan catatan tercantum pada Lampiran Surat Teguran).`;
    }
    return 'Tercatat ketidaksesuaian pelaksanaan Standar Operasional Prosedur (SOP) dan tata tertib kerja di lingkungan perusahaan.';
  }

  if (entriesCount > 1) {
    return `Tercatat ketidaksesuaian kedisiplinan kerja pada ${entriesCount} tanggal kejadian sebagaimana rincian pada Lampiran Surat Teguran.`;
  }
  return '';
}

export function resolveSuratTeguranPrimaryIncidentDate(
  entries: readonly SuratTeguranIncidentEntry[],
  fallbackDate: string,
): string {
  const firstValid = entries.find((item) => parseDateOnly(item.date));
  if (firstValid) return firstValid.date;
  return fallbackDate;
}

export function summarizeSuratTeguranEntries(
  entries?: readonly SuratTeguranIncidentEntry[] | null,
): {
  count: number;
  totalLateMinutes: number;
  firstDate: string;
  lastDate: string;
} {
  if (!entries || entries.length === 0) {
    return { count: 0, totalLateMinutes: 0, firstDate: '', lastDate: '' };
  }
  const sortedDates = entries
    .map((entry) => entry.date)
    .filter((d) => Boolean(parseDateOnly(d)))
    .sort();
  const totalLateMinutes = entries.reduce(
    (sum, entry) => sum + (typeof entry.lateMinutes === 'number' ? entry.lateMinutes : 0),
    0,
  );
  return {
    count: entries.length,
    totalLateMinutes,
    firstDate: sortedDates[0] ?? '',
    lastDate: sortedDates[sortedDates.length - 1] ?? '',
  };
}

export function formatSuratTeguranIncidentDateSpan(
  entries?: readonly SuratTeguranIncidentEntry[] | null,
  fallbackDate?: string,
): string {
  const summary = summarizeSuratTeguranEntries(entries);
  if (summary.count <= 1) {
    const singleDate = summary.firstDate || fallbackDate || '';
    return singleDate ? formatDateOnlyId(singleDate) : '—';
  }
  if (summary.firstDate && summary.lastDate && summary.firstDate !== summary.lastDate) {
    return `${formatDateOnlyId(summary.firstDate)} – ${formatDateOnlyId(summary.lastDate)} (${summary.count} tanggal)`;
  }
  return `${formatDateOnlyId(summary.firstDate || fallbackDate || '')} (${summary.count} kejadian)`;
}

export function formatWeekdayShortId(isoDate: string): string {
  const parsed = parseDateOnly(isoDate);
  if (!parsed) return '';
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const weekdays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
  return weekdays[dt.getUTCDay()] ?? '';
}
