import { normalizeDepartmentName } from '../../features/employees/employee-proper-case';
import { generateLocalLeaveDocumentNumber } from '../../features/leave-requests/leave-request-number';
import { generateId } from '../../lib/id';
import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
  type LocalDbMetaRecord,
} from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  createLeaveRequestInputSchema,
  leaveRequestSchema,
  leaveRequestStorageListSchema,
  updateLeaveRequestInputSchema,
  type CreateLeaveRequestInput,
  type LeaveRequest,
  type UpdateLeaveRequestInput,
} from '../schemas/leave-request-schema';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  LEAVE_REQUESTS_STORAGE_KEY,
} from './local-storage-leave-request-repository';
import {
  StorageRepositoryError,
  type LeaveRequestExportBundle,
  type LeaveRequestRepository,
} from './repository-contracts';

export const INDEXED_LEAVE_REQUESTS_META_KEY = 'leaveRequests:meta';

export interface IndexedDbLeaveRequestRepositoryOptions {
  db?: LocalDatabaseDriver | null;
  legacyStorage?: StorageLike | null;
  documentPrefix?: string;
  now?: () => Date;
  idGenerator?: () => string;
}

export class IndexedDbLeaveRequestRepository implements LeaveRequestRepository {
  private readonly db: LocalDatabaseDriver | null;
  private readonly legacyStorage: StorageLike | null;
  private readonly documentPrefix: string;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private initPromise: Promise<void> | null = null;
  private lastRawSnapshot: string | null = null;

