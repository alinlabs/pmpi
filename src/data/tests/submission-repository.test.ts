import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../../lib/storage';
import {
  LEAVE_REQUESTS_STORAGE_KEY,
  LocalStorageLeaveRequestRepository,
} from '../repositories/local-storage-leave-request-repository';
import {
  LocalStorageSubmissionRepository,
  SUBMISSIONS_STORAGE_KEY,
  SUBMISSIONS_STORAGE_META_KEY,
} from '../repositories/local-storage-submission-repository';
import { StorageRepositoryError } from '../repositories/repository-contracts';
import submissionTypesRaw from '../json/submission-types.json';
import { DISPENSASI_ALLOWED_TYPE_CODES } from '../schemas/document-detail-schemas';

const baseEmployee = {
  fullName: 'Rina Kusuma',
  employeeNumber: 'PMPI-014',
  position: 'Staf Operasional',
  department: 'Operasional',
};

describe('LocalStorageSubmissionRepository (Dokumen HRGA & Umum)', () => {
  it('mendukung CRUD lengkap untuk Dokumen HRGA dan Dokumen Umum dengan penomoran per prefix', async () => {
    const storage = new MemoryStorage();
    let seq = 1;
    let tick = 0;
    const repo = new LocalStorageSubmissionRepository({
      storage,
      idGenerator: () => `doc-${seq++}`,
      now: () => new Date(Date.UTC(2026, 11, 10, 2, tick++, 0)),
    });

    const pkwt = await repo.create({
      category: 'surat-pkwt',
      employee: baseEmployee,
      requestDate: '2026-12-10',
      status: 'draft',
      details: {
        typeCode: 'PKWT_BARU',
        startDate: '2027-01-01',
        endDate: '2027-12-31',
      },
    });
    expect(pkwt.documentNumber).toBe('PMPI-PKWT-20261210-001');
    if (pkwt.category === 'surat-pkwt') {
      expect(pkwt.details.typeCode).toBe('PKWT_BARU');
      expect(pkwt.details.contractNumber).toBe('001/PKWT-PMPI/XII/2026');
    }

    const cuti = await repo.create({
      category: 'permohonan-cuti',
      employee: baseEmployee,
      requestDate: '2026-12-10',
      status: 'draft',
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-14',
        endDate: '2026-12-16',
        workingDays: 3,
        reason: 'Cuti keluarga akhir tahun.',
      },
    });
    expect(cuti.documentNumber).toBe('PMPI-CUTI-20261210-001');

    const izinKeluar = await repo.create({
      category: 'izin-keluar',
      employee: baseEmployee,
      requestDate: '2026-12-10',
      status: 'draft',
      details: {
        typeCode: 'KELUAR_SEMENTARA',
        date: '2026-12-10',
        startTime: '10:00',
        endTime: '12:30',
        destination: 'Bank Mandiri',
        reason: 'Mengurus dokumen bank perusahaan.',
      },
    });
    expect(izinKeluar.documentNumber).toBe('PMPI-IKL-20261210-001');
    if (izinKeluar.category === 'izin-keluar') {
      expect(izinKeluar.details.durationMinutes).toBe(150);
    }

    const ptk = await repo.create({
      category: 'permohonan-tenaga-kerja',
      employee: baseEmployee,
      requestDate: '2026-12-10',
      status: 'submitted-locally',
      details: {
        typeCode: 'PTK_PENAMBAHAN',
        requestedPosition: 'Admin Gudang',
        targetDepartment: 'Logistik',
        headcount: 2,
        targetJoinDate: '2027-01-15',
        reason: 'Penambahan kapasitas gudang baru.',
      },
    });
    expect(ptk.documentNumber).toBe('PMPI-PTK-20261210-001');

    expect(await repo.list()).toHaveLength(4);
    expect(await repo.listByCategory('surat-pkwt')).toHaveLength(1);
    expect(await repo.listByCategory('permohonan-tenaga-kerja')).toHaveLength(1);

    const updatedPkwt = await repo.updateDraft(pkwt.id, {
      category: 'surat-pkwt',
      employee: baseEmployee,
      requestDate: '2026-12-10',
      status: 'draft',
      details: {
        typeCode: 'PKWT_BARU',
        startDate: '2027-01-01',
        endDate: '2028-06-30',
      },
    });
    if (updatedPkwt.category === 'surat-pkwt') {
      expect(updatedPkwt.details.endDate).toBe('2028-06-30');
      expect(updatedPkwt.details.contractNumber).toBe('001/PKWT-PMPI/XII/2026');
    }

    const backup = await repo.exportAll('permohonan-tenaga-kerja');
    expect(backup.schemaVersion).toBe(3);
    expect(backup.items).toHaveLength(1);
    expect(backup.items[0].id).toBe(ptk.id);

    await repo.deleteDraft(izinKeluar.id);
    expect(await repo.getById(izinKeluar.id)).toBeNull();
  });

  it('mewajibkan jam keluar & kembali valid untuk KELUAR_SEMENTARA serta lupa-absen', async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageSubmissionRepository({ storage });

    await expect(
      repo.create({
        category: 'izin-keluar',
        employee: baseEmployee,
        requestDate: '2026-12-10',
        status: 'draft',
        details: {
          typeCode: 'KELUAR_SEMENTARA',
          date: '2026-12-10',
          startTime: '11:00',
          reason: 'Keperluan mendadak.',
        },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(
      repo.create({
        category: 'lupa-absen',
        employee: baseEmployee,
        requestDate: '2026-12-10',
        status: 'draft',
        details: {
          typeCode: 'LUPA_ABSEN_MASUK_PULANG',
          date: '2026-12-10',
          actualInTime: '17:00',
          actualOutTime: '08:00',
          reason: 'Rentang jam terbalik.',
        },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('memigrasikan rekaman cuti v1 dan kategori v2 lama secara aman tanpa kehilangan data', async () => {
    const storage = new MemoryStorage();
    const legacyRepo = new LocalStorageLeaveRequestRepository({
      storage,
      idGenerator: () => 'legacy-1',
      now: () => new Date('2026-12-09T03:00:00.000Z'),
    });

    await legacyRepo.create({
      employee: baseEmployee,
      leave: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-21',
        endDate: '2026-12-22',
        workingDays: 2,
        reason: 'Data lama dari penyimpanan v1.',
        contactDuringLeave: '08123456789',
        handoverTo: 'Budi',
      },
      requestDate: '2026-12-09',
      status: 'draft',
    });

    const repo = new LocalStorageSubmissionRepository({
      storage,
      idGenerator: () => 'doc-new',
      now: () => new Date('2026-12-09T04:00:00.000Z'),
    });

    const migratedList = await repo.listByCategory('permohonan-cuti');
    expect(migratedList).toHaveLength(1);
    expect(migratedList[0].id).toBe('legacy-1');
    expect(migratedList[0].documentNumber).toBe('PMPI-CUTI-20261209-001');
    expect(migratedList[0].schemaVersion).toBe(3);

    // Also test legacy v2 record migration (`izin-tidak-masuk` -> `izin-sakit`)
    storage.setItem(
      SUBMISSIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy-v2-sakit',
          documentNumber: 'PMPI-IZIN-20261209-001',
          schemaVersion: 2,
          category: 'izin-tidak-masuk',
          employee: baseEmployee,
          requestDate: '2026-12-09',
          status: 'draft',
          createdAt: '2026-12-09T03:00:00.000Z',
          updatedAt: '2026-12-09T03:00:00.000Z',
          details: {
            typeCode: 'IZIN_SAKIT',
            startDate: '2026-12-10',
            endDate: '2026-12-11',
            workingDays: 2,
            reason: 'Demam.',
          },
        },
      ]),
    );
    const v2Migrated = await repo.listByCategory('izin-sakit');
    expect(v2Migrated).toHaveLength(1);
    expect(v2Migrated[0].details.typeCode).toBe('SAKIT_SURAT_DOKTER');
    expect(storage.getItem(LEAVE_REQUESTS_STORAGE_KEY)).not.toBeNull();

    // Also verify legacy PKWT records migrate cleanly to PKWT_BARU without deprecated fields
    storage.setItem(
      SUBMISSIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy-pkwt-1',
          documentNumber: 'PMPI-PKWT-20261209-001',
          schemaVersion: 3,
          category: 'surat-pkwt',
          employee: baseEmployee,
          requestDate: '2026-12-09',
          status: 'draft',
          createdAt: '2026-12-09T03:00:00.000Z',
          updatedAt: '2026-12-09T03:00:00.000Z',
          details: {
            typeCode: 'PKWT_PERPANJANGAN',
            startDate: '2027-01-01',
            endDate: '2027-12-31',
            workLocation: 'Kantor Lama',
            salarySummary: 'Rp X',
            jobSummary: 'Tugas Lama',
          },
        },
      ]),
    );
    const migratedPkwt = await repo.listByCategory('surat-pkwt');
    expect(migratedPkwt).toHaveLength(1);
    if (migratedPkwt[0].category === 'surat-pkwt') {
      expect(migratedPkwt[0].details.typeCode).toBe('PKWT_BARU');
      expect(migratedPkwt[0].details.contractNumber).toBe('001/PKWT-PMPI/XII/2026');
    }

    // Legacy combined HRGA categories migrate cleanly to split categories
    storage.setItem(
      SUBMISSIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy-pb-komp-1',
          documentNumber: 'PMPI-PB-20261209-001',
          schemaVersion: 3,
          category: 'pb-kompensasi-phk',
          employee: baseEmployee,
          requestDate: '2026-12-09',
          status: 'draft',
          createdAt: '2026-12-09T03:00:00.000Z',
          updatedAt: '2026-12-09T03:00:00.000Z',
          details: {
            typeCode: 'PB_BERAKHIR_PKWT',
            effectiveDate: '2026-12-31',
            compensationSummary: 'Uang kompensasi 12 bulan kerja',
            reason: 'Berakhirnya masa kontrak PKWT.',
          },
        },
        {
          id: 'legacy-pb-phk-1',
          documentNumber: 'PMPI-PB-20261209-002',
          schemaVersion: 3,
          category: 'pb-kompensasi-phk',
          employee: baseEmployee,
          requestDate: '2026-12-09',
          status: 'draft',
          createdAt: '2026-12-09T03:00:00.000Z',
          updatedAt: '2026-12-09T03:00:00.000Z',
          details: {
            typeCode: 'PB_PENGUNDURAN_DIRI',
            effectiveDate: '2026-12-31',
            compensationSummary: 'Sisa cuti dan gaji berjalan',
            reason: 'Pengunduran diri karyawan.',
          },
        },
        {
          id: 'legacy-sk-ref-1',
          documentNumber: 'PMPI-SKR-20261209-001',
          schemaVersion: 3,
          category: 'sk-kerja-referensi',
          employee: baseEmployee,
          requestDate: '2026-12-09',
          status: 'draft',
          createdAt: '2026-12-09T03:00:00.000Z',
          updatedAt: '2026-12-09T03:00:00.000Z',
          details: {
            typeCode: 'SURAT_REFERENSI_KERJA',
            joinDate: '2025-01-02',
            endDate: '2026-12-01',
            purpose: 'Paklaring',
            reason: 'Telah menyelesaikan masa kerja dengan baik.',
          },
        },
      ]),
    );
    const migratedKomp = await repo.listByCategory('pb-kompensasi');
    expect(migratedKomp).toHaveLength(1);
    expect(migratedKomp[0].details.typeCode).toBe('PB_KOMPENSASI_PKWT');

    const migratedPhk = await repo.listByCategory('surat-phk');
    expect(migratedPhk).toHaveLength(1);
    expect(migratedPhk[0].details.typeCode).toBe('PHK_PENGUNDURAN_DIRI');

    const migratedRef = await repo.listByCategory('surat-referensi');
    expect(migratedRef).toHaveLength(1);
    expect(migratedRef[0].details.typeCode).toBe('REFERENSI_PAKLARING');

    const offering = await repo.create({
      category: 'surat-offering',
      employee: baseEmployee,
      requestDate: '2026-12-10',
      status: 'draft',
      details: {
        typeCode: 'OFFERING_PKWT',
        targetJoinDate: '2027-01-04',
        workLocation: 'Kantor Pusat Jakarta',
        compensationSummary: 'Gaji pokok, tunjangan transport, BPJS Kesehatan & Ketenagakerjaan',
        reason: 'Masa percobaan 3 bulan sesuai ketentuan perusahaan.',
      },
    });
    expect(offering.documentNumber).toBe('PMPI-OFF-20261210-001');
  });

  it('melindungi data JSON rusak tanpa menimpa dan mendukung pemulihan eksplisit', async () => {
    const storage = new MemoryStorage();
    const corruptedRaw = '{corrupted-v3-data';
    storage.setItem(SUBMISSIONS_STORAGE_KEY, corruptedRaw);

    const repo = new LocalStorageSubmissionRepository({ storage });

    let caughtError: unknown;
    try {
      await repo.list();
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(StorageRepositoryError);
    expect((caughtError as StorageRepositoryError).code).toBe('MALFORMED_DATA');
    expect((caughtError as StorageRepositoryError).rawSnapshot).toBe(corruptedRaw);
    expect(repo.inspectRawSnapshot()).toBe(corruptedRaw);
    expect(storage.getItem(SUBMISSIONS_STORAGE_KEY)).toBe(corruptedRaw);

    await repo.clearCorruptedStorage();
    expect(await repo.list()).toEqual([]);
  });

  it('mendeteksi ketidakcocokan versi meta tanpa menghapus data', async () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SUBMISSIONS_STORAGE_META_KEY,
      JSON.stringify({
        schemaVersion: 99,
        updatedAt: '2026-12-09T00:00:00.000Z',
        recordCount: 1,
      }),
    );
    storage.setItem(SUBMISSIONS_STORAGE_KEY, '[]');

    const repo = new LocalStorageSubmissionRepository({ storage });
    await expect(repo.list()).rejects.toMatchObject({ code: 'VERSION_MISMATCH' });
    expect(storage.getItem(SUBMISSIONS_STORAGE_META_KEY)).not.toBeNull();
  });

  it('melanjutkan nomor urut dan menyesuaikan kode surat HRGA dari daftar sebelumnya meskipun tanggal berbeda', async () => {
    const storage = new MemoryStorage();
    let seq = 1;
    let tick = 0;
    const repo = new LocalStorageSubmissionRepository({
      storage,
      idGenerator: () => `pkwt-${seq++}`,
      now: () => new Date(Date.UTC(2026, 11, 10, 4, tick++, 0)),
    });

    const first = await repo.create({
      category: 'surat-pkwt',
      employee: baseEmployee,
      requestDate: '2026-11-05',
      status: 'submitted-locally',
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '005/PKWT-JKT/XI/2026',
        startDate: '2026-11-05',
        endDate: '2027-05-04',
      },
    });
    expect(first.category === 'surat-pkwt' && first.details.contractNumber).toBe(
      '005/PKWT-JKT/XI/2026',
    );

    const second = await repo.create({
      category: 'surat-pkwt',
      employee: baseEmployee,
      requestDate: '2026-12-18',
      status: 'draft',
      details: {
        typeCode: 'PKWT_BARU',
        startDate: '2026-12-18',
        endDate: '2027-06-17',
      },
    });
    expect(second.category === 'surat-pkwt' && second.details.contractNumber).toBe(
      '006/PKWT-JKT/XII/2026',
    );

    // Clearing contractNumber on draft update regenerates dynamically against updated date
    const regenerated = await repo.updateDraft(second.id, {
      category: 'surat-pkwt',
      employee: baseEmployee,
      requestDate: '2027-01-10',
      status: 'draft',
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '',
        startDate: '2027-01-10',
        endDate: '2027-07-09',
      },
    });
    expect(
      regenerated.category === 'surat-pkwt' && regenerated.details.contractNumber,
    ).toBe('001/PKWT-JKT/I/2027');
  });

  it('preserves PKWT representativeName and representativeTitle across create and readback', async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageSubmissionRepository({
      storage,
      idGenerator: () => 'pkwt-rep-1',
      now: () => new Date(Date.UTC(2026, 3, 15, 4, 0, 0)),
    });

    const created = await repo.create({
      category: 'surat-pkwt',
      employee: baseEmployee,
      requestDate: '2026-04-15',
      status: 'submitted-locally',
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '001/PKWT-JKT/IV/2026',
        representativeName: 'Ratna Dewi Puspitasari',
        representativeTitle: 'HRGA SPV',
        startDate: '2026-04-15',
        endDate: '2026-10-14',
      },
    });

    const fetched = await repo.getById(created.id);
    expect(fetched?.category).toBe('surat-pkwt');
    if (fetched?.category === 'surat-pkwt') {
      expect(fetched.details.representativeName).toBe('Ratna Dewi Puspitasari');
      expect(fetched.details.representativeTitle).toBe('HRGA SPV');
    }
  });

  it('membatasi dispensasi-karyawan hanya pada Terlambat Datang, Pulang Lebih Cepat, Lupa Absensi, dan Tidak Bisa Absensi (< 1 hari)', async () => {
    const dispensasiCatalog = submissionTypesRaw.items.find(
      (item) => item.category === 'dispensasi-karyawan',
    );
    expect(dispensasiCatalog?.subtypes.map((s) => s.code)).toEqual([
      ...DISPENSASI_ALLOWED_TYPE_CODES,
    ]);

    const storage = new MemoryStorage();
    const repo = new LocalStorageSubmissionRepository({ storage });

    const terlambat = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
        date: '2026-12-16',
        actualInTime: '09:10',
        reason: 'Hujan deras di perjalanan.',
      },
    });
    expect(terlambat.category).toBe('dispensasi-karyawan');

    const pulangCepat = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_PULANG_CEPAT',
        date: '2026-12-16',
        actualOutTime: '15:00',
        reason: 'Kontrol kesehatan sore hari.',
      },
    });
    expect(pulangCepat.category).toBe('dispensasi-karyawan');

    const lupaAbsen = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN',
        date: '2026-12-16',
        actualInTime: '08:00',
        actualOutTime: '17:00',
        reason: 'Lupa scan mesin absensi pagi.',
      },
    });
    expect(lupaAbsen.category).toBe('dispensasi-karyawan');

    const lupaAbsenFullKosong = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN',
        date: '2026-12-16',
        reason: 'Lupa absensi masuk dan pulang penuh.',
      },
    });
    expect(lupaAbsenFullKosong.category).toBe('dispensasi-karyawan');

    const lupaAbsenMasukDenganJamPulang = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_MASUK',
        date: '2026-12-16',
        actualOutTime: '17:00',
        reason: 'Lupa absensi masuk pagi.',
      },
    });
    expect(lupaAbsenMasukDenganJamPulang.category).toBe('dispensasi-karyawan');

    const lupaAbsenMasukKosong = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_MASUK',
        date: '2026-12-16',
        reason: 'Lupa absensi masuk dengan jam pulang dikosongkan.',
      },
    });
    expect(lupaAbsenMasukKosong.category).toBe('dispensasi-karyawan');

    const lupaAbsenPulangDenganJamMasuk = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_PULANG',
        date: '2026-12-16',
        actualInTime: '08:00',
        reason: 'Lupa absensi pulang sore.',
      },
    });
    expect(lupaAbsenPulangDenganJamMasuk.category).toBe('dispensasi-karyawan');

    const lupaAbsenPulangKosong = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_PULANG',
        date: '2026-12-16',
        reason: 'Lupa absensi pulang dengan jam masuk dikosongkan.',
      },
    });
    expect(lupaAbsenPulangKosong.category).toBe('dispensasi-karyawan');

    const tidakBisaAbsen = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_TIDAK_BISA_ABSEN',
        date: '2026-12-16',
        actualInTime: '08:03',
        reason: 'Aplikasi dan mesin presensi error sehingga gagal absen.',
      },
    });
    expect(tidakBisaAbsen.category).toBe('dispensasi-karyawan');

    const manualKosong = await repo.create({
      category: 'dispensasi-karyawan',
      employee: {
        fullName: '',
        employeeNumber: '',
        position: '',
        department: '',
      },
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_MANUAL',
        blankDocumentDate: true,
      },
    });
    expect(manualKosong.category).toBe('dispensasi-karyawan');
    if (manualKosong.category === 'dispensasi-karyawan') {
      expect(manualKosong.details.typeCode).toBe('DISPENSASI_MANUAL');
      expect(manualKosong.details.blankDocumentDate).toBe(true);
    }

    const manualSinkron = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_MANUAL',
        manualPresensiType: 'Masuk & Pulang',
        date: '2026-12-16',
        actualInTime: '08:00',
        actualOutTime: '17:00',
        reason: 'Sinkronisasi presensi masuk dan pulang.',
      },
    });
    expect(manualSinkron.category).toBe('dispensasi-karyawan');
    if (manualSinkron.category === 'dispensasi-karyawan') {
      expect(manualSinkron.details.actualInTime).toBe('08:00');
      expect(manualSinkron.details.actualOutTime).toBe('17:00');
    }

    // Reject disallowed multi-day / non-attendance dispensasi codes
    await expect(
      repo.create({
        category: 'dispensasi-karyawan',
        employee: baseEmployee,
        requestDate: '2026-12-16',
        status: 'draft',
        details: {
          typeCode: 'DISPENSASI_ACARA_KELUARGA' as never,
          date: '2026-12-16',
          actualInTime: '09:00',
          reason: 'Acara keluarga.',
        },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    // Reject missing required time per subtype
    await expect(
      repo.create({
        category: 'dispensasi-karyawan',
        employee: baseEmployee,
        requestDate: '2026-12-16',
        status: 'draft',
        details: {
          typeCode: 'DISPENSASI_PULANG_CEPAT',
          date: '2026-12-16',
          reason: 'Pulang awal tanpa jam.',
        },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(
      repo.create({
        category: 'dispensasi-karyawan',
        employee: baseEmployee,
        requestDate: '2026-12-16',
        status: 'draft',
        details: {
          typeCode: 'DISPENSASI_TIDAK_BISA_ABSEN',
          date: '2026-12-16',
          reason: 'Sistem presensi error tanpa jam masuk/pulang.',
        },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    const withTopLevelFields = await repo.create({
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      issueCity: 'Bandung',
      ccList: 'HRGA SPV Dept. HRGA\nDirektur Dept. Direksi',
      status: 'draft',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_PULANG',
        date: '2026-12-16',
        actualInTime: '08:15',
        reason: 'Lupa absensi pulang sore.',
      },
    });
    expect(withTopLevelFields.issueCity).toBe('Bandung');
    expect(withTopLevelFields.ccList).toBe('HRGA SPV Dept. HRGA\nDirektur Dept. Direksi');

    const clearedDraft = await repo.updateDraft(withTopLevelFields.id, {
      category: 'dispensasi-karyawan',
      employee: baseEmployee,
      requestDate: '2026-12-16',
      status: 'submitted-locally',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_PULANG',
        date: '2026-12-16',
        actualInTime: '08:15',
        reason: 'Lupa absensi pulang sore.',
      },
    });
    expect(clearedDraft.ccList).toBeUndefined();
    expect(clearedDraft.issueCity).toBeUndefined();
  });

  it('memigrasikan arsip lama dispensasi-karyawan multi-hari secara aman ke format < 1 hari', async () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SUBMISSIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'legacy-disp-1',
          documentNumber: 'PMPI-DSP-20261201-001',
          schemaVersion: 2,
          category: 'dispensasi-karyawan',
          requestDate: '2026-12-01',
          status: 'submitted-locally',
          createdAt: '2026-12-01T08:00:00.000Z',
          updatedAt: '2026-12-01T08:00:00.000Z',
          employee: baseEmployee,
          details: {
            typeCode: 'DISPENSASI_ACARA_KELUARGA',
            startDate: '2026-12-01',
            endDate: '2026-12-02',
            workingDays: 2,
            reason: 'Catatan lama dispensasi.',
            handoverTo: 'Rekan Kerja',
          },
        },
      ]),
    );
    storage.setItem(
      SUBMISSIONS_STORAGE_META_KEY,
      JSON.stringify({
        schemaVersion: 2,
        updatedAt: '2026-12-01T08:00:00.000Z',
        recordCount: 1,
      }),
    );

    const repo = new LocalStorageSubmissionRepository({ storage });
    const items = await repo.list();
    expect(items).toHaveLength(1);
    const migrated = items[0];
    expect(migrated?.category).toBe('dispensasi-karyawan');
    if (migrated?.category === 'dispensasi-karyawan') {
      expect(migrated.details.typeCode).toBe('DISPENSASI_LUPA_ABSEN');
      expect(migrated.details.date).toBe('2026-12-01');
      expect(migrated.details.actualInTime).toBe('08:00');
      expect(migrated.details.actualOutTime).toBeUndefined();
      expect(migrated.details.witnessName).toBe('Rekan Kerja');
    }
  });
});

