import type { Department } from '../../data/schemas/department-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';

/**
 * Departemen dan jabatan tingkat Direksi tetap tampil di Struktur Organisasi
 * serta relasi atasan-bawahan, namun tidak diatur dalam modul Job Desk, SOP, maupun KPI.
 */
export const EXECUTIVE_DEPARTMENT_CODES: ReadonlySet<string> = new Set(['DIR']);
export const EXECUTIVE_ROLE_CODES: ReadonlySet<string> = new Set(['DIR-DIR']);

export function isRegulatedJobDeskDepartment(departmentCode: string): boolean {
  const normalized = departmentCode.trim().toUpperCase();
  return normalized.length > 0 && !EXECUTIVE_DEPARTMENT_CODES.has(normalized);
}

export function isRegulatedSopDepartment(departmentCode: string): boolean {
  return isRegulatedJobDeskDepartment(departmentCode);
}

export function isRegulatedJobDeskRole(
  role: Pick<JobRole, 'code' | 'departmentCode'>,
): boolean {
  const normalizedCode = role.code.trim().toUpperCase();
  const normalizedDept = role.departmentCode.trim().toUpperCase();
  return (
    normalizedCode.length > 0 &&
    !EXECUTIVE_ROLE_CODES.has(normalizedCode) &&
    isRegulatedJobDeskDepartment(normalizedDept)
  );
}

export function isExecutiveDepartment(department: Pick<Department, 'code'>): boolean {
  return !isRegulatedJobDeskDepartment(department.code);
}
