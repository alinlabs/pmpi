import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import {
  compareDateOnly,
  enumerateDateRange,
  formatDateOnlyId,
  isValidDateOnly,
  parseDateOnly,
} from '../../lib/date-only';
import {
  groupConsecutiveDates,
  normalizeSelectedLeaveDates,
} from '../leave-requests/leave-day-calculator';
import {
  formatContractPersonName,
  formatDateZeroPaddedId,
  formatRupiahNumberId,
  numberToIndonesianWords,
  parseRupiahAmount,
} from './hrga-legal-helpers';

export interface OfficialUmumFormMeta {
  formCode: string;
  effectiveDateLabel: string;
  officialTitle: string;
}

export const UMUM_OFFICIAL_FORM_META: Partial<Record<SubmissionCategory, OfficialUmumFormMeta>> = {
  'permohonan-cuti': {
    formCode: 'PMPI-HRD-FRM-01-001',
    effectiveDateLabel: '07 Desember 2025',
    officialTitle: 'FORM PERMOHONAN CUTI DAN IZIN TIDAK MASUK KERJA',
  },
  'izin-masuk-terlambat': {
    formCode: 'PMPI-HRD-FRM-01-002',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'FORM IZIN MASUK TERLAMBAT',
  },
  'izin-keluar': {
    formCode: 'PMPI-HRD-FRM-01-003',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'FORM IZIN KELUAR',
  },
  'izin-sakit': {
    formCode: 'PMPI-HRD-FRM-01-004',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'FORM IZIN SAKIT',
  },
  'izin-tidak-masuk-kerja': {
    formCode: 'PMPI-HRD-FRM-01-006',
    effectiveDateLabel: '15 Desember 2026',
    officialTitle: 'FORM PERMOHONAN IZIN TIDAK MASUK KERJA',
  },
  'pengajuan-tali-asih': {
    formCode: 'PMPI-HRD-FRM-01-005',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'PENGAJUAN TALI ASIH',
  },
  'lupa-absen': {
    formCode: 'PMPI-HRD-FRM-01-006',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'KARYAWAN LUPA/ TIDAK ABSEN',
  },
  'dispensasi-karyawan': {
    formCode: 'PMPI-HRD-FRM-01-007',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'FORM PERMOHONAN DISPENSASI ABSENSI',
  },
  'surat-perintah': {
    formCode: 'PMPI-HRD-FRM-01-008',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'SURAT PERINTAH TUGAS LUAR / LEMBUR',
  },
  'permohonan-tenaga-kerja': {
    formCode: 'PMPI-HRD-FRM-01-009',
    effectiveDateLabel: '07 Desember 2026',
    officialTitle: 'FORM PERMOHONAN TENAGA KERJA',
  },
  'mutasi-demosi': {
    formCode: 'PMPI-HRD-FRM-01-010',
    effectiveDateLabel: 'Internal Use Only',
    officialTitle: 'Form Pengajuan Rotasi/Mutasi/Demosi',
  },
  'surat-peringatan': {
    formCode: 'PMPI-HRD-FRM-01-011',
    effectiveDateLabel: '01 Juli 2025',
    officialTitle: 'PERMINTAAN SURAT PERINGATAN',
  },
};

export const TALI_ASIH_ATTACHMENT_OPTIONS = [
  { code: 'KK', label: 'Kartu Keluarga' },
  { code: 'AKTA_KELAHIRAN', label: 'Akta Kelahiran' },
  { code: 'SURAT_NIKAH', label: 'Surat Nikah' },
  { code: 'SURAT_KEMATIAN', label: 'Surat Kematian' },
] as const;

export const PTK_EMPLOYMENT_TYPE_OPTIONS = [
  { code: 'TETAP', label: 'Tetap' },
  { code: 'KONTRAK', label: 'Kontrak' },
  { code: 'ALIH_DAYA', label: 'Alih Daya' },
  { code: 'MAGANG', label: 'Magang' },
] as const;

