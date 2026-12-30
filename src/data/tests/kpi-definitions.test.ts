import { describe, expect, it } from 'vitest';
import rawJobRoles from '../json/job-roles.json';
import rawKpiDefinitions from '../json/kpi-definitions.json';
import { jobRoleCatalogSchema } from '../schemas/job-role-schema';
import { kpiCatalogSchema } from '../schemas/kpi-definition-schema';

describe('kpi-definitions.json', () => {
  it('lolos validasi schema Zod dengan kode KPI unik dan status proposed-draft', () => {
    const parsed = kpiCatalogSchema.parse(rawKpiDefinitions);
    const codes = parsed.items.map((item) => item.code);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.items.length).toBeGreaterThanOrEqual(56);
    expect(new Set(codes).size).toBe(codes.length);

    for (const item of parsed.items) {
      expect(item.contentStatus).toBe('proposed-draft');
      expect(item.weight).toBeGreaterThanOrEqual(0);
      expect(item.weight).toBeLessThanOrEqual(100);
    }
  });

  it('hanya mereferensikan roleCodes yang ada pada job-roles.json', () => {
    const roles = jobRoleCatalogSchema.parse(rawJobRoles).items;
    const validRoleCodes = new Set(roles.map((role) => role.code));
    const kpis = kpiCatalogSchema.parse(rawKpiDefinitions).items;

    for (const kpi of kpis) {
      for (const roleCode of kpi.roleCodes) {
        expect(validRoleCodes.has(roleCode)).toBe(true);
      }
    }
  });

  it('memiliki minimal 7 KPI terukur dan total bobot tepat 60% untuk setiap posisi (berpasangan dengan 40% KPI Umum)', () => {
    const roles = jobRoleCatalogSchema.parse(rawJobRoles).items;
    const kpis = kpiCatalogSchema.parse(rawKpiDefinitions).items;

    for (const role of roles) {
      const roleKpis = kpis.filter((kpi) => kpi.roleCodes.includes(role.code));
      expect(roleKpis.length).toBeGreaterThanOrEqual(7);

      const titles = roleKpis.map((kpi) => kpi.title);
      expect(new Set(titles).size).toBe(titles.length);

      const totalWeight = roleKpis.reduce((sum, kpi) => sum + kpi.weight, 0);
      expect(totalWeight).toBe(60);
    }
  });
});
