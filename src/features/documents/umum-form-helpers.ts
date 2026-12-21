import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { formatDateOnlyId, parseDateOnly } from '../../lib/date-only';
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
    officialTitle: 'FORM PERMOHONAN CUTI TAHUNAN DAN IZIN TIDAK MASUK KERJA',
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
    officialTitle: 'FORM IZIN TIDAK MASUK KERJA',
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
    officialTitle: 'FORM DISPENSASI ABSENSI KARYAWAN',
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

export function formatLeaveExecutionDateText(
  startDate?: string | null,
  endDate?: string | null,
  options?: {
    format?: 'zero-padded' | 'display';
    emptyPlaceholder?: string;
    separator?: string;
  },
): string {
  const start = startDate?.trim() ?? '';
  const end = endDate?.trim() ?? '';
  const emptyPlaceholder =
    options?.emptyPlaceholder ?? 'dari tgl. ...............  s/d tgl. ...............';
  if (!start && !end) {
    return emptyPlaceholder;
  }
  const fmt = (value: string) =>
    options?.format === 'display'
      ? formatUmumShortDateOrDots(value, '...............')
      : formatUmumDateOrDots(value, '...............');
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

export function isPermohonanCutiPaidLeaveActive(typeCode?: string | null): boolean {
  const upper = (typeCode ?? '').trim().toUpperCase();
  return upper === 'CUTI_TAHUNAN' || upper === 'CUTI-TAHUNAN' || upper === 'CUTI_PENTING';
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
