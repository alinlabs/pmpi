import type { Department } from '../../data/schemas/department-schema';
import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';

export interface OrgTreePersonInfo {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  position: string;
  isUnassignedBucket?: boolean;
}

export interface OrgTreeNode {
  nodeId?: string;
  displayTitle?: string;
  displaySubtitle?: string;
  parentDisplayTitle?: string;
  person?: OrgTreePersonInfo;
  role: JobRole;
  department: Department | null;
  parentRole: JobRole | null;
  depth: number;
  children: OrgTreeNode[];
}

export type SupervisorResolutionStatus = 'top-level' | 'resolved' | 'unmapped';

export interface DirectSupervisorResolution {
  status: SupervisorResolutionStatus;
  matchedRole: JobRole | null;
  supervisorRole: JobRole | null;
  supervisorRoleCode: string | null;
  supervisorPosition: string | null;
  supervisorDepartment: string | null;
  assignedSupervisors: EmployeeRecord[];
}

export function getOrgNodeId(node: Pick<OrgTreeNode, 'nodeId' | 'role'>): string {
  return node.nodeId ?? node.role.code;
}

function normalizeLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');
}

const POSITION_TO_ROLE_CODE_ALIAS: Record<string, string> = {
  director: 'DIR-DIR',
  direktur: 'DIR-DIR',
  'personal assistant': 'PA-PA',
  'spv hrga': 'HRGA-SPV',
  'hrga spv': 'HRGA-SPV',
  'hr personnel staff': 'HRGA-HRP',
  'ga staff': 'HRGA-GA',
  driver: 'HRGA-DRV',
  'janitor helper': 'HRGA-JNT',
  recruitment: 'HRGA-REC',
  'legal spv': 'HRGA-LGL',
  'finance, accounting & tax manager': 'FAT-MGR',
  'finance, accounting and tax manager': 'FAT-MGR',
  'finance accounting & tax manager': 'FAT-MGR',
  'finance accounting and tax manager': 'FAT-MGR',
  'finance accounting tax manager': 'FAT-MGR',
  'finance and accounting manager': 'FAT-MGR',
  'finance manager': 'FAT-MGR',
  'fat manager': 'FAT-MGR',
  'f.a.t manager': 'FAT-MGR',
  'f.a.t. manager': 'FAT-MGR',
  'admin finance accounting tax': 'FAT-ADM',
  'admin fat': 'FAT-ADM',
  'finance spv': 'FAT-FIN-SPV',
  'ar staff': 'FAT-AR',
  'account receivable staff': 'FAT-AR',
  'ap and cashier staff': 'FAT-AP',
  'account payable staff': 'FAT-AP',
  'accounting spv': 'FAT-ACC-SPV',
  'accounting staff': 'FAT-ACC',
  'tax spv': 'FAT-TAX-SPV',
  'tax staff': 'FAT-TAX',
  'distribution logistic manager': 'LOG-MGR',
  'distribution logistic spv': 'LOG-SPV',
  'distribution logistic staff': 'LOG-STF',
  'truck driver': 'LOG-TRK',
  'dislog helper': 'LOG-HLP',
  helper: 'LOG-HLP',
  checker: 'LOG-CHK',
  'it supervisor': 'IT-SPV',
  'it spv': 'IT-SPV',
  'it staff': 'IT-STF',
  'it development staff': 'IT-DEV',
  'it development': 'IT-DEV',
  'operations manager': 'OPS-MGR',
  'operation manager': 'OPS-MGR',
  'operation staff': 'OPS-ADM',
  'admin operation': 'OPS-ADM',
  'e-commerce helper': 'OPS-ECH',
  'operation spv': 'OPS-SPV',
  'admin return': 'OPS-RET',
  'admin e-commerce': 'OPS-ECM',
  'admin sales mo': 'OPS-AMO',
  'admin sales modern outlet': 'OPS-AMO',
  'admin sales taking order': 'OPS-ATO',
  'nasional sales manager': 'SLS-NSM',
  'national sales manager': 'SLS-NSM',
  'sales manager': 'SLS-MGR',
  'sales supervisor': 'SLS-SPV',
  sales: 'SLS-SLS',
  'sales modern outlet spv': 'SLS-MO-SPV',
  'modern outlet staff': 'SLS-MO',
  'sales modern outlet': 'SLS-MO',
};

