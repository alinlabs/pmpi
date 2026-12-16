import { generateLocalDocumentNumber } from '../../features/documents/document-number';
import { generateId } from '../../lib/id';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  createKpiRecordInputSchema,
  kpiRecordSchema,
  kpiRecordStorageListSchema,
  kpiRecordStorageMetaSchema,
  updateKpiRecordInputSchema,
  type CreateKpiRecordInput,
  type KpiRecord,
  type KpiRecordStorageMeta,
  type UpdateKpiRecordInput,
} from '../schemas/kpi-record-schema';
import {
  StorageRepositoryError,
  type KpiRecordExportBundle,
  type KpiRecordRepository,
} from './repository-contracts';

export const KPI_RECORDS_STORAGE_KEY = 'my-pmpi:v1:kpi-records';
export const KPI_RECORDS_STORAGE_META_KEY = 'my-pmpi:v1:kpi-records-meta';
export const CURRENT_KPI_RECORD_SCHEMA_VERSION = 1;

export interface LocalStorageKpiRecordRepositoryOptions {
  storage?: StorageLike | null;
  now?: () => Date;
  idGenerator?: () => string;
}

export class LocalStorageKpiRecordRepository implements KpiRecordRepository {
  private readonly storage: StorageLike | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;

  constructor(options: LocalStorageKpiRecordRepositoryOptions = {}) {
    this.storage =
      options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
  }

  private requireStorage(): StorageLike {
    if (!this.storage) {
      throw new StorageRepositoryError(
        'STORAGE_UNAVAILABLE',
        'Penyimpanan lokal browser tidak tersedia atau diblokir pada perangkat ini.',
      );
    }
    return this.storage;
  }

  private assertMetaVersion(storage: StorageLike): void {
    const rawMeta = storage.getItem(KPI_RECORDS_STORAGE_META_KEY);
    if (rawMeta === null) return;

    let parsedMeta: unknown;
    try {
      parsedMeta = JSON.parse(rawMeta);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Metadata penyimpanan record KPI rusak dan tidak dapat dibaca.',
        storage.getItem(KPI_RECORDS_STORAGE_KEY),
      );
    }

