import { generateLocalDocumentNumber } from '../../features/documents/document-number';
import { normalizeDepartmentName } from '../../features/employees/employee-proper-case';
import { generateId } from '../../lib/id';
import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
  type LocalDbMetaRecord,
} from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  createKpiRecordInputSchema,
  kpiRecordSchema,
  kpiRecordStorageListSchema,
  updateKpiRecordInputSchema,
  type CreateKpiRecordInput,
  type KpiRecord,
  type UpdateKpiRecordInput,
} from '../schemas/kpi-record-schema';
import {
  CURRENT_KPI_RECORD_SCHEMA_VERSION,
  KPI_RECORDS_STORAGE_KEY,
} from './local-storage-kpi-record-repository';
import {
  StorageRepositoryError,
  type KpiRecordExportBundle,
  type KpiRecordRepository,
} from './repository-contracts';

export const INDEXED_KPI_RECORDS_META_KEY = 'kpiRecords:meta';

export interface IndexedDbKpiRecordRepositoryOptions {
  db?: LocalDatabaseDriver | null;
  legacyStorage?: StorageLike | null;
  now?: () => Date;
  idGenerator?: () => string;
}

export class IndexedDbKpiRecordRepository implements KpiRecordRepository {
  private readonly db: LocalDatabaseDriver | null;
  private readonly legacyStorage: StorageLike | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private initPromise: Promise<void> | null = null;
  private lastRawSnapshot: string | null = null;

  constructor(options: IndexedDbKpiRecordRepositoryOptions = {}) {
    this.db = options.db === undefined ? resolveBrowserIndexedDb() : options.db;
    this.legacyStorage =
      options.legacyStorage === undefined
        ? resolveBrowserLocalStorage()
        : options.legacyStorage;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
  }

  private requireDb(): LocalDatabaseDriver {
    if (!this.db) {
      throw new StorageRepositoryError(
        'STORAGE_UNAVAILABLE',
        'IndexedDB browser tidak tersedia atau diblokir pada perangkat ini.',
      );
    }
    return this.db;
  }

  private buildMeta(recordCount: number, timestamp: string): LocalDbMetaRecord {
    return {
      key: INDEXED_KPI_RECORDS_META_KEY,
      schemaVersion: CURRENT_KPI_RECORD_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount,
    };
  }

  private readLegacyKpiRecords(): KpiRecord[] {
    if (!this.legacyStorage) return [];
    const raw = this.legacyStorage.getItem(KPI_RECORDS_STORAGE_KEY);
    if (raw === null) return [];
    try {
      const parsed = JSON.parse(raw);
      const result = kpiRecordStorageListSchema.safeParse(parsed);
      return result.success ? result.data : [];
    } catch {
      return [];
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.runInitialization().catch((error) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  private async runInitialization(): Promise<void> {
    const db = this.requireDb();
    const existingMeta = await db.get<LocalDbMetaRecord>(
      LOCAL_DB_STORES.meta,
      INDEXED_KPI_RECORDS_META_KEY,
    );

    if (existingMeta) {
      if (existingMeta.schemaVersion !== CURRENT_KPI_RECORD_SCHEMA_VERSION) {
        const rawItems = await db.getAll<unknown>(LOCAL_DB_STORES.kpiRecords);
        this.lastRawSnapshot = JSON.stringify(rawItems, null, 2);
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Versi data record KPI pada IndexedDB tidak cocok dengan versi aplikasi saat ini.',
          this.lastRawSnapshot,
        );
      }
      return;
    }

    const existingRecords = await db.getAll<unknown>(LOCAL_DB_STORES.kpiRecords);
    const timestamp = this.now().toISOString();
    if (existingRecords.length > 0) {
      const validated = kpiRecordStorageListSchema.safeParse(existingRecords);
      if (!validated.success) {
        this.lastRawSnapshot = JSON.stringify(existingRecords, null, 2);
        throw new StorageRepositoryError(
          'MALFORMED_DATA',
          'Struktur data record KPI pada IndexedDB tidak sesuai.',
          this.lastRawSnapshot,
        );
      }
      await db.put(LOCAL_DB_STORES.meta, this.buildMeta(validated.data.length, timestamp));
      return;
    }

    const migrated = this.readLegacyKpiRecords();
    if (migrated.length > 0) {
      await db.replaceAllWithMeta(
        LOCAL_DB_STORES.kpiRecords,
        migrated,
        this.buildMeta(migrated.length, timestamp),
      );
      return;
    }

    await db.put(LOCAL_DB_STORES.meta, this.buildMeta(0, timestamp));
  }

  private async readAllValidated(): Promise<KpiRecord[]> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const rawRecords = await db.getAll<unknown>(LOCAL_DB_STORES.kpiRecords);

    const hasForeignVersion = rawRecords.some(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        'schemaVersion' in entry &&
        (entry as { schemaVersion?: unknown }).schemaVersion !==
          CURRENT_KPI_RECORD_SCHEMA_VERSION,
    );
    if (hasForeignVersion) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Sebagian record KPI di IndexedDB memiliki versi format berbeda dan tetap dipertahankan.',
        this.lastRawSnapshot,
      );
    }

