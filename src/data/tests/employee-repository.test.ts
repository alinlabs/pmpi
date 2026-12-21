import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../../lib/storage';
import {
  EMPLOYEES_STORAGE_KEY,
  EMPLOYEES_STORAGE_META_KEY,
  LocalStorageEmployeeRepository,
} from '../repositories/local-storage-employee-repository';
import { StorageRepositoryError } from '../repositories/repository-contracts';

const sampleKtpAddress = {
  provinceCode: '32',
  province: 'Jawa Barat',
  cityCode: '3273',
  city: 'Kota Bandung',
  districtCode: '327301',
  district: 'Sukasari',
  villageCode: '3273011001',
  village: 'Sukarasa',
  rt: '001',
  rw: '002',
  detail: 'Jl. Setiabudhi No. 12',
  postalCode: '40152',
};

const sampleDomicileAddress = {
  ...sampleKtpAddress,
  sameAsKtp: true,
  coordinates: {
    latitude: -6.874227,
    longitude: 107.585396,
  },
};

const sampleEmergencyContacts = [
  {
    relationship: 'Pasangan',
    fullName: 'Rina Sari',
    phoneNumber: '081311112222',
  },
  {
    relationship: 'Ibu Kandung',
    fullName: 'Sri Hartati',
    phoneNumber: '081333334444',
  },
  {
    relationship: 'Saudara Kandung',
    fullName: 'Deni Pratama',
    phoneNumber: '081355556666',
  },
];