export function resolveCanonicalRoleCode(positionTitle: string): string | null {
  const normalized = normalizeLabel(positionTitle);
  if (!normalized) return null;

  const direct = POSITION_TO_ROLE_CODE_ALIAS[normalized];
  if (direct) return direct;

  if (/^supervisor area\b/.test(normalized)) {
    return 'SLS-SPV';
  }
  if (
    /^sales\b/.test(normalized) &&
    !normalized.startsWith('sales manager') &&
    !normalized.startsWith('sales supervisor') &&
    !normalized.startsWith('sales modern outlet')
  ) {
    return 'SLS-SLS';
  }

  return null;
}

export function sortRolesByHierarchy(roles: readonly JobRole[]): JobRole[] {
  return [...roles].sort((a, b) => a.hierarchyOrder - b.hierarchyOrder);
}

export function findRoleByPosition(
  roles: readonly JobRole[],
  positionTitle: string,
  departmentName?: string,
): JobRole | null {
  const targetTitle = normalizeLabel(positionTitle);
  if (!targetTitle) return null;

  const targetDept = departmentName ? normalizeLabel(departmentName) : '';
  if (targetDept) {
    const exactMatch = roles.find(
      (role) =>
        normalizeLabel(role.title) === targetTitle &&
        normalizeLabel(role.department) === targetDept,
    );
    if (exactMatch) return exactMatch;
  }

  const exactByTitle = roles.find((role) => normalizeLabel(role.title) === targetTitle);
  if (exactByTitle) return exactByTitle;

  const aliasCode = resolveCanonicalRoleCode(positionTitle);
  if (aliasCode) {
    if (targetDept) {
      const deptMatched = roles.find(
        (role) =>
          role.code === aliasCode && normalizeLabel(role.department) === targetDept,
      );
      if (deptMatched) return deptMatched;
    }
    return roles.find((role) => role.code === aliasCode) ?? null;
  }

  return null;
}

export function getDirectSupervisorRole(
  role: Pick<JobRole, 'reportsToRoleCode'>,
  roles: readonly JobRole[],
): JobRole | null {
  if (!role.reportsToRoleCode) return null;
  return roles.find((item) => item.code === role.reportsToRoleCode) ?? null;
}

export function listDirectSubordinateRoles(
  roleCode: string,
  roles: readonly JobRole[],
): JobRole[] {
  return sortRolesByHierarchy(
    roles.filter((role) => role.reportsToRoleCode === roleCode),
  );
}

function findAssignedEmployeesForRole(
  supervisorRole: JobRole,
  roles: readonly JobRole[],
  employees: readonly EmployeeRecord[],
): EmployeeRecord[] {
  const matches = employees.filter((emp) => {
    if (!isEmployeeActive(emp)) {
      return false;
    }
    const empRole = findRoleByPosition(roles, emp.position, emp.department);
    if (empRole) {
      return empRole.code === supervisorRole.code;
    }
    return (
      normalizeLabel(emp.position) === normalizeLabel(supervisorRole.title) &&
      normalizeLabel(emp.department) === normalizeLabel(supervisorRole.department)
    );
  });

  return supervisorRole.code === 'SLS-SPV'
    ? sortSalesSupervisors(matches)
    : matches;
}

export function sortSalesSupervisors(
  supervisors: readonly EmployeeRecord[],
): EmployeeRecord[] {
  return [...supervisors].sort((a, b) => {
    const posCompare = a.position.localeCompare(b.position, 'id-ID', {
      numeric: true,
      sensitivity: 'base',
    });
    if (posCompare !== 0) return posCompare;
    const codeCompare = a.employeeCode.localeCompare(b.employeeCode, 'id-ID', {
      numeric: true,
      sensitivity: 'base',
    });
    if (codeCompare !== 0) return codeCompare;
    return a.fullName.localeCompare(b.fullName, 'id-ID', { sensitivity: 'base' });
  });
}

export function requiresSpecificDirectSupervisor(
  resolution:
    | Pick<DirectSupervisorResolution, 'status' | 'supervisorRoleCode'>
    | null
    | undefined,
): boolean {
  return (
    resolution?.status === 'resolved' &&
    resolution.supervisorRoleCode === 'SLS-SPV'
  );
}

