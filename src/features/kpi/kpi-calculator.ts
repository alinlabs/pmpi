import type { KpiDefinition, KpiDirection } from '../../data/schemas/kpi-definition-schema';

export type RatioCalculationResult =
  | { ok: true; value: number }
  | { ok: false; reason: 'missing-input' | 'zero-denominator' | 'invalid-input' };

export type KpiEvaluationStatus =
  | 'evaluated'
  | 'missing-actual'
  | 'missing-target'
  | 'invalid-input'
  | 'invalid-weight';

export type KpiScoringMethod = 'rating' | 'target-actual';

export interface KpiEvaluationInput {
  actual: number | null | undefined;
  target: number | null | undefined;
  direction: KpiDirection;
  weight: number;
  maxAchievementRatio?: number;
  scoringMethod?: KpiScoringMethod;
  ratingScore?: number | null | undefined;
}

export function score100ToRating5(score100: number | null | undefined): number | null {
  if (score100 === null || score100 === undefined || !Number.isFinite(score100)) {
    return null;
  }
  const clamped = Math.max(0, Math.min(100, score100));
  return Math.round((clamped / 100) * 5 * 100) / 100;
}

export function rating5ToScore100(rating5: number | null | undefined): number | null {
  if (rating5 === null || rating5 === undefined || !Number.isFinite(rating5)) {
    return null;
  }
  const clamped = Math.max(0, Math.min(5, rating5));
  return Math.round((clamped / 5) * 100 * 100) / 100;
}

export interface KpiEvaluationResult {
  status: KpiEvaluationStatus;
  achievementRatio: number | null;
  weightedScore: number | null;
  meetsTarget: boolean | null;
}

export interface WeightValidationResult {
  totalWeight: number;
  isComplete: boolean;
  hasInvalidWeight: boolean;
}

export const DEFAULT_GENERAL_KPI_SHARE_PERCENT = 40;
export const ROLE_KPI_STANDARD_TOTAL_WEIGHT = 60;
export const UNIFIED_KPI_TOTAL_WEIGHT = 100;

export function isValidKpiWeight(weight: number): boolean {
  return Number.isFinite(weight) && weight >= 0 && weight <= 100;
}

export function validateRoleWeights(
  weights: readonly number[],
  expectedTotal = 100,
): WeightValidationResult {
  let totalWeight = 0;
  let hasInvalidWeight = false;

  for (const weight of weights) {
    if (!isValidKpiWeight(weight)) {
      hasInvalidWeight = true;
    } else {
      totalWeight += weight;
    }
  }

  const roundedTotal = Math.round(totalWeight * 1000) / 1000;
  return {
    totalWeight: roundedTotal,
    isComplete: !hasInvalidWeight && Math.abs(roundedTotal - expectedTotal) < 1e-6,
    hasInvalidWeight,
  };
}

export function calculatePercentageRatio(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
): RatioCalculationResult {
  if (numerator === null || numerator === undefined || denominator === null || denominator === undefined) {
    return { ok: false, reason: 'missing-input' };
  }
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) {
    return { ok: false, reason: 'invalid-input' };
  }
  if (denominator === 0) {
    return { ok: false, reason: 'zero-denominator' };
  }
  if (denominator < 0 || numerator < 0) {
    return { ok: false, reason: 'invalid-input' };
  }

  return {
    ok: true,
    value: (numerator / denominator) * 100,
  };
}

