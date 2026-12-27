import rawJobRoles from '../json/job-roles.json';
import { jobRoleCatalogSchema, type JobRole } from '../schemas/job-role-schema';
import type { JobRoleRepository } from './repository-contracts';

let cachedJobRoles: JobRole[] | null = null;

function loadValidatedJobRoles(): JobRole[] {
  if (!cachedJobRoles) {
    cachedJobRoles = jobRoleCatalogSchema.parse(rawJobRoles).items;
  }
  return cachedJobRoles;
}

export class JsonJobRoleRepository implements JobRoleRepository {
  async list(): Promise<JobRole[]> {
    return structuredClone(loadValidatedJobRoles());
  }

  async listByDepartmentCode(departmentCode: string): Promise<JobRole[]> {
    const matches = loadValidatedJobRoles().filter(
      (role) => role.departmentCode === departmentCode,
    );
    return structuredClone(matches);
  }

  async getBySlug(slug: string): Promise<JobRole | null> {
    const match = loadValidatedJobRoles().find((role) => role.slug === slug);
    return match ? structuredClone(match) : null;
  }

  async getByCode(code: string): Promise<JobRole | null> {
    const match = loadValidatedJobRoles().find((role) => role.code === code);
    return match ? structuredClone(match) : null;
  }

  async listDepartments(): Promise<string[]> {
    const departments = new Set(loadValidatedJobRoles().map((role) => role.department));
    return Array.from(departments).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }
}