export function hasExplicitDirectSupervisorEmployee(
  employee:
    | Pick<
        EmployeeRecord,
        | 'directSupervisorEmployeeId'
        | 'directSupervisorEmployeeCode'
        | 'directSupervisorName'
      >
    | null
    | undefined,
): boolean {
  if (!employee) return false;
  return Boolean(
    employee.directSupervisorEmployeeId?.trim() ||
      employee.directSupervisorEmployeeCode?.trim() ||
      employee.directSupervisorName?.trim(),
  );
}

export function matchAssignedSupervisorEmployee(
  employee: Pick<
    EmployeeRecord,
    | 'id'
    | 'directSupervisorEmployeeId'
    | 'directSupervisorEmployeeCode'
    | 'directSupervisorName'
  >,
  candidates: readonly EmployeeRecord[],
  options?: { allowInactiveFallback?: boolean },
): EmployeeRecord | null {
  const targetId = employee.directSupervisorEmployeeId?.trim() ?? '';
  const targetCode = normalizeLabel(employee.directSupervisorEmployeeCode ?? '');
  const targetName = normalizeLabel(employee.directSupervisorName ?? '');

  if (!targetId && !targetCode && !targetName) {
    return null;
  }

  const findInPool = (pool: readonly EmployeeRecord[]): EmployeeRecord | null => {
    if (targetId) {
      const byId = pool.find((item) => item.id === targetId);
      if (byId) return byId;
    }
    if (targetCode) {
      const byCode = pool.find(
        (item) => normalizeLabel(item.employeeCode) === targetCode,
      );
      if (byCode) return byCode;
    }
    if (targetName) {
      const byName = pool.find(
        (item) => normalizeLabel(item.fullName) === targetName,
      );
      if (byName) return byName;
    }
    return null;
  };

  const activePool = candidates.filter(
    (item) => item.id !== employee.id && isEmployeeActive(item),
  );
  const activeMatch = findInPool(activePool);
  if (activeMatch) return activeMatch;

  if (options?.allowInactiveFallback) {
    const anyPool = candidates.filter((item) => item.id !== employee.id);
    return findInPool(anyPool);
  }

  return null;
}

export function resolveDirectSupervisorForPosition(params: {
  positionTitle: string;
  departmentName?: string;
  roles: readonly JobRole[];
  employees?: readonly EmployeeRecord[];
}): DirectSupervisorResolution {
  const matchedRole = findRoleByPosition(
    params.roles,
    params.positionTitle,
    params.departmentName,
  );

  if (!matchedRole) {
    if (normalizeLabel(params.positionTitle) === 'general manager') {
      const directorRole = params.roles.find((role) => role.code === 'DIR-DIR') ?? null;
      if (directorRole) {
        return {
          status: 'resolved',
          matchedRole: null,
          supervisorRole: directorRole,
          supervisorRoleCode: directorRole.code,
          supervisorPosition: directorRole.title,
          supervisorDepartment: directorRole.department,
          assignedSupervisors: findAssignedEmployeesForRole(
            directorRole,
            params.roles,
            params.employees ?? [],
          ),
        };
      }
    }

    return {
      status: 'unmapped',
      matchedRole: null,
      supervisorRole: null,
      supervisorRoleCode: null,
      supervisorPosition: null,
      supervisorDepartment: null,
      assignedSupervisors: [],
    };
  }

  if (!matchedRole.reportsToRoleCode) {
    return {
      status: 'top-level',
      matchedRole,
      supervisorRole: null,
      supervisorRoleCode: null,
      supervisorPosition: null,
      supervisorDepartment: null,
      assignedSupervisors: [],
    };
  }

  const supervisorRole = getDirectSupervisorRole(matchedRole, params.roles);
  if (!supervisorRole) {
    return {
      status: 'unmapped',
      matchedRole,
      supervisorRole: null,
      supervisorRoleCode: null,
      supervisorPosition: null,
      supervisorDepartment: null,
      assignedSupervisors: [],
    };
  }

  const assignedSupervisors = findAssignedEmployeesForRole(
    supervisorRole,
    params.roles,
    params.employees ?? [],
  );

  return {
    status: 'resolved',
    matchedRole,
    supervisorRole,
    supervisorRoleCode: supervisorRole.code,
    supervisorPosition: supervisorRole.title,
    supervisorDepartment: supervisorRole.department,
    assignedSupervisors,
  };
}

