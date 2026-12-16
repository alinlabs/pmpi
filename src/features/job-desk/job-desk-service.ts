import type {
  DepartmentRepository,
  EmployeeRepository,
  JobRoleRepository,
  KpiRepository,
  SopRepository,
} from '../../data/repositories/repository-contracts';
import type { Department } from '../../data/schemas/department-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { KpiDefinition } from '../../data/schemas/kpi-definition-schema';
import type { SopDocument } from '../../data/schemas/sop-document-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { summarizeScorecardWeights, type WeightValidationResult } from '../kpi/kpi-calculator';
import {
  isRegulatedJobDeskDepartment,
  isRegulatedJobDeskRole,
  isRegulatedSopDepartment,
} from '../organization/direksi-policy';
import {
  buildDepartmentOrgTree,
  buildOrgTree,
  getDirectSupervisorRole,
  listDirectSubordinateRoles,
  sortRolesByHierarchy,
  type OrgTreeNode,
} from '../organization/org-hierarchy';

export interface JobRoleFilterCriteria {
  query?: string;
  department?: string;
}

export interface JobRoleDetailResult {
  role: JobRole;
  kpiCount: number;
}

export interface DepartmentRoleItem {
  role: JobRole;
  kpiCount: number;
  supervisorRole: JobRole | null;
}

export interface DepartmentSummary {
  department: Department;
  roles: DepartmentRoleItem[];
  roleCount: number;
  divisionSopCount: number;
}

export interface DepartmentDirectorySearchResult {
  departments: DepartmentSummary[];
  matchedRoles: Array<{
    department: Department;
    role: JobRole;
    kpiCount: number;
    supervisorRole: JobRole | null;
  }>;
}

export interface DepartmentOverviewResult {
  department: Department;
  roles: DepartmentRoleItem[];
  orgTree: OrgTreeNode[];
  allDepartments: Department[];
  divisionSops: SopDocument[];
}

export interface DepartmentSopDetailResult {
  department: Department;
  document: SopDocument;
}

export interface PositionWorkspaceDetailResult {
  department: Department;
  role: JobRole;
  supervisorRole: JobRole | null;
  supervisorDepartment: Department | null;
  subordinateRoles: Array<{
    role: JobRole;
    department: Department;
  }>;
  kpiItems: KpiDefinition[];
  weightSummary: WeightValidationResult;
}

export interface OrganizationHierarchyResult {
  departments: Department[];
  tree: OrgTreeNode[];
  totalRoles: number;
}

export interface RoleDepartmentRedirectTarget {
  departmentSlug: string;
  roleSlug: string;
}

export function filterJobRoles(
  roles: readonly JobRole[],
  criteria: JobRoleFilterCriteria,
): JobRole[] {
  const normalizedQuery = (criteria.query ?? '').trim().toLocaleLowerCase('id-ID');
  const normalizedDepartment = (criteria.department ?? '').trim();

  return roles.filter((role) => {
    if (normalizedDepartment && role.department !== normalizedDepartment) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const searchableParts: string[] = [
      role.code,
      role.title,
      role.department,
      role.purpose,
      ...role.responsibilities,
      ...role.recurringActivities,
      ...role.authority,
      ...role.coordination.internal,
      ...(role.coordination.external ?? []),
      ...role.requirements,
      ...role.deliverables,
    ];

    return searchableParts.some((part) =>
      part.toLocaleLowerCase('id-ID').includes(normalizedQuery),
    );
  });
}

export class JobDeskService {
  private readonly departmentRepository: DepartmentRepository;
  private readonly jobRoleRepository: JobRoleRepository;
  private readonly sopRepository: SopRepository;
  private readonly kpiRepository: KpiRepository;
  private readonly employeeRepository: EmployeeRepository;

  constructor(
    departmentRepository: DepartmentRepository = getRepositories().departments,
    jobRoleRepository: JobRoleRepository = getRepositories().jobRoles,
    sopRepository: SopRepository = getRepositories().sop,
    kpiRepository: KpiRepository = getRepositories().kpi,
    employeeRepository: EmployeeRepository = getRepositories().employees,
  ) {
    this.departmentRepository = departmentRepository;
    this.jobRoleRepository = jobRoleRepository;
    this.sopRepository = sopRepository;
    this.kpiRepository = kpiRepository;
    this.employeeRepository = employeeRepository;
  }

  async listRoles(criteria?: JobRoleFilterCriteria): Promise<JobRole[]> {
    const all = sortRolesByHierarchy(await this.jobRoleRepository.list()).filter(
      isRegulatedJobDeskRole,
    );
    if (!criteria) return all;
    return filterJobRoles(all, criteria);
  }