    const result = kpiRecordStorageListSchema.safeParse(rawRecords);
    if (!result.success) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data record KPI pada IndexedDB tidak sesuai.',
        this.lastRawSnapshot,
      );
    }

    this.lastRawSnapshot = null;
    return result.data.map((item) => ({
      ...item,
      departmentName: normalizeDepartmentName(item.departmentName),
    }));
  }

  async list(): Promise<KpiRecord[]> {
    const items = await this.readAllValidated();
    return structuredClone(
      [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }

  async listByRoleCode(roleCode: string): Promise<KpiRecord[]> {
    const items = await this.list();
    return items.filter((item) => item.roleCode === roleCode);
  }

  async getById(id: string): Promise<KpiRecord | null> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const raw = await db.get<unknown>(LOCAL_DB_STORES.kpiRecords, id);
    if (!raw) return null;

    const parsed = kpiRecordSchema.safeParse(raw);
    if (!parsed.success) {
      this.lastRawSnapshot = JSON.stringify(raw, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data record KPI pada IndexedDB rusak.',
        this.lastRawSnapshot,
      );
    }

    return structuredClone({
      ...parsed.data,
      departmentName: normalizeDepartmentName(parsed.data.departmentName),
    });
  }

  async create(input: CreateKpiRecordInput): Promise<KpiRecord> {
    const parsedInput = createKpiRecordInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data record KPI tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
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

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.kpiRecords,
        record,
        this.buildMeta(existing.length + 1, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan record KPI ke IndexedDB lokal.',
      );
    }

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

    const existing = await this.readAllValidated();
    const current = existing.find((item) => item.id === id);
    if (!current) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf record KPI yang ingin diubah tidak ditemukan.',
      );
    }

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

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.kpiRecords,
        updated,
        this.buildMeta(existing.length, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal memperbarui record KPI pada IndexedDB lokal.',
      );
    }

    return structuredClone(updated);
  }

  async deleteDraft(id: string): Promise<void> {
    const existing = await this.readAllValidated();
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

    const timestamp = this.now().toISOString();
    const db = this.requireDb();
    try {
      await db.deleteRecordWithMeta(
        LOCAL_DB_STORES.kpiRecords,
        id,
        this.buildMeta(Math.max(0, existing.length - 1), timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menghapus record KPI dari IndexedDB lokal.',
      );
    }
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
    return this.lastRawSnapshot;
  }

  async clearCorruptedStorage(): Promise<void> {
    const db = this.requireDb();
    await db.clearStoreAndMeta(LOCAL_DB_STORES.kpiRecords, INDEXED_KPI_RECORDS_META_KEY);
    this.initPromise = null;
    this.lastRawSnapshot = null;
  }
}
