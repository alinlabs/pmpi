import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../../lib/storage';
import {
  KPI_RECORDS_STORAGE_KEY,
  LocalStorageKpiRecordRepository,
} from '../repositories/local-storage-kpi-record-repository';
import type { CreateKpiRecordInput } from '../schemas/kpi-record-schema';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function makeSampleInput(
  overrides: Partial<CreateKpiRecordInput> = {},
): CreateKpiRecordInput {
  return {
    status: 'draft',
    roleCode: 'FIN',
    roleSlug: 'staf-keuangan',
    roleTitle: 'Staf Keuangan',
    departmentCode: 'FIN',
    departmentName: 'Keuangan & Administrasi',
    employee: {
      fullName: 'Siti Rahmawati',
      employeeNumber: 'PMPI-021',
      evaluatorName: 'Budi Santoso',
      evaluatorTitle: 'Kepala Bagian Keuangan',
    },
    period: {
      periodType: 'monthly',
      periodLabel: 'Desember 2026',
      evaluationDate: '2026-12-09',
    },
    composition: {
      generalSharePercent: 30,
      roleSharePercent: 70,
    },
    generalEntries: [
      {
        code: 'KPI-HRD-01',
        title: 'Tingkat Kehadiran & Ketepatan Waktu Kerja',
        unit: '%',
        direction: 'higher-is-better',
        frequency: 'monthly',
        weight: 100,
        dataSource: 'Rekap absensi HRD',
        targetValue: 95,
        actualValue: 95,
        notes: '',
      },
    ],
    roleEntries: [
      {
        code: 'KPI-FIN-01',
        title: 'Ketepatan Tutup Buku Bulanan',
        unit: '%',
        direction: 'higher-is-better',
        frequency: 'monthly',
        weight: 100,
        dataSource: 'Jadwal tutup buku',
        targetValue: 100,
        actualValue: 90,
        notes: '',
      },
    ],
    summaryNotes: '',
    ...overrides,
  };
}

