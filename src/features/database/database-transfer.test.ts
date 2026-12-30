import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { IndexedDbEmployeeRepository } from '../../data/repositories/indexed-db-employee-repository';
import { IndexedDbKpiGeneralRepository } from '../../data/repositories/indexed-db-kpi-general-repository';
import { IndexedDbKpiRecordRepository } from '../../data/repositories/indexed-db-kpi-record-repository';
import { IndexedDbLeaveRequestRepository } from '../../data/repositories/indexed-db-leave-request-repository';
import { IndexedDbLetterNumberRegisterRepository } from '../../data/repositories/indexed-db-letter-number-register-repository';
import { IndexedDbSubmissionRepository } from '../../data/repositories/indexed-db-submission-repository';
import type { RepositoryRegistry } from '../../data/repositories/repository-contracts';
import { JsonAppSettingsRepository } from '../../data/repositories/settings-repository';
import { JsonDepartmentRepository } from '../../data/repositories/department-repository';
import { JsonJobRoleRepository } from '../../data/repositories/job-role-repository';
import { JsonKpiRepository } from '../../data/repositories/kpi-repository';
import { JsonSopRepository } from '../../data/repositories/sop-repository';
import { MemoryLocalDatabaseDriver } from '../../lib/indexed-db';
import { MemoryStorage } from '../../lib/storage';
import {
  mergeEmployeeRecords,
  parseCsvRows,
  parseDatabaseImportFile,
} from './database-transfer';
import { createLocalDatabaseService } from './local-database-service';

const ROOT_JSON_PATH = path.resolve(process.cwd(), 'database-karyawan.json');

function createTestEnvironment() {
  const db = new MemoryLocalDatabaseDriver();
  const legacyStorage = new MemoryStorage();
  const repositories: RepositoryRegistry = {
    settings: new JsonAppSettingsRepository(),
    departments: new JsonDepartmentRepository(),
    sop: new JsonSopRepository(),
    jobRoles: new JsonJobRoleRepository(),
    kpi: new JsonKpiRepository(),
    kpiGeneral: new IndexedDbKpiGeneralRepository({ db, legacyStorage }),
    kpiRecords: new IndexedDbKpiRecordRepository({ db, legacyStorage }),
    leaveRequests: new IndexedDbLeaveRequestRepository({ db, legacyStorage }),
    submissions: new IndexedDbSubmissionRepository({ db, legacyStorage }),
    employees: new IndexedDbEmployeeRepository({ db }),
    letterNumberRegisters: new IndexedDbLetterNumberRegisterRepository({
      db,
      legacyStorage,
      seedDefaults: false,
    }),
  };
  const service = createLocalDatabaseService({
    db,
    legacyStorage,
    repositories,
    now: () => new Date('2026-12-11T08:00:00.000Z'),
  });
  return { db, legacyStorage, repositories, service };
}