function buildExpandedSalesSupervisorNodes(params: {
  spvRole: JobRole;
  roles: readonly JobRole[];
  employees: readonly EmployeeRecord[];
  department: Department | null;
  parentRole: JobRole | null;
  depth: number;
}): OrgTreeNode[] | null {
  const { spvRole, roles, employees, department, parentRole, depth } = params;
  if (employees.length === 0) return null;

  const salesRole = roles.find((role) => role.code === 'SLS-SLS') ?? null;
  const spvEmployees = findAssignedEmployeesForRole(spvRole, roles, employees);
  if (spvEmployees.length === 0) return null;

  const salesEmployees = salesRole
    ? findAssignedEmployeesForRole(salesRole, roles, employees)
    : [];

  const salesBySpvId = new Map<string, EmployeeRecord[]>();
  const unassignedSales: EmployeeRecord[] = [];

  for (const spv of spvEmployees) {
    salesBySpvId.set(spv.id, []);
  }

  for (const salesEmp of salesEmployees) {
    const matchedSpv = matchAssignedSupervisorEmployee(salesEmp, spvEmployees);
    if (matchedSpv && salesBySpvId.has(matchedSpv.id)) {
      salesBySpvId.get(matchedSpv.id)?.push(salesEmp);
    } else {
      unassignedSales.push(salesEmp);
    }
  }

  const sortSalesList = (items: readonly EmployeeRecord[]) =>
    [...items].sort((a, b) => {
      const nameCompare = a.fullName.localeCompare(b.fullName, 'id-ID', {
        sensitivity: 'base',
      });
      if (nameCompare !== 0) return nameCompare;
      return a.employeeCode.localeCompare(b.employeeCode, 'id-ID', { numeric: true });
    });

  const makeSalesChildNode = (
    salesEmp: EmployeeRecord,
    targetRole: JobRole,
    parentLabel: string,
  ): OrgTreeNode => ({
    nodeId: `${targetRole.code}::${salesEmp.id}`,
    displayTitle: salesEmp.fullName,
    displaySubtitle: [salesEmp.position, salesEmp.employeeCode].filter(Boolean).join(' · '),
    parentDisplayTitle: parentLabel,
    person: {
      employeeId: salesEmp.id,
      employeeCode: salesEmp.employeeCode,
      fullName: salesEmp.fullName,
      position: salesEmp.position,
    },
    role: targetRole,
    department,
    parentRole: spvRole,
    depth: depth + 1,
    children: [],
  });

  const spvNodes: OrgTreeNode[] = spvEmployees.map((spv) => {
    const assignedSales = salesRole
      ? sortSalesList(salesBySpvId.get(spv.id) ?? []).map((salesEmp) =>
          makeSalesChildNode(
            salesEmp,
            salesRole,
            `${spv.fullName} (${spv.position})`,
          ),
        )
      : [];

    return {
      nodeId: `${spvRole.code}::${spv.id}`,
      displayTitle: spv.fullName,
      displaySubtitle: [spv.position, spv.employeeCode].filter(Boolean).join(' · '),
      parentDisplayTitle: parentRole?.title,
      person: {
        employeeId: spv.id,
        employeeCode: spv.employeeCode,
        fullName: spv.fullName,
        position: spv.position,
      },
      role: spvRole,
      department,
      parentRole,
      depth,
      children: assignedSales,
    };
  });

  if (salesRole && unassignedSales.length > 0) {
    spvNodes.push({
      nodeId: `${spvRole.code}::unassigned`,
      displayTitle: 'Belum Ditentukan SPV',
      displaySubtitle: `${spvRole.title} · ${unassignedSales.length} Sales`,
      parentDisplayTitle: parentRole?.title,
      person: {
        employeeId: '',
        employeeCode: '',
        fullName: 'Belum Ditentukan SPV',
        position: spvRole.title,
        isUnassignedBucket: true,
      },
      role: spvRole,
      department,
      parentRole,
      depth,
      children: sortSalesList(unassignedSales).map((salesEmp) =>
        makeSalesChildNode(salesEmp, salesRole, 'Belum Ditentukan SPV'),
      ),
    });
  }

  return spvNodes;
}

