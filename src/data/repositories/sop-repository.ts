import rawSopCatalog from '../json/sop-documents.json';
import { sopCatalogSchema, type SopDocument, type SopScope } from '../schemas/sop-document-schema';
import type { SopRepository } from './repository-contracts';

let cachedSopDocuments: SopDocument[] | null = null;

function loadValidatedSopDocuments(): SopDocument[] {
  if (!cachedSopDocuments) {
    cachedSopDocuments = sopCatalogSchema.parse(rawSopCatalog).items;
  }
  return cachedSopDocuments;
}

export class JsonSopRepository implements SopRepository {
  async list(): Promise<SopDocument[]> {
    return structuredClone(loadValidatedSopDocuments());
  }

  async listByScope(scope: SopScope): Promise<SopDocument[]> {
    const matches = loadValidatedSopDocuments().filter((doc) => doc.scope === scope);
    return structuredClone(matches);
  }

  async listByDepartmentCode(departmentCode: string): Promise<SopDocument[]> {
    const matches = loadValidatedSopDocuments().filter(
      (doc) => doc.scope === 'department' && doc.departmentCodes.includes(departmentCode),
    );
    return structuredClone(matches);
  }

  async getBySlug(slug: string): Promise<SopDocument | null> {
    const match = loadValidatedSopDocuments().find((doc) => doc.slug === slug);
    return match ? structuredClone(match) : null;
  }

  async listCategories(scope?: SopScope): Promise<string[]> {
    const docs = scope
      ? loadValidatedSopDocuments().filter((doc) => doc.scope === scope)
      : loadValidatedSopDocuments();
    const categories = new Set(docs.map((doc) => doc.category));
    return Array.from(categories).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }
}
