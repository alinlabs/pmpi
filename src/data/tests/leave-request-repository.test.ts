import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../../lib/storage';
import {
  LEAVE_REQUESTS_STORAGE_KEY,
  LocalStorageLeaveRequestRepository,
  STORAGE_META_KEY,
} from '../repositories/local-storage-leave-request-repository';
import { StorageRepositoryError } from '../repositories/repository-contracts';
import type { CreateLeaveRequestInput } from '../schemas/leave-request-schema';

function makeSampleInput(
  overrides: Partial<CreateLeaveRequestInput> = {},
): CreateLeaveRequestInput {
  return {
    employee: {
      fullName: 'Contoh Pemohon',
      employeeNumber: 'PMPI-001',
      position: 'Staf Operasional',
      department: 'Operasional',
    },
    leave: {
      typeCode: 'CUTI_TAHUNAN',
      startDate: '2026-12-14',
      endDate: '2026-12-16',
      workingDays: 3,
      reason: 'Keperluan keluarga terencana.',
      contactDuringLeave: '081200000000',
      handoverTo: 'Rekan Unit Operasional',
      handoverNotes: 'Laporan harian dialihkan sementara.',
    },
    requestDate: '2026-12-09',
    status: 'draft',
    ...overrides,
  };
}

describe('LocalStorageLeaveRequestRepository', () => {
  it('dapat membuat, membaca, memperbarui, mengekspor, dan menghapus draf lokal', async () => {
    const storage = new MemoryStorage();
    let seq = 1;
    let tick = 0;
    const repo = new LocalStorageLeaveRequestRepository({
      storage,
      idGenerator: () => `req-${seq++}`,
      now: () => new Date(Date.UTC(2026, 11, 9, 2, tick++, 0)),
    });

    expect(await repo.list()).toEqual([]);

    const created = await repo.create(makeSampleInput());
    expect(created.id).toBe('req-1');
    expect(created.documentNumber).toBe('PMPI-CUTI-20261209-001');
    expect(created.schemaVersion).toBe(1);
    expect(created.status).toBe('draft');

    const loaded = await repo.getById('req-1');
    expect(loaded).toEqual(created);

    const updated = await repo.updateDraft('req-1', {
      ...makeSampleInput(),
      status: 'draft',
      leave: {
        ...makeSampleInput().leave,
        reason: 'Alasan diperbarui untuk keperluan keluarga.',
      },
    });
    expect(updated.leave.reason).toBe('Alasan diperbarui untuk keperluan keluarga.');
    expect(updated.updatedAt).not.toBe(created.createdAt);

    const exported = await repo.exportAll();
    expect(exported.schemaVersion).toBe(1);
    expect(exported.source).toBe('local-browser-storage');
    expect(exported.items).toHaveLength(1);

    await repo.deleteDraft('req-1');
    expect(await repo.list()).toEqual([]);
  });

  it('membuat nomor dokumen lokal berurutan pada tanggal yang sama', async () => {
    const storage = new MemoryStorage();
    let seq = 1;
    const repo = new LocalStorageLeaveRequestRepository({
      storage,
      idGenerator: () => `req-${seq++}`,
      now: () => new Date('2026-12-09T03:00:00.000Z'),
    });

    const first = await repo.create(makeSampleInput());
    const second = await repo.create(makeSampleInput());

    expect(first.documentNumber).toBe('PMPI-CUTI-20261209-001');
    expect(second.documentNumber).toBe('PMPI-CUTI-20261209-002');
  });

  it('menolak ubah/hapus pada pengajuan yang sudah berstatus submitted-locally', async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageLeaveRequestRepository({
      storage,
      idGenerator: () => 'req-locked',
    });

    await repo.create(makeSampleInput({ status: 'submitted-locally' }));

    await expect(
      repo.updateDraft('req-locked', {
        ...makeSampleInput(),
        status: 'draft',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS' });

    await expect(repo.deleteDraft('req-locked')).rejects.toMatchObject({
      code: 'INVALID_STATUS',
    });
  });

  it('tidak menimpa data rusak secara diam-diam dan menyediakan snapshot mentah untuk pemulihan', async () => {
    const storage = new MemoryStorage();
    const corruptedRaw = '{bukan-json-valid';
    storage.setItem(LEAVE_REQUESTS_STORAGE_KEY, corruptedRaw);

    const repo = new LocalStorageLeaveRequestRepository({ storage });

    let caughtError: unknown;
    try {
      await repo.list();
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(StorageRepositoryError);
    expect((caughtError as StorageRepositoryError).code).toBe('MALFORMED_DATA');
    expect((caughtError as StorageRepositoryError).rawSnapshot).toBe(corruptedRaw);

    // Ensure create() also refuses to overwrite corrupted storage
    await expect(repo.create(makeSampleInput())).rejects.toMatchObject({
      code: 'MALFORMED_DATA',
    });
    expect(storage.getItem(LEAVE_REQUESTS_STORAGE_KEY)).toBe(corruptedRaw);
    expect(repo.inspectRawSnapshot()).toBe(corruptedRaw);

    // Explicit recovery reset removes corrupted keys
    await repo.clearCorruptedStorage();
    expect(await repo.list()).toEqual([]);
  });

  it('mendeteksi ketidakcocokan versi schema tanpa menghapus data lama', async () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_META_KEY,
      JSON.stringify({
        schemaVersion: 99,
        updatedAt: '2026-12-09T00:00:00.000Z',
        recordCount: 1,
      }),
    );
    storage.setItem(LEAVE_REQUESTS_STORAGE_KEY, '[]');

    const repo = new LocalStorageLeaveRequestRepository({ storage });

    await expect(repo.list()).rejects.toMatchObject({ code: 'VERSION_MISMATCH' });
    expect(storage.getItem(STORAGE_META_KEY)).not.toBeNull();
  });

  it('menangani penyimpanan browser yang tidak tersedia dengan error terstruktur', async () => {
    const repo = new LocalStorageLeaveRequestRepository({ storage: null });

    await expect(repo.list()).rejects.toMatchObject({ code: 'STORAGE_UNAVAILABLE' });
    expect(repo.inspectRawSnapshot()).toBeNull();
  });

  it('menolak rentang tanggal terbalik saat membuat pengajuan', async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageLeaveRequestRepository({ storage });

    const reversed = makeSampleInput();
    reversed.leave.startDate = '2026-12-20';
    reversed.leave.endDate = '2026-12-15';

    await expect(repo.create(reversed)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });
});
