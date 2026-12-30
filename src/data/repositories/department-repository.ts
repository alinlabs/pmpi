import rawDepartments from '../json/departments.json';
import { departmentCatalogSchema, type Department } from '../schemas/department-schema';
import type { DepartmentRepository } from './repository-contracts';

let cachedDepartments: Department[] | null = null;

function loadValidatedDepartments(): Department[] {
  if (!cachedDepartments) {
    cachedDepartments = [...departmentCatalogSchema.parse(rawDepartments).items].sort(
      (a, b) => a.displayOrder - b.displayOrder,
    );
  }
  return cachedDepartments;
}

export class JsonDepartmentRepository implements DepartmentRepository {
  async list(): Promise<Department[]> {
    return structuredClone(loadValidatedDepartments());
  }

  async getBySlug(slug: string): Promise<Department | null> {
    const match = loadValidatedDepartments().find((dept) => dept.slug === slug);
    return match ? structuredClone(match) : null;
  }

  async getByCode(code: string): Promise<Department | null> {
    const match = loadValidatedDepartments().find((dept) => dept.code === code);
    return match ? structuredClone(match) : null;
  }
}