export function buildOrgTree(
  departments: readonly Department[],
  roles: readonly JobRole[],
  employees: readonly EmployeeRecord[] = [],
): OrgTreeNode[] {
  const deptByCode = new Map(departments.map((dept) => [dept.code, dept]));
  const roleByCode = new Map(roles.map((role) => [role.code, role]));
  const sorted = sortRolesByHierarchy(roles);

  const childrenByParent = new Map<string | null, JobRole[]>();
  for (const role of sorted) {
    const parentKey =
      role.reportsToRoleCode && roleByCode.has(role.reportsToRoleCode)
        ? role.reportsToRoleCode
        : null;
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(role);
    childrenByParent.set(parentKey, list);
  }

  const buildSubtree = (
    role: JobRole,
    depth: number,
    ancestors: Set<string>,
  ): OrgTreeNode => {
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(role.code);

    const rawChildren = childrenByParent.get(role.code) ?? [];
    const childNodes: OrgTreeNode[] = [];

    for (const child of rawChildren) {
      if (nextAncestors.has(child.code)) continue;

      if (child.code === 'SLS-SPV' && employees.length > 0) {
        const expanded = buildExpandedSalesSupervisorNodes({
          spvRole: child,
          roles,
          employees,
          department: deptByCode.get(child.departmentCode) ?? null,
          parentRole: role,
          depth: depth + 1,
        });
        if (expanded) {
          childNodes.push(...expanded);
          continue;
        }
      }

      childNodes.push(buildSubtree(child, depth + 1, nextAncestors));
    }

    return {
      role,
      department: deptByCode.get(role.departmentCode) ?? null,
      parentRole: role.reportsToRoleCode
        ? roleByCode.get(role.reportsToRoleCode) ?? null
        : null,
      depth,
      children: childNodes,
    };
  };

  const roots = childrenByParent.get(null) ?? [];
  return roots.map((root) => buildSubtree(root, 0, new Set()));
}

export function flattenOrgTree(nodes: readonly OrgTreeNode[]): OrgTreeNode[] {
  const flat: OrgTreeNode[] = [];
  const visit = (node: OrgTreeNode) => {
    flat.push(node);
    for (const child of node.children) {
      visit(child);
    }
  };
  for (const node of nodes) {
    visit(node);
  }
  return flat;
}

export function buildDepartmentOrgTree(
  department: Department,
  roles: readonly JobRole[],
  employees: readonly EmployeeRecord[] = [],
): OrgTreeNode[] {
  const deptRoles = sortRolesByHierarchy(
    roles.filter((role) => role.departmentCode === department.code),
  );
  const deptCodes = new Set(deptRoles.map((role) => role.code));
  const roleByCode = new Map(roles.map((role) => [role.code, role]));

  const childrenByLocalParent = new Map<string | null, JobRole[]>();
  for (const role of deptRoles) {
    const localParentCode =
      role.reportsToRoleCode && deptCodes.has(role.reportsToRoleCode)
        ? role.reportsToRoleCode
        : null;
    const list = childrenByLocalParent.get(localParentCode) ?? [];
    list.push(role);
    childrenByLocalParent.set(localParentCode, list);
  }

  const buildNode = (role: JobRole, depth: number): OrgTreeNode => {
    const rawChildren = childrenByLocalParent.get(role.code) ?? [];
    const children: OrgTreeNode[] = [];

    for (const child of rawChildren) {
      if (child.code === 'SLS-SPV' && employees.length > 0) {
        const expanded = buildExpandedSalesSupervisorNodes({
          spvRole: child,
          roles,
          employees,
          department,
          parentRole: role,
          depth: depth + 1,
        });
        if (expanded) {
          children.push(...expanded);
          continue;
        }
      }

      children.push(buildNode(child, depth + 1));
    }

    return {
      role,
      department,
      parentRole: role.reportsToRoleCode
        ? roleByCode.get(role.reportsToRoleCode) ?? null
        : null,
      depth,
      children,
    };
  };

  return (childrenByLocalParent.get(null) ?? []).map((root) => buildNode(root, 0));
}