  constructor(options: IndexedDbLeaveRequestRepositoryOptions = {}) {
    this.db = options.db === undefined ? resolveBrowserIndexedDb() : options.db;
    this.legacyStorage =
      options.legacyStorage === undefined
        ? resolveBrowserLocalStorage()
        : options.legacyStorage;
    this.documentPrefix = options.documentPrefix ?? 'PMPI-CUTI';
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
      key: INDEXED_LEAVE_REQUESTS_META_KEY,
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount,
    };
  }

  private readLegacyLeaveRequests(): LeaveRequest[] {
    if (!this.legacyStorage) return [];
    const raw = this.legacyStorage.getItem(LEAVE_REQUESTS_STORAGE_KEY);
    if (raw === null) return [];
    try {
      const parsed = JSON.parse(raw);
      const result = leaveRequestStorageListSchema.safeParse(parsed);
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
      INDEXED_LEAVE_REQUESTS_META_KEY,
    );

    if (existingMeta) {
      if (existingMeta.schemaVersion !== CURRENT_STORAGE_SCHEMA_VERSION) {
        const rawItems = await db.getAll<unknown>(LOCAL_DB_STORES.leaveRequests);
        this.lastRawSnapshot = JSON.stringify(rawItems, null, 2);
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Versi data pengajuan cuti pada IndexedDB tidak cocok dengan versi saat ini.',
          this.lastRawSnapshot,
        );
      }
      return;
    }

    const existingRecords = await db.getAll<unknown>(LOCAL_DB_STORES.leaveRequests);
    const timestamp = this.now().toISOString();
    if (existingRecords.length > 0) {
      const validated = leaveRequestStorageListSchema.safeParse(existingRecords);
      if (!validated.success) {
        this.lastRawSnapshot = JSON.stringify(existingRecords, null, 2);
        throw new StorageRepositoryError(
          'MALFORMED_DATA',
          'Struktur data pengajuan cuti pada IndexedDB tidak sesuai.',
          this.lastRawSnapshot,
        );
      }
      await db.put(LOCAL_DB_STORES.meta, this.buildMeta(validated.data.length, timestamp));
      return;
    }

    const migrated = this.readLegacyLeaveRequests();
    if (migrated.length > 0) {
      await db.replaceAllWithMeta(
        LOCAL_DB_STORES.leaveRequests,
        migrated,
        this.buildMeta(migrated.length, timestamp),
      );
      return;
    }

    await db.put(LOCAL_DB_STORES.meta, this.buildMeta(0, timestamp));
  }

  private async readAllValidated(): Promise<LeaveRequest[]> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const rawRecords = await db.getAll<unknown>(LOCAL_DB_STORES.leaveRequests);

    const hasForeignVersion = rawRecords.some(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        'schemaVersion' in entry &&
        (entry as { schemaVersion?: unknown }).schemaVersion !==
          CURRENT_STORAGE_SCHEMA_VERSION,
    );
    if (hasForeignVersion) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Sebagian data pengajuan cuti di IndexedDB memiliki versi berbeda.',
        this.lastRawSnapshot,
      );
    }

    const result = leaveRequestStorageListSchema.safeParse(rawRecords);
    if (!result.success) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data pengajuan cuti pada IndexedDB tidak sesuai.',
        this.lastRawSnapshot,
      );
    }

    this.lastRawSnapshot = null;
    return result.data.map((item) => ({
      ...item,
      employee: {
        ...item.employee,
        department: normalizeDepartmentName(item.employee.department),
      },
    }));
  }

  async list(): Promise<LeaveRequest[]> {
    const items = await this.readAllValidated();
    return structuredClone(
      [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }

  async getById(id: string): Promise<LeaveRequest | null> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const raw = await db.get<unknown>(LOCAL_DB_STORES.leaveRequests, id);
    if (!raw) return null;

    const parsed = leaveRequestSchema.safeParse(raw);
    if (!parsed.success) {
      this.lastRawSnapshot = JSON.stringify(raw, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data pengajuan cuti pada IndexedDB rusak.',
        this.lastRawSnapshot,
      );
    }

    return structuredClone({
      ...parsed.data,
      employee: {
        ...parsed.data.employee,
        department: normalizeDepartmentName(parsed.data.employee.department),
      },
    });
  }

  async create(input: CreateLeaveRequestInput): Promise<LeaveRequest> {
    const parsedInput = createLeaveRequestInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data pengajuan cuti tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
    const timestamp = this.now().toISOString();
    const documentNumber = generateLocalLeaveDocumentNumber(
      this.documentPrefix,
      parsedInput.data.requestDate,
      existing.map((item) => item.documentNumber),
    );

    const record: LeaveRequest = leaveRequestSchema.parse({
      id: this.idGenerator(),
      documentNumber,
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      employee: parsedInput.data.employee,
      leave: parsedInput.data.leave,
      requestDate: parsedInput.data.requestDate,
      status: parsedInput.data.status,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.leaveRequests,
        record,
        this.buildMeta(existing.length + 1, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan pengajuan cuti ke IndexedDB lokal.',
      );
    }

    return structuredClone(record);
  }

  async updateDraft(id: string, input: UpdateLeaveRequestInput): Promise<LeaveRequest> {
    const parsedInput = updateLeaveRequestInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Perubahan draf pengajuan tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
    const current = existing.find((item) => item.id === id);
    if (!current) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf pengajuan cuti yang ingin diubah tidak ditemukan.',
      );
    }

    if (current.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya pengajuan berstatus draf lokal yang dapat diubah.',
      );
    }

    const timestamp = this.now().toISOString();
    const updated: LeaveRequest = leaveRequestSchema.parse({
      ...current,
      employee: parsedInput.data.employee,
      leave: parsedInput.data.leave,
      requestDate: parsedInput.data.requestDate,
      status: parsedInput.data.status,
      updatedAt: timestamp,
    });

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.leaveRequests,
        updated,
        this.buildMeta(existing.length, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal memperbarui draf pengajuan cuti pada IndexedDB lokal.',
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
        'Draf pengajuan cuti yang ingin dihapus tidak ditemukan.',
      );
    }

    if (target.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya pengajuan berstatus draf lokal yang dapat dihapus.',
      );
    }

    const timestamp = this.now().toISOString();
    const db = this.requireDb();
    try {
      await db.deleteRecordWithMeta(
        LOCAL_DB_STORES.leaveRequests,
        id,
        this.buildMeta(Math.max(0, existing.length - 1), timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menghapus draf pengajuan cuti dari IndexedDB lokal.',
      );
    }
  }

  async exportAll(): Promise<LeaveRequestExportBundle> {
    const items = await this.list();
    return {
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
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
    await db.clearStoreAndMeta(
      LOCAL_DB_STORES.leaveRequests,
      INDEXED_LEAVE_REQUESTS_META_KEY,
    );
    this.initPromise = null;
    this.lastRawSnapshot = null;
  }
}
