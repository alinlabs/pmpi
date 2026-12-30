import {
  submissionCategorySchema,
  type SubmissionCategory,
} from '../../data/schemas/submission-type-schema';

export const RESERVED_DOCUMENT_ROUTE_SEGMENTS = new Set<string>([
  'hrga',
  'umum',
  'draft',
  'riwayat',
  'register-nomor',
  'template-kop',
]);

export const DOCUMENT_CATEGORY_SLUGS: Record<SubmissionCategory, string> = {
  // Dokumen HRGA
  'surat-offering': 'offering-letter',
  'surat-pkwt': 'perjanjian-kerja',
  'pakta-integritas': 'pakta-integritas',
  'perjanjian-kerahasiaan': 'perjanjian-kerahasiaan',
  'pb-kompensasi': 'pb-kompensasi',
  'surat-phk': 'pb-phk',
  'pb-pengakhiran': 'pb-pengakhiran',
  'risalah-bipartite': 'risalah-bipartit',
  'sk-kerja': 'sk-kerja',
  'surat-referensi': 'surat-referensi',
  'surat-teguran': 'surat-teguran',
  'surat-peringatan-hrga': 'surat-peringatan-hrga',
  'surat-umum': 'surat-umum',
  'internal-memo': 'internal-memo',
  'surat-pemberitahuan': 'surat-pemberitahuan',
  'form-checklist': 'form-checklist',
  'checklist-interview': 'checklist-interview',
  'checklist-daily': 'checklist-daily',
  notulensi: 'notulensi',
  'daily-report': 'daily-report',
  // Dokumen Umum
  'permohonan-cuti': 'permohonan-cuti',
  'izin-masuk-terlambat': 'izin-masuk-terlambat',
  'izin-keluar': 'izin-keluar',
  'izin-sakit': 'izin-sakit',
  'izin-tidak-masuk-kerja': 'izin-tidak-masuk-kerja',
  'pengajuan-tali-asih': 'pengajuan-tali-asih',
  'lupa-absen': 'lupa-absen',
  'dispensasi-karyawan': 'dispensasi-karyawan',
  'surat-perintah': 'surat-perintah',
  'permohonan-tenaga-kerja': 'permohonan-tenaga-kerja',
  'mutasi-demosi': 'mutasi-demosi',
  'surat-peringatan': 'surat-peringatan',
  'surat-pengunduran-diri': 'surat-pengunduran-diri',
};

const SLUG_TO_CATEGORY_MAP = new Map<string, SubmissionCategory>();
for (const [category, slug] of Object.entries(DOCUMENT_CATEGORY_SLUGS)) {
  SLUG_TO_CATEGORY_MAP.set(slug, category as SubmissionCategory);
}

export function getDocumentSlug(category: SubmissionCategory): string {
  return DOCUMENT_CATEGORY_SLUGS[category];
}

export function resolveCategoryFromRouteParam(
  param: string | null | undefined,
): SubmissionCategory | null {
  if (!param) return null;
  const normalized = param.trim().toLowerCase();
  if (!normalized || RESERVED_DOCUMENT_ROUTE_SEGMENTS.has(normalized)) {
    return null;
  }

  const fromSlug = SLUG_TO_CATEGORY_MAP.get(normalized);
  if (fromSlug) {
    return fromSlug;
  }

  const legacyParsed = submissionCategorySchema.safeParse(normalized);
  return legacyParsed.success ? legacyParsed.data : null;
}

export function isCanonicalDocumentSlug(
  param: string | null | undefined,
  category: SubmissionCategory,
): boolean {
  if (!param) return false;
  return param === DOCUMENT_CATEGORY_SLUGS[category];
}

export function buildDocumentFormPath(
  category: SubmissionCategory,
  search?: string,
): string {
  const base = `/dokumen/${DOCUMENT_CATEGORY_SLUGS[category]}`;
  if (!search) return base;
  return search.startsWith('?') ? `${base}${search}` : `${base}?${search}`;
}

export function buildDocumentDetailPath(
  category: SubmissionCategory,
  id: string,
): string {
  return `/dokumen/${DOCUMENT_CATEGORY_SLUGS[category]}/${encodeURIComponent(id)}`;
}

export function buildDocumentEditPath(
  category: SubmissionCategory,
  id: string,
): string {
  return `/dokumen/${DOCUMENT_CATEGORY_SLUGS[category]}/${encodeURIComponent(id)}/ubah`;
}
