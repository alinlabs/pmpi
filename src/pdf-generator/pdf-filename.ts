import type { CreateKpiRecordInput } from '../data/schemas/kpi-record-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../data/schemas/submission-type-schema';
import { formatContractPersonName } from '../features/employees/employee-proper-case';
import { resolveSpHrgaLevelMeta } from '../features/documents/surat-peringatan-hrga-helpers';
import { getTodayDateOnly, parseDateOnly } from '../lib/date-only';

const SUBMISSION_DOC_FILENAME_PREFIX: Record<SubmissionCategory, string> = {
  'surat-pkwt': 'Perjanjian-Kerja-PKWT',
  'surat-offering': 'Surat-Offering',
  'pakta-integritas': 'Pakta-Integritas',
  'perjanjian-kerahasiaan': 'Perjanjian-Kerahasiaan',
  'pb-kompensasi': 'PB-Kompensasi',
  'surat-phk': 'Surat-PHK',
  'pb-pengakhiran': 'PB-Pengakhiran-PHK',
  'risalah-bipartite': 'Risalah-Bipartit',
  'sk-kerja': 'Surat-Keterangan-Kerja',
  'surat-referensi': 'Surat-Referensi-Kerja',
  'surat-teguran': 'Surat-Teguran',
  'surat-peringatan-hrga': 'Surat-Peringatan',
  'surat-umum': 'Surat-Umum',
  'internal-memo': 'Internal-Memo',
  'surat-pemberitahuan': 'Surat-Pemberitahuan',
  'form-checklist': 'Form-Checklist-Dokumen',
  'checklist-interview': 'Form-Checklist-Interview',
  'checklist-daily': 'Checklist-Daily-HRD',
  notulensi: 'Notulensi-Berita-Acara',
  'daily-report': 'Daily-Report-HRD',
  'permohonan-cuti': 'Permohonan-Cuti',
  'izin-masuk-terlambat': 'Permohonan-Izin-Masuk-Terlambat',
  'izin-keluar': 'Permohonan-Izin-Keluar',
  'izin-sakit': 'Permohonan-Izin-Sakit',
  'izin-tidak-masuk-kerja': 'Permohonan-Izin-Tidak-Masuk-Kerja',
  'pengajuan-tali-asih': 'Pengajuan-Tali-Asih',
  'lupa-absen': 'Klarifikasi-Lupa-Absen',
  'dispensasi-karyawan': 'Permohonan-Dispensasi',
  'surat-perintah': 'Surat-Perintah-Tugas',
  'permohonan-tenaga-kerja': 'Permohonan-Tenaga-Kerja',
  'mutasi-demosi': 'Pengajuan-Mutasi-Demosi',
  'surat-peringatan': 'Permintaan-Surat-Peringatan',
  'surat-pengunduran-diri': 'Surat-Pengunduran-Diri',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function sanitizeFilenameSegment(raw: string, fallback = ''): string {
  const ascii = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return ascii || fallback;
}

function tryExtractDateParts(
  value?: string | null,
): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const direct = parseDateOnly(trimmed);
  if (direct) return direct;

  if (trimmed.length >= 10) {
    const sliced = parseDateOnly(trimmed.slice(0, 10));
    if (sliced) return sliced;
  }

  return null;
}

export function formatFilenameDateDdMmYyyy(
  dateIso?: string | null,
  fallbackIso?: string | null,
): string {
  const parts =
    tryExtractDateParts(dateIso) ??
    tryExtractDateParts(fallbackIso) ??
    parseDateOnly(getTodayDateOnly())!;
  return `${pad2(parts.day)}-${pad2(parts.month)}-${parts.year}`;
}

export function resolveSubmissionFilenameDocName(
  request: SubmissionRequest,
  categoryCatalog?: SubmissionCategoryCatalogItem | null,
): string {
  if (
    request.category === 'surat-umum' ||
    request.category === 'internal-memo' ||
    request.category === 'surat-pemberitahuan'
  ) {
    const customTitle = request.details.letterTitle?.trim();
    if (customTitle) {
      const shortened = customTitle.slice(0, 56);
      const clean = sanitizeFilenameSegment(shortened);
      if (clean) return clean;
    }
  }

  if (request.category === 'surat-peringatan-hrga') {
    const levelSlug = resolveSpHrgaLevelMeta(request.details.typeCode).shortCode.replace(/\s+/g, '-');
    return `Surat-Peringatan-${levelSlug}`;
  }

  if (request.category === 'notulensi') {
    const isBa =
      request.details.typeCode === 'BERITA_ACARA_KEJADIAN' ||
      request.details.typeCode === 'BERITA_ACARA_KLARIFIKASI' ||
      request.details.typeCode === 'BERITA_ACARA_UMUM';
    const prefix = isBa ? 'Berita-Acara' : 'Notulensi-Rapat';
    const rawTitle = request.details.title?.trim() ?? '';
    const titleSlug = rawTitle ? sanitizeFilenameSegment(rawTitle.slice(0, 40)) : '';
    return titleSlug ? `${prefix}-${titleSlug}` : prefix;
  }

  if (
    request.category === 'surat-perintah' &&
    request.details.typeCode === 'PERINTAH_LEMBUR'
  ) {
    return 'Surat-Perintah-Lembur';
  }

  if (request.category === 'mutasi-demosi') {
    if (request.details.typeCode === 'PENGAJUAN_PROMOSI') {
      return 'Pengajuan-Promosi';
    }
    if (request.details.typeCode === 'PENGAJUAN_DEMOSI') {
      return 'Pengajuan-Demosi';
    }
  }

  return (
    SUBMISSION_DOC_FILENAME_PREFIX[request.category] ??
    sanitizeFilenameSegment(categoryCatalog?.label ?? request.category, 'Dokumen')
  );
}