    if (
      typeof parsedMeta === 'object' &&
      parsedMeta !== null &&
      'schemaVersion' in parsedMeta &&
      (parsedMeta as { schemaVersion?: unknown }).schemaVersion !==
        CURRENT_KPI_RECORD_SCHEMA_VERSION
    ) {
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi data penyimpanan record KPI tidak cocok dengan versi aplikasi saat ini.',
        storage.getItem(KPI_RECORDS_STORAGE_KEY),
      );
    }

    if (!kpiRecordStorageMetaSchema.safeParse(parsedMeta).success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Format metadata penyimpanan record KPI tidak valid.',
        storage.getItem(KPI_RECORDS_STORAGE_KEY),
      );
    }
  }

  private readAllOrThrow(): KpiRecord[] {
    const storage = this.requireStorage();
    this.assertMetaVersion(storage);

    const raw = storage.getItem(KPI_RECORDS_STORAGE_KEY);
    if (raw === null) return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data record KPI di browser rusak dan tetap dipertahankan agar tidak hilang.',
        raw,
      );
    }

    if (Array.isArray(parsed)) {
      const hasForeignVersion = parsed.some(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          'schemaVersion' in entry &&
          (entry as { schemaVersion?: unknown }).schemaVersion !==
            CURRENT_KPI_RECORD_SCHEMA_VERSION,
      );
      if (hasForeignVersion) {
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Sebagian record KPI memiliki versi format berbeda dan tetap dipertahankan agar tidak hilang.',
          raw,
        );
      }
    }

    const result = kpiRecordStorageListSchema.safeParse(parsed);
    if (!result.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data record KPI di browser tidak sesuai.',
        raw,
      );
    }

    return result.data;
  }

  private writeAllAtomically(items: KpiRecord[], timestamp: string): void {
    const storage = this.requireStorage();
    const validatedItems = kpiRecordStorageListSchema.parse(items);
    const meta: KpiRecordStorageMeta = kpiRecordStorageMetaSchema.parse({
      schemaVersion: CURRENT_KPI_RECORD_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount: validatedItems.length,
    });

    try {
      storage.setItem(KPI_RECORDS_STORAGE_KEY, JSON.stringify(validatedItems));
      storage.setItem(KPI_RECORDS_STORAGE_META_KEY, JSON.stringify(meta));
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan record KPI ke penyimpanan browser. Periksa kapasitas penyimpanan perangkat.',
      );
    }
  }

  async list(): Promise<KpiRecord[]> {
    const items = this.readAllOrThrow();
    return structuredClone(
      [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }

  async listByRoleCode(roleCode: string): Promise<KpiRecord[]> {
    const items = await this.list();
    return items.filter((item) => item.roleCode === roleCode);
  }

  async getById(id: string): Promise<KpiRecord | null> {
    const items = this.readAllOrThrow();
    const match = items.find((item) => item.id === id);
    return match ? structuredClone(match) : null;
  }

  async create(input: CreateKpiRecordInput): Promise<KpiRecord> {
    const parsedInput = createKpiRecordInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data record KPI tidak valid.',
      );
    }

    const existing = this.readAllOrThrow();
    const timestamp = this.now().toISOString();
    const sanitizedRoleCode = parsedInput.data.roleCode.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const documentNumber = generateLocalDocumentNumber(
      `PMPI-KPI-${sanitizedRoleCode}`,
      parsedInput.data.period.evaluationDate,
      existing.map((item) => item.documentNumber),
    );

    const record = kpiRecordSchema.parse({
      id: this.idGenerator(),
      documentNumber,
      schemaVersion: CURRENT_KPI_RECORD_SCHEMA_VERSION,
      ...parsedInput.data,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    this.writeAllAtomically([record, ...existing], timestamp);
    return structuredClone(record);
  }

  async updateDraft(id: string, input: UpdateKpiRecordInput): Promise<KpiRecord> {
    const parsedInput = updateKpiRecordInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Perubahan draf record KPI tidak valid.',
      );
    }

    const existing = this.readAllOrThrow();
    const index = existing.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf record KPI yang ingin diubah tidak ditemukan.',
      );
    }

    const current = existing[index];
    if (current.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya record KPI berstatus draf lokal yang dapat diubah.',
      );
    }

    const timestamp = this.now().toISOString();
    const updated = kpiRecordSchema.parse({
      ...current,
      ...parsedInput.data,
      roleCode: current.roleCode,
      roleSlug: current.roleSlug,
      updatedAt: timestamp,
    });

    const next = [...existing];
    next[index] = updated;
    this.writeAllAtomically(next, timestamp);
    return structuredClone(updated);
  }

  async deleteDraft(id: string): Promise<void> {
    const existing = this.readAllOrThrow();
    const target = existing.find((item) => item.id === id);
    if (!target) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf record KPI yang ingin dihapus tidak ditemukan.',
      );
    }

    if (target.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya record KPI berstatus draf lokal yang dapat dihapus.',
      );
    }

    const next = existing.filter((item) => item.id !== id);
    this.writeAllAtomically(next, this.now().toISOString());
  }

  async exportAll(roleCode?: string): Promise<KpiRecordExportBundle> {
    const items = roleCode ? await this.listByRoleCode(roleCode) : await this.list();
    return {
      schemaVersion: CURRENT_KPI_RECORD_SCHEMA_VERSION,
      exportedAt: this.now().toISOString(),
      source: 'local-browser-storage',
      items,
    };
  }

  inspectRawSnapshot(): string | null {
    if (!this.storage) return null;
    try {
      return this.storage.getItem(KPI_RECORDS_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async clearCorruptedStorage(): Promise<void> {
    const storage = this.requireStorage();
    storage.removeItem(KPI_RECORDS_STORAGE_KEY);
    storage.removeItem(KPI_RECORDS_STORAGE_META_KEY);
  }
}
