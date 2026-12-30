import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  type DocumentGroup,
  type SubmissionCategory,
  type SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import { resolveCategoryFromRouteParam } from './document-route-slugs';

export type DokumenNavSection = DocumentGroup | 'register-nomor' | 'template-kop';

export const HRGA_DOCUMENT_CATEGORIES: readonly SubmissionCategory[] = [
  'surat-offering',
  'surat-pkwt',
  'pakta-integritas',
  'perjanjian-kerahasiaan',
  'pb-kompensasi',
  'surat-phk',
  'pb-pengakhiran',
  'risalah-bipartite',
  'sk-kerja',
  'surat-referensi',
  'surat-teguran',
  'surat-peringatan-hrga',
  'surat-umum',
  'internal-memo',
  'surat-pemberitahuan',
  'form-checklist',
  'checklist-interview',
  'checklist-daily',
  'notulensi',
  'daily-report',
] as const;

export const UMUM_DOCUMENT_CATEGORIES: readonly SubmissionCategory[] = [
  'permohonan-cuti',
  'izin-masuk-terlambat',
  'izin-keluar',
  'izin-sakit',
  'izin-tidak-masuk-kerja',
  'pengajuan-tali-asih',
  'lupa-absen',
  'dispensasi-karyawan',
  'surat-perintah',
  'permohonan-tenaga-kerja',
  'mutasi-demosi',
  'surat-peringatan',
  'surat-pengunduran-diri',
] as const;

const HRGA_CATEGORY_SET = new Set<SubmissionCategory>(HRGA_DOCUMENT_CATEGORIES);

export function resolveDocumentGroupForCategory(
  category: SubmissionCategory,
): DocumentGroup {
  return HRGA_CATEGORY_SET.has(category) ? 'hrga' : 'umum';
}

export function resolveDocumentGroupLabel(group: DocumentGroup): string {
  return group === 'hrga' ? 'Dokumen HRGA' : 'Dokumen Umum';
}

export function resolveDocumentGroupBasePath(group: DocumentGroup): string {
  return group === 'hrga' ? '/dokumen/hrga' : '/dokumen/umum';
}

export type DocumentHistoryTab = 'dibuat' | 'draft';

export function resolveDocumentDraftPath(group: DocumentGroup): string {
  return group === 'hrga'
    ? '/dokumen/hrga/riwayat?tab=draft'
    : '/dokumen/umum/riwayat?tab=draft';
}

export function resolveDocumentHistoryPath(group: DocumentGroup): string {
  return group === 'hrga' ? '/dokumen/hrga/riwayat' : '/dokumen/umum/riwayat';
}

export function resolveDocumentHistoryTab(
  tabParam: string | null | undefined,
): DocumentHistoryTab {
  return tabParam === 'draft' ? 'draft' : 'dibuat';
}

export function filterDocumentsByStatusTab(
  items: readonly SubmissionRequest[],
  tab: DocumentHistoryTab,
): SubmissionRequest[] {
  return tab === 'draft'
    ? items.filter((item) => item.status === 'draft')
    : items.filter((item) => item.status === 'submitted-locally');
}

export function resolveDokumenSectionFromPathname(
  pathname: string,
): DokumenNavSection | null {
  if (
    pathname === '/dokumen/register-nomor' ||
    pathname.startsWith('/dokumen/register-nomor/')
  ) {
    return 'register-nomor';
  }
  if (
    pathname === '/dokumen/template-kop' ||
    pathname.startsWith('/dokumen/template-kop/')
  ) {
    return 'template-kop';
  }
  if (pathname === '/dokumen/hrga' || pathname.startsWith('/dokumen/hrga/')) {
    return 'hrga';
  }
  if (pathname === '/dokumen/umum' || pathname.startsWith('/dokumen/umum/')) {
    return 'umum';
  }
  if (pathname.startsWith('/dokumen/')) {
    const segments = pathname.split('/').filter(Boolean);
    const maybeCategory = segments[1];
    if (maybeCategory) {
      const resolved = resolveCategoryFromRouteParam(maybeCategory);
      if (resolved) {
        return resolveDocumentGroupForCategory(resolved);
      }
    }
  }
  return null;
}

export function filterDocumentCategoriesByGroup(
  categories: readonly SubmissionCategoryCatalogItem[],
  group: DocumentGroup,
): SubmissionCategoryCatalogItem[] {
  return categories.filter((item) => item.group === group);
}

export function filterDocumentsByGroup(
  items: readonly SubmissionRequest[],
  group: DocumentGroup,
): SubmissionRequest[] {
  return items.filter(
    (item) => resolveDocumentGroupForCategory(item.category) === group,
  );
}
