import type {
  JobRoleRepository,
  KpiRepository,
} from '../../data/repositories/repository-contracts';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { KpiDefinition, KpiFrequency } from '../../data/schemas/kpi-definition-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { isRegulatedJobDeskRole } from '../organization/direksi-policy';
import { summarizeScorecardWeights, type WeightValidationResult } from './kpi-calculator';

export interface KpiRoleSummary {
  code: string;
  slug: string;
  title: string;
  department: string;
}

export interface KpiLibraryItem {
  definition: KpiDefinition;
  roles: KpiRoleSummary[];
}

export interface KpiRoleScorecardSummary {
  role: JobRole;
  kpiCount: number;
  weightSummary: WeightValidationResult;
}

export interface KpiRoleScorecardDetail {
  role: JobRole;
  items: KpiDefinition[];
  weightSummary: WeightValidationResult;
}

export interface KpiFilterCriteria {
  query?: string;
  roleCode?: string;
  frequency?: KpiFrequency | '';
}

export function filterKpiLibraryItems(
  items: readonly KpiLibraryItem[],
  criteria: KpiFilterCriteria,
): KpiLibraryItem[] {
  const normalizedQuery = (criteria.query ?? '').trim().toLocaleLowerCase('id-ID');
  const normalizedRoleCode = (criteria.roleCode ?? '').trim();
  const normalizedFrequency = (criteria.frequency ?? '').trim();

  return items.filter(({ definition, roles }) => {
    if (normalizedRoleCode && !definition.roleCodes.includes(normalizedRoleCode)) {
      return false;
    }

    if (normalizedFrequency && definition.frequency !== normalizedFrequency) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const searchableParts: string[] = [
      definition.code,
      definition.title,
      definition.outcome,
      definition.formulaDescription,
      definition.dataSource,
      definition.unit,
      ...roles.flatMap((role) => [role.code, role.title, role.department]),
    ];

    return searchableParts.some((part) =>
      part.toLocaleLowerCase('id-ID').includes(normalizedQuery),
    );
  });
}

export class KpiService {
  private readonly kpiRepository: KpiRepository;
  private readonly jobRoleRepository: JobRoleRepository;

  constructor(
    kpiRepository: KpiRepository = getRepositories().kpi,
    jobRoleRepository: JobRoleRepository = getRepositories().jobRoles,
  ) {
    this.kpiRepository = kpiRepository;
    this.jobRoleRepository = jobRoleRepository;
  }

  async listLibrary(criteria?: KpiFilterCriteria): Promise<{
    items: KpiLibraryItem[];
    roleScorecards: KpiRoleScorecardSummary[];
  }> {
    const [definitions, roles] = await Promise.all([
      this.kpiRepository.list(),
      this.jobRoleRepository.list(),
    ]);

    const regulatedRoles = roles.filter(isRegulatedJobDeskRole);
    const roleByCode = new Map<string, JobRole>(
      regulatedRoles.map((role) => [role.code, role]),
    );

    const mappedItems: KpiLibraryItem[] = definitions
      .map((definition) => ({
        definition,
        roles: definition.roleCodes
          .map((code) => roleByCode.get(code))
          .filter((role): role is JobRole => Boolean(role))
          .map((role) => ({
            code: role.code,
            slug: role.slug,
            title: role.title,
            department: role.department,
          })),
      }))
      .filter((item) => item.roles.length > 0);

    const roleScorecards: KpiRoleScorecardSummary[] = regulatedRoles.map((role) => {
      const roleItems = definitions.filter((definition) =>
        definition.roleCodes.includes(role.code),
      );
      return {
        role,
        kpiCount: roleItems.length,
        weightSummary: summarizeScorecardWeights(roleItems),
      };
    });

    const filteredItems = criteria ? filterKpiLibraryItems(mappedItems, criteria) : mappedItems;

    return {
      items: filteredItems,
      roleScorecards,
    };
  }

  async getRoleScorecard(roleSlug: string): Promise<KpiRoleScorecardDetail | null> {
    const trimmed = roleSlug.trim();
    if (!trimmed) return null;

    const role = await this.jobRoleRepository.getBySlug(trimmed);
    if (!role || !isRegulatedJobDeskRole(role)) return null;

    const items = await this.kpiRepository.listByRoleCode(role.code);
    return {
      role,
      items,
      weightSummary: summarizeScorecardWeights(items),
    };
  }
}

export const kpiService = new KpiService();
