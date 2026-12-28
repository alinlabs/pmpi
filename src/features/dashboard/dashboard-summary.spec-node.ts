import assert from 'node:assert/strict';
import test from 'node:test';
import employeesSeed from '../../data/json/employees.json';
import { employeeStorageListSchema } from '../../data/schemas/employee-schema';
import { buildDashboardSummary } from './dashboard-summary';

test('seed employees produce 5 upcoming contracts and 5 most recently expired contracts on 2026-12-11', () => {
  const parsedEmployees = employeeStorageListSchema.parse(employeesSeed.items);

  const summary = buildDashboardSummary({
    employees: parsedEmployees,
    submissions: [],
    categories: [],
    referenceDate: '2026-12-11',
  });

  assert.equal(summary.upcomingRenewals.length, 5);
  assert.deepEqual(
    summary.upcomingRenewals.map((item) => item.employee.fullName),
    [
      'Deysi Fahrasandi',
      'Surya Hazidin',
      'Yusuf Kurniawan',
      'Gilbert Iyong Immanuel',
      'Suparno',
    ],
  );
  assert.deepEqual(
    summary.upcomingRenewals.map((item) => item.daysRemaining),
    [0, 10, 12, 15, 21],
  );

  assert.equal(summary.recentExpiredRenewals.length, 5);
  assert.deepEqual(
    summary.recentExpiredRenewals.map((item) => item.employee.fullName),
    [
      'Alvareza Hilka Pratama',
      'Roby Asit Effendi',
      'Muhammad Fahri Riziq',
      'Rizki Jomantri',
      'Jessy Theresia',
    ],
  );
  assert.deepEqual(
    summary.recentExpiredRenewals.map((item) => item.daysRemaining),
    [-4, -7, -8, -9, -10],
  );
});
