import { describe, expect, it } from 'vitest';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import {
  buildContractRenewalSummary,
  classifyContractRenewal,
  diffDateOnlyDays,
  filterContractRenewalItems,
  selectRecentExpiredContractRenewals,
  selectUpcomingContractRenewals,
} from './contract-renewal-summary';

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
    ktpAddress: {
      province: '',
      city: '',
      district: '',
      village: '',
      rt: '',
      rw: '',
      detail: '',
      postalCode: '',
    },
    domicileAddress: {
      province: '',
      city: '',
      district: '',
      village: '',
      rt: '',
      rw: '',
      detail: '',
      postalCode: '',
    },
    ...overrides,
  } as EmployeeRecord;
}

describe('contract-renewal-summary', () => {
  it('menghitung selisih hari kalender dan mengklasifikasikan status jatuh tempo kontrak secara akurat', () => {
    expect(diffDateOnlyDays('2026-12-11', '2026-12-11')).toBe(0);
    expect(diffDateOnlyDays('2026-12-11', '2026-12-01')).toBe(-10);
    expect(diffDateOnlyDays('2026-12-11', '2027-02-14')).toBe(65);

    expect(classifyContractRenewal('2026-11-09', '2026-12-11')).toEqual({
      daysRemaining: -32,
      urgency: 'expired',
      statusLabel: 'Berakhir 32 hari lalu',
    });
    expect(classifyContractRenewal('2026-12-11', '2026-12-11')).toEqual({
      daysRemaining: 0,
      urgency: 'critical',
      statusLabel: 'Berakhir hari ini',
    });
    expect(classifyContractRenewal('2026-12-26', '2026-12-11')).toEqual({
      daysRemaining: 15,
      urgency: 'critical',
      statusLabel: 'Sisa 15 hari',
    });
    expect(classifyContractRenewal('2027-02-14', '2026-12-11')).toEqual({
      daysRemaining: 65,
      urgency: 'upcoming',
      statusLabel: 'Sisa 65 hari',
    });
    expect(classifyContractRenewal('2027-05-02', '2026-12-11')).toEqual({
      daysRemaining: 142,
      urgency: 'safe',
      statusLabel: 'Sisa 142 hari',
    });
    expect(classifyContractRenewal(undefined, '2026-12-11')).toEqual({
      daysRemaining: null,
      urgency: 'missing_end_date',
      statusLabel: 'Tanggal berakhir belum diisi',
    });
  });

  it('menyusun ringkasan karyawan kontrak yang harus diperpanjang terurut dari paling mendesak dan mengabaikan karyawan tetap', () => {
    const employees: EmployeeRecord[] = [
      makeEmployee({
        id: 'tetap-1',
        fullName: 'Hendra Tetap',
        employmentStatus: 'tetap',
      }),
      makeEmployee({
        id: 'kontrak-safe',
        fullName: 'Slamet Safe',
        employmentStatus: 'kontrak',
        employmentStartDate: '2026-11-03',
        employmentEndDate: '2027-05-02',
      }),
      makeEmployee({
        id: 'kontrak-exp',
        fullName: 'Yulia Berakhir',
        employmentStatus: 'kontrak',
        employmentStartDate: '2026-01-03',
        employmentEndDate: '2026-07-02',
      }),
      makeEmployee({
        id: 'kontrak-soon',
        fullName: 'Ayu Segera',
        employmentStatus: 'kontrak',
        employmentStartDate: '2026-08-15',
        employmentEndDate: '2027-02-14',
      }),
      makeEmployee({
        id: 'kontrak-crit',
        fullName: 'Budi Kritis',
        employmentStatus: 'kontrak',
        employmentStartDate: '2026-06-26',
        employmentEndDate: '2026-12-25',
      }),
      makeEmployee({
        id: 'kontrak-missing',
        fullName: 'Doni Kosong',
        employmentStatus: 'kontrak',
        employmentStartDate: '2026-06-01',
      }),
    ];

    const summary = buildContractRenewalSummary(employees, {
      referenceDate: '2026-12-11',
    });

    expect(summary.stats).toEqual({
      totalEmployees: 6,
      totalContractEmployees: 5,
      needsRenewalCount: 3,
      expiredCount: 1,
      dueWithin30Count: 1,
      dueWithin90Count: 1,
      missingEndDateCount: 1,
    });

    expect(summary.items.map((item) => item.employee.id)).toEqual([
      'kontrak-exp',
      'kontrak-crit',
      'kontrak-soon',
      'kontrak-safe',
      'kontrak-missing',
    ]);

    expect(
      filterContractRenewalItems(summary.items, { mode: 'needs_renewal' }).map(
        (item) => item.employee.id,
      ),
    ).toEqual(['kontrak-exp', 'kontrak-crit', 'kontrak-soon']);

    expect(
      filterContractRenewalItems(summary.items, { mode: 'expired' }).map(
        (item) => item.employee.id,
      ),
    ).toEqual(['kontrak-exp']);

    expect(
      filterContractRenewalItems(summary.items, { mode: 'due_90' }).map(
        (item) => item.employee.id,
      ),
    ).toEqual(['kontrak-crit', 'kontrak-soon']);

    expect(
      filterContractRenewalItems(summary.items, {
        mode: 'all_contract',
        query: 'safe',
      }).map((item) => item.employee.id),
    ).toEqual(['kontrak-safe']);
  });

  it('memilih 5 kontrak akan datang terdekat dan 5 kontrak terakhir lewat tanggal terbaru secara terpisah', () => {
    const employees: EmployeeRecord[] = [
      // 7 expired contracts (from oldest -60d to most recent -1d)
      makeEmployee({ id: 'exp-60', fullName: 'Exp 60', employmentStatus: 'kontrak', employmentEndDate: '2026-10-12' }),
      makeEmployee({ id: 'exp-30', fullName: 'Exp 30', employmentStatus: 'kontrak', employmentEndDate: '2026-11-11' }),
      makeEmployee({ id: 'exp-10', fullName: 'Exp 10', employmentStatus: 'kontrak', employmentEndDate: '2026-12-01' }),
      makeEmployee({ id: 'exp-8', fullName: 'Exp 8', employmentStatus: 'kontrak', employmentEndDate: '2026-12-03' }),
      makeEmployee({ id: 'exp-5', fullName: 'Exp 5', employmentStatus: 'kontrak', employmentEndDate: '2026-12-06' }),
      makeEmployee({ id: 'exp-3', fullName: 'Exp 3', employmentStatus: 'kontrak', employmentEndDate: '2026-12-08' }),
      makeEmployee({ id: 'exp-1', fullName: 'Exp 1', employmentStatus: 'kontrak', employmentEndDate: '2026-12-10' }),
      // 6 upcoming contracts (0d today up to +150d)
      makeEmployee({ id: 'up-0', fullName: 'Up 0', employmentStatus: 'kontrak', employmentEndDate: '2026-12-11' }),
      makeEmployee({ id: 'up-5', fullName: 'Up 5', employmentStatus: 'kontrak', employmentEndDate: '2026-12-16' }),
      makeEmployee({ id: 'up-14', fullName: 'Up 14', employmentStatus: 'kontrak', employmentEndDate: '2026-12-25' }),
      makeEmployee({ id: 'up-45', fullName: 'Up 45', employmentStatus: 'kontrak', employmentEndDate: '2027-01-25' }),
      makeEmployee({ id: 'up-100', fullName: 'Up 100', employmentStatus: 'kontrak', employmentEndDate: '2027-03-21' }),
      makeEmployee({ id: 'up-150', fullName: 'Up 150', employmentStatus: 'kontrak', employmentEndDate: '2027-05-10' }),
      // missing end date should appear in neither list
      makeEmployee({ id: 'missing', fullName: 'Missing End', employmentStatus: 'kontrak' }),
    ];

    const summary = buildContractRenewalSummary(employees, {
      referenceDate: '2026-12-11',
    });

    expect(
      selectUpcomingContractRenewals(summary.items, 5).map((item) => item.employee.id),
    ).toEqual(['up-0', 'up-5', 'up-14', 'up-45', 'up-100']);

    expect(
      selectRecentExpiredContractRenewals(summary.items, 5).map(
        (item) => item.employee.id,
      ),
    ).toEqual(['exp-1', 'exp-3', 'exp-5', 'exp-8', 'exp-10']);
  });

  it('mengecualikan karyawan tidak aktif (isActive: false) dari ringkasan kontrak dan daftar jatuh tempo', () => {
    const employees: EmployeeRecord[] = [
      makeEmployee({
        id: 'active-exp',
        fullName: 'Aktif Lewat',
        employmentStatus: 'kontrak',
        isActive: true,
        employmentEndDate: '2026-12-01',
      }),
      makeEmployee({
        id: 'inactive-exp',
        fullName: 'Nonaktif Lewat',
        employmentStatus: 'kontrak',
        isActive: false,
        employmentEndDate: '2026-12-05',
      }),
      makeEmployee({
        id: 'inactive-up',
        fullName: 'Nonaktif Akan Datang',
        employmentStatus: 'kontrak',
        isActive: false,
        employmentEndDate: '2026-12-20',
      }),
    ];

    const summary = buildContractRenewalSummary(employees, {
      referenceDate: '2026-12-11',
    });

    expect(summary.stats).toEqual({
      totalEmployees: 1,
      totalContractEmployees: 1,
      needsRenewalCount: 1,
      expiredCount: 1,
      dueWithin30Count: 0,
      dueWithin90Count: 0,
      missingEndDateCount: 0,
    });
    expect(summary.items.map((item) => item.employee.id)).toEqual(['active-exp']);
    expect(selectUpcomingContractRenewals(summary.items, 5)).toEqual([]);
    expect(
      selectRecentExpiredContractRenewals(summary.items, 5).map(
        (item) => item.employee.id,
      ),
    ).toEqual(['active-exp']);
  });
});