export function resolveSubmissionFilenamePersonName(
  request: SubmissionRequest,
): string {
  const spRecipientOverride =
    request.category === 'surat-peringatan-hrga'
      ? request.details.recipientNameOverride?.trim() ?? ''
      : '';
  const employeeName = spRecipientOverride || request.employee?.fullName?.trim() || '';
  if (employeeName) {
    const properName = formatContractPersonName(employeeName);
    return sanitizeFilenameSegment(properName || employeeName, 'Tanpa-Nama');
  }

  if (
    request.category === 'surat-umum' ||
    request.category === 'internal-memo' ||
    request.category === 'surat-pemberitahuan'
  ) {
    const recipient = request.details.recipientName?.trim() ?? '';
    if (recipient) {
      return sanitizeFilenameSegment(
        formatContractPersonName(recipient) || recipient,
        'Tanpa-Nama',
      );
    }
  }

  if (
    request.category === 'izin-sakit' &&
    request.details.approvalMode === 'hr-only'
  ) {
    return 'Rekap-HRD';
  }

  if (
    request.category === 'dispensasi-karyawan' &&
    request.details.typeCode === 'DISPENSASI_MANUAL'
  ) {
    return 'Manual';
  }

  if (request.category === 'lupa-absen') {
    const firstNamedRow = request.details.entries?.find((entry) =>
      entry.employeeName?.trim(),
    );
    if (firstNamedRow?.employeeName?.trim()) {
      const properName = formatContractPersonName(firstNamedRow.employeeName);
      return sanitizeFilenameSegment(
        properName || firstNamedRow.employeeName,
        'Laporan',
      );
    }
    const dept = request.details.departmentLabel?.trim() ?? '';
    if (dept) {
      return sanitizeFilenameSegment(dept, 'Laporan');
    }
    return 'Laporan';
  }

  return 'Tanpa-Nama';
}

export function resolveSubmissionFilenameDateIso(
  request: SubmissionRequest,
  fallbackIso?: string,
): string {
  const details = request.details as Record<string, unknown>;
  const detailDateCandidates = [
    typeof details.date === 'string' ? details.date : null,
    typeof details.reportDate === 'string' ? details.reportDate : null,
    typeof details.effectiveDate === 'string' ? details.effectiveDate : null,
    typeof details.startDate === 'string' ? details.startDate : null,
    typeof details.eventDate === 'string' ? details.eventDate : null,
    typeof details.incidentDate === 'string' ? details.incidentDate : null,
    typeof details.targetJoinDate === 'string' ? details.targetJoinDate : null,
  ];

  if (tryExtractDateParts(request.requestDate)) {
    return request.requestDate;
  }

  for (const candidate of detailDateCandidates) {
    if (tryExtractDateParts(candidate)) {
      return candidate as string;
    }
  }

  if (tryExtractDateParts(request.createdAt)) {
    return request.createdAt.slice(0, 10);
  }

  return fallbackIso && tryExtractDateParts(fallbackIso)
    ? fallbackIso
    : getTodayDateOnly();
}

export function buildSubmissionPdfFilename(params: {
  request: SubmissionRequest;
  categoryCatalog?: SubmissionCategoryCatalogItem | null;
  fallbackDateIso?: string;
}): string {
  const { request, categoryCatalog, fallbackDateIso } = params;
  const docName = resolveSubmissionFilenameDocName(request, categoryCatalog);
  const personName = resolveSubmissionFilenamePersonName(request);
  const dateIso = resolveSubmissionFilenameDateIso(request, fallbackDateIso);
  const dateToken = formatFilenameDateDdMmYyyy(dateIso, fallbackDateIso);
  return `${docName}-${personName}-${dateToken}.pdf`;
}

export function buildBatchPdfFilename(params: {
  category: SubmissionCategory;
  categoryLabel?: string;
  scopeLabel: string;
  dateIso?: string | null;
  fallbackDateIso?: string | null;
}): string {
  const { category, categoryLabel, scopeLabel, dateIso, fallbackDateIso } = params;
  const docName =
    SUBMISSION_DOC_FILENAME_PREFIX[category] ??
    sanitizeFilenameSegment(categoryLabel ?? category, 'Dokumen');
  const scopeSegment = sanitizeFilenameSegment(scopeLabel, 'Semua-Karyawan');
  const dateToken = formatFilenameDateDdMmYyyy(dateIso, fallbackDateIso);
  return `${docName}-${scopeSegment}-${dateToken}.pdf`;
}

export function buildKpiPdfFilename(record: CreateKpiRecordInput): string {
  const properName = formatContractPersonName(record.employee.fullName || '');
  const personSegment = sanitizeFilenameSegment(
    properName || record.employee.fullName || '',
    'Tanpa-Nama',
  );
  const dateToken = formatFilenameDateDdMmYyyy(record.period.evaluationDate);
  return `Penilaian-KPI-${personSegment}-${dateToken}.pdf`;
}
