import type {
  AppSettingsRepository,
  SubmissionExportBundle,
  SubmissionRepository,
} from '../../data/repositories/repository-contracts';
import type { AppSettings } from '../../data/schemas/app-settings-schema';
import type {
  CreateSubmissionInput,
  SubmissionRequest,
  SubmissionStatus,
  UpdateSubmissionInput,
} from '../../data/schemas/submission-request-schema';
import type {
  DocumentGroup,
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import { getRepositories } from '../../data/services/repository-factory';

export interface DocumentConfig {
  settings: AppSettings;
  categories: SubmissionCategoryCatalogItem[];
  holidays: string[];
}

export interface DocumentFilterCriteria {
  query?: string;
  category?: SubmissionCategory | '';
  status?: SubmissionStatus | '';
}

export interface DocumentLookupMaps {
  categoryLabelMap: Map<SubmissionCategory, string>;
  subtypeLabelMap: Map<string, string>;
}

const LEGACY_SUBTYPE_LABEL_FALLBACKS: Record<string, string> = {
  CUTI_SAKIT: 'Izin Sakit',
  IZIN_LAINNYA: 'Dispensasi / Izin Lainnya',
};

export function resolveSubtypeLabel(
  categoryCatalog: SubmissionCategoryCatalogItem | undefined | null,
  typeCode: string,
): string {
  const matched = categoryCatalog?.subtypes.find((subtype) => subtype.code === typeCode);
  if (matched) return matched.label;
  return LEGACY_SUBTYPE_LABEL_FALLBACKS[typeCode] ?? typeCode;
}

export function resolveSubtypeMeta(
  categoryCatalog: SubmissionCategoryCatalogItem | undefined | null,
  typeCode: string,
) {
  return categoryCatalog?.subtypes.find((subtype) => subtype.code === typeCode) ?? null;
}

export function buildDocumentLookupMaps(
  categories: readonly SubmissionCategoryCatalogItem[],
  items: readonly SubmissionRequest[] = [],
): DocumentLookupMaps {
  const categoryLabelMap = new Map<SubmissionCategory, string>();
  const subtypeLabelMap = new Map<string, string>();
  const catalogByCategory = new Map<SubmissionCategory, SubmissionCategoryCatalogItem>();

  for (const cat of categories) {
    categoryLabelMap.set(cat.category, cat.label);
    catalogByCategory.set(cat.category, cat);
    for (const subtype of cat.subtypes) {
      subtypeLabelMap.set(`${cat.category}:${subtype.code}`, subtype.label);
      if (!subtypeLabelMap.has(subtype.code)) {
        subtypeLabelMap.set(subtype.code, subtype.label);
      }
    }
  }

  for (const item of items) {
    const compositeKey = `${item.category}:${item.details.typeCode}`;
    if (!subtypeLabelMap.has(compositeKey)) {
      subtypeLabelMap.set(
        compositeKey,
        resolveSubtypeLabel(catalogByCategory.get(item.category), item.details.typeCode),
      );
    }
  }

  return { categoryLabelMap, subtypeLabelMap };
}

export function resolveDocumentSubtypeLabel(
  item: SubmissionRequest,
  subtypeLabelMap?: ReadonlyMap<string, string>,
): string {
  return (
    subtypeLabelMap?.get(`${item.category}:${item.details.typeCode}`) ??
    subtypeLabelMap?.get(item.details.typeCode) ??
    LEGACY_SUBTYPE_LABEL_FALLBACKS[item.details.typeCode] ??
    item.details.typeCode
  );
}

export function groupDocumentCategories(
  categories: readonly SubmissionCategoryCatalogItem[],
): Record<DocumentGroup, SubmissionCategoryCatalogItem[]> {
  return {
    hrga: categories.filter((item) => item.group === 'hrga'),
    umum: categories.filter((item) => item.group === 'umum'),
  };
}

export function filterDocumentCatalog(
  categories: readonly SubmissionCategoryCatalogItem[],
  options: { group?: DocumentGroup | 'all'; query?: string },
): SubmissionCategoryCatalogItem[] {
  const group = options.group ?? 'all';
  const query = (options.query ?? '').trim().toLocaleLowerCase('id-ID');

  return categories.filter((item) => {
    if (group !== 'all' && item.group !== group) {
      return false;
    }
    if (!query) {
      return true;
    }

    const haystack = [
      item.label,
      item.shortLabel,
      item.description,
      ...item.subtypes.map((subtype) => subtype.label),
    ];
    return haystack.some((text) => text.toLocaleLowerCase('id-ID').includes(query));
  });
}

function collectDetailSearchStrings(item: SubmissionRequest): string[] {
  const details = item.details as Record<string, unknown>;
  const strings: string[] = [];
  for (const [key, value] of Object.entries(details)) {
    if (key === 'typeCode') continue;
    if (typeof value === 'string') {
      strings.push(value);
    } else if (typeof value === 'number') {
      strings.push(String(value));
    }
  }
  return strings;
}

export function filterDocuments(
  items: readonly SubmissionRequest[],
  criteria: DocumentFilterCriteria,
  subtypeLabelMap?: ReadonlyMap<string, string>,
  categoryLabelMap?: ReadonlyMap<SubmissionCategory, string>,
): SubmissionRequest[] {
  const query = (criteria.query ?? '').trim().toLocaleLowerCase('id-ID');
  const category = criteria.category ?? '';
  const status = criteria.status ?? '';

  return items.filter((item) => {
    if (category && item.category !== category) {
      return false;
    }

    if (status && item.status !== status) {
      return false;
    }

    if (!query) {
      return true;
    }

    const categoryLabel = categoryLabelMap?.get(item.category) ?? '';
    const subtypeLabel = resolveDocumentSubtypeLabel(item, subtypeLabelMap);

    const haystack = [
      item.documentNumber,
      item.employee.fullName,
      item.employee.employeeNumber ?? '',
      item.employee.position,
      item.employee.department,
      categoryLabel,
      subtypeLabel,
      ...collectDetailSearchStrings(item),
    ];

    return haystack.some((part) => part.toLocaleLowerCase('id-ID').includes(query));
  });
}

export class DocumentService {
  private readonly settingsRepo: AppSettingsRepository;
  private readonly submissionRepo: SubmissionRepository;

  constructor(
    settingsRepo: AppSettingsRepository = getRepositories().settings,
    submissionRepo: SubmissionRepository = getRepositories().submissions,
  ) {
    this.settingsRepo = settingsRepo;
    this.submissionRepo = submissionRepo;
  }

  async loadConfig(): Promise<DocumentConfig> {
    const [settings, categories, holidays] = await Promise.all([
      this.settingsRepo.getSettings(),
      this.settingsRepo.listSubmissionTypes(),
      this.settingsRepo.getCompanyHolidays(),
    ]);
    return {
      settings,
      categories,
      holidays: holidays.dates,
    };
  }

  async list(): Promise<SubmissionRequest[]> {
    return this.submissionRepo.list();
  }

  async listByCategory(category: SubmissionCategory): Promise<SubmissionRequest[]> {
    return this.submissionRepo.listByCategory(category);
  }

  async getById(id: string): Promise<SubmissionRequest | null> {
    const trimmed = id.trim();
    if (!trimmed) return null;
    return this.submissionRepo.getById(trimmed);
  }

  async create(input: CreateSubmissionInput): Promise<SubmissionRequest> {
    return this.submissionRepo.create(input);
  }

  async updateDraft(id: string, input: UpdateSubmissionInput): Promise<SubmissionRequest> {
    return this.submissionRepo.updateDraft(id, input);
  }

  async deleteDraft(id: string): Promise<void> {
    return this.submissionRepo.deleteDraft(id);
  }

  async exportBackup(category?: SubmissionCategory): Promise<SubmissionExportBundle> {
    return this.submissionRepo.exportAll(category);
  }

  inspectRawSnapshot(): string | null {
    return this.submissionRepo.inspectRawSnapshot();
  }

  async clearCorruptedStorage(): Promise<void> {
    return this.submissionRepo.clearCorruptedStorage();
  }
}

export const documentService = new DocumentService();
