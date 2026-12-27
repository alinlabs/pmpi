import { describe, expect, it } from 'vitest';
import { filterKpiLibraryItems, kpiService } from './kpi-service';

describe('kpi-service', () => {
  it('memuat pustaka KPI untuk 40 jabatan operasional (tanpa Direksi) dengan minimal 7 indikator per jabatan dan total bobot tepat 60%', async () => {
    const { items, roleScorecards } = await kpiService.listLibrary();

    expect(items.length).toBeGreaterThanOrEqual(280);
    expect(roleScorecards).toHaveLength(40);
    expect(roleScorecards.some((s) => s.role.code === 'DIR-DIR')).toBe(false);

    for (const item of items) {
      expect(item.roles.length).toBe(item.definition.roleCodes.length);
    }

    for (const scorecard of roleScorecards) {
      expect(scorecard.kpiCount).toBeGreaterThanOrEqual(7);
      expect(scorecard.weightSummary.totalWeight).toBe(60);
      expect(scorecard.weightSummary.isComplete).toBe(true);
    }

    expect(await kpiService.getRoleScorecard('direktur')).toBeNull();
  });

  it('menyaring pustaka KPI berdasarkan kata kunci, kode jabatan, dan frekuensi', async () => {
    const { items } = await kpiService.listLibrary();

    const byKeyword = filterKpiLibraryItems(items, { query: 'stok opname' });
    expect(byKeyword.some((item) => item.definition.code.startsWith('KPI-LOG'))).toBe(true);

    const byRole = filterKpiLibraryItems(items, { roleCode: 'FAT-AR' });
    expect(byRole.length).toBeGreaterThanOrEqual(7);
    expect(byRole.every((item) => item.definition.roleCodes.includes('FAT-AR'))).toBe(true);

    const byFrequency = filterKpiLibraryItems(items, { frequency: 'quarterly' });
    expect(byFrequency.length).toBeGreaterThan(0);
    expect(byFrequency.every((item) => item.definition.frequency === 'quarterly')).toBe(true);

    const mismatch = filterKpiLibraryItems(items, {
      roleCode: 'OPS-ADM',
      frequency: 'annual',
    });
    expect(mismatch).toEqual([]);
  });

  it('memuat kartu skor jabatan untuk slug valid dan mengembalikan null untuk slug tidak valid', async () => {
    const finScorecard = await kpiService.getRoleScorecard('accounting-spv');
    expect(finScorecard).not.toBeNull();
    expect(finScorecard?.role.code).toBe('FAT-ACC-SPV');
    expect(finScorecard?.items.length).toBeGreaterThanOrEqual(7);
    expect(finScorecard?.weightSummary.isComplete).toBe(true);
    expect(
      finScorecard?.items.some((item) => item.suggestedTarget === 0),
    ).toBe(true);
    expect(
      finScorecard?.items.some((item) => item.suggestedTarget === null),
    ).toBe(true);

    const missing = await kpiService.getRoleScorecard('jabatan-tidak-ada');
    expect(missing).toBeNull();

    const empty = await kpiService.getRoleScorecard('   ');
    expect(empty).toBeNull();
  });
});