const INDONESIAN_WEEKDAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export function getOfficialUmumFormMeta(
  category: SubmissionCategory,
): OfficialUmumFormMeta | null {
  return UMUM_OFFICIAL_FORM_META[category] ?? null;
}

export function formatUmumDateOrDots(
  dateIso?: string | null,
  fallback = '..............................',
): string {
  const clean = dateIso?.trim() ?? '';
  if (!clean) return fallback;
  return parseDateOnly(clean) ? formatDateZeroPaddedId(clean) : clean;
}

export function formatUmumShortDateOrDots(
  dateIso?: string | null,
  fallback = '...................',
): string {
  const clean = dateIso?.trim() ?? '';
  if (!clean) return fallback;
  const parsed = parseDateOnly(clean);
  if (!parsed) return clean;
  return formatDateOnlyId(clean);
}

export function formatUmumCityDateLine(
  city: string,
  dateIso?: string | null,
): string {
  const clean = dateIso?.trim() ?? '';
  const parsed = clean ? parseDateOnly(clean) : null;
  if (!parsed) {
    return `${city}, ....................................`;
  }
  return `${city}, ${String(parsed.day).padStart(2, '0')} ${INDONESIAN_MONTHS[parsed.month - 1]} ${parsed.year}`;
}

export function getIndonesianWeekdayLabel(dateIso?: string | null): string {
  const clean = dateIso?.trim() ?? '';
  const parsed = clean ? parseDateOnly(clean) : null;
  if (!parsed) return '';
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
  return INDONESIAN_WEEKDAYS[dt.getUTCDay()] ?? '';
}

export function formatIndonesianWeekdayRange(
  startDate?: string | null,
  endDate?: string | null,
): string {
  const startDay = getIndonesianWeekdayLabel(startDate);
  const endDay = getIndonesianWeekdayLabel(endDate);
  if (!startDay && !endDay) return '..............................';
  if (!endDay || startDay === endDay) return startDay || endDay;
  return `${startDay} s/d ${endDay}`;
}

/**
 * Resolves the effective sorted unique YYYY-MM-DD dates for a leave request.
 * Uses `leaveDates` when non-empty; otherwise falls back to legacy `startDate`..`endDate`.
 */
export function resolveEffectiveLeaveDates(params: {
  startDate?: string | null;
  endDate?: string | null;
  leaveDates?: readonly string[] | null;
}): string[] {
  const fromList = normalizeSelectedLeaveDates(params.leaveDates ?? []);
  if (fromList.length > 0) {
    return fromList;
  }
  const start = params.startDate?.trim() ?? '';
  const end = params.endDate?.trim() ?? '';
  if (start && end) {
    if (isValidDateOnly(start) && isValidDateOnly(end)) {
      if (compareDateOnly(start, end) <= 0) {
        return enumerateDateRange(start, end);
      }
      return [start];
    }
    return [start];
  }
  if (start && isValidDateOnly(start)) return [start];
  if (end && isValidDateOnly(end)) return [end];
  return [];
}

