import assert from 'node:assert/strict';
import test from 'node:test';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import { buildDashboardSummary } from '../dashboard/dashboard-summary';
import { buildEmployeeNameOptions } from './document-employee-resolver';
import { calculatePbCompensation } from './hrga-legal-helpers';

function makeEmployee(
  overrides: Partial<EmployeeRecord> & Pick<EmployeeRecord, 'id' | 'fullName'>,
): EmployeeRecord {
  return {
    schemaVersion: 4,
    employeeCode: 'PMPI-001',
    nationalId: '3174010101900001',
    position: 'Staff',
    department: 'HRGA',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as EmployeeRecord;
}

test('calculatePbCompensation computes Rp 100.000 per month across standard and extended ranges', () => {
  const sixMonths = calculatePbCompensation('2026-01-05', '2026-07-04');
  assert.equal(sixMonths.valid, true);
  assert.equal(sixMonths.months, 6);
  assert.equal(sixMonths.amount, 600_000);
  assert.equal(sixMonths.formattedInput, '600.000');

  const eighteenMonths = calculatePbCompensation('2025-06-23', '2026-12-22');
  assert.equal(eighteenMonths.valid, true);
  assert.equal(eighteenMonths.months, 18);
  assert.equal(eighteenMonths.amount, 1_800_000);
  assert.equal(eighteenMonths.formattedInput, '1.800.000');
});

test('PB Kompensasi and Dashboard exclude inactive employees', () => {
  const activeContract = makeEmployee({
    id: 'emp-act',
    fullName: 'Budi Aktif',
    employmentStatus: 'kontrak',
    isActive: true,
    joinDate: '2022-01-10',
    employmentStartDate: '2026-01-01',
    employmentEndDate: '2026-12-20',
  });
  const inactiveExpired = makeEmployee({
    id: 'emp-nonact',
    fullName: 'Rudi Nonaktif',
    employmentStatus: 'kontrak',
    isActive: false,
    joinDate: '2021-02-01',
    employmentStartDate: '2025-01-01',
    employmentEndDate: '2025-12-31',
  });

  const options = buildEmployeeNameOptions([activeContract, inactiveExpired], {
    activeOnly: true,
  });
  assert.deepEqual(
    options.map((o) => o.id),
    ['emp-act'],
  );

  const summary = buildDashboardSummary({
    employees: [activeContract, inactiveExpired],
    submissions: [],
    categories: [],
    referenceDate: '2026-12-11',
  });
  assert.equal(summary.inactiveEmployeesCount, 1);
  assert.equal(summary.employeeStats.totalEmployees, 1);
  assert.equal(summary.recentExpiredRenewals.length, 0);
  assert.equal(summary.upcomingRenewals.length, 1);
});
