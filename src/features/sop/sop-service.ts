import type { SopRepository } from '../../data/repositories/repository-contracts';
import type { SopDocument, SopScope } from '../../data/schemas/sop-document-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { isRegulatedSopDepartment } from '../organization/direksi-policy';

export interface SopFilterCriteria {
  query?: string;
  category?: string;
  scope?: SopScope;
  departmentCode?: string;
}

export function filterSopDocuments(
  documents: readonly SopDocument[],
  criteria: SopFilterCriteria,
): SopDocument[] {
  const normalizedQuery = (criteria.query ?? '').trim().toLocaleLowerCase('id-ID');
  const normalizedCategory = (criteria.category ?? '').trim();
  const normalizedScope = criteria.scope;
  const normalizedDepartmentCode = (criteria.departmentCode ?? '').trim();

  return documents.filter((doc) => {
    if (normalizedScope && doc.scope !== normalizedScope) {
      return false;
    }

    if (normalizedDepartmentCode && !doc.departmentCodes.includes(normalizedDepartmentCode)) {
      return false;
    }

    if (normalizedCategory && doc.category !== normalizedCategory) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const searchableParts: string[] = [
      doc.title,
      doc.summary,
      doc.category,
      doc.documentNumber ?? '',
      doc.owner ?? '',
    ];

    for (const section of doc.contentSections) {
      searchableParts.push(section.heading);
      if (section.paragraphs) searchableParts.push(...section.paragraphs);
      if (section.orderedSteps) searchableParts.push(...section.orderedSteps);
      if (section.bullets) searchableParts.push(...section.bullets);
    }

    return searchableParts.some((part) =>
      part.toLocaleLowerCase('id-ID').includes(normalizedQuery),
    );
  });
}

export function isSafeSameOriginPdfPath(path: string): boolean {
  return (
    path.startsWith('/assets/sop/') &&
    path.toLowerCase().endsWith('.pdf') &&
    !path.includes('..') &&
    !path.startsWith('//')
  );
}

export class SopService {
  private readonly repository: SopRepository;

  constructor(repository: SopRepository = getRepositories().sop) {
    this.repository = repository;
  }

  async listDocuments(criteria?: SopFilterCriteria): Promise<SopDocument[]> {
    const all = (await this.repository.list()).filter(
      (doc) =>
        doc.scope === 'general' ||
        doc.departmentCodes.some((code) => isRegulatedSopDepartment(code)),
    );
    if (!criteria) return all;
    return filterSopDocuments(all, criteria);
  }

  async listGeneralRules(
    criteria?: Omit<SopFilterCriteria, 'scope' | 'departmentCode'>,
  ): Promise<SopDocument[]> {
    const general = await this.repository.listByScope('general');
    if (!criteria) return general;
    return filterSopDocuments(general, { ...criteria, scope: 'general' });
  }

  async listByDepartmentCode(
    departmentCode: string,
    criteria?: Omit<SopFilterCriteria, 'scope' | 'departmentCode'>,
  ): Promise<SopDocument[]> {
    const trimmed = departmentCode.trim();
    if (!trimmed || !isRegulatedSopDepartment(trimmed)) return [];
    const docs = await this.repository.listByDepartmentCode(trimmed);
    if (!criteria) return docs;
    return filterSopDocuments(docs, { ...criteria, scope: 'department', departmentCode: trimmed });
  }

  async listCategories(scope?: SopScope): Promise<string[]> {
    return this.repository.listCategories(scope);
  }

  async listGeneralCategories(): Promise<string[]> {
    return this.repository.listCategories('general');
  }

  async getDocumentBySlug(slug: string): Promise<SopDocument | null> {
    const trimmed = slug.trim();
    if (!trimmed) return null;
    return this.repository.getBySlug(trimmed);
  }
}

export const sopService = new SopService();