function joinIndonesianDateParts(parts: readonly string[]): string {
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} & ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`;
}

function formatDayToken(day: number, zeroPadded: boolean): string {
  return zeroPadded ? String(day).padStart(2, '0') : String(day);
}

/**
 * Formats an array of grouped leave dates cleanly in Bahasa Indonesia:
 * - Single day: "24 Desember 2026"
 * - Single contiguous range: "dari tgl 24 Desember 2026  s/d tgl. 25 Desember 2026" (official)
 *   or "24 s/d 25 Desember 2026" (when compact mode is requested)
 * - Multiple segments with gaps (same month & year): "24 s/d 25 & 27 Desember 2026"
 * - Multiple segments across months (same year): "30 November s/d 01 Desember & 04 Desember 2026"
 * - Multiple segments across years: "30 s/d 31 Desember 2026 & 02 Januari 2027"
 */
export function formatLeaveExecutionDateText(
  startDate?: string | null,
  endDate?: string | null,
  options?: {
    format?: 'zero-padded' | 'display';
    emptyPlaceholder?: string;
    separator?: string;
    leaveDates?: readonly string[] | null;
    compactSingleRange?: boolean;
  },
): string {
  const emptyPlaceholder =
    options?.emptyPlaceholder ?? 'dari tgl. ...............  s/d tgl. ...............';
  const zeroPadded = options?.format !== 'display';
  const fmt = (value: string) =>
    zeroPadded
      ? formatUmumDateOrDots(value, '...............')
      : formatUmumShortDateOrDots(value, '...............');

  const explicitList = normalizeSelectedLeaveDates(options?.leaveDates ?? []);
  if (explicitList.length > 0) {
    const segments = groupConsecutiveDates(explicitList);
    if (segments.length === 1) {
      const seg = segments[0];
      if (seg.isSingleDay) {
        return fmt(seg.startDate);
      }
      if (options?.compactSingleRange) {
        const sParts = parseDateOnly(seg.startDate);
        const eParts = parseDateOnly(seg.endDate);
        if (sParts && eParts && sParts.year === eParts.year && sParts.month === eParts.month) {
          return `${formatDayToken(sParts.day, zeroPadded)} s/d ${formatDayToken(eParts.day, zeroPadded)} ${INDONESIAN_MONTHS[sParts.month - 1]} ${sParts.year}`;
        }
        if (sParts && eParts && sParts.year === eParts.year) {
          return `${formatDayToken(sParts.day, zeroPadded)} ${INDONESIAN_MONTHS[sParts.month - 1]} s/d ${formatDayToken(eParts.day, zeroPadded)} ${INDONESIAN_MONTHS[eParts.month - 1]} ${sParts.year}`;
        }
        return `${fmt(seg.startDate)} s/d ${fmt(seg.endDate)}`;
      }
      const sep = options?.separator ?? '  s/d tgl. ';
      return `dari tgl ${fmt(seg.startDate)}${sep}${fmt(seg.endDate)}`;
    }

    // Multiple non-consecutive segments
    const parsedSegments = segments
      .map((seg) => ({
        seg,
        s: parseDateOnly(seg.startDate),
        e: parseDateOnly(seg.endDate),
      }))
      .filter(
        (
          entry,
        ): entry is {
          seg: (typeof segments)[number];
          s: NonNullable<ReturnType<typeof parseDateOnly>>;
          e: NonNullable<ReturnType<typeof parseDateOnly>>;
        } => entry.s !== null && entry.e !== null,
      );

    if (parsedSegments.length === 0) {
      return emptyPlaceholder;
    }

    const firstYear = parsedSegments[0].s.year;
    const firstMonth = parsedSegments[0].s.month;
    const allSameYear = parsedSegments.every(
      ({ s, e }) => s.year === firstYear && e.year === firstYear,
    );
    const allSameMonth =
      allSameYear &&
      parsedSegments.every(({ s, e }) => s.month === firstMonth && e.month === firstMonth);

    if (allSameMonth) {
      const tokens = parsedSegments.map(({ seg, s, e }) =>
        seg.isSingleDay
          ? formatDayToken(s.day, zeroPadded)
          : `${formatDayToken(s.day, zeroPadded)} s/d ${formatDayToken(e.day, zeroPadded)}`,
      );
      return `${joinIndonesianDateParts(tokens)} ${INDONESIAN_MONTHS[firstMonth - 1]} ${firstYear}`;
    }

    if (allSameYear) {
      const tokens = parsedSegments.map(({ seg, s, e }) => {
        if (seg.isSingleDay) {
          return `${formatDayToken(s.day, zeroPadded)} ${INDONESIAN_MONTHS[s.month - 1]}`;
        }
        if (s.month === e.month) {
          return `${formatDayToken(s.day, zeroPadded)} s/d ${formatDayToken(e.day, zeroPadded)} ${INDONESIAN_MONTHS[s.month - 1]}`;
        }
        return `${formatDayToken(s.day, zeroPadded)} ${INDONESIAN_MONTHS[s.month - 1]} s/d ${formatDayToken(e.day, zeroPadded)} ${INDONESIAN_MONTHS[e.month - 1]}`;
      });
      return `${joinIndonesianDateParts(tokens)} ${firstYear}`;
    }

    const tokens = parsedSegments.map(({ seg, s, e }) => {
      if (seg.isSingleDay) {
        return fmt(seg.startDate);
      }
      if (s.year === e.year && s.month === e.month) {
        return `${formatDayToken(s.day, zeroPadded)} s/d ${formatDayToken(e.day, zeroPadded)} ${INDONESIAN_MONTHS[s.month - 1]} ${s.year}`;
      }
      if (s.year === e.year) {
        return `${formatDayToken(s.day, zeroPadded)} ${INDONESIAN_MONTHS[s.month - 1]} s/d ${formatDayToken(e.day, zeroPadded)} ${INDONESIAN_MONTHS[e.month - 1]} ${s.year}`;
      }
      return `${fmt(seg.startDate)} s/d ${fmt(seg.endDate)}`;
    });
    return joinIndonesianDateParts(tokens);
  }

  const start = startDate?.trim() ?? '';
  const end = endDate?.trim() ?? '';
  if (!start && !end) {
    return emptyPlaceholder;
  }
  if (start && end && start === end) {
    return fmt(start);
  }
  if (start && !end) {
    return fmt(start);
  }
  if (!start && end) {
    return fmt(end);
  }
  const sep = options?.separator ?? '  s/d tgl. ';
  return `dari tgl ${fmt(start)}${sep}${fmt(end)}`;
}

/**
 * Formats a concise human-readable label for document lists and previews.
 * - Single day: "24 Desember 2026"
 * - Contiguous range: "24 Desember 2026 – 25 Desember 2026"
 * - Multiple segments: "24 s/d 25 & 27 Desember 2026"
 */
export function formatCompactLeaveDatesLabel(params: {
  startDate?: string | null;
  endDate?: string | null;
  leaveDates?: readonly string[] | null;
}): string {
  const effective = resolveEffectiveLeaveDates(params);
  if (effective.length === 0) return '—';
  const segments = groupConsecutiveDates(effective);
  if (segments.length === 1) {
    const seg = segments[0];
    if (seg.isSingleDay) {
      return formatDateOnlyId(seg.startDate);
    }
    return `${formatDateOnlyId(seg.startDate)} – ${formatDateOnlyId(seg.endDate)}`;
  }
  return formatLeaveExecutionDateText(params.startDate, params.endDate, {
    format: 'display',
    leaveDates: effective,
  });
}

/**
 * Formats weekday labels for single, consecutive range, or multi-segment leave dates.
 */
export function formatLeaveExecutionWeekdayText(params: {
  startDate?: string | null;
  endDate?: string | null;
  leaveDates?: readonly string[] | null;
}): string {
  const effective = resolveEffectiveLeaveDates(params);
  if (effective.length === 0) return '..............................';
  const segments = groupConsecutiveDates(effective);
  const parts = segments
    .map((seg) => {
      const startDay = getIndonesianWeekdayLabel(seg.startDate);
      const endDay = getIndonesianWeekdayLabel(seg.endDate);
      if (seg.isSingleDay || startDay === endDay) return startDay || endDay;
      return `${startDay} s/d ${endDay}`;
    })
    .filter(Boolean);
  if (parts.length === 0) return '..............................';
  return joinIndonesianDateParts(parts);
}

export function isPermohonanCutiPaidLeaveActive(typeCode?: string | null): boolean {
  const upper = (typeCode ?? '').trim().toUpperCase();
  return upper === 'CUTI_PENTING';
}

export function formatWorkingDaysWithWords(workingDays?: number | null): string {
  if (typeof workingDays !== 'number' || !Number.isFinite(workingDays) || workingDays <= 0) {
    return '..... ( .............. )';
  }
  const words = numberToIndonesianWords(workingDays).toLowerCase();
  return `${workingDays} ( ${words} )`;
}

export function formatPersonNameOrDots(
  name?: string | null,
  fallback = '....................................',
): string {
  const clean = name?.trim() ?? '';
  if (!clean) return fallback;
  return formatContractPersonName(clean) || fallback;
}

export function formatNominalTaliAsih(raw?: string | null): string {
  const clean = raw?.trim() ?? '';
  if (!clean) return 'Mengikuti ketentuan perusahaan';
  if (/rp\.?\s*\d/i.test(clean)) return clean;
  const numeric = parseRupiahAmount(clean);
  if (numeric !== null && /^\d[\d.,\s]*$/.test(clean)) {
    return `Rp ${formatRupiahNumberId(numeric)},- (${numberToIndonesianWords(numeric)} Rupiah)`;
  }
  return clean;
}

export function resolveTaliAsihCheckedAttachments(params: {
  typeCode?: string;
  attachedDocs?: readonly string[];
  attachmentNote?: string;
}): Set<string> {
  const result = new Set<string>(
    (params.attachedDocs ?? []).map((item) => item.trim().toUpperCase()).filter(Boolean),
  );

  const noteUpper = (params.attachmentNote ?? '').toUpperCase();
  if (noteUpper.includes('KK') || noteUpper.includes('KARTU KELUARGA')) result.add('KK');
  if (noteUpper.includes('AKTA') || noteUpper.includes('LAHIR')) result.add('AKTA_KELAHIRAN');
  if (noteUpper.includes('NIKAH') || noteUpper.includes('KAWIN')) result.add('SURAT_NIKAH');
  if (noteUpper.includes('KEMATIAN') || noteUpper.includes('MENINGGAL')) {
    result.add('SURAT_KEMATIAN');
  }

  if (result.size === 0 && params.typeCode) {
    if (params.typeCode === 'TALI_ASIH_PERNIKAHAN') {
      result.add('SURAT_NIKAH');
    } else if (params.typeCode === 'TALI_ASIH_KELAHIRAN') {
      result.add('KK');
      result.add('AKTA_KELAHIRAN');
    } else if (params.typeCode === 'TALI_ASIH_KEDUKAAN') {
      result.add('KK');
      result.add('SURAT_KEMATIAN');
    }
  }

  return result;
}

export function resolveIzinSakitFlags(params: {
  typeCode?: string;
  hasDoctorNote?: boolean;
  isInpatient?: boolean;
  attachmentNote?: string;
}): {
  hasDoctorNote: boolean;
  isInpatient: boolean;
} {
  const noteLower = (params.attachmentNote ?? '').toLowerCase();
  const hasDoctorNote =
    typeof params.hasDoctorNote === 'boolean'
      ? params.hasDoctorNote
      : params.typeCode === 'SAKIT_SURAT_DOKTER' ||
        params.typeCode === 'SAKIT_RAWAT_INAP' ||
        noteLower.includes('dokter');

  const isInpatient =
    typeof params.isInpatient === 'boolean'
      ? params.isInpatient
      : params.typeCode === 'SAKIT_RAWAT_INAP' ||
        noteLower.includes('opname') ||
        noteLower.includes('rawat inap');

  return { hasDoctorNote, isInpatient };
}

export function resolveIzinSakitApprovalMode(
  approvalMode?: string | null,
): 'with-supervisor' | 'hr-only' {
  return approvalMode === 'hr-only' ? 'hr-only' : 'with-supervisor';
}

export function resolveSpLevelNumber(typeCode?: string): string {
  switch (typeCode) {
    case 'SP_1':
      return '1 (Pertama)';
    case 'SP_2':
      return '2 (Kedua)';
    case 'SP_3':
      return '3 (Ketiga / Terakhir)';
    default:
      return '.....';
  }
}
