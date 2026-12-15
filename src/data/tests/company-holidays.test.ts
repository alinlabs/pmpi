import { describe, expect, it } from 'vitest';
import rawCompanyHolidays from '../json/company-holidays.json';
import { companyHolidaysSchema } from '../schemas/company-holiday-schema';

describe('company-holidays.json', () => {
  it('lolos validasi schema Zod dan kosong secara default hingga ada tanggal resmi PMPI', () => {
    const parsed = companyHolidaysSchema.parse(rawCompanyHolidays);

    expect(parsed.schemaVersion).toBe(1);
    expect(Array.isArray(parsed.dates)).toBe(true);
    expect(parsed.dates).toEqual([]);
  });

  it('menerima tanggal YYYY-MM-DD unik dan menolak duplikat atau tanggal tidak valid', () => {
    expect(
      companyHolidaysSchema.safeParse({
        schemaVersion: 1,
        dates: ['2026-01-01', '2026-08-17'],
      }).success,
    ).toBe(true);

    expect(
      companyHolidaysSchema.safeParse({
        schemaVersion: 1,
        dates: ['2026-08-17', '2026-08-17'],
      }).success,
    ).toBe(false);

    expect(
      companyHolidaysSchema.safeParse({
        schemaVersion: 1,
        dates: ['2026-02-30'],
      }).success,
    ).toBe(false);
  });
});
