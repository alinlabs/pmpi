import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { getShortDocumentDescription } from './document-catalog-descriptions';
import { buildDocumentFormPath } from './document-route-slugs';
import { filterDocumentCatalog } from './document-service';

export const REKAP_PRESENSI_PATH = '/dokumen/hrga/rekap-presensi';

export type HrgaCatalogSectionId =
  | 'kontrak-perjanjian'
  | 'administrasi-surat'
  | 'formulir-operasional';

export interface HrgaCatalogSection {
  id: HrgaCatalogSectionId;
  title: string;
  entries: HrgaCatalogEntry[];
}

export interface HrgaCatalogEntry {
  id: string;
  to: string;
  label: string;
  description: string;
  testId?: string;
}

interface HrgaSpecialDocumentDefinition extends HrgaCatalogEntry {
  keywords: readonly string[];
}

const HRGA_SECTION_DEFINITIONS: readonly {
  id: HrgaCatalogSectionId;
  title: string;
  itemIds: readonly string[];
}[] = [
  {
    id: 'kontrak-perjanjian',
    title: 'Kontrak & Perjanjian',
    itemIds: [
      'surat-offering',
      'surat-pkwt',
      'pakta-integritas',
      'perjanjian-kerahasiaan',
      'pb-kompensasi',
      'surat-phk',
      'pb-pengakhiran',
      'risalah-bipartite',
    ],
  },
  {
    id: 'administrasi-surat',
    title: 'Administrasi Surat',
    itemIds: [
      'sk-kerja',
      'surat-referensi',
      'surat-teguran',
      'surat-peringatan-hrga',
      'surat-umum',
      'internal-memo',
      'surat-pemberitahuan',
    ],
  },
  {
    id: 'formulir-operasional',
    title: 'Formulir & Operasional',
    itemIds: [
      'rekap-presensi',
      'form-checklist',
      'checklist-interview',
      'checklist-daily',
      'notulensi',
      'daily-report',
    ],
  },
] as const;

const HRGA_ENTRY_SECTION_MAP = new Map<string, HrgaCatalogSectionId>();
const HRGA_ENTRY_ORDER_MAP = new Map<string, number>();

for (const section of HRGA_SECTION_DEFINITIONS) {
  section.itemIds.forEach((itemId, index) => {
    HRGA_ENTRY_SECTION_MAP.set(itemId, section.id);
    HRGA_ENTRY_ORDER_MAP.set(itemId, index);
  });
}

const HRGA_SPECIAL_DOCUMENTS: readonly HrgaSpecialDocumentDefinition[] = [
  {
    id: 'rekap-presensi',
    to: REKAP_PRESENSI_PATH,
    label: 'Rekap Presensi',
    description: 'Rekap kehadiran harian, izin, sakit, cuti, dan catatan.',
    keywords: [
      'rekap presensi',
      'presensi harian',
      'kehadiran',
      'absensi',
      'daily report',
      'hrga',
    ],
    testId: 'dokumen-hrga-rekap-presensi',
  },
] as const;

export function buildHrgaCatalogEntries(
  categories: readonly SubmissionCategoryCatalogItem[],
  query = '',
): HrgaCatalogEntry[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');

  const specialEntries: HrgaCatalogEntry[] = HRGA_SPECIAL_DOCUMENTS.filter((item) => {
    if (!normalizedQuery) return true;
    const haystack = [item.label, item.description, ...item.keywords];
    return haystack.some((text) =>
      text.toLocaleLowerCase('id-ID').includes(normalizedQuery),
    );
  }).map(({ id, to, label, description, testId }) => ({
    id,
    to,
    label,
    description,
    testId,
  }));

  const categoryEntries: HrgaCatalogEntry[] = filterDocumentCatalog(categories, {
    group: 'hrga',
    query,
  }).map((cat) => ({
    id: cat.category,
    to: buildDocumentFormPath(cat.category),
    label: cat.category === 'surat-pkwt' ? 'Perjanjian Kerja' : cat.label,
    description: getShortDocumentDescription(cat.category, cat.description),
  }));

  return [...specialEntries, ...categoryEntries];
}

export function buildHrgaCatalogSections(
  categories: readonly SubmissionCategoryCatalogItem[],
  query = '',
): HrgaCatalogSection[] {
  const entries = buildHrgaCatalogEntries(categories, query);
  const buckets = new Map<HrgaCatalogSectionId, HrgaCatalogEntry[]>(
    HRGA_SECTION_DEFINITIONS.map((section) => [section.id, []]),
  );

  for (const entry of entries) {
    const sectionId =
      HRGA_ENTRY_SECTION_MAP.get(entry.id) ?? 'formulir-operasional';
    buckets.get(sectionId)?.push(entry);
  }

  return HRGA_SECTION_DEFINITIONS.map((section) => {
    const sectionEntries = (buckets.get(section.id) ?? []).slice().sort((a, b) => {
      const orderA = HRGA_ENTRY_ORDER_MAP.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const orderB = HRGA_ENTRY_ORDER_MAP.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });

    return {
      id: section.id,
      title: section.title,
      entries: sectionEntries,
    };
  }).filter((section) => section.entries.length > 0);
}
