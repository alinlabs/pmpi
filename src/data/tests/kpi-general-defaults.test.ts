import { describe, expect, it } from 'vitest';
import rawGeneralDefaults from '../json/kpi-general-defaults.json';
import { LocalStorageKpiGeneralRepository } from '../repositories/local-storage-kpi-general-repository';
import { kpiGeneralConfigSchema } from '../schemas/kpi-general-schema';
import type { StorageLike } from '../../lib/storage';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('kpi-general-defaults & repository', () => {
  it('memvalidasi standar awal KPI Umum HRD dengan bobot aktif tepat 40%', () => {
    const parsed = kpiGeneralConfigSchema.parse(rawGeneralDefaults);
    expect(parsed.generalSharePercent).toBe(40);
    const activeItems = parsed.items.filter((item) => item.active);
    expect(activeItems.length).toBeGreaterThanOrEqual(4);
    const totalWeight = activeItems.reduce((sum, item) => sum + item.weight, 0);
    expect(totalWeight).toBe(40);
  });

  it('menyimpan pembaruan standar HRD ke localStorage dan dapat dikembalikan ke bawaan', async () => {
    const storage = createMemoryStorage();
    const repo = new LocalStorageKpiGeneralRepository({
      storage,
      now: () => new Date('2026-12-09T09:00:00.000Z'),
    });

    const initial = await repo.getConfig();
    expect(initial.generalSharePercent).toBe(40);

    const updatedItems = initial.items.map((item, idx) =>
      idx === 0 ? { ...item, weight: 22 } : item,
    );

    const updated = await repo.saveConfig({
      generalSharePercent: 50,
      updatedBy: 'Manajer HRD',
      notes: 'Penyesuaian porsi HRD semester ini.',
      items: updatedItems,
    });
    expect(updated.generalSharePercent).toBe(50);
    expect(updated.updatedBy).toBe('Manajer HRD');
    expect(updated.updatedAt).toBe('2026-12-09T09:00:00.000Z');

    const reloaded = await repo.getConfig();
    expect(reloaded.generalSharePercent).toBe(50);

    const reset = await repo.resetToDefaults();
    expect(reset.generalSharePercent).toBe(40);
  });

  it('menolak penyimpanan standar HRD jika bobot indikator aktif tidak tepat sama dengan porsi KPI Umum', async () => {
    const storage = createMemoryStorage();
    const repo = new LocalStorageKpiGeneralRepository({ storage });
    const initial = await repo.getConfig();

    const invalidItems = initial.items.map((item, idx) =>
      idx === 0 ? { ...item, weight: 5 } : item,
    );

    await expect(
      repo.saveConfig({
        generalSharePercent: 40,
        updatedBy: 'HRD',
        notes: '',
        items: invalidItems,
      }),
    ).rejects.toThrow(/40%/);
  });
});