describe('LocalStorageEmployeeRepository', () => {
  it('mendukung CRUD lengkap karyawan beserta kontak, 3 kontak darurat, TTL, alamat KTP, domisili, dan koordinat', async () => {
    const storage = new MemoryStorage();
    let seq = 1;
    let tick = 0;
    const repo = new LocalStorageEmployeeRepository({
      storage,
      idGenerator: () => `emp-${seq++}`,
      now: () => new Date(Date.UTC(2026, 11, 10, 1, tick++, 0)),
    });

    const tenth = await repo.create({
      employeeCode: 'PMPI-010',
      nationalId: '3174011503920002',
      fullName: 'Andi Wijaya',
      birthPlace: 'Jakarta',
      birthDate: '1992-03-15',
      whatsappNumber: '081211112222',
      email: 'andi.wijaya@pmpi.co.id',
      position: 'Staf Operasional',
      department: 'Operasional',
      employmentStatus: 'kontrak',
      employmentStartDate: '2026-01-05',
      employmentEndDate: '2027-01-04',
      referenceNumber: '010/HRGA-PKWT/I/2026',
      ktpAddress: sampleKtpAddress,
      domicileAddress: sampleDomicileAddress,
      emergencyContacts: sampleEmergencyContacts,
    });
    const second = await repo.create({
      employeeCode: 'PMPI-002',
      nationalId: '3273012408960004',
      fullName: 'Siti Aminah',
      birthPlace: 'Bandung',
      birthDate: '1996-08-24',
      whatsappNumber: '081233334444',
      email: 'siti.aminah@pmpi.co.id',
      position: 'Staf Keuangan & Akuntansi',
      department: 'Keuangan',
      employmentStatus: 'tetap',
      employmentStartDate: '2023-03-01',
      employmentEndDate: '2025-03-01',
      referenceNumber: '002/HRGA-PKWTT/III/2023',
      ktpAddress: sampleKtpAddress,
      domicileAddress: sampleDomicileAddress,
      emergencyContacts: sampleEmergencyContacts,
    });

    const list = await repo.list();
    expect(list.map((item) => item.employeeCode)).toEqual(['PMPI-002', 'PMPI-010']);
    expect(list[0].schemaVersion).toBe(4);
    expect(list[0].employmentStatus).toBe('tetap');
    expect(list[0].employmentStartDate).toBe('2023-03-01');
    expect(list[0].employmentEndDate).toBeUndefined();
    expect(list[0].referenceNumber).toBe('002/HRGA-PKWTT/III/2023');
    expect(list[1].employmentStatus).toBe('kontrak');
    expect(list[1].employmentEndDate).toBe('2027-01-04');
    expect(list[0].birthPlace).toBe('Bandung');
    expect(list[0].whatsappNumber).toBe('081233334444');
    expect(list[0].email).toBe('siti.aminah@pmpi.co.id');
    expect(list[0].emergencyContacts).toHaveLength(3);
    expect(list[0].domicileAddress?.coordinates?.latitude).toBe(-6.874227);

    const updated = await repo.update(second.id, {
      employeeCode: 'PMPI-002',
      nationalId: '3273012408960004',
      fullName: 'Siti Aminah Putri',
      birthPlace: 'Bandung',
      birthDate: '1996-08-24',
      whatsappNumber: '+62 812-3333-9999',
      email: 'siti.putri@pmpi.co.id',
      position: 'Koordinator Keuangan',
      department: 'Keuangan',
      employmentStatus: 'tetap',
      employmentStartDate: '2023-03-01',
      employmentEndDate: undefined,
      referenceNumber: '008/HRGA-SK/V/2025',
      ktpAddress: sampleKtpAddress,
      domicileAddress: {
        ...sampleDomicileAddress,
        sameAsKtp: false,
        detail: 'Jl. Dago Pakar No. 88',
        coordinates: {
          latitude: -6.8612,
          longitude: 107.6285,
        },
      },
      emergencyContacts: [
        {
          relationship: 'Suami',
          fullName: 'Ahmad Fauzi',
          phoneNumber: '081299990000',
        },
        ...sampleEmergencyContacts.slice(1),
      ],
    });
    expect(updated.fullName).toBe('Siti Aminah Putri');
    expect(updated.whatsappNumber).toBe('+62 812-3333-9999');
    expect(updated.referenceNumber).toBe('008/HRGA-SK/V/2025');
    expect(updated.employmentEndDate).toBeUndefined();
    expect(updated.emergencyContacts?.[0].fullName).toBe('Ahmad Fauzi');
    expect(updated.domicileAddress?.detail).toBe('Jl. Dago Pakar No. 88');

    const promotedToTetap = await repo.update(tenth.id, {
      employeeCode: 'PMPI-010',
      nationalId: '3174011503920002',
      fullName: 'Andi Wijaya',
      birthPlace: 'Jakarta',
      birthDate: '1992-03-15',
      whatsappNumber: '081211112222',
      email: 'andi.wijaya@pmpi.co.id',
      position: 'Staf Operasional',
      department: 'Operasional',
      employmentStatus: 'tetap',
      employmentStartDate: '2026-01-05',
      employmentEndDate: '2027-01-04',
      referenceNumber: '015/HRGA-PKWTT/XII/2026',
      ktpAddress: sampleKtpAddress,
      domicileAddress: sampleDomicileAddress,
      emergencyContacts: sampleEmergencyContacts,
    });
    expect(promotedToTetap.employmentStatus).toBe('tetap');
    expect(promotedToTetap.employmentEndDate).toBeUndefined();
    expect(promotedToTetap.referenceNumber).toBe('015/HRGA-PKWTT/XII/2026');

    const fetched = await repo.getById(tenth.id);
    expect(fetched?.fullName).toBe('Andi Wijaya');
    expect(fetched?.employmentEndDate).toBeUndefined();

    const backup = await repo.exportAll();
    expect(backup.schemaVersion).toBe(4);
    expect(backup.items).toHaveLength(2);

    await repo.delete(tenth.id);
    expect(await repo.list()).toHaveLength(1);
    expect(await repo.getById(tenth.id)).toBeNull();
  });

  it('menolak duplikasi ID Karyawan maupun NIK yang terisi secara case-insensitive serta tanggal berakhir lebih awal dari mulai, dan mengizinkan input karyawan parsial', async () => {
    const storage = new MemoryStorage();
    let seq = 1;
    const repo = new LocalStorageEmployeeRepository({
      storage,
      idGenerator: () => `emp-${seq++}`,
    });

    const first = await repo.create({
      employeeCode: 'PMPI-001',
      nationalId: '3273011205940001',
      fullName: 'Budi Santoso',
      birthPlace: 'Bandung',
      birthDate: '1994-05-12',
      whatsappNumber: '081212345678',
      email: 'budi.santoso@pmpi.co.id',
      position: 'Staf Penjualan',
      department: 'Penjualan',
      employmentStatus: 'kontrak',
      employmentStartDate: '2026-02-01',
      employmentEndDate: '2027-01-31',
      referenceNumber: '001/HRGA-PKWT/II/2026',
      ktpAddress: sampleKtpAddress,
      domicileAddress: sampleDomicileAddress,
      emergencyContacts: sampleEmergencyContacts,
    });

    await expect(
      repo.create({
        employeeCode: 'PMPI-011',
        nationalId: '3273011205940011',
        fullName: 'Kontrak Tanggal Terbalik',
        birthPlace: 'Bandung',
        birthDate: '1995-01-01',
        whatsappNumber: '081212345681',
        email: 'kontrak.terbalik@pmpi.co.id',
        position: 'Staf Penjualan',
        department: 'Penjualan',
        employmentStatus: 'kontrak',
        employmentStartDate: '2026-05-01',
        employmentEndDate: '2026-02-01',
        ktpAddress: sampleKtpAddress,
        domicileAddress: sampleDomicileAddress,
        emergencyContacts: sampleEmergencyContacts,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    const partialFirst = await repo.create({
      fullName: 'Karyawan Parsial Satu',
      employeeCode: '',
      nationalId: '',
      position: '',
      department: '',
    });
    const partialSecond = await repo.create({
      fullName: 'Karyawan Parsial Dua',
      employeeCode: '',
      nationalId: '',
      position: '',
      department: '',
    });
    expect(partialFirst.employeeCode).toBe('');
    expect(partialSecond.fullName).toBe('Karyawan Parsial Dua');

    await expect(
      repo.create({
        employeeCode: 'pmpi-001',
        nationalId: '3273011205949999',
        fullName: 'Nama Lain',
        birthPlace: 'Bandung',
        birthDate: '1995-01-01',
        whatsappNumber: '081212345679',
        email: 'nama.lain@pmpi.co.id',
        position: 'Staf Penjualan',
        department: 'Penjualan',
        employmentStatus: 'tetap',
        employmentStartDate: '2025-01-01',
        ktpAddress: sampleKtpAddress,
        domicileAddress: sampleDomicileAddress,
        emergencyContacts: sampleEmergencyContacts,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(
      repo.create({
        employeeCode: 'PMPI-009',
        nationalId: '3273011205940001',
        fullName: 'Nama Lain',
        birthPlace: 'Bandung',
        birthDate: '1995-01-01',
        whatsappNumber: '081212345680',
        email: 'nama.lain2@pmpi.co.id',
        position: 'Staf Penjualan',
        department: 'Penjualan',
        employmentStatus: 'tetap',
        employmentStartDate: '2025-01-01',
        ktpAddress: sampleKtpAddress,
        domicileAddress: sampleDomicileAddress,
        emergencyContacts: sampleEmergencyContacts,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    const updatedSame = await repo.update(first.id, {
      employeeCode: 'PMPI-001',
      nationalId: '3273011205940001',
      fullName: 'Budi Santoso',
      birthPlace: 'Bandung',
      birthDate: '1994-05-12',
      whatsappNumber: '081212345678',
      email: 'budi.santoso@pmpi.co.id',
      position: 'Koordinator Penjualan',
      department: 'Penjualan',
      employmentStatus: 'kontrak',
      employmentStartDate: '2026-02-01',
      employmentEndDate: '2027-01-31',
      referenceNumber: '001/HRGA-PKWT/II/2026',
      ktpAddress: sampleKtpAddress,
      domicileAddress: sampleDomicileAddress,
      emergencyContacts: sampleEmergencyContacts,
    });
    expect(updatedSame.position).toBe('Koordinator Penjualan');
  });

  it('tetap dapat membaca rekaman v1 dan v2 lama tanpa kontak dan melengkapinya saat diperbarui', async () => {
    const storage = new MemoryStorage();
    storage.setItem(
      EMPLOYEES_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy-emp-1',
          schemaVersion: 1,
          employeeCode: 'PMPI-005',
          nationalId: '3273011111900001',
          fullName: 'Rudi Hartono',
          position: 'Staf Operasional',
          department: 'Operasional',
          createdAt: '2026-12-09T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
        },
        {
          id: 'legacy-emp-2',
          schemaVersion: 2,
          employeeCode: 'PMPI-006',
          nationalId: '3273011111900002',
          fullName: 'Tono Wijaya',
          birthPlace: 'Jakarta',
          birthDate: '1991-01-01',
          position: 'Staf Operasional',
          department: 'Operasional',
          ktpAddress: sampleKtpAddress,
          domicileAddress: sampleDomicileAddress,
          createdAt: '2026-12-09T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
        },
      ]),
    );

    const repo = new LocalStorageEmployeeRepository({ storage });
    const list = await repo.list();
    expect(list).toHaveLength(2);
    expect(list[0].fullName).toBe('Rudi Hartono');
    expect(list[0].birthPlace).toBeUndefined();
    expect(list[1].fullName).toBe('Tono Wijaya');
    expect(list[1].whatsappNumber).toBeUndefined();
  });

  it('melindungi data JSON rusak dan mendeteksi ketidakcocokan versi meta', async () => {
    const storage = new MemoryStorage();
    const corruptedRaw = '{broken-employees';
    storage.setItem(EMPLOYEES_STORAGE_KEY, corruptedRaw);

    const repo = new LocalStorageEmployeeRepository({ storage });

    let caughtError: unknown;
    try {
      await repo.list();
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(StorageRepositoryError);
    expect((caughtError as StorageRepositoryError).code).toBe('MALFORMED_DATA');
    expect(repo.inspectRawSnapshot()).toBe(corruptedRaw);
    expect(storage.getItem(EMPLOYEES_STORAGE_KEY)).toBe(corruptedRaw);

    await repo.clearCorruptedStorage();
    expect(await repo.list()).toEqual([]);

    storage.setItem(
      EMPLOYEES_STORAGE_META_KEY,
      JSON.stringify({
        schemaVersion: 99,
        updatedAt: '2026-12-10T00:00:00.000Z',
        recordCount: 0,
      }),
    );
    storage.setItem(EMPLOYEES_STORAGE_KEY, '[]');

    await expect(repo.list()).rejects.toMatchObject({ code: 'VERSION_MISMATCH' });
  });

  it('mengisi data sample dari CSV saat storage kosong bila seedDefaults aktif dan mempertahankan penghapusan', async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageEmployeeRepository({
      storage,
      seedDefaults: true,
      now: () => new Date(Date.UTC(2026, 11, 10, 2, 0, 0)),
    });

    const initial = await repo.list();
    expect(initial).toHaveLength(62);
    expect(initial[0].employeeCode).toBe('151160001');
    expect(initial[60].employeeCode).toBe('151260024');
    expect(initial[61].fullName).toBe('Jeremi Khoe');

    await repo.delete(initial[0].id);
    const afterDelete = await repo.list();
    expect(afterDelete).toHaveLength(61);
    expect(afterDelete.some((emp) => emp.id === initial[0].id)).toBe(false);
  });

  it('menyimpan dan memperbarui tingkat pendidikan, nilai rata-rata/GPA, status pernikahan, dan jumlah tanggungan', async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageEmployeeRepository({
      storage,
      idGenerator: () => 'emp-edu-1',
    });

    const created = await repo.create({
      employeeCode: '',
      nationalId: '',
      fullName: 'Rani Puspita',
      position: '',
      department: '',
      educationLevel: 'S1',
      educationScore: '3,82',
      maritalStatus: 'Menikah',
      dependentsCount: 2,
    });

    expect(created.educationLevel).toBe('S1');
    expect(created.educationScore).toBe('3.82');
    expect(created.maritalStatus).toBe('Menikah');
    expect(created.dependentsCount).toBe(2);

    const fetched = await repo.getById(created.id);
    expect(fetched?.educationLevel).toBe('S1');
    expect(fetched?.educationScore).toBe('3.82');
    expect(fetched?.maritalStatus).toBe('Menikah');
    expect(fetched?.dependentsCount).toBe(2);

    const updated = await repo.update(created.id, {
      employeeCode: '',
      nationalId: '',
      fullName: 'Rani Puspita',
      position: '',
      department: '',
      educationLevel: 'S2',
      educationScore: '3.95',
      maritalStatus: 'Cerai Hidup',
      dependentsCount: 0,
    });

    expect(updated.educationLevel).toBe('S2');
    expect(updated.educationScore).toBe('3.95');
    expect(updated.maritalStatus).toBe('Cerai Hidup');
    expect(updated.dependentsCount).toBe(0);
  });
});