describe('database-transfer & local-database-service', () => {
  it('mem-parse database-karyawan.json asli maupun CSV kustom dengan delimiter ; atau , dan tanda kutip RFC-4180', () => {
    const rawRootJson = fs.readFileSync(ROOT_JSON_PATH, 'utf8');
    const parsedOriginal = parseDatabaseImportFile('database-karyawan.json', rawRootJson, {
      timestamp: '2026-12-11T00:00:00.000Z',
    });
    expect(parsedOriginal.format).toBe('employees-json');
    expect(parsedOriginal.stores.employees).toHaveLength(102);
    expect(
      parsedOriginal.stores.employees.some((e) => e.fullName === 'Jeremy Khoe'),
    ).toBe(true);

    const semicolonCsv = [
      'NO;ID KARYAWAN;NAMA;NIK;POSISI;GRADE;STATUS;TGL MASUK',
      '1;151160001;SUMIATI SULAIMAN;3175026905690004;AR STAFF;G03;TETAP;11/01/2016',
      ';;;FOOTER KOSONG;;;;',
    ].join('\n');
    const parsedSemicolon = parseDatabaseImportFile('semicolon.csv', semicolonCsv, {
      timestamp: '2026-12-11T00:00:00.000Z',
    });
    expect(parsedSemicolon.format).toBe('employees-csv');
    expect(parsedSemicolon.stores.employees).toHaveLength(1);
    expect(parsedSemicolon.stores.employees[0].fullName).toBe('Sumiati Sulaiman');

    const customCommaCsv = [
      'ID Karyawan,Nama,NIK,Posisi,Status,Detail Domisili',
      '151260888,"BUDI, SANTOSO",3171010101880001,"AR STAFF",KONTRAK,"JL. MERDEKA; NO. 10 ""BLOK A"""',
    ].join('\n');

    const { delimiter, rows } = parseCsvRows(customCommaCsv);
    expect(delimiter).toBe(',');
    expect(rows).toHaveLength(2);

    const parsedCustom = parseDatabaseImportFile('karyawan-baru.csv', customCommaCsv, {
      timestamp: '2026-12-11T00:00:00.000Z',
    });
    expect(parsedCustom.stores.employees).toHaveLength(1);
    const emp = parsedCustom.stores.employees[0];
    expect(emp.employeeCode).toBe('151260888');
    expect(emp.fullName).toBe('Budi, Santoso');
    expect(emp.fingerId).toBeUndefined();
    expect(emp.department).toBe('Finance, Accounting & Tax');
    expect(emp.employmentStatus).toBe('kontrak');
    expect(emp.domicileAddress?.detail).toBe('Jl. Merdeka; No. 10 "Blok A"');
  });

  it('menjaga seluruh kolom karyawan (termasuk alamat lengkap, koordinat, dan kontak darurat) saat ekspor lalu import CSV', async () => {
    const { repositories, service } = createTestEnvironment();
    await repositories.employees.update('emp-151160001', {
      employeeCode: '151160001',
      fingerId: '24',
      nationalId: '3175026905690004',
      taxId: '09.123.456.7-001.000',
      fullName: 'SUMIATI SULAIMAN',
      birthPlace: 'JAKARTA',
      birthDate: '1969-05-29',
      gender: 'Perempuan',
      religion: 'Kristen',
      grade: 'G04',
      educationLevel: 'S1',
      educationScore: '3.75',
      maritalStatus: 'Menikah',
      dependentsCount: 2,
      whatsappNumber: '62818818293',
      email: 'MELINGDEXTONE@GMAIL.COM',
      position: 'AR STAFF',
      department: 'Finance, Accounting & Tax',
      employmentStatus: 'tetap',
      isActive: false,
      joinDate: '2014-03-01',
      employmentStartDate: '2016-01-11',
      domicileAddress: {
        province: 'DKI Jakarta',
        city: 'JAKARTA TIMUR',
        district: 'PULOGADUNG',
        village: 'KAYU PUTIH',
        rt: '003',
        rw: '011',
        detail: 'JL BATU PANDAN SUTRA/ 12A',
        postalCode: '13210',
        sameAsKtp: true,
        coordinates: { latitude: -6.1823, longitude: 106.8901 },
      },
      emergencyContacts: [
        {
          relationship: 'Suami',
          fullName: 'BUDI SULAIMAN',
          phoneNumber: '081299988877',
        },
      ],
    });

    const exported = await service.exportEmployeesCsv();
    expect(exported.recordCount).toBe(102);
    expect(exported.content.startsWith('\uFEFF')).toBe(true);
    expect(exported.content).toContain(';NPWP;Kota NPWP;posisi;Grade;Status Kontrak;Kategori;Nomor Rekening;Gaji Pokok;Status Keaktifan;');
    expect(exported.content).toContain(';TETAP;Organic;');
    expect(exported.content).toContain(';091234567001000;');
    expect(exported.content).not.toContain('09.123.456.7-001.000');
    expect(exported.content).toContain(';62818818293;');
    expect(exported.content).toContain('Suami | BUDI SULAIMAN | 6281299988877');

    const exportedJson = await service.exportEmployeesJson();
    expect(exportedJson.content).toContain('"taxId": "091234567001000"');
    expect(exportedJson.content).not.toContain('09.123.456.7-001.000');

    const exportedFullCsv = await service.exportFullCsv();
    expect(exportedFullCsv.content).toContain('091234567001000');
    expect(exportedFullCsv.content).not.toContain('09.123.456.7-001.000');

    const exportedFullJson = await service.exportFullJson();
    expect(exportedFullJson.content).toContain('"taxId": "091234567001000"');
    expect(exportedFullJson.content).not.toContain('09.123.456.7-001.000');

    const reparsed = parseDatabaseImportFile(exported.filename, exported.content);
    expect(reparsed.format).toBe('employees-csv');
    expect(reparsed.stores.employees).toHaveLength(102);
    const osSample = reparsed.stores.employees.find((e) => e.employeeCode === '152260003');
    expect(osSample?.category).toBe('Outsourcing');
    expect(osSample?.taxIdCity).toBe('Banyuasin');
    expect(osSample?.bankAccountNumber).toBe('1120028005481');
    expect(osSample?.basicSalary).toBe(4192837);

    const sumiati = reparsed.stores.employees.find((e) => e.employeeCode === '151160001');
    expect(sumiati?.taxId).toBe('091234567001000');
    expect(sumiati?.category).toBe('Organic');
    expect(sumiati?.isActive).toBe(false);
    expect(sumiati?.joinDate).toBe('2014-03-01');
    expect(sumiati?.employmentStartDate).toBe('2016-01-11');
    expect(sumiati?.educationScore).toBe('3.75');
    expect(sumiati?.maritalStatus).toBe('Menikah');
    expect(sumiati?.dependentsCount).toBe(2);
    expect(sumiati?.domicileAddress?.postalCode).toBe('13210');
    expect(sumiati?.domicileAddress?.coordinates?.latitude).toBe(-6.1823);
    expect(sumiati?.emergencyContacts).toHaveLength(1);
    expect(sumiati?.emergencyContacts?.[0]?.fullName).toBe('Budi Sulaiman');
    expect(sumiati?.emergencyContacts?.[0]?.phoneNumber).toBe('6281299988877');
    expect(sumiati?.email).toBe('melingdextone@gmail.com');
  });

  it('mengekspor dan mengimpor ulang seluruh tabel IndexedDB dalam format JSON menyeluruh maupun CSV menyeluruh', async () => {
    const sourceEnv = createTestEnvironment();

    await sourceEnv.repositories.submissions.create({
      category: 'pakta-integritas',
      employee: {
        fullName: 'MARIA DINI PRASETIO',
        employeeNumber: '151260020',
        position: 'SPV HRGA',
        department: 'HRGA',
      },
      requestDate: '2026-12-10',
      status: 'draft',
      details: {
        typeCode: 'PAKTA_KARYAWAN',
        effectiveDate: '2026-12-10',
        statementScope: 'Kepatuhan Etika & Kerahasiaan Data',
      },
    });

    await sourceEnv.repositories.leaveRequests.create({
      employee: {
        fullName: 'KATONI',
        employeeNumber: '151160003',
        position: 'SUPERVISOR AREA 01',
        department: 'Sales',
      },
      leave: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        workingDays: 2,
        reason: 'Acara keluarga.',
      },
      requestDate: '2026-12-10',
      status: 'draft',
    });

    const defaults = await sourceEnv.repositories.kpiGeneral.getDefaults();
    await sourceEnv.repositories.kpiGeneral.saveConfig({
      generalSharePercent: 0,
      updatedBy: 'MARIA DINI PRASETIO',
      notes: 'Backup test config',
      items: defaults.items.map((item) => ({ ...item, active: false })),
    });

    await sourceEnv.repositories.kpiRecords.create({
      status: 'draft',
      roleCode: 'HRGA-SPV',
      roleSlug: 'hrga-spv',
      roleTitle: 'HRGA SPV',
      departmentCode: 'HRGA',
      departmentName: 'HRGA',
      employee: {
        fullName: 'MARIA DINI PRASETIO',
        employeeNumber: '151260020',
        evaluatorName: 'FERRY DWICAHYA KSATRIA',
        evaluatorTitle: 'Direktur',
      },
      period: {
        periodType: 'monthly',
        periodLabel: 'Desember 2026',
        evaluationDate: '2026-12-10',
      },
      composition: { generalSharePercent: 30, roleSharePercent: 70 },
      generalEntries: [
        {
          code: 'KPI-HRD-01',
          title: 'Kehadiran',
          unit: '%',
          direction: 'higher-is-better',
          frequency: 'monthly',
          weight: 100,
          dataSource: 'Absensi',
          targetValue: 95,
          actualValue: 98,
          notes: '',
        },
      ],
      roleEntries: [
        {
          code: 'KPI-HRGA-01',
          title: 'Kepatuhan Kontrak',
          unit: '%',
          direction: 'higher-is-better',
          frequency: 'monthly',
          weight: 100,
          dataSource: 'Arsip',
          targetValue: 100,
          actualValue: 100,
          notes: '',
        },
      ],
      summaryNotes: '',
    });

    await sourceEnv.repositories.letterNumberRegisters.create({
      category: 'surat-pkwt',
      letterNumber: '045/PKWT-PMPI/XII/2026',
      letterDate: '2026-12-05',
      recipientName: 'Siti Aminah',
      notes: 'Arsip register test',
    });

    const fullJson = await sourceEnv.service.exportFullJson();
    const fullCsv = await sourceEnv.service.exportFullCsv();

    // Target 1: restore from Full JSON into a fresh empty IndexedDB environment
    const targetJsonEnv = createTestEnvironment();
    const parsedJson = parseDatabaseImportFile(fullJson.filename, fullJson.content);
    expect(parsedJson.format).toBe('full-json');
    const jsonResult = await targetJsonEnv.service.applyImport(parsedJson, 'replace');
    expect(jsonResult.employeesAdded).toBe(102);
    expect(jsonResult.submissionsAdded).toBe(1);
    expect(jsonResult.kpiRecordsAdded).toBe(1);
    expect(jsonResult.leaveRequestsAdded).toBe(1);
    expect(jsonResult.letterNumberRegistersAdded).toBe(1);
    expect(jsonResult.kpiGeneralUpdated).toBe(true);

    const overviewAfterJson = await targetJsonEnv.service.getOverview();
    expect(overviewAfterJson.employeesCount).toBe(102);
    expect(overviewAfterJson.submissionsCount).toBe(1);
    expect(overviewAfterJson.kpiRecordsCount).toBe(1);
    expect(overviewAfterJson.leaveRequestsCount).toBe(1);
    expect(overviewAfterJson.letterNumberRegistersCount).toBe(1);
    expect((await targetJsonEnv.repositories.kpiGeneral.getConfig()).generalSharePercent).toBe(0);

    // Target 2: restore from Full CSV into another fresh IndexedDB environment
    const targetCsvEnv = createTestEnvironment();
    const parsedFullCsv = parseDatabaseImportFile(fullCsv.filename, fullCsv.content);
    expect(parsedFullCsv.format).toBe('full-csv');
    const csvResult = await targetCsvEnv.service.applyImport(parsedFullCsv, 'replace');
    expect(csvResult.employeesAdded).toBe(102);
    expect(csvResult.submissionsAdded).toBe(1);
    expect(csvResult.kpiRecordsAdded).toBe(1);
    expect(csvResult.leaveRequestsAdded).toBe(1);
    expect(csvResult.letterNumberRegistersAdded).toBe(1);
    expect(csvResult.kpiGeneralUpdated).toBe(true);
  });

  it('mendukung mode merge (upsert) maupun replace dan menolak konflik ID Karyawan atau NIK duplikat', async () => {
    const { repositories, service } = createTestEnvironment();
    const initial = await repositories.employees.list();
    expect(initial).toHaveLength(102);

    const csvUpdateAndAdd = [
      'ID Karyawan;Nama;NIK;Posisi;Grade;Status',
      '151160001;SUMIATI SULAIMAN UPDATED;3175026905690004;AR STAFF;G05;TETAP',
      '151260999;KARYAWAN IMPOR BARU;3171010101950999;IT STAFF;G06;KONTRAK',
    ].join('\n');

    const parsed = parseDatabaseImportFile('update-karyawan.csv', csvUpdateAndAdd);
    const mergedResult = await service.applyImport(parsed, 'merge');
    expect(mergedResult.employeesUpdated).toBe(1);
    expect(mergedResult.employeesAdded).toBe(1);

    const afterMerge = await repositories.employees.list();
    expect(afterMerge).toHaveLength(103);
    expect(afterMerge.find((e) => e.employeeCode === '151160001')?.fullName).toBe(
      'Sumiati Sulaiman Updated',
    );
    expect(afterMerge.find((e) => e.employeeCode === '151260999')?.fullName).toBe(
      'Karyawan Impor Baru',
    );

    // Duplicate ID inside incoming file throws clear error
    expect(() =>
      mergeEmployeeRecords(
        afterMerge,
        [afterMerge[0], { ...afterMerge[1], employeeCode: afterMerge[0].employeeCode }],
        'merge',
        '2026-12-11T08:00:00.000Z',
      ),
    ).toThrow(/duplikat/i);

    // Replace mode replaces store cleanly and reset restores 102 defaults
    const replaceResult = await service.applyImport(parsed, 'replace');
    expect(replaceResult.employeesAdded).toBe(2);
    expect(await repositories.employees.list()).toHaveLength(2);

    const restored = await service.resetEmployeesToDefaultCsv();
    expect(restored).toHaveLength(102);
  });
});
