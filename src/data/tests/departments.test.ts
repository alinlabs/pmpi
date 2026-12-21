import { describe, expect, it } from 'vitest';
import rawDepartments from '../json/departments.json';
import { departmentCatalogSchema } from '../schemas/department-schema';

describe('departments.json', () => {
  it('lolos validasi schema Zod dengan kode, slug, dan urutan tampilan unik', () => {
    const parsed = departmentCatalogSchema.parse(rawDepartments);
    const codes = parsed.items.map((item) => item.code);
    const slugs = parsed.items.map((item) => item.slug);
    const orders = parsed.items.map((item) => item.displayOrder);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.items.length).toBeGreaterThanOrEqual(6);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(orders).size).toBe(orders.length);
    expect([...orders].sort((a, b) => a - b)).toEqual(orders);
  });

  it('menolak duplikat kode atau slug departemen pada schema', () => {
    const first = rawDepartments.items[0];
    const dupCode = {
      ...rawDepartments,
      items: [first, { ...first, slug: 'slug-lain', displayOrder: 99 }],
    };
    const dupSlug = {
      ...rawDepartments,
      items: [first, { ...first, code: 'LAIN', displayOrder: 99 }],
    };

    expect(departmentCatalogSchema.safeParse(dupCode).success).toBe(false);
    expect(departmentCatalogSchema.safeParse(dupSlug).success).toBe(false);
  });
});