export function evaluateKpiAchievement(input: KpiEvaluationInput): KpiEvaluationResult {
  if (!isValidKpiWeight(input.weight)) {
    return {
      status: 'invalid-weight',
      achievementRatio: null,
      weightedScore: null,
      meetsTarget: null,
    };
  }

  if (input.scoringMethod === 'rating') {
    if (input.ratingScore === null || input.ratingScore === undefined) {
      return {
        status: 'missing-actual',
        achievementRatio: null,
        weightedScore: null,
        meetsTarget: null,
      };
    }

    if (!Number.isFinite(input.ratingScore) || input.ratingScore < 0 || input.ratingScore > 100) {
      return {
        status: 'invalid-input',
        achievementRatio: null,
        weightedScore: null,
        meetsTarget: null,
      };
    }

    const boundedRatio = Math.max(0, Math.min(1, input.ratingScore / 100));
    const weightedScore = boundedRatio * input.weight;

    return {
      status: 'evaluated',
      achievementRatio: Math.round(boundedRatio * 10000) / 10000,
      weightedScore: Math.round(weightedScore * 100) / 100,
      meetsTarget: input.ratingScore >= 75,
    };
  }

  if (input.target === null || input.target === undefined) {
    return {
      status: 'missing-target',
      achievementRatio: null,
      weightedScore: null,
      meetsTarget: null,
    };
  }

  if (input.actual === null || input.actual === undefined) {
    return {
      status: 'missing-actual',
      achievementRatio: null,
      weightedScore: null,
      meetsTarget: null,
    };
  }

  if (!Number.isFinite(input.actual) || !Number.isFinite(input.target) || input.actual < 0 || input.target < 0) {
    return {
      status: 'invalid-input',
      achievementRatio: null,
      weightedScore: null,
      meetsTarget: null,
    };
  }

  const maxRatio = input.maxAchievementRatio ?? 1;
  if (!Number.isFinite(maxRatio) || maxRatio <= 0) {
    return {
      status: 'invalid-input',
      achievementRatio: null,
      weightedScore: null,
      meetsTarget: null,
    };
  }

  let rawRatio: number;
  let meetsTarget: boolean;

  if (input.direction === 'higher-is-better') {
    meetsTarget = input.actual >= input.target;
    if (input.target === 0) {
      rawRatio = input.actual >= 0 ? 1 : 0;
    } else {
      rawRatio = input.actual / input.target;
    }
  } else {
    meetsTarget = input.actual <= input.target;
    if (input.target === 0) {
      rawRatio = input.actual === 0 ? 1 : 0;
    } else if (input.actual === 0) {
      rawRatio = maxRatio;
    } else {
      rawRatio = input.target / input.actual;
    }
  }

  const boundedRatio = Math.max(0, Math.min(rawRatio, maxRatio));
  const weightedScore = boundedRatio * input.weight;

  return {
    status: 'evaluated',
    achievementRatio: Math.round(boundedRatio * 10000) / 10000,
    weightedScore: Math.round(weightedScore * 100) / 100,
    meetsTarget,
  };
}

export function summarizeScorecardWeights(
  items: readonly Pick<KpiDefinition, 'weight'>[],
  expectedTotal = ROLE_KPI_STANDARD_TOTAL_WEIGHT,
): WeightValidationResult {
  return validateRoleWeights(
    items.map((item) => item.weight),
    expectedTotal,
  );
}

export function computeUnifiedEntryContribution(params: {
  weightedScore: number | null;
  sectionTotalWeight: number;
  sectionSharePercent: number;
}): number | null {
  if (params.weightedScore === null || !Number.isFinite(params.weightedScore)) {
    return null;
  }
  if (params.sectionTotalWeight <= 0 || params.sectionSharePercent <= 0) {
    return 0;
  }
  const scaled = (params.weightedScore / params.sectionTotalWeight) * params.sectionSharePercent;
  return Math.round(scaled * 100) / 100;
}

export interface KpiRecordEntryInput {
  code: string;
  weight: number;
  direction: KpiDirection;
  targetValue: number | null | undefined;
  actualValue: number | null | undefined;
  ratingScore?: number | null | undefined;
}

export interface KpiRecordEntryEvaluation {
  code: string;
  evaluation: KpiEvaluationResult;
}

export interface KpiSectionScoreSummary {
  entries: KpiRecordEntryEvaluation[];
  evaluatedCount: number;
  totalCount: number;
  totalWeight: number;
  weightedSum: number;
  sectionScore: number | null;
  provisionalSectionScore: number;
  isComplete: boolean;
}

