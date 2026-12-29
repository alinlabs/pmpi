import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { SubmissionEmployee } from '../../data/schemas/submission-request-schema';
import { formatContractPersonName } from '../employees/employee-proper-case';
import {
  findRoleByPosition,
  hasExplicitDirectSupervisorEmployee,
  matchAssignedSupervisorEmployee,
  requiresSpecificDirectSupervisor,
  resolveCanonicalRoleCode,
  resolveDirectSupervisorForPosition,
} from '../organization/org-hierarchy';

export interface EmployeeSelectOption {
  id: string;
  label: string;
  employee: EmployeeRecord;
}

export interface ResolvedDirectSupervisorDetails {
  supervisorRoleCode: string;
  supervisorPosition: string;
  supervisorName: string;
  supervisorEmployee: EmployeeRecord | null;
}

function normalizeSupervisorText(value?: string | null): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');
}

export function resolveEmployeeDirectSupervisorDetails(params: {
  employee?: EmployeeRecord | null;
  employees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
}): ResolvedDirectSupervisorDetails {
  const { employee, employees = [], jobRoles = [] } = params;
  if (!employee) {
    return {
      supervisorRoleCode: '',
      supervisorPosition: '',
      supervisorName: '',
      supervisorEmployee: null,
    };
  }

  const hierarchy =
    jobRoles.length > 0
      ? resolveDirectSupervisorForPosition({
          positionTitle: employee.position,
          departmentName: employee.department,
          roles: jobRoles,
          employees,
        })
      : null;

  const explicitRoleCode = employee.directSupervisorRoleCode?.trim() ?? '';
  const explicitPosition = employee.directSupervisorPosition?.trim() ?? '';
  const hasExplicitPerson = hasExplicitDirectSupervisorEmployee(employee);

  let supervisorEmployee: EmployeeRecord | null = null;

  if (hasExplicitPerson && employees.length > 0) {
    supervisorEmployee = matchAssignedSupervisorEmployee(employee, employees, {
      allowInactiveFallback: true,
    });
  }

  const needsSpecificSelection = requiresSpecificDirectSupervisor(hierarchy);
  const hasMultipleRoleCandidates =
    (hierarchy?.assignedSupervisors.length ?? 0) > 1;

  if (!hasExplicitPerson && !needsSpecificSelection) {
    const canUseHierarchyAssignee =
      hierarchy &&
      hierarchy.assignedSupervisors.length === 1 &&
      (!explicitRoleCode || explicitRoleCode === hierarchy.supervisorRoleCode) &&
      (!explicitPosition ||
        normalizeSupervisorText(explicitPosition) ===
          normalizeSupervisorText(hierarchy.supervisorPosition));

    if (canUseHierarchyAssignee) {
      supervisorEmployee = hierarchy.assignedSupervisors[0] ?? null;
    }

    const baseRoleCode = explicitRoleCode || hierarchy?.supervisorRoleCode || '';
    if (
      !supervisorEmployee &&
      !hasMultipleRoleCandidates &&
      employees.length > 0 &&
      baseRoleCode
    ) {
      const roleMatches = employees.filter((candidate) => {
        if (!isEmployeeActive(candidate) || candidate.id === employee.id) {
          return false;
        }
        const matchedRole =
          jobRoles.length > 0
            ? findRoleByPosition(jobRoles, candidate.position, candidate.department)
            : null;
        if (matchedRole) {
          return matchedRole.code === baseRoleCode;
        }
        return resolveCanonicalRoleCode(candidate.position) === baseRoleCode;
      });
      if (roleMatches.length === 1) {
        supervisorEmployee = roleMatches[0];
      }
    }

    const basePosition = explicitPosition || hierarchy?.supervisorPosition || '';
    if (
      !supervisorEmployee &&
      !hasMultipleRoleCandidates &&
      employees.length > 0 &&
      basePosition
    ) {
      const normalizedTargetPos = normalizeSupervisorText(basePosition);
      const normalizedTargetDept = normalizeSupervisorText(
        hierarchy?.supervisorDepartment || employee.department,
      );
      const activeCandidates = employees.filter(
        (candidate) =>
          isEmployeeActive(candidate) &&
          candidate.id !== employee.id &&
          normalizeSupervisorText(candidate.position) === normalizedTargetPos,
      );
      const deptMatched = activeCandidates.filter(
        (candidate) =>
          normalizedTargetDept &&
          normalizeSupervisorText(candidate.department) === normalizedTargetDept,
      );
      if (deptMatched.length === 1) {
        supervisorEmployee = deptMatched[0];
      } else if (activeCandidates.length === 1) {
        supervisorEmployee = activeCandidates[0];
      }
    }
  }

  const matchedSupervisorRole =
    supervisorEmployee && jobRoles.length > 0
      ? findRoleByPosition(
          jobRoles,
          supervisorEmployee.position,
          supervisorEmployee.department,
        )
      : null;

  const supervisorRoleCode =
    explicitRoleCode ||
    matchedSupervisorRole?.code ||
    hierarchy?.supervisorRoleCode ||
    '';
  const supervisorPosition =
    hasExplicitPerson || needsSpecificSelection
      ? supervisorEmployee?.position.trim() ||
        explicitPosition ||
        hierarchy?.supervisorPosition ||
        ''
      : explicitPosition ||
        hierarchy?.supervisorPosition ||
        supervisorEmployee?.position.trim() ||
        '';
  const supervisorName = supervisorEmployee
    ? formatContractPersonName(supervisorEmployee.fullName)
    : employee.directSupervisorName?.trim()
      ? formatContractPersonName(employee.directSupervisorName)
      : '';

  return {
    supervisorRoleCode,
    supervisorPosition,
    supervisorName,
    supervisorEmployee,
  };
}