  async listDepartments(): Promise<string[]> {
    const regulatedRoles = (await this.jobRoleRepository.list()).filter(isRegulatedJobDeskRole);
    return Array.from(new Set(regulatedRoles.map((role) => role.department))).sort((a, b) =>
      a.localeCompare(b, 'id-ID'),
    );
  }

  async getOrganizationHierarchy(): Promise<OrganizationHierarchyResult> {
    const [departments, roles, employees] = await Promise.all([
      this.departmentRepository.list(),
      this.jobRoleRepository.list(),
      this.employeeRepository.list().catch(() => []),
    ]);
    return {
      departments,
      tree: buildOrgTree(departments, roles, employees),
      totalRoles: roles.length,
    };
  }

  async listDepartmentSummaries(): Promise<DepartmentSummary[]> {
    const [departments, roles, divisionSops, kpis] = await Promise.all([
      this.departmentRepository.list(),
      this.jobRoleRepository.list(),
      this.sopRepository.listByScope('department'),
      this.kpiRepository.list(),
    ]);

    const sortedRoles = sortRolesByHierarchy(roles);
    const regulatedDepartments = departments.filter((dept) =>
      isRegulatedJobDeskDepartment(dept.code),
    );

    return regulatedDepartments.map((department) => {
      const deptRoles = sortedRoles
        .filter(
          (role) =>
            role.departmentCode === department.code && isRegulatedJobDeskRole(role),
        )
        .map((role) => ({
          role,
          kpiCount: kpis.filter((kpi) => kpi.roleCodes.includes(role.code)).length,
          supervisorRole: getDirectSupervisorRole(role, sortedRoles),
        }));

      const deptSopCount = divisionSops.filter((sop) =>
        sop.departmentCodes.includes(department.code),
      ).length;

      return {
        department,
        roles: deptRoles,
        roleCount: deptRoles.length,
        divisionSopCount: deptSopCount,
      };
    });
  }

  async searchDirectory(query?: string): Promise<DepartmentDirectorySearchResult> {
    const summaries = await this.listDepartmentSummaries();
    const normalizedQuery = (query ?? '').trim().toLocaleLowerCase('id-ID');

    if (!normalizedQuery) {
      return {
        departments: summaries,
        matchedRoles: [],
      };
    }

    const matchingDepartments = summaries.filter(({ department, roles }) => {
      const departmentMatches =
        department.name.toLocaleLowerCase('id-ID').includes(normalizedQuery) ||
        department.description.toLocaleLowerCase('id-ID').includes(normalizedQuery) ||
        department.code.toLocaleLowerCase('id-ID').includes(normalizedQuery);

      if (departmentMatches) {
        return true;
      }

      return roles.some(({ role }) =>
        filterJobRoles([role], { query: normalizedQuery }).length > 0,
      );
    });

    const matchedRoles: DepartmentDirectorySearchResult['matchedRoles'] = [];
    for (const summary of summaries) {
      for (const { role, kpiCount, supervisorRole } of summary.roles) {
        if (filterJobRoles([role], { query: normalizedQuery }).length > 0) {
          matchedRoles.push({
            department: summary.department,
            role,
            kpiCount,
            supervisorRole,
          });
        }
      }
    }

    return {
      departments: matchingDepartments,
      matchedRoles,
    };
  }

  async getDepartmentOverview(deptSlug: string): Promise<DepartmentOverviewResult | null> {
    const trimmed = deptSlug.trim();
    if (!trimmed) return null;

    const department = await this.departmentRepository.getBySlug(trimmed);
    if (!department || !isRegulatedJobDeskDepartment(department.code)) return null;

    const [allDepartments, allRoles, divisionSops, allKpis, employees] = await Promise.all([
      this.departmentRepository.list(),
      this.jobRoleRepository.list(),
      this.sopRepository.listByDepartmentCode(department.code),
      this.kpiRepository.list(),
      this.employeeRepository.list().catch(() => []),
    ]);

    const sortedAllRoles = sortRolesByHierarchy(allRoles);
    const deptRoles = sortedAllRoles.filter(
      (role) => role.departmentCode === department.code && isRegulatedJobDeskRole(role),
    );
    const regulatedDepartments = allDepartments.filter((dept) =>
      isRegulatedJobDeskDepartment(dept.code),
    );

    return {
      department,
      roles: deptRoles.map((role) => ({
        role,
        kpiCount: allKpis.filter((kpi) => kpi.roleCodes.includes(role.code)).length,
        supervisorRole: getDirectSupervisorRole(role, sortedAllRoles),
      })),
      orgTree: buildDepartmentOrgTree(department, sortedAllRoles, employees),
      allDepartments: regulatedDepartments,
      divisionSops,
    };
  }

