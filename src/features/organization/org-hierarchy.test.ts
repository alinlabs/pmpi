import { describe, expect, it } from 'vitest';
import rawDepartments from '../../data/json/departments.json';
import rawJobRoles from '../../data/json/job-roles.json';
import { departmentCatalogSchema } from '../../data/schemas/department-schema';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import { jobRoleCatalogSchema } from '../../data/schemas/job-role-schema';
import {
  buildDepartmentOrgTree,
  buildOrgTree,
  flattenOrgTree,
  listDirectSubordinateRoles,
  resolveDirectSupervisorForPosition,
} from './org-hierarchy';

const departments = departmentCatalogSchema.parse(rawDepartments).items;
const jobRoles = jobRoleCatalogSchema.parse(rawJobRoles).items;

const SAMPLE_EMPLOYEES: EmployeeRecord[] = [
  {
    id: 'emp-hrga-spv',
    schemaVersion: 2,
    employeeCode: 'PMPI-003',
    nationalId: '3273011205900003',
    fullName: 'Rina Kusuma',
    birthPlace: 'Jakarta',
    birthDate: '1990-05-12',
    position: 'HRGA SPV',
    department: 'HRGA',
    createdAt: '2026-12-10T01:00:00.000Z',
    updatedAt: '2026-12-10T01:00:00.000Z',
    ktpAddress: {
      province: 'DKI Jakarta',
      city: 'Jakarta Selatan',
      district: 'Tebet',
      village: 'Tebet Barat',
      rt: '001',
      rw: '002',
      detail: 'Jl. Tebet Raya No. 10',
      postalCode: '12810',
    },
    domicileAddress: {
      province: 'DKI Jakarta',
      city: 'Jakarta Selatan',
      district: 'Tebet',
      village: 'Tebet Barat',
      rt: '001',
      rw: '002',
      detail: 'Jl. Tebet Raya No. 10',
      postalCode: '12810',
      sameAsKtp: true,
      coordinates: { latitude: -6.23, longitude: 106.85 },
    },
  },
  {
    id: 'emp-fin-mgr',
    schemaVersion: 2,
    employeeCode: 'PMPI-010',
    nationalId: '3273011205880010',
    fullName: 'Hendra Wijaya',
    birthPlace: 'Bandung',
    birthDate: '1988-05-12',
    position: 'Finance Manager',
    department: 'Finance, Accounting & Tax',
    createdAt: '2026-12-10T01:00:00.000Z',
    updatedAt: '2026-12-10T01:00:00.000Z',
    ktpAddress: {
      province: 'Jawa Barat',
      city: 'Kota Bandung',
      district: 'Coblong',
      village: 'Dago',
      rt: '002',
      rw: '003',
      detail: 'Jl. Ir. H. Juanda No. 18',
      postalCode: '40135',
    },
    domicileAddress: {
      province: 'Jawa Barat',
      city: 'Kota Bandung',
      district: 'Coblong',
      village: 'Dago',
      rt: '002',
      rw: '003',
      detail: 'Jl. Ir. H. Juanda No. 18',
      postalCode: '40135',
      sameAsKtp: true,
      coordinates: { latitude: -6.88, longitude: 107.61 },
    },
  },
];

