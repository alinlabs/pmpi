import { describe, expect, it } from 'vitest';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { buildDashboardSummary } from './dashboard-summary';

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

function makeSubmission(
  id: string,
  updatedAt: string,
  status: 'draft' | 'submitted-locally' = 'submitted-locally',
): SubmissionRequest {
  return {
    id,
    documentNumber: `PMPI/DOC/${id}`,
    schemaVersion: 3,
    category: 'pakta-integritas',
    employee: {
      fullName: `Karyawan ${id}`,
      employeeNumber: 'PMPI-001',
      position: 'Staff',
      department: 'HRGA',
    },
    details: {
      typeCode: 'PAKTA_KARYAWAN',
      effectiveDate: '2026-12-10',
    },
    requestDate: '2026-12-10',
    status,
    createdAt: updatedAt,
    updatedAt,
  };
}

const SAMPLE_CATEGORIES: SubmissionCategoryCatalogItem[] = [
  {
    category: 'surat-pkwt',
    group: 'hrga',
    label: 'Surat Perjanjian Kerja (PKWT)',
    shortLabel: 'PKWT',
    documentPrefix: 'PKWT',
    printTitle: 'Surat Perjanjian Kerja Waktu Tertentu',
    description: 'PKWT',
    subtypes: [
      {
        code: 'PKWT_BARU',
        label: 'PKWT Baru',
        description: 'PKWT Baru',
        active: true,
        requiresAttachment: false,
      },
    ],
  },
  {
    category: 'pakta-integritas',
    group: 'hrga',
    label: 'Pakta Integritas',
    shortLabel: 'Pakta Integritas',
    documentPrefix: 'PI',
    printTitle: 'Pakta Integritas Karyawan',
    description: 'Pakta',
    subtypes: [
      {
        code: 'PAKTA_KARYAWAN',
        label: 'Pakta Integritas',
        description: 'Pakta Integritas',
        active: true,
        requiresAttachment: false,
      },
    ],
  },
  {
    category: 'permohonan-cuti',
    group: 'umum',
    label: 'Permohonan Cuti',
    shortLabel: 'Cuti',
    documentPrefix: 'CT',
    printTitle: 'Formulir Permohonan Cuti',
    description: 'Cuti',
    subtypes: [
      {
        code: 'CUTI_TAHUNAN',
        label: 'Cuti Tahunan',
        description: 'Cuti Tahunan',
        active: true,
        requiresAttachment: false,
      },
    ],
  },
];

