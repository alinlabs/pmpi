import { describe, expect, it } from 'vitest';
import rawAppSettings from '../json/app-settings.json';
import { appSettingsSchema } from '../schemas/app-settings-schema';

describe('app-settings.json', () => {
  it('lolos validasi schema Zod dengan pengaturan perusahaan PMPI', () => {
    const parsed = appSettingsSchema.parse(rawAppSettings);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.company.name).toBe('PT Putra Mandiri Perkasa Indonesia');
    expect(parsed.company.shortName).toBe('PMPI');
    expect(parsed.locale).toBe('id-ID');
    expect(parsed.timeZone).toBe('Asia/Jakarta');
    expect(parsed.document.paperSize).toBe('A4');
  });

  it('memiliki daftar hari kerja unik dalam rentang 0-6 (default Senin-Jumat)', () => {
    const parsed = appSettingsSchema.parse(rawAppSettings);

    expect(parsed.workWeek).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(parsed.workWeek).size).toBe(parsed.workWeek.length);
  });

  it('menolak duplikat hari kerja pada schema', () => {
    const invalid = { ...rawAppSettings, workWeek: [1, 1, 2, 3, 4] };
    expect(appSettingsSchema.safeParse(invalid).success).toBe(false);
  });
});
