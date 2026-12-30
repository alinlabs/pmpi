import rawDatabaseKaryawan from '../../../database-karyawan.json';
import {
  employeeStorageListSchema,
  type EmployeeRecord,
} from '../schemas/employee-schema';

let cachedDefaultEmployees: EmployeeRecord[] | null = null;

export function loadDefaultJsonEmployees(): EmployeeRecord[] {
  if (!cachedDefaultEmployees) {
    const items =
      typeof rawDatabaseKaryawan === 'object' &&
      rawDatabaseKaryawan !== null &&
      'items' in rawDatabaseKaryawan
        ? (rawDatabaseKaryawan as { items: unknown }).items
        : rawDatabaseKaryawan;

    cachedDefaultEmployees = employeeStorageListSchema.parse(items);
  }
  return structuredClone(cachedDefaultEmployees);
}
