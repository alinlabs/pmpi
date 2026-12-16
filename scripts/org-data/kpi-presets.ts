import type { KpiTemplateSpec } from './types';

export function pctKpi(
  title: string,
  outcome: string,
  formulaDescription: string,
  dataSource: string,
  weight: number,
  frequency: KpiTemplateSpec['frequency'] = 'monthly',
  direction: KpiTemplateSpec['direction'] = 'higher-is-better',
): KpiTemplateSpec {
  return {
    title,
    outcome,
    unit: '%',
    direction,
    formulaDescription,
    frequency,
    weight,
    dataSource,
  };
}

export function caseKpi(
  title: string,
  outcome: string,
  formulaDescription: string,
  dataSource: string,
  weight: number,
  frequency: KpiTemplateSpec['frequency'] = 'monthly',
): KpiTemplateSpec {
  return {
    title,
    outcome,
    unit: 'kasus',
    direction: 'lower-is-better',
    formulaDescription,
    frequency,
    weight,
    dataSource,
  };
}

export function dayKpi(
  title: string,
  outcome: string,
  formulaDescription: string,
  dataSource: string,
  weight: number,
  frequency: KpiTemplateSpec['frequency'] = 'monthly',
): KpiTemplateSpec {
  return {
    title,
    outcome,
    unit: 'hari',
    direction: 'lower-is-better',
    formulaDescription,
    frequency,
    weight,
    dataSource,
  };
}
