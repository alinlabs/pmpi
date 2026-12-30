import {
  DEFAULT_EMPLOYEE_CATEGORY,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';

export const JEREMI_SEED_ID = '86ad0933-d878-4818-a050-69de84e6b37a';
export const JEREMI_FULL_NAME = 'Jeremy Khoe';
export const JEREMI_EMPLOYEE_CODE = '151260026';
export const JEREMI_FINGER_ID = '220';
export const JEREMI_POSITION = 'Accounting Staff';
export const JEREMI_DEPARTMENT = 'Finance, Accounting & Tax';
export const JEREMI_SUPERVISOR_ROLE_CODE = 'FAT-ACC-SPV';
export const JEREMI_SUPERVISOR_POSITION = 'Accounting SPV';

export const ERY_SEED_ID = 'emp-151240003';
export const ERY_EMPLOYEE_CODE = '151240003';
export const ERY_POSITION = 'Finance, Accounting & Tax Manager';
export const ERY_DEPARTMENT = 'Finance, Accounting & Tax';
export const FAT_MANAGER_ROLE_CODE = 'FAT-MGR';
export const FAT_MANAGER_POSITION = ERY_POSITION;

function ensureCategory(record: EmployeeRecord): EmployeeRecord {
  if (record.category && record.category.trim()) {
    return record;
  }
  return {
    ...record,
    category: DEFAULT_EMPLOYEE_CATEGORY,
  };
}

export function applyEmployeeSeedCorrections(
  records: readonly EmployeeRecord[],
): EmployeeRecord[] {
  const hasCodeConflict = records.some(
    (item) =>
      item.id !== JEREMI_SEED_ID &&
      item.employeeCode.trim().toLocaleLowerCase('id-ID') === JEREMI_EMPLOYEE_CODE,
  );

  return records.map((record) => {
    const normalizedFullName = record.fullName
      .trim()
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('id-ID');

    if (record.id === JEREMI_SEED_ID) {
      return ensureCategory({
        ...record,
        fullName: normalizedFullName === 'jeremi khoe' ? JEREMI_FULL_NAME : record.fullName,
        employeeCode: hasCodeConflict ? record.employeeCode : JEREMI_EMPLOYEE_CODE,
        fingerId: JEREMI_FINGER_ID,
        position: JEREMI_POSITION,
        department: JEREMI_DEPARTMENT,
        directSupervisorRoleCode: JEREMI_SUPERVISOR_ROLE_CODE,
        directSupervisorPosition: JEREMI_SUPERVISOR_POSITION,
      });
    }

    if (
      record.employeeCode.trim().toLocaleLowerCase('id-ID') === JEREMI_EMPLOYEE_CODE &&
      normalizedFullName === 'jeremi khoe'
    ) {
      return ensureCategory({
        ...record,
        fullName: JEREMI_FULL_NAME,
      });
    }

    if (
      record.id === ERY_SEED_ID ||
      record.employeeCode.trim().toLocaleLowerCase('id-ID') === ERY_EMPLOYEE_CODE
    ) {
      return ensureCategory({
        ...record,
        position: ERY_POSITION,
        department: ERY_DEPARTMENT,
      });
    }

    const normalizedPos = record.position.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');
    const supRole = record.directSupervisorRoleCode?.trim() ?? '';
    const supPosNormalized = (record.directSupervisorPosition ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('id-ID');

    if (
      normalizedPos === 'tax staff' &&
      (!supRole ||
        supRole === 'FAT-TAX-SPV' ||
        (supRole === FAT_MANAGER_ROLE_CODE &&
          (!supPosNormalized || supPosNormalized === 'finance manager')))
    ) {
      return ensureCategory({
        ...record,
        directSupervisorRoleCode: FAT_MANAGER_ROLE_CODE,
        directSupervisorPosition: FAT_MANAGER_POSITION,
      });
    }

    if (
      supRole === FAT_MANAGER_ROLE_CODE &&
      (!supPosNormalized || supPosNormalized === 'finance manager')
    ) {
      return ensureCategory({
        ...record,
        directSupervisorPosition: FAT_MANAGER_POSITION,
      });
    }

    return ensureCategory(record);
  });
}
