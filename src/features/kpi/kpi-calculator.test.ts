import { describe, expect, it } from 'vitest';
import {
  calculatePercentageRatio,
  computeUnifiedEntryContribution,
  evaluateKpiAchievement,
  evaluateKpiRecord,
  getKpiPredicateLabel,
  isValidKpiWeight,
  rating5ToScore100,
  score100ToRating5,
  summarizeScorecardWeights,
  validateRoleWeights,
} from './kpi-calculator';

describe('kpi-calculator', () => {
  it('menghitung rasio persentase dengan aman dan menolak pembagi nol atau input kosong/negatif', () => {
    expect(calculatePercentageRatio(45, 50)).toEqual({ ok: true, value: 90 });
    expect(calculatePercentageRatio(0, 20)).toEqual({ ok: true, value: 0 });
    expect(calculatePercentageRatio(10, 0)).toEqual({ ok: false, reason: 'zero-denominator' });
    expect(calculatePercentageRatio(null, 20)).toEqual({ ok: false, reason: 'missing-input' });
    expect(calculatePercentageRatio(10, undefined)).toEqual({ ok: false, reason: 'missing-input' });
    expect(calculatePercentageRatio(-5, 20)).toEqual({ ok: false, reason: 'invalid-input' });
    expect(calculatePercentageRatio(Number.NaN, 20)).toEqual({ ok: false, reason: 'invalid-input' });
  });

  it('mengevaluasi KPI higher-is-better dengan target valid dan pembatasan skor maksimum', () => {
    const partial = evaluateKpiAchievement({
      actual: 80,
      target: 100,
      direction: 'higher-is-better',
      weight: 40,
    });
    expect(partial).toEqual({
      status: 'evaluated',
      achievementRatio: 0.8,
      weightedScore: 32,
      meetsTarget: false,
    });

    const capped = evaluateKpiAchievement({
      actual: 120,
      target: 100,
      direction: 'higher-is-better',
      weight: 40,
    });
    expect(capped).toEqual({
      status: 'evaluated',
      achievementRatio: 1,
      weightedScore: 40,
      meetsTarget: true,
    });
  });

  it('mengevaluasi KPI lower-is-better termasuk target nol hari keterlambatan dan target positif', () => {
    const zeroDelayMet = evaluateKpiAchievement({
      actual: 0,
      target: 0,
      direction: 'lower-is-better',
      weight: 40,
    });
    expect(zeroDelayMet).toEqual({
      status: 'evaluated',
      achievementRatio: 1,
      weightedScore: 40,
      meetsTarget: true,
    });

    const zeroDelayMissed = evaluateKpiAchievement({
      actual: 2,
      target: 0,
      direction: 'lower-is-better',
      weight: 40,
    });
    expect(zeroDelayMissed).toEqual({
      status: 'evaluated',
      achievementRatio: 0,
      weightedScore: 0,
      meetsTarget: false,
    });

    const positiveTargetZeroActual = evaluateKpiAchievement({
      actual: 0,
      target: 2,
      direction: 'lower-is-better',
      weight: 20,
    });
    expect(positiveTargetZeroActual).toEqual({
      status: 'evaluated',
      achievementRatio: 1,
      weightedScore: 20,
      meetsTarget: true,
    });

    const positiveTargetExceeded = evaluateKpiAchievement({
      actual: 4,
      target: 2,
      direction: 'lower-is-better',
      weight: 20,
    });
    expect(positiveTargetExceeded).toEqual({
      status: 'evaluated',
      achievementRatio: 0.5,
      weightedScore: 10,
      meetsTarget: false,
    });
  });

  it('menangani target null, nilai aktual kosong, dan bobot tidak valid secara eksplisit', () => {
    expect(
      evaluateKpiAchievement({
        actual: 90,
        target: null,
        direction: 'higher-is-better',
        weight: 35,
      }),
    ).toEqual({
      status: 'missing-target',
      achievementRatio: null,
      weightedScore: null,
      meetsTarget: null,
    });

    expect(
      evaluateKpiAchievement({
        actual: undefined,
        target: 95,
        direction: 'higher-is-better',
        weight: 35,
      }),
    ).toEqual({
      status: 'missing-actual',
      achievementRatio: null,
      weightedScore: null,
      meetsTarget: null,
    });

    expect(
      evaluateKpiAchievement({
        actual: 95,
        target: 95,
        direction: 'higher-is-better',
        weight: 120,
      }).status,
    ).toBe('invalid-weight');

    expect(isValidKpiWeight(0)).toBe(true);
    expect(isValidKpiWeight(100)).toBe(true);
    expect(isValidKpiWeight(-1)).toBe(false);
    expect(isValidKpiWeight(Number.NaN)).toBe(false);
  });

  it('memvalidasi kelengkapan bobot kartu skor posisi (60%) dan umum (40%)', () => {
    expect(validateRoleWeights([40, 35, 25])).toEqual({
      totalWeight: 100,
      isComplete: true,
      hasInvalidWeight: false,
    });

    expect(validateRoleWeights([40, 35])).toEqual({
      totalWeight: 75,
      isComplete: false,
      hasInvalidWeight: false,
    });

    expect(summarizeScorecardWeights([{ weight: 30 }, { weight: 30 }])).toEqual({
      totalWeight: 60,
      isComplete: true,
      hasInvalidWeight: false,
    });

    expect(summarizeScorecardWeights([{ weight: 50 }, { weight: -10 }])).toEqual({
      totalWeight: 50,
      isComplete: false,
      hasInvalidWeight: true,
    });
  });

  it('menghitung nilai gabungan KPI Umum HRD dan KPI Khusus Posisi beserta predikatnya', () => {
    const result = evaluateKpiRecord({
      generalSharePercent: 30,
      generalEntries: [
        {
          code: 'KPI-HRD-01',
          weight: 60,
          direction: 'higher-is-better',
          targetValue: 100,
          actualValue: 100,
        },
        {
          code: 'KPI-HRD-02',
          weight: 40,
          direction: 'lower-is-better',
          targetValue: 0,
          actualValue: 0,
        },
      ],
      roleEntries: [
        {
          code: 'KPI-FIN-01',
          weight: 50,
          direction: 'higher-is-better',
          targetValue: 100,
          actualValue: 80,
        },
        {
          code: 'KPI-FIN-02',
          weight: 50,
          direction: 'higher-is-better',
          targetValue: 100,
          actualValue: 100,
        },
      ],
    });

    expect(result.general.sectionScore).toBe(100);
    expect(result.role.sectionScore).toBe(90);
    expect(result.generalContribution).toBe(30);
    expect(result.roleContribution).toBe(63);
    expect(result.finalScore).toBe(93);
    expect(result.finalRating5).toBe(4.65);
    expect(result.predicateLabel).toBe('Sangat Baik');

    const incomplete = evaluateKpiRecord({
      generalSharePercent: 30,
      generalEntries: [
        {
          code: 'KPI-HRD-01',
          weight: 100,
          direction: 'higher-is-better',
          targetValue: 100,
          actualValue: 90,
        },
      ],
      roleEntries: [
        {
          code: 'KPI-FIN-01',
          weight: 100,
          direction: 'higher-is-better',
          targetValue: 100,
          actualValue: null,
        },
      ],
    });
    expect(incomplete.isFullyEvaluated).toBe(false);
    expect(incomplete.finalScore).toBeNull();
    expect(incomplete.finalRating5).toBeNull();
    expect(incomplete.predicateLabel).toBe('Menunggu kelengkapan nilai');

    expect(getKpiPredicateLabel(75)).toBe('Baik');
    expect(getKpiPredicateLabel(65)).toBe('Cukup');
    expect(getKpiPredicateLabel(40)).toBe('Perlu Pembinaan');
  });

  it('mengonversi skala 100 dan rating 5 serta mengevaluasi record KPI berbasis rating', () => {
    expect(score100ToRating5(100)).toBe(5);
    expect(score100ToRating5(85)).toBe(4.25);
    expect(score100ToRating5(80)).toBe(4);
    expect(score100ToRating5(0)).toBe(0);
    expect(score100ToRating5(null)).toBeNull();

    expect(rating5ToScore100(5)).toBe(100);
    expect(rating5ToScore100(4)).toBe(80);
    expect(rating5ToScore100(4.25)).toBe(85);
    expect(rating5ToScore100(null)).toBeNull();

    const rated = evaluateKpiRecord({
      scoringMethod: 'rating',
      generalSharePercent: 30,
      generalEntries: [
        {
          code: 'KPI-HRD-01',
          weight: 100,
          direction: 'higher-is-better',
          targetValue: null,
          actualValue: null,
          ratingScore: 80,
        },
      ],
      roleEntries: [
        {
          code: 'KPI-FIN-01',
          weight: 50,
          direction: 'higher-is-better',
          targetValue: null,
          actualValue: null,
          ratingScore: 100,
        },
        {
          code: 'KPI-FIN-02',
          weight: 50,
          direction: 'higher-is-better',
          targetValue: null,
          actualValue: null,
          ratingScore: 80,
        },
      ],
    });

    expect(rated.isFullyEvaluated).toBe(true);
    expect(rated.general.sectionScore).toBe(80);
    expect(rated.role.sectionScore).toBe(90);
    expect(rated.finalScore).toBe(87);
    expect(rated.finalRating5).toBe(4.35);
    expect(rated.predicateLabel).toBe('Baik');
  });

  it('menyatukan bobot KPI Umum (40%) dan KPI Khusus Posisi (60%) menjadi skor 100 penuh secara langsung', () => {
    const unified = evaluateKpiRecord({
      scoringMethod: 'rating',
      generalSharePercent: 40,
      generalEntries: [
        {
          code: 'KPI-HRD-01',
          weight: 24,
          direction: 'higher-is-better',
          targetValue: null,
          actualValue: null,
          ratingScore: 100,
        },
        {
          code: 'KPI-HRD-02',
          weight: 16,
          direction: 'higher-is-better',
          targetValue: null,
          actualValue: null,
          ratingScore: 50,
        },
      ],
      roleEntries: [
        {
          code: 'KPI-FIN-01',
          weight: 30,
          direction: 'higher-is-better',
          targetValue: null,
          actualValue: null,
          ratingScore: 80,
        },
        {
          code: 'KPI-FIN-02',
          weight: 30,
          direction: 'higher-is-better',
          targetValue: null,
          actualValue: null,
          ratingScore: 100,
        },
      ],
    });

    expect(unified.general.totalWeight).toBe(40);
    expect(unified.role.totalWeight).toBe(60);
    expect(unified.generalContribution).toBe(32); // 24 + 8 = 32 / 40
    expect(unified.roleContribution).toBe(54); // 24 + 30 = 54 / 60
    expect(unified.finalScore).toBe(86); // 32 + 54 = 86 / 100
    expect(unified.finalRating5).toBe(4.3);

    expect(
      computeUnifiedEntryContribution({
        weightedScore: unified.general.entries[0]?.evaluation.weightedScore ?? null,
        sectionTotalWeight: unified.general.totalWeight,
        sectionSharePercent: unified.generalSharePercent,
      }),
    ).toBe(24);
    expect(
      computeUnifiedEntryContribution({
        weightedScore: unified.role.entries[0]?.evaluation.weightedScore ?? null,
        sectionTotalWeight: unified.role.totalWeight,
        sectionSharePercent: unified.roleSharePercent,
      }),
    ).toBe(24);
  });
});
