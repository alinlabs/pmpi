import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import { formatContractPersonName } from '../employees/employee-proper-case';

export const MANUAL_EMPLOYEE_OPTION = '__manual_employee__';
export const LEGACY_EMPLOYEE_OPTION = '__legacy__';

export interface EmployeeSearchState {
  isOpen: boolean;
  query: string;
  matchedCount: number;
}

export type EmployeeSelectionResolution =
  | {
      mode: 'empty';
      selectedEmployeeId: '';
      matchedEmployee: null;
      fullName: '';
    }
  | {
      mode: 'legacy-draft';
      selectedEmployeeId: typeof MANUAL_EMPLOYEE_OPTION;
      matchedEmployee: null;
      fullName: string;
      employeeNumber: string;
      position: string;
      department: string;
    }
  | {
      mode: 'database';
      selectedEmployeeId: string;
      matchedEmployee: EmployeeRecord;
      fullName: string;
    }
  | {
      mode: 'manual';
      selectedEmployeeId: typeof MANUAL_EMPLOYEE_OPTION;
      matchedEmployee: null;
      fullName: string;
    };

export function isManualEmployeeOptionValue(value: string): boolean {
  return value === MANUAL_EMPLOYEE_OPTION || value === LEGACY_EMPLOYEE_OPTION;
}

export function shouldShowLiveManualEmployeeFields(params: {
  selectedEmployeeId: string;
  searchState: EmployeeSearchState;
}): boolean {
  const { selectedEmployeeId, searchState } = params;
  if (isManualEmployeeOptionValue(selectedEmployeeId)) {
    return true;
  }
  return (
    searchState.isOpen &&
    searchState.query.trim().length > 0 &&
    searchState.matchedCount === 0
  );
}

export function resolveEmployeeSelection(params: {
  pickedValue: string;
  employees: readonly EmployeeRecord[];
  initialRecord?: SubmissionRequest | null;
}): EmployeeSelectionResolution {
  const { pickedValue, employees, initialRecord } = params;
  const trimmed = pickedValue.trim();

  if (!trimmed) {
    return {
      mode: 'empty',
      selectedEmployeeId: '',
      matchedEmployee: null,
      fullName: '',
    };
  }

  if (
    (trimmed === LEGACY_EMPLOYEE_OPTION || trimmed === MANUAL_EMPLOYEE_OPTION) &&
    initialRecord
  ) {
    return {
      mode: 'legacy-draft',
      selectedEmployeeId: MANUAL_EMPLOYEE_OPTION,
      matchedEmployee: null,
      fullName: formatContractPersonName(initialRecord.employee.fullName),
      employeeNumber: initialRecord.employee.employeeNumber ?? '',
      position: initialRecord.employee.position,
      department: initialRecord.employee.department,
    };
  }

  const byId = employees.find((item) => item.id === trimmed);
  if (byId) {
    return {
      mode: 'database',
      selectedEmployeeId: byId.id,
      matchedEmployee: byId,
      fullName: formatContractPersonName(byId.fullName),
    };
  }

  const lower = trimmed.toLocaleLowerCase('id-ID');
  const byExactName = employees.filter(
    (item) =>
      formatContractPersonName(item.fullName).toLocaleLowerCase('id-ID') === lower ||
      item.fullName.trim().toLocaleLowerCase('id-ID') === lower,
  );
  if (byExactName.length === 1) {
    const matched = byExactName[0];
    return {
      mode: 'database',
      selectedEmployeeId: matched.id,
      matchedEmployee: matched,
      fullName: formatContractPersonName(matched.fullName),
    };
  }

  return {
    mode: 'manual',
    selectedEmployeeId: MANUAL_EMPLOYEE_OPTION,
    matchedEmployee: null,
    fullName: formatContractPersonName(trimmed),
  };
}

export function resolveEmployeeValidationErrorMessage(params: {
  leafKey: 'fullName' | 'employeeNumber' | 'position' | 'department';
  issueMessage: string;
  category: string;
  selectedEmployeeId: string;
}): { targetKey: 'fullName' | 'employeeNumber' | 'position' | 'department'; message: string } {
  const { leafKey, issueMessage, category, selectedEmployeeId } = params;

  if (category === 'checklist-interview' || category === 'surat-offering') {
    const candidateErrorMap: Record<string, string> =
      category === 'surat-offering'
        ? {
            fullName: 'Nama kandidat wajib diisi.',
            position: 'Posisi / jabatan yang ditawarkan wajib diisi.',
            department: 'Departemen / divisi wajib diisi.',
          }
        : {
            fullName: 'Nama kandidat wajib diisi.',
            position: 'Posisi yang dilamar wajib diisi.',
            department: 'Departemen / divisi tujuan wajib diisi.',
          };
    return {
      targetKey: leafKey,
      message: candidateErrorMap[leafKey] ?? issueMessage,
    };
  }

  if (isManualEmployeeOptionValue(selectedEmployeeId)) {
    return {
      targetKey: leafKey,
      message: issueMessage,
    };
  }

  return {
    targetKey: 'fullName',
    message: !selectedEmployeeId
      ? 'Pilih atau ketik nama karyawan terlebih dahulu.'
      : issueMessage,
  };
}
