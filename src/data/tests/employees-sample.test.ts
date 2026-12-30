import { describe, expect, it } from 'vitest';
import { compareDateOnly } from '../../lib/date-only';
import { isAllUpperCaseText } from '../../features/employees/employee-proper-case';
import {
  findRoleByPosition,
  resolveDirectSupervisorForPosition,
} from '../../features/organization/org-hierarchy';
import rawDepartments from '../json/departments.json';
import rawEmployees from '../json/employees.json';
import rawJobRoles from '../json/job-roles.json';
import { loadSampleEmployees } from '../repositories/local-storage-employee-repository';
import { departmentCatalogSchema } from '../schemas/department-schema';
import { employeeRecordV4Schema } from '../schemas/employee-schema';
import { jobRoleCatalogSchema } from '../schemas/job-role-schema';

describe('database-karyawan.json default employee dataset', () => {
  it('validates all 102 records against employeeRecordV4Schema with unique identifiers and valid employment periods', () => {
    const sample = loadSampleEmployees();
    expect(rawEmployees.items).toHaveLength(61);
    expect(sample).toHaveLength(102);

    const seenIds = new Set<string>();
    const seenCodes = new Set<string>();
    const seenNiks = new Set<string>();
    let kontrakCount = 0;
    let tetapCount = 0;

    for (const entry of sample) {
      const parsed = employeeRecordV4Schema.safeParse(entry);
      expect(parsed.success, `Invalid record ${entry.fullName} (${entry.employeeCode})`).toBe(true);
      if (parsed.success) {
        if (parsed.data.employmentStatus === 'tetap') {
          tetapCount += 1;
          expect(parsed.data.employmentEndDate).toBeUndefined();
        } else if (parsed.data.employmentStatus === 'kontrak') {
          kontrakCount += 1;
          if (parsed.data.employmentStartDate && parsed.data.employmentEndDate) {
            expect(
              compareDateOnly(
                parsed.data.employmentEndDate,
                parsed.data.employmentStartDate,
              ),
            ).toBeGreaterThanOrEqual(0);
          }
        }
      }
      expect(seenIds.has(entry.id)).toBe(false);
      seenIds.add(entry.id);
      if (entry.employeeCode.trim()) {
        expect(seenCodes.has(entry.employeeCode)).toBe(false);
        seenCodes.add(entry.employeeCode);
      }
      if (entry.nationalId.trim()) {
        expect(seenNiks.has(entry.nationalId)).toBe(false);
        seenNiks.add(entry.nationalId);
      }
    }

    expect(tetapCount).toBe(36);
    expect(kontrakCount).toBe(66);
    expect(sample.filter((e) => e.category === 'Organic')).toHaveLength(59);
    const outsourcing = sample.filter((e) => e.category === 'Outsourcing');
    expect(outsourcing).toHaveLength(43);
    expect(outsourcing.every((e) => (e.basicSalary ?? 0) > 0)).toBe(true);
    expect(outsourcing.every((e) => Boolean(e.ktpAddress?.province))).toBe(true);
    expect(
      employeeRecordV4Schema
        .array()
        .parse(rawEmployees.items)
        .every((e) => e.category === 'Organic'),
    ).toBe(true);
  });

  it('uses clean Proper Case instead of ALL CAPS across database-karyawan.json and employees.json', () => {
    const datasets = [
      loadSampleEmployees(),
      employeeRecordV4Schema.array().parse(rawEmployees.items),
    ];

    for (const employees of datasets) {
      for (const emp of employees) {
        expect(isAllUpperCaseText(emp.fullName), `fullName: ${emp.fullName}`).toBe(false);
        if (emp.birthPlace) {
          expect(isAllUpperCaseText(emp.birthPlace), `birthPlace: ${emp.birthPlace}`).toBe(false);
        }
        if (emp.email) {
          expect(emp.email).toBe(emp.email.toLowerCase());
        }
        if (emp.position !== 'SPV HRGA') {
          expect(isAllUpperCaseText(emp.position), `position: ${emp.position}`).toBe(false);
        }
        for (const addr of [emp.ktpAddress, emp.domicileAddress]) {
          if (!addr) continue;
          if (addr.province) {
            expect(addr.province).not.toMatch(/Daerah Khusus Ibukota|Daerah Istimewa/i);
          }
          if (addr.city) {
            expect(isAllUpperCaseText(addr.city), `city: ${addr.city}`).toBe(false);
            expect(addr.city).not.toMatch(/Administrasi/i);
          }
          if (addr.district) {
            expect(isAllUpperCaseText(addr.district), `district: ${addr.district}`).toBe(false);
          }
          if (addr.village) {
            expect(isAllUpperCaseText(addr.village), `village: ${addr.village}`).toBe(false);
          }
          if (addr.detail) {
            expect(isAllUpperCaseText(addr.detail), `detail: ${addr.detail}`).toBe(false);
          }
        }
      }
    }
  });

  it('maps every CSV employee into the 8 PMPI departments with at least one employee per department', () => {
    const departments = departmentCatalogSchema.parse(rawDepartments).items;
    const employees = loadSampleEmployees();

    const byDepartment = new Map<string, number>();
    for (const emp of employees) {
      expect(emp.department, `Karyawan ${emp.employeeCode} (${emp.position}) wajib punya departemen`).toBeTruthy();
      byDepartment.set(emp.department, (byDepartment.get(emp.department) ?? 0) + 1);
    }

    for (const dept of departments) {
      expect(
        byDepartment.get(dept.name) ?? 0,
        `Departemen "${dept.name}" harus memiliki minimal 1 karyawan`,
      ).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps supervisor role references consistent with org-hierarchy and job-roles.json', () => {
    const jobRoles = jobRoleCatalogSchema.parse(rawJobRoles).items;
    const employees = loadSampleEmployees();

    for (const emp of employees) {
      const resolution = resolveDirectSupervisorForPosition({
        positionTitle: emp.position,
        departmentName: emp.department,
        roles: jobRoles,
      });

      if (
        emp.position.toUpperCase() !== 'GENERAL MANAGER' &&
        emp.position !== 'Dislog Helper'
      ) {
        const matchedRole = findRoleByPosition(jobRoles, emp.position, emp.department);
        expect(matchedRole, `Posisi "${emp.position}" harus dikenali di struktur PMPI`).not.toBeNull();
        expect(emp.department).toBe(matchedRole?.department);
      }

      if (emp.position === 'Dislog Helper') {
        expect(emp.department).toBe('Distribution Logistic');
        expect(emp.directSupervisorRoleCode).toBe('LOG-SPV');
        expect(emp.directSupervisorPosition).toBe('Distribution Logistic SPV');
        continue;
      }

      if (resolution.status === 'top-level') {
        expect(emp.directSupervisorRoleCode).toBeUndefined();
        expect(emp.directSupervisorPosition).toBeUndefined();
      } else {
        expect(resolution.status).toBe('resolved');
        expect(emp.directSupervisorRoleCode).toBe(resolution.supervisorRoleCode ?? undefined);
        expect(emp.directSupervisorPosition).toBe(resolution.supervisorPosition ?? undefined);
      }
    }
  });

  it('keeps employmentStartDate only for 2026 contracts while copying/moving start dates to joinDate', () => {
    const datasets = [
      loadSampleEmployees(),
      employeeRecordV4Schema.array().parse(rawEmployees.items),
    ];

    for (const employees of datasets) {
      const anisa = employees.find((e) => e.fullName === 'Anisa Al-Mas');
      expect(anisa).toBeDefined();
      expect(anisa?.joinDate).toBe('2026-11-18');
      expect(anisa?.employmentStartDate).toBe('2026-11-18');

      const sumiati = employees.find((e) => e.fullName === 'Sumiati Sulaiman');
      expect(sumiati).toBeDefined();
      expect(sumiati?.joinDate).toBe('2016-01-11');
      expect(sumiati?.employmentStartDate).toBeUndefined();

      const withStartDate = employees.filter((e) => Boolean(e.employmentStartDate));
      const isMergedDataset = employees.length === 102;
      expect(withStartDate).toHaveLength(isMergedDataset ? 54 : 13);
      for (const emp of withStartDate) {
        expect(emp.employmentStartDate?.startsWith('2026-')).toBe(true);
        expect(compareDateOnly(emp.employmentStartDate!, emp.joinDate!)).toBeGreaterThanOrEqual(0);
      }

      const pre2026WithJoin = employees.filter(
        (e) => Boolean(e.joinDate) && !e.joinDate?.startsWith('2026-'),
      );
      expect(pre2026WithJoin).toHaveLength(48);
      for (const emp of pre2026WithJoin) {
        if (emp.category !== 'Outsourcing') {
          expect(emp.employmentStartDate).toBeUndefined();
        }
      }
    }

    const jeremi = loadSampleEmployees().find((e) => e.fullName === 'Jeremy Khoe');
    expect(jeremi).toBeDefined();
    expect(jeremi?.employeeCode).toBe('151260026');
    expect(jeremi?.fingerId).toBe('220');
    expect(jeremi?.position).toBe('Accounting Staff');
    expect(jeremi?.department).toBe('Finance, Accounting & Tax');
    expect(jeremi?.directSupervisorRoleCode).toBe('FAT-ACC-SPV');
    expect(jeremi?.directSupervisorPosition).toBe('Accounting SPV');

    for (const employees of datasets) {
      const ery = employees.find((e) => e.id === 'emp-151240003');
      expect(ery).toBeDefined();
      expect(ery?.fullName).toBe('Ery Rachmawati');
      expect(ery?.position).toBe('Finance, Accounting & Tax Manager');
      expect(ery?.department).toBe('Finance, Accounting & Tax');

      const financeLike = employees.filter((e) => /finance|\bfat\b/i.test(e.department));
      expect(financeLike.length).toBeGreaterThanOrEqual(11);
      for (const emp of financeLike) {
        expect(emp.department).toBe('Finance, Accounting & Tax');
      }

      const taxStaff = employees.filter((e) => e.position.trim().toLowerCase() === 'tax staff');
      expect(taxStaff.map((e) => e.id).sort()).toEqual(['emp-151250023', 'emp-151260018']);
      for (const emp of taxStaff) {
        expect(emp.directSupervisorRoleCode).toBe('FAT-MGR');
        expect(emp.directSupervisorPosition).toBe('Finance, Accounting & Tax Manager');
      }
    }
  });
});
