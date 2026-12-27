import { describe, expect, it } from 'vitest';
import rawDepartments from '../json/departments.json';
import rawJobRoles from '../json/job-roles.json';
import { departmentCatalogSchema } from '../schemas/department-schema';
import { jobRoleCatalogSchema } from '../schemas/job-role-schema';

describe('job-roles.json', () => {
  it('lolos validasi schema Zod dengan kode dan slug unik', () => {
    const parsed = jobRoleCatalogSchema.parse(rawJobRoles);
    const codes = parsed.items.map((role) => role.code);
    const slugs = parsed.items.map((role) => role.slug);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.items.length).toBeGreaterThan(0);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('memastikan seluruh jabatan awal berstatus proposed-draft dan memiliki bagian wajib lengkap', () => {
    const parsed = jobRoleCatalogSchema.parse(rawJobRoles);

    for (const role of parsed.items) {
      expect(role.contentStatus).toBe('proposed-draft');
      expect(role.responsibilities.length).toBeGreaterThan(0);
      expect(role.recurringActivities.length).toBeGreaterThan(0);
      expect(role.authority.length).toBeGreaterThan(0);
      expect(role.coordination.internal.length).toBeGreaterThan(0);
      expect(role.requirements.length).toBeGreaterThan(0);
      expect(role.deliverables.length).toBeGreaterThan(0);
    }
  });

  it('memastikan setiap jabatan terhubung ke departmentCode yang valid dan setiap departemen punya minimal satu posisi', () => {
    const departments = departmentCatalogSchema.parse(rawDepartments).items;
    const roles = jobRoleCatalogSchema.parse(rawJobRoles).items;
    const deptByCode = new Map(departments.map((dept) => [dept.code, dept]));

    for (const role of roles) {
      const dept = deptByCode.get(role.departmentCode);
      expect(dept).toBeDefined();
      expect(role.department).toBe(dept?.name);
    }

    for (const dept of departments) {
      const deptRoles = roles.filter((role) => role.departmentCode === dept.code);
      expect(deptRoles.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('menolak duplikat slug jabatan pada schema', () => {
    const first = rawJobRoles.items[0];
    const invalid = {
      ...rawJobRoles,
      items: [first, { ...first, code: 'DUP' }],
    };
    expect(jobRoleCatalogSchema.safeParse(invalid).success).toBe(false);
  });
});
