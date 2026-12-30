import { describe, expect, it } from 'vitest';
import rawLeaveTypes from '../json/leave-types.json';
import { leaveTypeCatalogSchema } from '../schemas/leave-type-schema';

describe('leave-types.json', () => {
  it('lolos validasi schema Zod dengan kode unik dan label non-kosong', () => {
    const parsed = leaveTypeCatalogSchema.parse(rawLeaveTypes);
    const codes = parsed.items.map((item) => item.code);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.items.length).toBeGreaterThan(0);
    expect(new Set(codes).size).toBe(codes.length);

    for (const item of parsed.items) {
      expect(typeof item.active).toBe('boolean');
      expect(typeof item.requiresAttachment).toBe('boolean');
      expect(item.label.trim().length).toBeGreaterThan(0);
      expect(item.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('memiliki minimal satu jenis cuti aktif dan tidak memuat jatah hari fiktif', () => {
    const parsed = leaveTypeCatalogSchema.parse(rawLeaveTypes);
    expect(parsed.items.some((item) => item.active)).toBe(true);

    for (const rawItem of rawLeaveTypes.items as Record<string, unknown>[]) {
      expect(rawItem).not.toHaveProperty('maxDays');
      expect(rawItem).not.toHaveProperty('quota');
      expect(rawItem).not.toHaveProperty('entitlement');
    }
  });

  it('menolak duplikat kode jenis cuti', () => {
    const first = rawLeaveTypes.items[0];
    const invalid = { ...rawLeaveTypes, items: [first, first] };
    expect(leaveTypeCatalogSchema.safeParse(invalid).success).toBe(false);
  });
});
