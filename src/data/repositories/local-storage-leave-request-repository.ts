import { generateLocalLeaveDocumentNumber } from '../../features/leave-requests/leave-request-number';
import { generateId } from '../../lib/id';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  createLeaveRequestInputSchema,
  leaveRequestSchema,
  leaveRequestStorageListSchema,
  storageMetaSchema,
  updateLeaveRequestInputSchema,
  type CreateLeaveRequestInput,
  type LeaveRequest,
  type StorageMeta,
  type UpdateLeaveRequestInput,
} from '../schemas/leave-request-schema';
import {
  StorageRepositoryError,
  type LeaveRequestExportBundle,
  type LeaveRequestRepository,
} from './repository-contracts';

export const LEAVE_REQUESTS_STORAGE_KEY = 'my-pmpi:v1:leave-requests';
export const STORAGE_META_KEY = 'my-pmpi:v1:storage-meta';
export const CURRENT_STORAGE_SCHEMA_VERSION = 1;

export interface LocalStorageLeaveRequestRepositoryOptions {
  storage?: StorageLike | null;
  documentPrefix?: string;
  now?: () => Date;
  idGenerator?: () => string;
}

export class LocalStorageLeaveRequestRepository implements LeaveRequestRepository {
  private readonly storage: StorageLike | null;
  private readonly documentPrefix: string;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;

  constructor(options: LocalStorageLeaveRequestRepositoryOptions = {}) {
    this.storage =
      options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
    this.documentPrefix = options.documentPrefix ?? 'PMPI-CUTI';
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
    const rawMeta = storage.getItem(STORAGE_META_KEY);
    if (rawMeta === null) {
      return;
    }

    let parsedMeta: unknown;
    try {
      parsedMeta = JSON.parse(rawMeta);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Metadata penyimpanan lokal rusak dan tidak dapat dibaca. Data lama tetap dipertahankan.',
        storage.getItem(LEAVE_REQUESTS_STORAGE_KEY),
      );
    }

    if (
      typeof parsedMeta === 'object' &&
      parsedMeta !== null &&
      'schemaVersion' in parsedMeta &&
      (parsedMeta as { schemaVersion?: unknown }).schemaVersion !==
        CURRENT_STORAGE_SCHEMA_VERSION
    ) {
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi data penyimpanan lokal tidak cocok dengan versi aplikasi saat ini. Data lama tetap dipertahankan.',
        storage.getItem(LEAVE_REQUESTS_STORAGE_KEY),
      );
    }

    const validatedMeta = storageMetaSchema.safeParse(parsedMeta);
    if (!validatedMeta.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Format metadata penyimpanan lokal tidak valid. Data lama tetap dipertahankan.',
        storage.getItem(LEAVE_REQUESTS_STORAGE_KEY),
      );
    }
  }

  private readAllOrThrow(): LeaveRequest[] {
    const storage = this.requireStorage();
    this.assertMetaVersion(storage);

    const raw = storage.getItem(LEAVE_REQUESTS_STORAGE_KEY);
    if (raw === null) {
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data pengajuan cuti yang tersimpan di browser rusak dan tidak ditimpa otomatis. Anda dapat mengekspor data mentah untuk pemulihan.',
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
            CURRENT_STORAGE_SCHEMA_VERSION,
      );
      if (hasForeignVersion) {
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Sebagian data pengajuan memiliki versi format yang berbeda dan tetap dipertahankan agar tidak hilang.',
          raw,
        );
      }
    }

    const result = leaveRequestStorageListSchema.safeParse(parsed);
    if (!result.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data pengajuan cuti pada browser tidak sesuai dan tetap dipertahankan agar tidak hilang.',
        raw,
      );
    }

    return result.data;
  }

  private writeAllAtomically(items: LeaveRequest[], timestamp: string): void {
    const storage = this.requireStorage();
    const validatedItems = leaveRequestStorageListSchema.parse(items);
    const meta: StorageMeta = storageMetaSchema.parse({
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount: validatedItems.length,
    });

    const serializedItems = JSON.stringify(validatedItems);
    const serializedMeta = JSON.stringify(meta);

    try {
      storage.setItem(LEAVE_REQUESTS_STORAGE_KEY, serializedItems);
      storage.setItem(STORAGE_META_KEY, serializedMeta);
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan data ke penyimpanan browser. Periksa sisa kapasitas penyimpanan perangkat Anda.',
      );
    }
  }

  async list(): Promise<LeaveRequest[]> {
    const items = this.readAllOrThrow();
    return structuredClone(
      [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }

  async getById(id: string): Promise<LeaveRequest | null> {
    const items = this.readAllOrThrow();
    const match = items.find((item) => item.id === id);
    return match ? structuredClone(match) : null;
  }

  async create(input: CreateLeaveRequestInput): Promise<LeaveRequest> {
    const parsedInput = createLeaveRequestInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data pengajuan cuti tidak valid.',
      );
    }

    // Read first so corrupted storage is never silently overwritten.
    const existing = this.readAllOrThrow();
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

    this.writeAllAtomically([record, ...existing], timestamp);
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

    const existing = this.readAllOrThrow();
    const index = existing.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf pengajuan cuti yang ingin diubah tidak ditemukan.',
      );
    }

    const current = existing[index];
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
        'Draf pengajuan cuti yang ingin dihapus tidak ditemukan.',
      );
    }

    if (target.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya pengajuan berstatus draf lokal yang dapat dihapus.',
      );
    }

    const next = existing.filter((item) => item.id !== id);
    this.writeAllAtomically(next, this.now().toISOString());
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
    if (!this.storage) return null;
    try {
      return this.storage.getItem(LEAVE_REQUESTS_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  /**
   * Explicitly resets storage keys ONLY when initiated by user recovery action.
   */
  async clearCorruptedStorage(): Promise<void> {
    const storage = this.requireStorage();
    storage.removeItem(LEAVE_REQUESTS_STORAGE_KEY);
    storage.removeItem(STORAGE_META_KEY);
  }
}