describe('org-hierarchy (Struktur Organisasi PMPI)', () => {
  it('memuat 8 departemen dan 41 posisi dalam satu pohon hirarki berakar Direktur', () => {
    expect(departments).toHaveLength(8);
    expect(jobRoles).toHaveLength(41);

    const tree = buildOrgTree(departments, jobRoles);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.role.code).toBe('DIR-DIR');
    expect(tree[0]?.role.title).toBe('Direktur');

    const flat = flattenOrgTree(tree);
    expect(flat).toHaveLength(41);
  });

  it('menghubungkan seluruh jalur atasan langsung sesuai ketentuan struktur PMPI', () => {
    const expectedSupervisorByRoleTitle: Array<[string, string | null]> = [
      ['Direktur', null],
      ['Personal Assistant', 'Direktur'],
      ['HRGA SPV', 'Direktur'],
      ['HR Personnel Staff', 'HRGA SPV'],
      ['GA Staff', 'HRGA SPV'],
      ['Driver', 'HRGA SPV'],
      ['Janitor Helper', 'HRGA SPV'],
      ['Recruitment', 'HRGA SPV'],
      ['Legal SPV', 'Direktur'],
      ['Finance Manager', 'Direktur'],
      ['Admin FAT', 'Finance, Accounting & Tax Manager'],
      ['Finance SPV', 'Finance, Accounting & Tax Manager'],
      ['Account Receivable Staff', 'Finance SPV'],
      ['Account Payable Staff', 'Finance SPV'],
      ['Accounting SPV', 'Finance, Accounting & Tax Manager'],
      ['Accounting Staff', 'Accounting SPV'],
      ['Tax SPV', 'Finance, Accounting & Tax Manager'],
      ['Tax Staff', 'Finance, Accounting & Tax Manager'],
      ['Distribution Logistic Manager', 'Direktur'],
      ['Distribution Logistic SPV', 'Distribution Logistic Manager'],
      ['Distribution Logistic Staff', 'Distribution Logistic SPV'],
      ['Truck Driver', 'Distribution Logistic SPV'],
      ['Helper', 'Distribution Logistic SPV'],
      ['Checker', 'Distribution Logistic SPV'],
      ['IT SPV', 'Direktur'],
      ['IT Staff', 'IT SPV'],
      ['IT Development', 'IT SPV'],
      ['Operation Manager', 'Direktur'],
      ['Admin Operation', 'Operation Manager'],
      ['E-Commerce Helper', 'Operation Manager'],
      ['Operation SPV', 'Operation Manager'],
      ['Admin Return', 'Operation SPV'],
      ['Admin E-Commerce', 'Operation SPV'],
      ['Admin Sales Modern Outlet', 'Operation SPV'],
      ['Admin Sales Taking Order', 'Operation SPV'],
      ['National Sales Manager', 'Direktur'],
      ['Sales Manager', 'National Sales Manager'],
      ['Sales Supervisor', 'Sales Manager'],
      ['Sales', 'Sales Supervisor'],
      ['Sales Modern Outlet SPV', 'National Sales Manager'],
      ['Sales Modern Outlet', 'Sales Modern Outlet SPV'],
    ];

    for (const [roleTitle, expectedSupervisor] of expectedSupervisorByRoleTitle) {
      const resolution = resolveDirectSupervisorForPosition({
        positionTitle: roleTitle,
        roles: jobRoles,
      });

      if (expectedSupervisor === null) {
        expect(resolution.status).toBe('top-level');
        expect(resolution.supervisorPosition).toBeNull();
      } else {
        expect(resolution.status).toBe('resolved');
        expect(resolution.supervisorPosition).toBe(expectedSupervisor);
      }
    }
  });

  it('mengenali karyawan pemegang jabatan atasan langsung dari database karyawan dan menangani posisi manual', () => {
    const hrStaffResolution = resolveDirectSupervisorForPosition({
      positionTitle: 'HR Personnel Staff',
      departmentName: 'HRGA',
      roles: jobRoles,
      employees: SAMPLE_EMPLOYEES,
    });
    expect(hrStaffResolution.status).toBe('resolved');
    expect(hrStaffResolution.supervisorRoleCode).toBe('HRGA-SPV');
    expect(hrStaffResolution.supervisorPosition).toBe('HRGA SPV');
    expect(hrStaffResolution.assignedSupervisors.map((e) => e.fullName)).toEqual([
      'Rina Kusuma',
    ]);

    const adminFatResolution = resolveDirectSupervisorForPosition({
      positionTitle: 'Admin FAT',
      departmentName: 'Finance, Accounting & Tax',
      roles: jobRoles,
      employees: SAMPLE_EMPLOYEES,
    });
    expect(adminFatResolution.supervisorPosition).toBe('Finance, Accounting & Tax Manager');
    expect(adminFatResolution.assignedSupervisors.map((e) => e.fullName)).toEqual([
      'Hendra Wijaya',
    ]);

    const unmapped = resolveDirectSupervisorForPosition({
      positionTitle: 'Konsultan Eksternal',
      roles: jobRoles,
      employees: SAMPLE_EMPLOYEES,
    });
    expect(unmapped.status).toBe('unmapped');
    expect(unmapped.supervisorPosition).toBeNull();
  });

  it('membangun pohon hirarki internal per departemen dengan akurat', () => {
    const fatDept = departments.find((d) => d.code === 'FAT');
    expect(fatDept).toBeDefined();
    if (!fatDept) return;

    const fatTree = buildDepartmentOrgTree(fatDept, jobRoles);
    expect(fatTree).toHaveLength(1);
    expect(fatTree[0]?.role.code).toBe('FAT-MGR');
    expect(fatTree[0]?.parentRole?.code).toBe('DIR-DIR');
    expect(fatTree[0]?.children.map((c) => c.role.code)).toEqual([
      'FAT-ADM',
      'FAT-FIN-SPV',
      'FAT-ACC-SPV',
      'FAT-TAX-SPV',
      'FAT-TAX',
    ]);

    const opsSubordinates = listDirectSubordinateRoles('OPS-MGR', jobRoles);
    expect(opsSubordinates.map((r) => r.code)).toEqual(['OPS-ADM', 'OPS-ECH', 'OPS-SPV']);
  });

  it('mengenali alias jabatan dari CSV termasuk Supervisor Area dan Sales Regional', () => {
    const csvPositionChecks: Array<[string, string, string]> = [
      ['AR STAFF', 'Account Receivable Staff', 'Finance SPV'],
      ['SPV HRGA', 'HRGA SPV', 'Direktur'],
      ['FINANCE AND ACCOUNTING MANAGER', 'Finance, Accounting & Tax Manager', 'Direktur'],
      ['Finance, Accounting & Tax Manager', 'Finance, Accounting & Tax Manager', 'Direktur'],
      ['FINANCE, ACCOUNTING & TAX MANAGER', 'Finance, Accounting & Tax Manager', 'Direktur'],
      ['F.A.T Manager', 'Finance, Accounting & Tax Manager', 'Direktur'],
      ['ADMIN FINANCE ACCOUNTING TAX', 'Admin FAT', 'Finance, Accounting & Tax Manager'],
      ['AP AND CASHIER STAFF', 'Account Payable Staff', 'Finance SPV'],
      ['DISLOG HELPER', 'Helper', 'Distribution Logistic SPV'],
      ['IT SUPERVISOR', 'IT SPV', 'Direktur'],
      ['IT DEVELOPMENT STAFF', 'IT Development', 'IT SPV'],
      ['OPERATIONS MANAGER', 'Operation Manager', 'Direktur'],
      ['OPERATION STAFF', 'Admin Operation', 'Operation Manager'],
      ['ADMIN SALES MO', 'Admin Sales Modern Outlet', 'Operation SPV'],
      ['NASIONAL SALES MANAGER', 'National Sales Manager', 'Direktur'],
      ['SUPERVISOR AREA 01', 'Sales Supervisor', 'Sales Manager'],
      ['SALES CIREBON BARAT', 'Sales', 'Sales Supervisor'],
      ['MODERN OUTLET STAFF', 'Sales Modern Outlet', 'Sales Modern Outlet SPV'],
    ];

    for (const [csvTitle, canonicalTitle, expectedSupervisor] of csvPositionChecks) {
      const resolution = resolveDirectSupervisorForPosition({
        positionTitle: csvTitle,
        roles: jobRoles,
      });
      expect(resolution.status).toBe('resolved');
      expect(resolution.matchedRole?.title).toBe(canonicalTitle);
      expect(resolution.supervisorPosition).toBe(expectedSupervisor);
    }

    const gmResolution = resolveDirectSupervisorForPosition({
      positionTitle: 'GENERAL MANAGER',
      departmentName: 'Direksi',
      roles: jobRoles,
    });
    expect(gmResolution.status).toBe('resolved');
    expect(gmResolution.supervisorRoleCode).toBe('DIR-DIR');
    expect(gmResolution.supervisorPosition).toBe('Direktur');
  });

  it('memecah Sales Manager menjadi 6 SPV spesifik beserta masing-masing Sales di bawahnya saat data karyawan diberikan', () => {
    const spvRecords: EmployeeRecord[] = [
      { ...SAMPLE_EMPLOYEES[0], id: 'emp-151160003', employeeCode: '151160003', fullName: 'Katoni', position: 'Supervisor Area 01', department: 'Sales', isActive: true },
      { ...SAMPLE_EMPLOYEES[0], id: 'emp-151190003', employeeCode: '151190003', fullName: 'Haddy Pratama', position: 'Supervisor Area 04', department: 'Sales', isActive: true },
      { ...SAMPLE_EMPLOYEES[0], id: 'emp-151250008', employeeCode: '151250008', fullName: 'Sevtian Maulana', position: 'Supervisor Area 01', department: 'Sales', isActive: true },
      { ...SAMPLE_EMPLOYEES[0], id: 'emp-151250015', employeeCode: '151250015', fullName: 'Hasan Maulana', position: 'Supervisor Area 05', department: 'Sales', isActive: true },
      { ...SAMPLE_EMPLOYEES[0], id: 'emp-151250021', employeeCode: '151250021', fullName: 'Muhammad Aldy Purnama R', position: 'Supervisor Area 03', department: 'Sales', isActive: true },
      { ...SAMPLE_EMPLOYEES[0], id: 'emp-151250024', employeeCode: '151250024', fullName: 'Arther Abneer Kasenda', position: 'Supervisor Area 02', department: 'Sales', isActive: true },
    ];
    const salesRecords: EmployeeRecord[] = [
      {
        ...SAMPLE_EMPLOYEES[0],
        id: 'emp-151160005',
        employeeCode: '151160005',
        fullName: 'Carsim',
        position: 'Sales Cirebon Barat',
        department: 'Sales',
        directSupervisorEmployeeId: 'emp-151160003',
        directSupervisorEmployeeCode: '151160003',
        directSupervisorName: 'Katoni',
        isActive: true,
      },
      {
        ...SAMPLE_EMPLOYEES[0],
        id: 'emp-151190001',
        employeeCode: '151190001',
        fullName: 'Abdul Hakim',
        position: 'Sales Serang',
        department: 'Sales',
        directSupervisorEmployeeId: 'emp-151190003',
        directSupervisorEmployeeCode: '151190003',
        directSupervisorName: 'Haddy Pratama',
        isActive: true,
      },
    ];

    const tree = buildOrgTree(departments, jobRoles, [...spvRecords, ...salesRecords]);
    const slsMgrNode = flattenOrgTree(tree).find((node) => node.role.code === 'SLS-MGR');
    expect(slsMgrNode).toBeDefined();

    const spvBranches = slsMgrNode?.children.filter((c) => c.role.code === 'SLS-SPV') ?? [];
    expect(spvBranches).toHaveLength(6);

    const katoniBranch = spvBranches.find((c) => c.person?.employeeCode === '151160003');
    expect(katoniBranch?.displayTitle).toBe('Katoni');
    expect(katoniBranch?.children.map((s) => s.person?.fullName)).toEqual(['Carsim']);

    const haddyBranch = spvBranches.find((c) => c.person?.employeeCode === '151190003');
    expect(haddyBranch?.displayTitle).toBe('Haddy Pratama');
    expect(haddyBranch?.children.map((s) => s.person?.fullName)).toEqual(['Abdul Hakim']);

    const artherBranch = spvBranches.find((c) => c.person?.employeeCode === '151250024');
    expect(artherBranch?.children).toHaveLength(0);

    const salesDept = departments.find((d) => d.code === 'SLS');
    expect(salesDept).toBeDefined();
    if (salesDept) {
      const deptTree = buildDepartmentOrgTree(salesDept, jobRoles, [...spvRecords, ...salesRecords]);
      const deptMgr = deptTree[0]?.children.find((c) => c.role.code === 'SLS-MGR');
      expect(deptMgr?.children.filter((c) => c.role.code === 'SLS-SPV')).toHaveLength(6);
    }
  });
});