describe('LocalStorageKpiRecordRepository', () => {
  it('membuat draf, memperbarui draf, memfinalisasi, dan mengekspor cadangan record KPI', async () => {
    const storage = createMemoryStorage();
    let seq = 1;
    const repo = new LocalStorageKpiRecordRepository({
      storage,
      now: () => new Date('2026-12-09T10:00:00.000Z'),
      idGenerator: () => `rec-${seq++}`,
    });

    const draft = await repo.create(makeSampleInput({ status: 'draft' }));
    expect(draft.documentNumber).toBe('PMPI-KPI-FIN-20261209-001');
    expect(draft.status).toBe('draft');

    const updated = await repo.updateDraft(
      draft.id,
      makeSampleInput({ status: 'finalized', summaryNotes: 'Kinerja stabil.' }),
    );
    expect(updated.status).toBe('finalized');
    expect(updated.summaryNotes).toBe('Kinerja stabil.');

    await expect(
      repo.updateDraft(draft.id, makeSampleInput({ status: 'draft' })),
    ).rejects.toThrow(/draf lokal/);

    await expect(repo.deleteDraft(draft.id)).rejects.toThrow(/draf lokal/);

    const bundle = await repo.exportAll('FIN');
    expect(bundle.items).toHaveLength(1);
    expect(bundle.items[0].documentNumber).toBe('PMPI-KPI-FIN-20261209-001');
  });

  it('menghapus draf lokal dan menolak finalisasi jika realisasi masih kosong', async () => {
    const storage = createMemoryStorage();
    const repo = new LocalStorageKpiRecordRepository({
      storage,
      now: () => new Date('2026-12-09T10:00:00.000Z'),
      idGenerator: () => 'rec-draft',
    });

    await expect(
      repo.create(
        makeSampleInput({
          status: 'finalized',
          roleEntries: [
            {
              code: 'KPI-FIN-01',
              title: 'Ketepatan Tutup Buku Bulanan',
              unit: '%',
              direction: 'higher-is-better',
              frequency: 'monthly',
              weight: 100,
              dataSource: 'Jadwal tutup buku',
              targetValue: 100,
              actualValue: null,
              notes: '',
            },
          ],
        }),
      ),
    ).rejects.toThrow(/wajib diisi/);

    const draft = await repo.create(
      makeSampleInput({
        status: 'draft',
        roleEntries: [
          {
            code: 'KPI-FIN-01',
            title: 'Ketepatan Tutup Buku Bulanan',
            unit: '%',
            direction: 'higher-is-better',
            frequency: 'monthly',
            weight: 100,
            dataSource: 'Jadwal tutup buku',
            targetValue: 100,
            actualValue: null,
            notes: '',
          },
        ],
      }),
    );
    expect(draft.status).toBe('draft');

    await repo.deleteDraft(draft.id);
    expect(await repo.list()).toEqual([]);
  });

  it('menjaga data rusak agar tidak tertimpa otomatis dan mengizinkan pemulihan', async () => {
    const storage = createMemoryStorage();
    storage.setItem(KPI_RECORDS_STORAGE_KEY, '{corrupt');
    const repo = new LocalStorageKpiRecordRepository({ storage });

    await expect(repo.list()).rejects.toThrow(/rusak/);
    expect(repo.inspectRawSnapshot()).toBe('{corrupt');

    await repo.clearCorruptedStorage();
    expect(await repo.list()).toEqual([]);
  });

  it('menyimpan record KPI berbasis sistem rating (rating-scale dan seekbar) serta memvalidasi finalisasi', async () => {
    const storage = createMemoryStorage();
    const repo = new LocalStorageKpiRecordRepository({
      storage,
      now: () => new Date('2026-12-09T10:00:00.000Z'),
      idGenerator: () => 'rec-rating-1',
    });

    await expect(
      repo.create(
        makeSampleInput({
          status: 'finalized',
          inputMode: 'rating-scale',
          generalEntries: [
            {
              code: 'KPI-HRD-01',
              title: 'Tingkat Kehadiran & Ketepatan Waktu Kerja',
              unit: '%',
              direction: 'higher-is-better',
              frequency: 'monthly',
              weight: 100,
              dataSource: 'Rekap absensi HRD',
              targetValue: null,
              actualValue: null,
              ratingScore: null,
              notes: '',
            },
          ],
          roleEntries: [
            {
              code: 'KPI-FIN-01',
              title: 'Ketepatan Tutup Buku Bulanan',
              unit: '%',
              direction: 'higher-is-better',
              frequency: 'monthly',
              weight: 100,
              dataSource: 'Jadwal tutup buku',
              targetValue: null,
              actualValue: null,
              ratingScore: 80,
              notes: '',
            },
          ],
        }),
      ),
    ).rejects.toThrow(/Rating/);

    const finalized = await repo.create(
      makeSampleInput({
        status: 'finalized',
        inputMode: 'seekbar',
        generalEntries: [
          {
            code: 'KPI-HRD-01',
            title: 'Tingkat Kehadiran & Ketepatan Waktu Kerja',
            unit: '%',
            direction: 'higher-is-better',
            frequency: 'monthly',
            weight: 100,
            dataSource: 'Rekap absensi HRD',
            targetValue: null,
            actualValue: null,
            ratingScore: 85,
            notes: '',
          },
        ],
        roleEntries: [
          {
            code: 'KPI-FIN-01',
            title: 'Ketepatan Tutup Buku Bulanan',
            unit: '%',
            direction: 'higher-is-better',
            frequency: 'monthly',
            weight: 100,
            dataSource: 'Jadwal tutup buku',
            targetValue: null,
            actualValue: null,
            ratingScore: 90,
            notes: '',
          },
        ],
      }),
    );

    expect(finalized.inputMode).toBe('seekbar');
    expect(finalized.generalEntries[0].ratingScore).toBe(85);
    expect(finalized.roleEntries[0].ratingScore).toBe(90);
  });
});
