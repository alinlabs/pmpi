export interface KpiTemplateSpec {
  title: string;
  outcome: string;
  unit: '%' | 'kasus' | 'hari';
  direction: 'higher-is-better' | 'lower-is-better';
  formulaDescription: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  weight: number;
  dataSource: string;
}

export interface RoleSeedSpec {
  code: string;
  slug: string;
  title: string;
  departmentCode: string;
  reportsToRoleCode: string | null;
  hierarchyOrder: number;
  purpose: string;
  responsibilities: string[];
  recurringActivities: string[];
  authority: string[];
  internalCoordination: string[];
  externalCoordination: string[];
  requirements: string[];
  deliverables: string[];
  kpis: KpiTemplateSpec[];
}