describe('dashboard-summary', () => {
  it('membatasi daftar kontrak menunggu diperpanjang maksimal 5 paling mendesak dan dokumen terbaru maksimal 5', () => {
    const employees: EmployeeRecord[] = [
      makeEmployee({ id: 'tetap-1', fullName: 'Hendra Tetap', employmentStatus: 'tetap' }),
      makeEmployee({
        id: 'k-safe',
        fullName: 'Safe Employee',
        employmentStatus: 'kontrak',
        employmentEndDate: '2027-06-01',
      }),
      makeEmployee({
        id: 'k-6',
        fullName: 'Urgent 6',
        employmentStatus: 'kontrak',
        employmentEndDate: '2027-02-20',
      }),
      makeEmployee({
        id: 'k-2',
        fullName: 'Urgent 2',
        employmentStatus: 'kontrak',
        employmentEndDate: '2026-11-10',
      }),
      makeEmployee({
        id: 'k-5',
        fullName: 'Urgent 5',
        employmentStatus: 'kontrak',
        employmentEndDate: '2027-01-15',
      }),
      makeEmployee({
        id: 'k-1',
        fullName: 'Urgent 1',
        employmentStatus: 'kontrak',
        employmentEndDate: '2026-10-01',
      }),
      makeEmployee({
        id: 'k-4',
        fullName: 'Urgent 4',
        employmentStatus: 'kontrak',
        employmentEndDate: '2026-12-25',
      }),
      makeEmployee({
        id: 'k-3',
        fullName: 'Urgent 3',
        employmentStatus: 'kontrak',
        employmentEndDate: '2026-12-05',
      }),
    ];

    const submissions: SubmissionRequest[] = [
      makeSubmission('d1', '2026-12-01T08:00:00.000Z', 'draft'),
      makeSubmission('d4', '2026-12-04T08:00:00.000Z', 'submitted-locally'),
      makeSubmission('d6', '2026-12-06T08:00:00.000Z', 'submitted-locally'),
      makeSubmission('d2', '2026-12-02T08:00:00.000Z', 'draft'),
      makeSubmission('d5', '2026-12-05T08:00:00.000Z', 'submitted-locally'),
      makeSubmission('d7', '2026-12-07T08:00:00.000Z', 'submitted-locally'),
      makeSubmission('d3', '2026-12-03T08:00:00.000Z', 'submitted-locally'),
    ];

    const summary = buildDashboardSummary({
      employees,
      submissions,
      categories: SAMPLE_CATEGORIES,
      referenceDate: '2026-12-11',
    });

    expect(summary.employeeStats).toEqual({
      totalEmployees: 8,
      permanentCount: 1,
      contractCount: 7,
      needsRenewalCount: 6,
      expiredCount: 3,
      dueWithin30Count: 1,
      dueWithin90Count: 2,
    });

    expect(summary.totalPendingRenewals).toBe(6);
    expect(summary.pendingRenewals.map((item) => item.employee.id)).toEqual([
      'k-1',
      'k-2',
      'k-3',
      'k-4',
      'k-5',
    ]);

    expect(summary.documentStats).toEqual({
      totalDocuments: 7,
      savedDocuments: 5,
      draftDocuments: 2,
    });
    expect(summary.recentDocuments.map((doc) => doc.id)).toEqual([
      'd7',
      'd6',
      'd5',
      'd4',
      'd3',
    ]);

    expect(summary.catalogStats).toEqual({
      totalCategories: 3,
      hrgaCategories: 2,
      umumCategories: 1,
    });
  });

  it('menangani kondisi tanpa dokumen tersimpan maupun tanpa kontrak mendesak dengan aman', () => {
    const summary = buildDashboardSummary({
      employees: [
        makeEmployee({ id: 'tetap-1', fullName: 'Hendra Tetap', employmentStatus: 'tetap' }),
      ],
      submissions: [],
      categories: SAMPLE_CATEGORIES,
      referenceDate: '2026-12-11',
    });

    expect(summary.pendingRenewals).toEqual([]);
    expect(summary.totalPendingRenewals).toBe(0);
    expect(summary.upcomingRenewals).toEqual([]);
    expect(summary.totalUpcomingRenewals).toBe(0);
    expect(summary.recentExpiredRenewals).toEqual([]);
    expect(summary.totalRecentExpiredRenewals).toBe(0);
    expect(summary.recentDocuments).toEqual([]);
    expect(summary.documentStats).toEqual({
      totalDocuments: 0,
      savedDocuments: 0,
      draftDocuments: 0,
    });
  });

  it('memisahkan 5 kontrak akan datang terdekat dan 5 kontrak terakhir lewat tanggal serta mengecualikan yang sudah diperpanjang PKWT', () => {
    const employees: EmployeeRecord[] = [
      makeEmployee({ id: 'exp-1', fullName: 'Exp 1', employeeCode: 'E01', employmentStatus: 'kontrak', employmentEndDate: '2026-12-10' }),
      makeEmployee({ id: 'exp-2', fullName: 'Exp 2', employeeCode: 'E02', employmentStatus: 'kontrak', employmentEndDate: '2026-12-08' }),
      makeEmployee({ id: 'exp-3', fullName: 'Exp 3', employeeCode: 'E03', employmentStatus: 'kontrak', employmentEndDate: '2026-12-06' }),
      makeEmployee({ id: 'exp-4', fullName: 'Exp 4', employeeCode: 'E04', employmentStatus: 'kontrak', employmentEndDate: '2026-12-04' }),
      makeEmployee({ id: 'exp-5', fullName: 'Exp 5', employeeCode: 'E05', employmentStatus: 'kontrak', employmentEndDate: '2026-12-02' }),
      makeEmployee({ id: 'exp-6', fullName: 'Exp 6', employeeCode: 'E06', employmentStatus: 'kontrak', employmentEndDate: '2026-11-28' }),
      makeEmployee({ id: 'exp-7', fullName: 'Exp 7', employeeCode: 'E07', employmentStatus: 'kontrak', employmentEndDate: '2026-11-20' }),
      makeEmployee({ id: 'up-1', fullName: 'Up 1', employeeCode: 'U01', employmentStatus: 'kontrak', employmentEndDate: '2026-12-11' }),
      makeEmployee({ id: 'up-2', fullName: 'Up 2', employeeCode: 'U02', employmentStatus: 'kontrak', employmentEndDate: '2026-12-15' }),
      makeEmployee({ id: 'up-3', fullName: 'Up 3', employeeCode: 'U03', employmentStatus: 'kontrak', employmentEndDate: '2026-12-20' }),
      makeEmployee({ id: 'up-4', fullName: 'Up 4', employeeCode: 'U04', employmentStatus: 'kontrak', employmentEndDate: '2027-01-05' }),
      makeEmployee({ id: 'up-5', fullName: 'Up 5', employeeCode: 'U05', employmentStatus: 'kontrak', employmentEndDate: '2027-01-25' }),
      makeEmployee({ id: 'up-6', fullName: 'Up 6', employeeCode: 'U06', employmentStatus: 'kontrak', employmentEndDate: '2027-02-15' }),
    ];

    const pkwtSubmissions: SubmissionRequest[] = [
      // Finalized PKWT for exp-1 extending to 2027 -> should exclude exp-1 from unrenewed expired list
      {
        id: 'pkwt-1',
        documentNumber: 'PMPI-PKWT-20261211-001',
        schemaVersion: 3,
        category: 'surat-pkwt',
        employee: {
          fullName: 'Exp 1',
          employeeNumber: 'E01',
          position: 'Staff',
          department: 'HRGA',
        },
        details: {
          typeCode: 'PKWT_BARU',
          startDate: '2026-12-11',
          endDate: '2027-06-10',
        },
        requestDate: '2026-12-11',
        status: 'submitted-locally',
        createdAt: '2026-12-11T08:00:00.000Z',
        updatedAt: '2026-12-11T08:00:00.000Z',
      },
      // Draft PKWT for exp-2 -> NOT finalized, so exp-2 must still stay in unrenewed expired list
      {
        id: 'pkwt-2',
        documentNumber: 'PMPI-PKWT-20261211-002',
        schemaVersion: 3,
        category: 'surat-pkwt',
        employee: {
          fullName: 'Exp 2',
          employeeNumber: 'E02',
          position: 'Staff',
          department: 'HRGA',
        },
        details: {
          typeCode: 'PKWT_BARU',
          startDate: '2026-12-11',
          endDate: '2027-06-10',
        },
        requestDate: '2026-12-11',
        status: 'draft',
        createdAt: '2026-12-11T09:00:00.000Z',
        updatedAt: '2026-12-11T09:00:00.000Z',
      },
    ];

    const summary = buildDashboardSummary({
      employees,
      submissions: pkwtSubmissions,
      categories: SAMPLE_CATEGORIES,
      referenceDate: '2026-12-11',
    });

    expect(summary.totalUpcomingRenewals).toBe(6);
    expect(summary.upcomingRenewals.map((item) => item.employee.id)).toEqual([
      'up-1',
      'up-2',
      'up-3',
      'up-4',
      'up-5',
    ]);

    expect(summary.totalRecentExpiredRenewals).toBe(6);
    expect(summary.recentExpiredRenewals.map((item) => item.employee.id)).toEqual([
      'exp-2',
      'exp-3',
      'exp-4',
      'exp-5',
      'exp-6',
    ]);
  });

  it('mengecualikan karyawan tidak aktif dari kartu aktif dan panel kontrak lewat tanggal / akan datang', () => {
    const employees: EmployeeRecord[] = [
      makeEmployee({
        id: 'act-1',
        fullName: 'Aktif Kontrak',
        employmentStatus: 'kontrak',
        isActive: true,
        employmentEndDate: '2026-12-20',
      }),
      makeEmployee({
        id: 'inact-1',
        fullName: 'Resign Lewat Kontrak',
        employmentStatus: 'kontrak',
        isActive: false,
        employmentEndDate: '2026-12-01',
      }),
      makeEmployee({
        id: 'inact-2',
        fullName: 'Nonaktif Tetap',
        employmentStatus: 'tetap',
        isActive: false,
      }),
    ];

    const summary = buildDashboardSummary({
      employees,
      submissions: [],
      categories: SAMPLE_CATEGORIES,
      referenceDate: '2026-12-11',
    });

    expect(summary.inactiveEmployeesCount).toBe(2);
    expect(summary.employeeStats).toEqual({
      totalEmployees: 1,
      permanentCount: 0,
      contractCount: 1,
      needsRenewalCount: 1,
      expiredCount: 0,
      dueWithin30Count: 1,
      dueWithin90Count: 0,
    });
    expect(summary.upcomingRenewals.map((item) => item.employee.id)).toEqual(['act-1']);
    expect(summary.recentExpiredRenewals).toEqual([]);
    expect(summary.totalRecentExpiredRenewals).toBe(0);
  });
});