  async getDepartmentSopDetail(
    deptSlug: string,
    sopSlug: string,
  ): Promise<DepartmentSopDetailResult | null> {
    const trimmedDeptSlug = deptSlug.trim();
    const trimmedSopSlug = sopSlug.trim();
    if (!trimmedDeptSlug || !trimmedSopSlug) return null;

    const [department, document] = await Promise.all([
      this.departmentRepository.getBySlug(trimmedDeptSlug),
      this.sopRepository.getBySlug(trimmedSopSlug),
    ]);

    if (!department || !document || !isRegulatedSopDepartment(department.code)) return null;
    if (document.scope !== 'department' || !document.departmentCodes.includes(department.code)) {
      return null;
    }

    return {
      department,
      document,
    };
  }

  async getRoleBySlug(slug: string): Promise<JobRole | null> {
    const trimmed = slug.trim();
    if (!trimmed) return null;
    const role = await this.jobRoleRepository.getBySlug(trimmed);
    if (!role || !isRegulatedJobDeskRole(role)) return null;
    return role;
  }

  async getRoleDetail(slug: string): Promise<JobRoleDetailResult | null> {
    const role = await this.getRoleBySlug(slug);
    if (!role) return null;

    const roleKpis = await this.kpiRepository.listByRoleCode(role.code);
    return {
      role,
      kpiCount: roleKpis.length,
    };
  }

  async getPositionWorkspaceDetail(
    deptSlug: string,
    roleSlug: string,
  ): Promise<PositionWorkspaceDetailResult | null> {
    const trimmedDeptSlug = deptSlug.trim();
    const trimmedRoleSlug = roleSlug.trim();
    if (!trimmedDeptSlug || !trimmedRoleSlug) return null;

    const [department, role, allDepartments, allRoles] = await Promise.all([
      this.departmentRepository.getBySlug(trimmedDeptSlug),
      this.jobRoleRepository.getBySlug(trimmedRoleSlug),
      this.departmentRepository.list(),
      this.jobRoleRepository.list(),
    ]);

    if (
      !department ||
      !role ||
      role.departmentCode !== department.code ||
      !isRegulatedJobDeskDepartment(department.code) ||
      !isRegulatedJobDeskRole(role)
    ) {
      return null;
    }

    const deptByCode = new Map(allDepartments.map((d) => [d.code, d]));
    const supervisorRole = getDirectSupervisorRole(role, allRoles);
    const supervisorDepartment =
      supervisorRole && isRegulatedJobDeskRole(supervisorRole)
        ? deptByCode.get(supervisorRole.departmentCode) ?? null
        : null;

    const subordinateRoles = listDirectSubordinateRoles(role.code, allRoles)
      .filter(isRegulatedJobDeskRole)
      .map((subRole) => {
        const subDept = deptByCode.get(subRole.departmentCode);
        return subDept ? { role: subRole, department: subDept } : null;
      })
      .filter((item): item is { role: JobRole; department: Department } => item !== null);

    const kpiItems = await this.kpiRepository.listByRoleCode(role.code);
    return {
      department,
      role,
      supervisorRole,
      supervisorDepartment,
      subordinateRoles,
      kpiItems,
      weightSummary: summarizeScorecardWeights(kpiItems),
    };
  }

  async resolveRoleRedirectTarget(roleSlug: string): Promise<RoleDepartmentRedirectTarget | null> {
    const trimmedRoleSlug = roleSlug.trim();
    if (!trimmedRoleSlug) return null;

    const role = await this.jobRoleRepository.getBySlug(trimmedRoleSlug);
    if (!role || !isRegulatedJobDeskRole(role)) return null;

    const department = await this.departmentRepository.getByCode(role.departmentCode);
    if (!department || !isRegulatedJobDeskDepartment(department.code)) return null;

    return {
      departmentSlug: department.slug,
      roleSlug: role.slug,
    };
  }

  async resolveSopRedirectPath(sopSlug: string): Promise<string | null> {
    const trimmedSopSlug = sopSlug.trim();
    if (!trimmedSopSlug) return null;

    const sop = await this.sopRepository.getBySlug(trimmedSopSlug);
    if (!sop) return null;

    if (sop.scope === 'general') {
      return `/aturan-umum/${sop.slug}`;
    }

    const firstDeptCode = sop.departmentCodes.find((code) => isRegulatedSopDepartment(code));
    if (!firstDeptCode) return null;

    const department = await this.departmentRepository.getByCode(firstDeptCode);
    if (!department) return null;

    return `/jobdesk/${department.slug}/sop/${sop.slug}`;
  }
}

export const jobDeskService = new JobDeskService();
