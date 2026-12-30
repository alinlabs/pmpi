import { describe, expect, it } from 'vitest';
import {
  LOCAL_DB_STORES,
  MemoryLocalDatabaseDriver,
} from '../../lib/indexed-db';
import { MemoryStorage } from '../../lib/storage';
import { IndexedDbEmployeeRepository } from '../repositories/indexed-db-employee-repository';
import { IndexedDbKpiGeneralRepository } from '../repositories/indexed-db-kpi-general-repository';
import { IndexedDbKpiRecordRepository } from '../repositories/indexed-db-kpi-record-repository';
import { IndexedDbLeaveRequestRepository } from '../repositories/indexed-db-leave-request-repository';
import { IndexedDbLetterNumberRegisterRepository } from '../repositories/indexed-db-letter-number-register-repository';
import { IndexedDbSubmissionRepository } from '../repositories/indexed-db-submission-repository';
import { LEAVE_REQUESTS_STORAGE_KEY } from '../repositories/local-storage-leave-request-repository';
import { SUBMISSIONS_STORAGE_KEY } from '../repositories/local-storage-submission-repository';

describe('IndexedDB per-record local persistence repositories', () => {
  it('menyimpan setiap karyawan secara individual per-record dari CSV dan mempertahankan perubahan melintasi reload', async () => {
    const db = new MemoryLocalDatabaseDriver();
    let seq = 1;
    let tick = 0;

    const firstSessionRepo = new IndexedDbEmployeeRepository({
      db,
      idGenerator: () => `custom-emp-${seq++}`,
      now: () => new Date(Date.UTC(2026, 11, 10, 4, tick++, 0)),
    });

    const initialList = await firstSessionRepo.list();
    expect(initialList).toHaveLength(102);
    expect(initialList[0].employeeCode).toBe('151160001');
    expect(initialList.some((e) => e.fullName === 'Jeremy Khoe')).toBe(true);

    // Verify stored individually in IndexedDB object store keyed by record.id
    const storedIndividual = await db.get<Record<string, unknown>>(
      LOCAL_DB_STORES.employees,
      'emp-151160001',
    );
    expect(storedIndividual?.employeeCode).toBe('151160001');
    expect(storedIndividual?.fullName).toBe('Sumiati Sulaiman');

    // Edit one specific employee
    const edited = await firstSessionRepo.update('emp-151160001', {
      employeeCode: '151160001',
      fingerId: '24-REV',
      nationalId: '3175026905690004',
      taxId: '091234567890001',
      fullName: 'Sumiati Sulaiman Revised',
      birthPlace: 'Jakarta',
      birthDate: '1969-05-29',
      gender: 'Perempuan',
      religion: 'Kristen',
      grade: 'G04',
      educationLevel: 'SMA/SMK',
      whatsappNumber: '62818818293',
      email: 'melingdextone@gmail.com',
      position: 'AR Staff',
      department: 'Finance, Accounting & Tax',
      employmentStatus: 'tetap',
      employmentStartDate: '2016-01-11',
    });
    expect(edited.fullName).toBe('Sumiati Sulaiman Revised');
    expect(edited.grade).toBe('G04');

    // Delete one seeded employee to confirm deletion persists and is NOT overwritten by CSV re-seeding
    await firstSessionRepo.delete('emp-151160003');

    // Create a brand new employee
    const created = await firstSessionRepo.create({
      employeeCode: '151260099',
      fingerId: '999',
      nationalId: '3171010101990099',
      taxId: '99.111.222.3-444.000',
      fullName: 'Karyawan Lokal Baru',
      position: 'IT Staff',
      department: 'IT',
      grade: 'G05',
      religion: 'Islam',
      employmentStatus: 'kontrak',
      employmentStartDate: '2026-12-10',
      employmentEndDate: '2027-06-10',
    });
    expect(created.id).toBe('custom-emp-1');

    // Uniqueness enforcement
    await expect(
      firstSessionRepo.create({
        employeeCode: '151260099',
        nationalId: '3171010101990888',
        fullName: 'Duplikat Kode',
        position: 'IT Staff',
        department: 'IT',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    // Simulate page reload: fresh repository instance pointing at same IndexedDB driver
    const reloadedRepo = new IndexedDbEmployeeRepository({
      db,
      now: () => new Date(Date.UTC(2026, 11, 10, 5, 0, 0)),
    });
    const afterReloadList = await reloadedRepo.list();
    expect(afterReloadList).toHaveLength(102); // 102 - 1 deleted + 1 created
    expect(afterReloadList.some((e) => e.id === 'emp-151160003')).toBe(false);

    const reloadedEdited = await reloadedRepo.getById('emp-151160001');
    expect(reloadedEdited?.fullName).toBe('Sumiati Sulaiman Revised');
    expect(reloadedEdited?.fingerId).toBe('24-REV');
    expect(reloadedEdited?.taxId).toBe('091234567890001');
    expect(reloadedEdited?.grade).toBe('G04');

    const reloadedCreated = await reloadedRepo.getById('custom-emp-1');
    expect(reloadedCreated?.fullName).toBe('Karyawan Lokal Baru');

    // Reset restores original 102 records from database-karyawan.json
    const resetList = await reloadedRepo.resetToCsvSeed();
    expect(resetList).toHaveLength(102);
    const restoredFirst = await reloadedRepo.getById('emp-151160001');
    expect(restoredFirst?.fullName).toBe('Sumiati Sulaiman');
    expect(await reloadedRepo.getById('custom-emp-1')).toBeNull();
  });

  it('memigrasikan IndexedDB lama ber-seedTag csv-data-karyawan-v1, database-karyawan-json-v1, v2, dan v3 ke v4 dan menjaga edit berikutnya', async () => {
    const db = new MemoryLocalDatabaseDriver();
    await db.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-10T00:00:00.000Z',
        recordCount: 0,
        seedTag: 'csv-data-karyawan-v1',
      },
    );

    const upgradedRepo = new IndexedDbEmployeeRepository({
      db,
      now: () => new Date('2026-12-11T07:05:00.000Z'),
    });
    const upgradedList = await upgradedRepo.list();
    expect(upgradedList).toHaveLength(102);
    expect(upgradedList.some((e) => e.fullName === 'Jeremy Khoe')).toBe(true);
    expect(upgradedList.filter((e) => e.category === 'Outsourcing')).toHaveLength(43);

    const metaAfter = await db.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(metaAfter?.seedTag).toBe('database-karyawan-json-v11');

    await upgradedRepo.delete('emp-151160003');
    const secondSessionRepo = new IndexedDbEmployeeRepository({ db });
    expect(await secondSessionRepo.list()).toHaveLength(101);

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v1 with uppercase data + 1 user edit
    const v1Db = new MemoryLocalDatabaseDriver();
    await v1Db.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-151160001',
          schemaVersion: 4,
          employeeCode: '151160001',
          nationalId: '3175026905690004',
          fullName: 'SUMIATI SULAIMAN',
          birthPlace: 'JAKARTA',
          email: 'MELINGDEXTONE@GMAIL.COM',
          position: 'AR STAFF',
          department: 'Finance, Accounting & TAX',
          ktpAddress: {
            province: '',
            city: 'JAKARTA TIMUR',
            district: 'PULOGADUNG',
            village: 'KAYU PUTIH',
            rt: '',
            rw: '',
            detail: 'JL BATU PANDAN SUTRA/ 12A, RT 03 RW 11',
            postalCode: '',
          },
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
        {
          id: 'custom-user-entry',
          schemaVersion: 4,
          employeeCode: '999999',
          nationalId: '3171010101990001',
          fullName: 'Custom Mixed Case',
          position: 'Tax Staff',
          department: 'Finance, Accounting & TAX',
          createdAt: '2026-12-11T00:00:00.000Z',
          updatedAt: '2026-12-11T00:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-10T00:00:00.000Z',
        recordCount: 2,
        seedTag: 'database-karyawan-json-v1',
      },
    );

    const v2Repo = new IndexedDbEmployeeRepository({
      db: v1Db,
      now: () => new Date('2026-12-11T08:00:00.000Z'),
    });
    const migratedRecords = await v2Repo.list();
    expect(migratedRecords).toHaveLength(45); // 2 legacy + 43 OS seed records
    const migratedSumiati = migratedRecords.find((e) => e.id === 'emp-151160001');
    expect(migratedSumiati?.fullName).toBe('Sumiati Sulaiman');
    expect(migratedSumiati?.birthPlace).toBe('Jakarta');
    expect(migratedSumiati?.email).toBe('melingdextone@gmail.com');
    expect(migratedSumiati?.position).toBe('AR Staff');
    expect(migratedSumiati?.department).toBe('Finance, Accounting & Tax');
    expect(migratedSumiati?.ktpAddress?.detail).toBe(
      'Jl. Batu Pandan Sutra/ 12A, RT 03 RW 11',
    );
    expect(migratedRecords.find((e) => e.id === 'custom-user-entry')?.fullName).toBe(
      'Custom Mixed Case',
    );
    expect(migratedRecords.find((e) => e.id === 'custom-user-entry')?.department).toBe(
      'Finance, Accounting & Tax',
    );
    const v2Meta = await v1Db.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v2Meta?.seedTag).toBe('database-karyawan-json-v11');

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v2 & v3 with legacy TAX & verbose region names
    const v2LegacyDb = new MemoryLocalDatabaseDriver();
    await v2LegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-151160001',
          schemaVersion: 4,
          employeeCode: '151160001',
          nationalId: '3175026905690004',
          fullName: 'Sumiati Sulaiman',
          position: 'AR Staff',
          department: 'Finance, Accounting & TAX',
          ktpAddress: {
            province: 'Daerah Khusus Ibukota Jakarta',
            city: 'Kota Administrasi Jakarta Utara',
            district: 'Kelapa Gading',
            village: 'Kelapa Gading Timur',
            rt: '001',
            rw: '002',
            detail: 'Jl. Boulevard No. 1',
            postalCode: '14240',
          },
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-10T00:00:00.000Z',
        recordCount: 1,
        seedTag: 'database-karyawan-json-v2',
      },
    );

    const v3Repo = new IndexedDbEmployeeRepository({
      db: v2LegacyDb,
      now: () => new Date('2026-12-11T09:00:00.000Z'),
    });
    const v3List = await v3Repo.list();
    expect(v3List[0]?.department).toBe('Finance, Accounting & Tax');
    expect(v3List[0]?.ktpAddress?.province).toBe('DKI Jakarta');
    expect(v3List[0]?.ktpAddress?.city).toBe('Jakarta Utara');
    const v3Meta = await v2LegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v3Meta?.seedTag).toBe('database-karyawan-json-v11');

    const v3RegionLegacyDb = new MemoryLocalDatabaseDriver();
    await v3RegionLegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-v3-region',
          schemaVersion: 4,
          employeeCode: '151260999',
          nationalId: '3471010101900001',
          fullName: 'Contoh Yogyakarta',
          position: 'Sales',
          department: 'Sales',
          ktpAddress: {
            province: 'Daerah Istimewa Yogyakarta',
            city: 'Kota Administrasi Jakarta Pusat',
            district: '',
            village: '',
            rt: '',
            rw: '',
            detail: '',
            postalCode: '',
          },
          domicileAddress: {
            province: 'DI Yogyakarta',
            city: 'Kabupaten Administrasi Kepulauan Seribu',
            district: '',
            village: '',
            rt: '',
            rw: '',
            detail: '',
            postalCode: '',
          },
          createdAt: '2026-12-11T00:00:00.000Z',
          updatedAt: '2026-12-11T00:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-11T00:00:00.000Z',
        recordCount: 1,
        seedTag: 'database-karyawan-json-v3',
      },
    );

    const v4Repo = new IndexedDbEmployeeRepository({
      db: v3RegionLegacyDb,
      now: () => new Date('2026-12-11T10:00:00.000Z'),
    });
    const v4List = await v4Repo.list();
    expect(v4List[0]?.ktpAddress?.province).toBe('DIY Yogyakarta');
    expect(v4List[0]?.ktpAddress?.city).toBe('Jakarta Pusat');
    expect(v4List[0]?.domicileAddress?.province).toBe('DIY Yogyakarta');
    expect(v4List[0]?.domicileAddress?.city).toBe('Kepulauan Seribu');
    const v4Meta = await v3RegionLegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v4Meta?.seedTag).toBe('database-karyawan-json-v11');

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v4 -> v5 joinDate migration
    const v4JoinLegacyDb = new MemoryLocalDatabaseDriver();
    await v4JoinLegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-151160001',
          schemaVersion: 4,
          employeeCode: '151160001',
          nationalId: '3175026905690004',
          fullName: 'Sumiati Sulaiman',
          position: 'AR Staff',
          department: 'Finance, Accounting & Tax',
          employmentStatus: 'tetap',
          employmentStartDate: '2016-01-11',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
        {
          id: 'emp-151260021',
          schemaVersion: 4,
          employeeCode: '151260021',
          nationalId: '3175084605020004',
          fullName: 'Anisa Al-Mas',
          position: 'Admin',
          department: 'Sales',
          employmentStatus: 'kontrak',
          employmentStartDate: '2026-11-18',
          employmentEndDate: '2027-05-17',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-11T00:00:00.000Z',
        recordCount: 2,
        seedTag: 'database-karyawan-json-v4',
      },
    );

    const v5Repo = new IndexedDbEmployeeRepository({
      db: v4JoinLegacyDb,
      now: () => new Date('2026-12-11T12:00:00.000Z'),
    });
    const v5List = await v5Repo.list();
    const migratedPre2026 = v5List.find((e) => e.id === 'emp-151160001');
    expect(migratedPre2026?.joinDate).toBe('2016-01-11');
    expect(migratedPre2026?.employmentStartDate).toBeUndefined();
    const migrated2026 = v5List.find((e) => e.id === 'emp-151260021');
    expect(migrated2026?.joinDate).toBe('2026-11-18');
    expect(migrated2026?.employmentStartDate).toBe('2026-11-18');
    const v5Meta = await v4JoinLegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v5Meta?.seedTag).toBe('database-karyawan-json-v11');

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v5 -> v9 Jeremy Khoe update
    const v5LegacyDb = new MemoryLocalDatabaseDriver();
    await v5LegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: '86ad0933-d878-4818-a050-69de84e6b37a',
          schemaVersion: 4,
          employeeCode: '',
          nationalId: '3172030603980009',
          taxId: '3172030603980009',
          fullName: 'Jeremi Khoe',
          position: 'Tax Staff',
          department: 'Finance, Accounting & Tax',
          employmentStatus: 'kontrak',
          employmentEndDate: '2027-06-13',
          directSupervisorRoleCode: 'FAT-TAX-SPV',
          directSupervisorPosition: 'Tax SPV',
          createdAt: '2026-12-11T06:42:38.209Z',
          updatedAt: '2026-12-11T06:45:22.726Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-11T06:45:22.726Z',
        recordCount: 1,
        seedTag: 'database-karyawan-json-v5',
      },
    );

    const v6Repo = new IndexedDbEmployeeRepository({
      db: v5LegacyDb,
      now: () => new Date('2026-12-17T06:35:00.000Z'),
    });
    const v6List = await v6Repo.list();
    expect(v6List[0]?.fullName).toBe('Jeremy Khoe');
    expect(v6List[0]?.employeeCode).toBe('151260026');
    expect(v6List[0]?.fingerId).toBe('220');
    expect(v6List[0]?.position).toBe('Accounting Staff');
    expect(v6List[0]?.directSupervisorRoleCode).toBe('FAT-ACC-SPV');
    expect(v6List[0]?.directSupervisorPosition).toBe('Accounting SPV');
    const v6Meta = await v5LegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v6Meta?.seedTag).toBe('database-karyawan-json-v11');

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v6 -> v7 Ery & Finance department migration
    const v6LegacyDb = new MemoryLocalDatabaseDriver();
    await v6LegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-151240003',
          schemaVersion: 4,
          employeeCode: '151240003',
          nationalId: '332208454940001',
          fullName: 'Ery Rachmawati',
          position: 'Finance and Accounting Manager',
          department: 'Finance, Accounting & Tax',
          directSupervisorRoleCode: 'DIR-DIR',
          directSupervisorPosition: 'Direktur',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
        {
          id: 'emp-custom-fin',
          schemaVersion: 4,
          employeeCode: '151269991',
          nationalId: '3171010101950009',
          fullName: 'Contoh Finance',
          position: 'Tax Staff',
          department: 'Finance',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-17T06:35:00.000Z',
        recordCount: 2,
        seedTag: 'database-karyawan-json-v6',
      },
    );

    const v7Repo = new IndexedDbEmployeeRepository({
      db: v6LegacyDb,
      now: () => new Date('2026-12-17T08:00:00.000Z'),
    });
    const v7List = await v7Repo.list();
    const migratedEry = v7List.find((e) => e.id === 'emp-151240003');
    expect(migratedEry?.position).toBe('Finance, Accounting & Tax Manager');
    expect(migratedEry?.department).toBe('Finance, Accounting & Tax');
    expect(v7List.find((e) => e.id === 'emp-custom-fin')?.department).toBe(
      'Finance, Accounting & Tax',
    );
    const v7Meta = await v6LegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v7Meta?.seedTag).toBe('database-karyawan-json-v11');

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v7 -> v8 Tax Staff & FAT Manager supervisor migration
    const v7LegacyDb = new MemoryLocalDatabaseDriver();
    await v7LegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-151250023',
          schemaVersion: 4,
          employeeCode: '151250023',
          nationalId: '3172014101970001',
          fullName: 'Deysi Fahrasandi',
          position: 'Tax Staff',
          department: 'Finance, Accounting & Tax',
          directSupervisorRoleCode: 'FAT-TAX-SPV',
          directSupervisorPosition: 'Tax SPV',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
        {
          id: 'emp-151160004',
          schemaVersion: 4,
          employeeCode: '151160004',
          nationalId: '3172014101910002',
          fullName: 'Olivia Selvarany',
          position: 'Finance SPV',
          department: 'Finance, Accounting & Tax',
          directSupervisorRoleCode: 'FAT-MGR',
          directSupervisorPosition: 'Finance Manager',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-17T08:00:00.000Z',
        recordCount: 2,
        seedTag: 'database-karyawan-json-v7',
      },
    );

    const v8Repo = new IndexedDbEmployeeRepository({
      db: v7LegacyDb,
      now: () => new Date('2026-12-17T09:00:00.000Z'),
    });
    const v8List = await v8Repo.list();
    const migratedDeysi = v8List.find((e) => e.id === 'emp-151250023');
    expect(migratedDeysi?.directSupervisorRoleCode).toBe('FAT-MGR');
    expect(migratedDeysi?.directSupervisorPosition).toBe('Finance, Accounting & Tax Manager');
    const migratedOlivia = v8List.find((e) => e.id === 'emp-151160004');
    expect(migratedOlivia?.directSupervisorRoleCode).toBe('FAT-MGR');
    expect(migratedOlivia?.directSupervisorPosition).toBe('Finance, Accounting & Tax Manager');
    const v8Meta = await v7LegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v8Meta?.seedTag).toBe('database-karyawan-json-v11');

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v8 -> v9 Jeremy Khoe spelling correction
    const v8LegacyDb = new MemoryLocalDatabaseDriver();
    await v8LegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-151260026',
          schemaVersion: 4,
          employeeCode: '151260026',
          fingerId: '220',
          nationalId: '3172030603980009',
          fullName: 'Jeremi Khoe',
          position: 'Accounting Staff',
          department: 'Finance, Accounting & Tax',
          directSupervisorRoleCode: 'FAT-ACC-SPV',
          directSupervisorPosition: 'Accounting SPV',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-17T09:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-17T09:00:00.000Z',
        recordCount: 1,
        seedTag: 'database-karyawan-json-v8',
      },
    );

    const v9Repo = new IndexedDbEmployeeRepository({
      db: v8LegacyDb,
      now: () => new Date('2026-12-28T00:00:00.000Z'),
    });
    const v9List = await v9Repo.list();
    expect(v9List[0]?.fullName).toBe('Jeremy Khoe');
    const v9Meta = await v8LegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v9Meta?.seedTag).toBe('database-karyawan-json-v11');

    // Simulate existing browser IndexedDB seeded under database-karyawan-json-v9 -> v10 category backfill
    const v9LegacyDb = new MemoryLocalDatabaseDriver();
    await v9LegacyDb.replaceAllWithMeta(
      LOCAL_DB_STORES.employees,
      [
        {
          id: 'emp-v9-default',
          schemaVersion: 4,
          employeeCode: '151260030',
          nationalId: '3172030603980030',
          fullName: 'Karyawan Tanpa Kategori',
          position: 'Accounting Staff',
          department: 'Finance, Accounting & Tax',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-28T00:00:00.000Z',
        },
        {
          id: 'emp-v9-custom',
          schemaVersion: 4,
          employeeCode: '151260031',
          nationalId: '3172030603980031',
          fullName: 'Karyawan Kategori Kustom',
          position: 'Accounting Staff',
          department: 'Finance, Accounting & Tax',
          category: 'Outsource',
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-28T00:00:00.000Z',
        },
      ],
      {
        key: 'employees:meta',
        schemaVersion: 4,
        updatedAt: '2026-12-28T00:00:00.000Z',
        recordCount: 2,
        seedTag: 'database-karyawan-json-v9',
      },
    );

    const v10Repo = new IndexedDbEmployeeRepository({
      db: v9LegacyDb,
      now: () => new Date('2026-12-29T00:00:00.000Z'),
    });
    const v10List = await v10Repo.list();
    expect(v10List.find((e) => e.id === 'emp-v9-default')?.category).toBe('Organic');
    expect(v10List.find((e) => e.id === 'emp-v9-custom')?.category).toBe('Outsource');
    const v10Meta = await v9LegacyDb.get<{ seedTag?: string }>(
      LOCAL_DB_STORES.meta,
      'employees:meta',
    );
    expect(v10Meta?.seedTag).toBe('database-karyawan-json-v11');
  });

  it('mendukung CRUD per-record dan migrasi legacy localStorage pada submission, KPI, dan pengajuan cuti di IndexedDB', async () => {
    const db = new MemoryLocalDatabaseDriver();
    const legacyStorage = new MemoryStorage();

    legacyStorage.setItem(
      SUBMISSIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy-sub-1',
          documentNumber: 'PMPI-PKWT-20261209-001',
          schemaVersion: 3,
          category: 'surat-pkwt',
          employee: {
            fullName: 'SUMIATI SULAIMAN',
            employeeNumber: '151160001',
            position: 'AR STAFF',
            department: 'Finance, Accounting & TAX',
          },
          details: {
            typeCode: 'PKWT_BARU',
            startDate: '2026-12-09',
            endDate: '2027-06-08',
          },
          requestDate: '2026-12-09',
          status: 'draft',
          createdAt: '2026-12-09T01:00:00.000Z',
          updatedAt: '2026-12-09T01:00:00.000Z',
        },
      ]),
    );
    legacyStorage.setItem(
      LEAVE_REQUESTS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy-cuti-1',
          documentNumber: 'PMPI-CUTI-20261209-001',
          schemaVersion: 1,
          employee: {
            fullName: 'KATONI',
            employeeNumber: '151160003',
            position: 'SUPERVISOR AREA 01',
            department: 'Sales',
          },
          leave: {
            typeCode: 'CUTI_TAHUNAN',
            startDate: '2026-12-15',
            endDate: '2026-12-16',
            workingDays: 2,
            reason: 'Keperluan keluarga.',
          },
          requestDate: '2026-12-09',
          status: 'draft',
          createdAt: '2026-12-09T02:00:00.000Z',
          updatedAt: '2026-12-09T02:00:00.000Z',
        },
      ]),
    );

    const subRepo = new IndexedDbSubmissionRepository({
      db,
      legacyStorage,
      idGenerator: () => 'sub-new-1',
      now: () => new Date('2026-12-10T08:00:00.000Z'),
    });
    const migratedSubs = await subRepo.list();
    expect(migratedSubs).toHaveLength(1);
    expect(migratedSubs[0].id).toBe('legacy-sub-1');
    expect(migratedSubs[0].employee.department).toBe('Finance, Accounting & Tax');

    const createdSub = await subRepo.create({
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
    expect(createdSub.id).toBe('sub-new-1');

    const updatedSub = await subRepo.updateDraft(createdSub.id, {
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
        statementScope: 'Kepatuhan Etika, Kerahasiaan Data & Aset',
      },
    });
    expect(updatedSub.category).toBe('pakta-integritas');
    if (updatedSub.category === 'pakta-integritas') {
      expect(updatedSub.details.statementScope).toBe('Kepatuhan Etika, Kerahasiaan Data & Aset');
    }

    const leaveRepo = new IndexedDbLeaveRequestRepository({
      db,
      legacyStorage,
      idGenerator: () => 'leave-new-1',
      now: () => new Date('2026-12-10T09:00:00.000Z'),
    });
    expect(await leaveRepo.list()).toHaveLength(1);
    const createdLeave = await leaveRepo.create({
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
        reason: 'Acara keluarga tahunan.',
      },
      requestDate: '2026-12-10',
      status: 'draft',
    });
    expect(createdLeave.id).toBe('leave-new-1');
    await leaveRepo.deleteDraft('legacy-cuti-1');
    expect((await leaveRepo.list()).map((l) => l.id)).toEqual(['leave-new-1']);

    const kpiGeneralRepo = new IndexedDbKpiGeneralRepository({
      db,
      legacyStorage,
      now: () => new Date('2026-12-10T10:00:00.000Z'),
    });
    const defaults = await kpiGeneralRepo.getDefaults();
    expect(defaults.generalSharePercent).toBeGreaterThan(0);
    const savedConfig = await kpiGeneralRepo.saveConfig({
      generalSharePercent: 0,
      updatedBy: 'MARIA DINI PRASETIO',
      notes: 'Uji simpan konfigurasi KPI Umum di IndexedDB',
      items: defaults.items.map((item) => ({ ...item, active: false })),
    });
    expect(savedConfig.generalSharePercent).toBe(0);

    const kpiRecordRepo = new IndexedDbKpiRecordRepository({
      db,
      legacyStorage,
      idGenerator: () => 'kpi-1',
      now: () => new Date('2026-12-10T11:00:00.000Z'),
    });
    const kpiCreated = await kpiRecordRepo.create({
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
          actualValue: 96,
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
    expect(kpiCreated.id).toBe('kpi-1');

    // Fresh repository instances sharing same MemoryLocalDatabaseDriver see all changes
    const reloadedSubRepo = new IndexedDbSubmissionRepository({ db, legacyStorage });
    expect(await reloadedSubRepo.getById(createdSub.id)).not.toBeNull();
    const reloadedKpiGeneral = new IndexedDbKpiGeneralRepository({ db, legacyStorage });
    expect((await reloadedKpiGeneral.getConfig()).generalSharePercent).toBe(0);
    const reloadedKpiRecords = new IndexedDbKpiRecordRepository({ db, legacyStorage });
    expect(await reloadedKpiRecords.getById('kpi-1')).not.toBeNull();
  });

  it('menyimpan register nomor surat di IndexedDB dan melanjutkan nomor otomatis saat membuat PKWT baru', async () => {
    const db = new MemoryLocalDatabaseDriver();
    const legacyStorage = new MemoryStorage();
    let regSeq = 1;
    let subSeq = 1;

    const registerRepo = new IndexedDbLetterNumberRegisterRepository({
      db,
      legacyStorage,
      idGenerator: () => `reg-${regSeq++}`,
      now: () => new Date('2026-12-10T08:00:00.000Z'),
      seedDefaults: false,
    });

    const bulkResult = await registerRepo.bulkCreate([
      {
        category: 'surat-pkwt',
        letterNumber: '044/PKWT-PMPI/XI/2026',
        letterDate: '2026-11-12',
        recipientName: 'Budi Santoso',
      },
      {
        category: 'surat-pkwt',
        letterNumber: '045/PKWT-PMPI/XII/2026',
        letterDate: '2026-12-05',
        recipientName: 'Siti Aminah',
      },
      {
        category: 'surat-pkwt',
        letterNumber: '045/PKWT-PMPI/XII/2026',
      },
    ]);

    expect(bulkResult.created).toHaveLength(2);
    expect(bulkResult.skippedDuplicates).toBe(1);

    const subRepo = new IndexedDbSubmissionRepository({
      db,
      legacyStorage,
      idGenerator: () => `sub-pkwt-${subSeq++}`,
      now: () => new Date('2026-12-11T08:00:00.000Z'),
      listRegisterEntries: () => registerRepo.list(),
    });

    const createdPkwt = await subRepo.create({
      category: 'surat-pkwt',
      employee: {
        fullName: 'Rina Kusuma',
        employeeNumber: '151260001',
        position: 'Staf Operasional',
        department: 'Operasional',
      },
      requestDate: '2026-12-11',
      status: 'submitted-locally',
      details: {
        typeCode: 'PKWT_BARU',
        startDate: '2026-12-11',
        endDate: '2027-06-10',
      },
    });

    expect(createdPkwt.category).toBe('surat-pkwt');
    if (createdPkwt.category === 'surat-pkwt') {
      expect(createdPkwt.details.contractNumber).toBe('046/PKWT-PMPI/XII/2026');
    }

    // Update & delete register entry persists across reload
    const updated = await registerRepo.update(bulkResult.created[0].id, {
      category: 'surat-pkwt',
      letterNumber: '044/PKWT-PMPI/XI/2026',
      recipientName: 'Budi Santoso Revised',
      notes: 'Diperbarui',
    });
    expect(updated.recipientName).toBe('Budi Santoso Revised');

    await registerRepo.delete(bulkResult.created[1].id);
    const reloadedRegister = new IndexedDbLetterNumberRegisterRepository({
      db,
      legacyStorage,
      seedDefaults: false,
    });
    const listAfterReload = await reloadedRegister.list();
    expect(listAfterReload).toHaveLength(1);
    expect(listAfterReload[0].recipientName).toBe('Budi Santoso Revised');
  });

  it('memuat 285 arsip nomor surat dari 7 CSV sekali saja dan menjaga penghapusan tetap bertahan setelah reload', async () => {
    const db = new MemoryLocalDatabaseDriver();
    const legacyStorage = new MemoryStorage();

    const repo = new IndexedDbLetterNumberRegisterRepository({ db, legacyStorage });
    const seededList = await repo.list();
    expect(seededList).toHaveLength(285);
    expect(await repo.listByBook('pkwt')).toHaveLength(102);
    expect(await repo.listByBook('perjanjian-kerja')).toHaveLength(59);
    expect(await repo.listByBook('paklaring')).toHaveLength(72);
    expect(await repo.listByBook('sk')).toHaveLength(3);
    expect(await repo.listByBook('sp')).toHaveLength(36);
    expect(await repo.listByBook('st')).toHaveLength(11);
    expect(await repo.listByBook('umum')).toHaveLength(2);

    // Delete 1 entry and ensure reloading repository does NOT re-seed the deleted row
    await repo.delete(seededList[0].id);
    const reloaded = new IndexedDbLetterNumberRegisterRepository({ db, legacyStorage });
    const afterReload = await reloaded.list();
    expect(afterReload).toHaveLength(284);
  });
});