export interface KpiRecordEvaluationSummary {
  general: KpiSectionScoreSummary;
  role: KpiSectionScoreSummary;
  generalSharePercent: number;
  roleSharePercent: number;
  generalContribution: number;
  roleContribution: number;
  provisionalTotalScore: number;
  finalScore: number | null;
  provisionalRating5: number;
  finalRating5: number | null;
  isFullyEvaluated: boolean;
  predicateLabel: string;
}

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function evaluateKpiSection(
  entries: readonly KpiRecordEntryInput[],
  scoringMethod: KpiScoringMethod = 'target-actual',
): KpiSectionScoreSummary {
  const evaluatedEntries: KpiRecordEntryEvaluation[] = entries.map((entry) => ({
    code: entry.code,
    evaluation: evaluateKpiAchievement({
      actual: entry.actualValue,
      target: entry.targetValue,
      direction: entry.direction,
      weight: entry.weight,
      maxAchievementRatio: 1,
      scoringMethod,
      ratingScore: entry.ratingScore,
    }),
  }));

  let totalWeight = 0;
  let weightedSum = 0;
  let evaluatedCount = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const result = evaluatedEntries[i].evaluation;
    if (isValidKpiWeight(entry.weight)) {
      totalWeight += entry.weight;
    }
    if (result.status === 'evaluated' && result.weightedScore !== null) {
      evaluatedCount += 1;
      weightedSum += result.weightedScore;
    }
  }

  const roundedTotalWeight = Math.round(totalWeight * 1000) / 1000;
  const roundedWeightedSum = roundToTwo(weightedSum);

  const normalizedProvisional =
    roundedTotalWeight > 0
      ? roundToTwo((weightedSum / roundedTotalWeight) * 100)
      : 0;

  const isComplete =
    entries.length > 0 &&
    evaluatedCount === entries.length &&
    roundedTotalWeight > 0;

  return {
    entries: evaluatedEntries,
    evaluatedCount,
    totalCount: entries.length,
    totalWeight: roundedTotalWeight,
    weightedSum: roundedWeightedSum,
    sectionScore: isComplete ? normalizedProvisional : null,
    provisionalSectionScore: normalizedProvisional,
    isComplete,
  };
}

export function getKpiPredicateLabel(score: number | null): string {
  if (score === null || !Number.isFinite(score)) {
    return 'Menunggu kelengkapan nilai';
  }
  if (score >= 90) return 'Sangat Baik';
  if (score >= 75) return 'Baik';
  if (score >= 60) return 'Cukup';
  return 'Perlu Pembinaan';
}

export function evaluateKpiRecord(params: {
  generalEntries: readonly KpiRecordEntryInput[];
  roleEntries: readonly KpiRecordEntryInput[];
  generalSharePercent: number;
  scoringMethod?: KpiScoringMethod;
}): KpiRecordEvaluationSummary {
  const scoringMethod = params.scoringMethod ?? 'target-actual';
  const boundedGeneralShare = Number.isFinite(params.generalSharePercent)
    ? Math.max(0, Math.min(100, params.generalSharePercent))
    : 0;

  const hasGeneralSection = boundedGeneralShare > 0 && params.generalEntries.length > 0;
  const effectiveGeneralShare = hasGeneralSection ? boundedGeneralShare : 0;
  const effectiveRoleShare = roundToTwo(100 - effectiveGeneralShare);

  const general = evaluateKpiSection(params.generalEntries, scoringMethod);
  const role = evaluateKpiSection(params.roleEntries, scoringMethod);

  const generalContribution = hasGeneralSection
    ? roundToTwo(general.provisionalSectionScore * (effectiveGeneralShare / 100))
    : 0;
  const roleContribution = roundToTwo(
    role.provisionalSectionScore * (effectiveRoleShare / 100),
  );
  const provisionalTotalScore = roundToTwo(generalContribution + roleContribution);

  const isFullyEvaluated = hasGeneralSection
    ? general.isComplete && role.isComplete
    : role.isComplete;

  const finalScore = isFullyEvaluated ? provisionalTotalScore : null;
  const provisionalRating5 = score100ToRating5(provisionalTotalScore) ?? 0;
  const finalRating5 = score100ToRating5(finalScore);

  return {
    general,
    role,
    generalSharePercent: effectiveGeneralShare,
    roleSharePercent: effectiveRoleShare,
    generalContribution,
    roleContribution,
    provisionalTotalScore,
    finalScore,
    provisionalRating5,
    finalRating5,
    isFullyEvaluated,
    predicateLabel: getKpiPredicateLabel(finalScore),
  };
}
