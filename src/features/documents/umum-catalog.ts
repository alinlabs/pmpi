import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { filterDocumentCatalog } from './document-service';

export type UmumCatalogSectionId =
  | 'cuti-izin'
  | 'kehadiran-dispensasi'
  | 'pengajuan-surat';

export interface UmumCatalogSection {
  id: UmumCatalogSectionId;
  title: string;
  categories: SubmissionCategoryCatalogItem[];
}

const UMUM_SECTION_DEFINITIONS: readonly {
  id: UmumCatalogSectionId;
  title: string;
  itemIds: readonly string[];
}[] = [
  {
    id: 'cuti-izin',
    title: 'Cuti & Izin',
    itemIds: [
      'permohonan-cuti',
      'izin-masuk-terlambat',
      'izin-keluar',
      'izin-sakit',
      'izin-tidak-masuk-kerja',
    ],
  },
  {
    id: 'kehadiran-dispensasi',
    title: 'Kehadiran & Dispensasi',
    itemIds: ['lupa-absen', 'dispensasi-karyawan'],
  },
  {
    id: 'pengajuan-surat',
    title: 'Pengajuan & Surat Karyawan',
    itemIds: [
      'pengajuan-tali-asih',
      'surat-perintah',
      'permohonan-tenaga-kerja',
      'mutasi-demosi',
      'surat-peringatan',
      'surat-pengunduran-diri',
    ],
  },
] as const;

const UMUM_CATEGORY_SECTION_MAP = new Map<string, UmumCatalogSectionId>();
const UMUM_CATEGORY_ORDER_MAP = new Map<string, number>();

for (const section of UMUM_SECTION_DEFINITIONS) {
  section.itemIds.forEach((itemId, index) => {
    UMUM_CATEGORY_SECTION_MAP.set(itemId, section.id);
    UMUM_CATEGORY_ORDER_MAP.set(itemId, index);
  });
}

export function buildUmumCatalogSections(
  categories: readonly SubmissionCategoryCatalogItem[],
  query = '',
): UmumCatalogSection[] {
  const filtered = filterDocumentCatalog(categories, {
    group: 'umum',
    query,
  });

  const buckets = new Map<UmumCatalogSectionId, SubmissionCategoryCatalogItem[]>(
    UMUM_SECTION_DEFINITIONS.map((section) => [section.id, []]),
  );

  for (const cat of filtered) {
    const sectionId =
      UMUM_CATEGORY_SECTION_MAP.get(cat.category) ?? 'pengajuan-surat';
    buckets.get(sectionId)?.push(cat);
  }

  return UMUM_SECTION_DEFINITIONS.map((section) => {
    const sectionCategories = (buckets.get(section.id) ?? [])
      .slice()
      .sort((a, b) => {
        const orderA =
          UMUM_CATEGORY_ORDER_MAP.get(a.category) ?? Number.MAX_SAFE_INTEGER;
        const orderB =
          UMUM_CATEGORY_ORDER_MAP.get(b.category) ?? Number.MAX_SAFE_INTEGER;
        return orderA - orderB;
      });

    return {
      id: section.id,
      title: section.title,
      categories: sectionCategories,
    };
  }).filter((section) => section.categories.length > 0);
}