export function formatDocumentEmployeeNumber(
  employee: Pick<EmployeeRecord, 'employeeCode' | 'nationalId'>,
): string {
  const code = employee.employeeCode.trim();
  const nik = employee.nationalId.trim();
  if (code && nik && code !== nik) {
    return `${code} / ${nik}`;
  }
  return code || nik;
}

export function toSubmissionEmployee(employee: EmployeeRecord): SubmissionEmployee {
  return {
    fullName: formatContractPersonName(employee.fullName),
    employeeNumber: formatDocumentEmployeeNumber(employee),
    position: employee.position.trim(),
    department: employee.department.trim(),
  };
}

export function sortEmployeesByName(
  employees: readonly EmployeeRecord[],
): EmployeeRecord[] {
  return [...employees].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, 'id-ID', { sensitivity: 'base' }),
  );
}

export function buildEmployeeNameOptions(
  employees: readonly EmployeeRecord[],
  options?: { activeOnly?: boolean },
): EmployeeSelectOption[] {
  const scoped = options?.activeOnly
    ? employees.filter(isEmployeeActive)
    : employees;
  const sorted = sortEmployeesByName(scoped);
  const nameCounts = new Map<string, number>();

  for (const emp of sorted) {
    const key = emp.fullName.trim().toLocaleLowerCase('id-ID');
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }

  return sorted.map((emp) => {
    const cleanName = formatContractPersonName(emp.fullName);
    const key = cleanName.toLocaleLowerCase('id-ID');
    const isDuplicate = (nameCounts.get(key) ?? 0) > 1;
    const tag = emp.employeeCode.trim() || emp.nationalId.trim();
    return {
      id: emp.id,
      label: isDuplicate && tag ? `${cleanName} (${tag})` : cleanName,
      employee: emp,
    };
  });
}

export function findMatchingEmployeeForDocument(
  employees: readonly EmployeeRecord[],
  docEmployee?: SubmissionEmployee | null,
): EmployeeRecord | null {
  if (!docEmployee) return null;

  const targetNumber = (docEmployee.employeeNumber ?? '').trim().toLocaleLowerCase('id-ID');
  const targetName = docEmployee.fullName.trim().toLocaleLowerCase('id-ID');

  if (targetNumber) {
    const byFormattedOrToken = employees.find((emp) => {
      const formatted = formatDocumentEmployeeNumber(emp).toLocaleLowerCase('id-ID');
      const code = emp.employeeCode.trim().toLocaleLowerCase('id-ID');
      const nik = emp.nationalId.trim().toLocaleLowerCase('id-ID');
      return (
        formatted === targetNumber ||
        code === targetNumber ||
        nik === targetNumber
      );
    });
    if (byFormattedOrToken) {
      return byFormattedOrToken;
    }
  }

  if (targetName) {
    const byName = employees.find(
      (emp) => emp.fullName.trim().toLocaleLowerCase('id-ID') === targetName,
    );
    if (byName) {
      return byName;
    }
  }

  return null;
}
