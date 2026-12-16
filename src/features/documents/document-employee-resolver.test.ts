import { describe, expect, it } from 'vitest';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import {
  buildEmployeeNameOptions,
  findMatchingEmployeeForDocument,
  formatDocumentEmployeeNumber,
  resolveEmployeeDirectSupervisorDetails,
  toSubmissionEmployee,
} from './document-employee-resolver';

type EmployeeV3 = Extract<EmployeeRecord, { schemaVersion: 3 }>;

function makeEmployee(overrides: Partial<EmployeeV3> = {}): EmployeeRecord {
  return {
    id: 'emp-1',
    schemaVersion: 3,
    employeeCode: 'PMPI-001',
    nationalId: '3273011205900001',
    fullName: 'Rina Kusuma',
    birthPlace: 'Bandung',
    birthDate: '1990-05-12',
    whatsappNumber: '081234567890',
    email: 'rina.kusuma@pmpi.co.id',
    position: 'HRGA SPV',
    department: 'HRGA',
    ktpAddress: {
      province: 'JAWA BARAT',
      city: 'KOTA BANDUNG',
      district: 'SUKASARI',
      village: 'ISOLA',
      rt: '001',
      rw: '002',
      detail: 'Jl. Setiabudhi No. 1',
      postalCode: '40154',
    },
    domicileAddress: {
      province: 'JAWA BARAT',
      city: 'KOTA BANDUNG',
      district: 'SUKASARI',
      village: 'ISOLA',
      rt: '001',
      rw: '002',
      detail: 'Jl. Setiabudhi No. 1',
      postalCode: '40154',
      coordinates: { latitude: -6.863, longitude: 107.594 },
    },
    emergencyContacts: [
      { relationship: 'Pasangan', fullName: 'Budi Kusuma', phoneNumber: '081311112222' },
      { relationship: 'Ibu Kandung', fullName: 'Sri Kusuma', phoneNumber: '081333334444' },
      { relationship: 'Kakak Kandung', fullName: 'Andi Kusuma', phoneNumber: '081355556666' },
    ],
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

describe('document-employee-resolver', () => {
  it('menggabungkan ID Karyawan dan NIK secara otomatis', () => {
    expect(
      formatDocumentEmployeeNumber({
        employeeCode: 'PMPI-003',
        nationalId: '3273011205900003',
      }),
    ).toBe('PMPI-003 / 3273011205900003');

    expect(
      formatDocumentEmployeeNumber({
        employeeCode: 'PMPI-003',
        nationalId: 'PMPI-003',
      }),
    ).toBe('PMPI-003');
  });

  it('mengonversi data karyawan ke SubmissionEmployee secara lengkap dari pilihan nama', () => {
    const emp = makeEmployee({
      employeeCode: 'PMPI-004',
      nationalId: '3273011205950004',
      fullName: 'Dina Pratiwi',
      position: 'HR Personnel Staff',
      department: 'HRGA',
    });

    expect(toSubmissionEmployee(emp)).toEqual({
      fullName: 'Dina Pratiwi',
      employeeNumber: 'PMPI-004 / 3273011205950004',
      position: 'HR Personnel Staff',
      department: 'HRGA',
    });
  });

  it('menyusun opsi dropdown hanya nama dan menambahkan pembeda kode jika ada nama ganda', () => {
    const options = buildEmployeeNameOptions([
      makeEmployee({ id: '2', fullName: 'Dina Pratiwi', employeeCode: 'PMPI-004' }),
      makeEmployee({ id: '1', fullName: 'Budi Santoso', employeeCode: 'PMPI-001' }),
      makeEmployee({ id: '3', fullName: 'Budi Santoso', employeeCode: 'PMPI-009' }),
    ]);

    expect(options.map((o) => o.label)).toEqual([
      'Budi Santoso (PMPI-001)',
      'Budi Santoso (PMPI-009)',
      'Dina Pratiwi',
    ]);
  });

  it('mencocokkan ulang karyawan dari dokumen draf yang tersimpan', () => {
    const rina = makeEmployee({
      id: 'emp-rina',
      employeeCode: 'PMPI-003',
      nationalId: '3273011205900003',
      fullName: 'Rina Kusuma',
    });
    const dina = makeEmployee({
      id: 'emp-dina',
      employeeCode: 'PMPI-004',
      nationalId: '3273011205950004',
      fullName: 'Dina Pratiwi',
    });

    expect(
      findMatchingEmployeeForDocument([rina, dina], {
        fullName: 'Dina Pratiwi',
        employeeNumber: 'PMPI-004 / 3273011205950004',
        position: 'HR Personnel Staff',
        department: 'HRGA',
      })?.id,
    ).toBe('emp-dina');

    expect(
      findMatchingEmployeeForDocument([rina, dina], {
        fullName: 'Rina Kusuma',
        employeeNumber: 'PMPI-003',
        position: 'HRGA SPV',
        department: 'HRGA',
      })?.id,
    ).toBe('emp-rina');

    expect(
      findMatchingEmployeeForDocument([rina, dina], {
        fullName: 'Karyawan Tidak Terdaftar',
        employeeNumber: 'PMPI-999',
        position: 'Staff',
        department: 'Umum',
      }),
    ).toBeNull();
  });

  it('menyaring hanya karyawan aktif ketika opsi activeOnly aktif', () => {
    const list = [
      makeEmployee({ id: '1', fullName: 'Dina Aktif', isActive: true }),
      makeEmployee({ id: '2', fullName: 'Budi Lama' }),
      makeEmployee({ id: '3', fullName: 'Rudi Nonaktif', isActive: false }),
    ];

    expect(buildEmployeeNameOptions(list).map((o) => o.id)).toEqual(['2', '1', '3']);
    expect(buildEmployeeNameOptions(list, { activeOnly: true }).map((o) => o.id)).toEqual([
      '2',
      '1',
    ]);
  });

  it('menyelesaikan jabatan dan nama atasan langsung secara otomatis termasuk alias posisi dan kursi kosong', () => {
    const baseRole = {
      purpose: 'Tujuan jabatan',
      responsibilities: ['Tanggung jawab'],
      recurringActivities: ['Aktivitas'],
      authority: ['Wewenang'],
      coordination: { internal: ['Internal'] },
      requirements: ['Syarat'],
      deliverables: ['Output'],
      contentStatus: 'approved' as const,
    };

    const jobRoles: JobRole[] = [
      {
        ...baseRole,
        code: 'DIR-DIR',
        slug: 'director',
        title: 'Direktur',
        departmentCode: 'DIR',
        department: 'Direksi',
        reportsToRoleCode: null,
        hierarchyOrder: 1,
      },
      {
        ...baseRole,
        code: 'HRGA-SPV',
        slug: 'hrga-spv',
        title: 'HRGA SPV',
        departmentCode: 'HRGA',
        department: 'HRGA',
        reportsToRoleCode: 'DIR-DIR',
        hierarchyOrder: 2,
      },
      {
        ...baseRole,
        code: 'HRGA-HRP',
        slug: 'hr-personnel-staff',
        title: 'HR Personnel Staff',
        departmentCode: 'HRGA',
        department: 'HRGA',
        reportsToRoleCode: 'HRGA-SPV',
        hierarchyOrder: 3,
      },
      {
        ...baseRole,
        code: 'FAT-TAX-SPV',
        slug: 'tax-spv',
        title: 'Tax SPV',
        departmentCode: 'FAT',
        department: 'Finance & Accounting',
        reportsToRoleCode: 'DIR-DIR',
        hierarchyOrder: 4,
      },
      {
        ...baseRole,
        code: 'FAT-TAX',
        slug: 'tax-staff',
        title: 'Tax Staff',
        departmentCode: 'FAT',
        department: 'Finance & Accounting',
        reportsToRoleCode: 'FAT-TAX-SPV',
        hierarchyOrder: 5,
      },
    ];

    const director = makeEmployee({
      id: 'emp-dir',
      fullName: 'FERRY DWICAHYA KSATRIA',
      position: 'Director',
      department: 'Direksi',
      isActive: true,
    });
    const spvHrga = makeEmployee({
      id: 'emp-spv',
      fullName: 'MARIA DINI PRASETIO',
      position: 'SPV HRGA',
      department: 'HRGA',
      isActive: true,
    });
    const hrStaff = makeEmployee({
      id: 'emp-hrp',
      fullName: 'DINA PRATIWI',
      position: 'HR Personnel Staff',
      department: 'HRGA',
      isActive: true,
    });
    const taxStaff = makeEmployee({
      id: 'emp-tax',
      fullName: 'RINA TAX',
      position: 'Tax Staff',
      department: 'Finance & Accounting',
      isActive: true,
    });

    const allEmployees = [director, spvHrga, hrStaff, taxStaff];

    expect(
      resolveEmployeeDirectSupervisorDetails({
        employee: hrStaff,
        employees: allEmployees,
        jobRoles,
      }),
    ).toMatchObject({
      supervisorRoleCode: 'HRGA-SPV',
      supervisorPosition: 'HRGA SPV',
      supervisorName: 'Maria Dini Prasetio',
    });

    expect(
      resolveEmployeeDirectSupervisorDetails({
        employee: taxStaff,
        employees: allEmployees,
        jobRoles,
      }),
    ).toMatchObject({
      supervisorRoleCode: 'FAT-TAX-SPV',
      supervisorPosition: 'Tax SPV',
      supervisorName: '',
    });

    expect(
      resolveEmployeeDirectSupervisorDetails({
        employee: director,
        employees: allEmployees,
        jobRoles,
      }),
    ).toMatchObject({
      supervisorRoleCode: '',
      supervisorPosition: '',
      supervisorName: '',
    });
  });

  it('menyelesaikan atasan langsung spesifik per SPV untuk karyawan Sales tanpa menebak SPV pertama', () => {
    const baseRole = {
      purpose: 'Tujuan jabatan',
      responsibilities: ['Tanggung jawab'],
      recurringActivities: ['Aktivitas'],
      authority: ['Wewenang'],
      coordination: { internal: ['Internal'] },
      requirements: ['Syarat'],
      deliverables: ['Output'],
      contentStatus: 'approved' as const,
    };

    const salesJobRoles: JobRole[] = [
      {
        ...baseRole,
        code: 'SLS-MGR',
        slug: 'sales-manager',
        title: 'Sales Manager',
        departmentCode: 'SLS',
        department: 'Sales',
        reportsToRoleCode: 'SLS-NSM',
        hierarchyOrder: 2,
      },
      {
        ...baseRole,
        code: 'SLS-SPV',
        slug: 'sales-supervisor',
        title: 'Sales Supervisor',
        departmentCode: 'SLS',
        department: 'Sales',
        reportsToRoleCode: 'SLS-MGR',
        hierarchyOrder: 3,
      },
      {
        ...baseRole,
        code: 'SLS-SLS',
        slug: 'sales',
        title: 'Sales',
        departmentCode: 'SLS',
        department: 'Sales',
        reportsToRoleCode: 'SLS-SPV',
        hierarchyOrder: 4,
      },
    ];

    const spvKatoni = makeEmployee({
      id: 'emp-151160003',
      employeeCode: '151160003',
      fullName: 'Katoni',
      position: 'Supervisor Area 01',
      department: 'Sales',
      isActive: true,
    });
    const spvHaddy = makeEmployee({
      id: 'emp-151190003',
      employeeCode: '151190003',
      fullName: 'Haddy Pratama',
      position: 'Supervisor Area 04',
      department: 'Sales',
      isActive: true,
    });
    const salesCarsim = makeEmployee({
      id: 'emp-151160005',
      employeeCode: '151160005',
      fullName: 'Carsim',
      position: 'Sales Cirebon Barat',
      department: 'Sales',
      directSupervisorRoleCode: 'SLS-SPV',
      directSupervisorPosition: 'Supervisor Area 01',
      directSupervisorEmployeeId: 'emp-151160003',
      directSupervisorEmployeeCode: '151160003',
      directSupervisorName: 'Katoni',
      isActive: true,
    });
    const salesHakim = makeEmployee({
      id: 'emp-151190001',
      employeeCode: '151190001',
      fullName: 'Abdul Hakim',
      position: 'Sales Serang',
      department: 'Sales',
      directSupervisorRoleCode: 'SLS-SPV',
      directSupervisorPosition: 'Supervisor Area 04',
      directSupervisorEmployeeId: 'emp-151190003',
      directSupervisorEmployeeCode: '151190003',
      directSupervisorName: 'Haddy Pratama',
      isActive: true,
    });
    const salesUnassigned = makeEmployee({
      id: 'emp-151170003',
      employeeCode: '151170003',
      fullName: 'Dapit',
      position: 'Sales Tangerang Utara',
      department: 'Sales',
      directSupervisorRoleCode: 'SLS-SPV',
      directSupervisorPosition: 'Sales Supervisor',
      isActive: true,
    });

    const pool = [spvKatoni, spvHaddy, salesCarsim, salesHakim, salesUnassigned];

    expect(
      resolveEmployeeDirectSupervisorDetails({
        employee: salesCarsim,
        employees: pool,
        jobRoles: salesJobRoles,
      }),
    ).toMatchObject({
      supervisorRoleCode: 'SLS-SPV',
      supervisorPosition: 'Supervisor Area 01',
      supervisorName: 'Katoni',
    });

    expect(
      resolveEmployeeDirectSupervisorDetails({
        employee: salesHakim,
        employees: pool,
        jobRoles: salesJobRoles,
      }),
    ).toMatchObject({
      supervisorRoleCode: 'SLS-SPV',
      supervisorPosition: 'Supervisor Area 04',
      supervisorName: 'Haddy Pratama',
    });

    expect(
      resolveEmployeeDirectSupervisorDetails({
        employee: salesUnassigned,
        employees: pool,
        jobRoles: salesJobRoles,
      }),
    ).toMatchObject({
      supervisorRoleCode: 'SLS-SPV',
      supervisorPosition: 'Sales Supervisor',
      supervisorName: '',
      supervisorEmployee: null,
    });
  });
});

