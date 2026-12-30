import { CATEGORY_DOCUMENT_PREFIX, generateLocalDocumentNumber } from '../../features/documents/document-number';
import { normalizeDepartmentName } from '../../features/employees/employee-proper-case';
import { generateId } from '../../lib/id';
import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
  type LocalDbMetaRecord,
} from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import { leaveRequestStorageListSchema } from '../schemas/leave-request-schema';
import {
  createSubmissionInputSchema,
  submissionRequestSchema,
  submissionStorageListSchema,
  updateSubmissionInputSchema,
  type CreateSubmissionInput,
  type SubmissionRequest,
  type UpdateSubmissionInput,
} from '../schemas/submission-request-schema';
import type { LetterNumberRegisterEntry } from '../schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../schemas/submission-type-schema';
import { LEAVE_REQUESTS_STORAGE_KEY } from './local-storage-leave-request-repository';
import {
  applyOfficialHrgaNumbers,
  CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
  enrichSubmissionDetails,
  mapLegacyLeaveToSubmission,
  migrateLegacyV2RecordIfNeeded,
  SUBMISSIONS_STORAGE_KEY,
} from './local-storage-submission-repository';
import {
  StorageRepositoryError,
  type SubmissionExportBundle,
  type SubmissionRepository,
} from './repository-contracts';

export const INDEXED_SUBMISSIONS_META_KEY = 'submissions:meta';
const SUPPORTED_SUBMISSION_SCHEMA_VERSIONS = new Set<unknown>([2, 3]);

export interface IndexedDbSubmissionRepositoryOptions {
  db?: LocalDatabaseDriver | null;
  legacyStorage?: StorageLike | null;
  now?: () => Date;
  idGenerator?: () => string;
  listRegisterEntries?: () => Promise<LetterNumberRegisterEntry[]>;
}

export class IndexedDbSubmissionRepository implements SubmissionRepository {
  private readonly db: LocalDatabaseDriver | null;
  private readonly legacyStorage: StorageLike | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private readonly listRegisterEntries?: () => Promise<LetterNumberRegisterEntry[]>;
  private initPromise: Promise<void> | null = null;
  private lastRawSnapshot: string | null = null;

  constructor(options: IndexedDbSubmissionRepositoryOptions = {}) {
    this.db = options.db === undefined ? resolveBrowserIndexedDb() : options.db;
    this.legacyStorage =
      options.legacyStorage === undefined
        ? resolveBrowserLocalStorage()
        : options.legacyStorage;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
    this.listRegisterEntries = options.listRegisterEntries;
  }

  private async loadRegisterEntriesSafely(): Promise<LetterNumberRegisterEntry[]> {
    if (this.listRegisterEntries) {
      try {
        return await this.listRegisterEntries();
      } catch {
        return [];
      }
    }
    if (!this.db) return [];
    try {
      const raw = await this.db.getAll<LetterNumberRegisterEntry>(
        LOCAL_DB_STORES.letterNumberRegisters,
      );
      return raw;
    } catch {
      return [];
    }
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
      key: INDEXED_SUBMISSIONS_META_KEY,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount,
    };
  }

  private readLegacySubmissions(): SubmissionRequest[] | null {
    if (!this.legacyStorage) return null;

    const rawV2 = this.legacyStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    if (rawV2 !== null) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawV2);
      } catch {
        return null;
      }
      const normalized = Array.isArray(parsed)
        ? parsed.map(migrateLegacyV2RecordIfNeeded)
        : parsed;
      const result = submissionStorageListSchema.safeParse(normalized);
      return result.success ? result.data : null;
    }

    const rawV1 = this.legacyStorage.getItem(LEAVE_REQUESTS_STORAGE_KEY);
    if (rawV1 !== null) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawV1);
      } catch {
        return null;
      }
      const result = leaveRequestStorageListSchema.safeParse(parsed);
      return result.success ? result.data.map(mapLegacyLeaveToSubmission) : null;
    }

    return null;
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
      INDEXED_SUBMISSIONS_META_KEY,
    );

    if (existingMeta) {
      if (!SUPPORTED_SUBMISSION_SCHEMA_VERSIONS.has(existingMeta.schemaVersion)) {
        const rawItems = await db.getAll<unknown>(LOCAL_DB_STORES.submissions);
        this.lastRawSnapshot = JSON.stringify(rawItems, null, 2);
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Versi data dokumen pada IndexedDB tidak cocok dengan versi aplikasi saat ini.',
          this.lastRawSnapshot,
        );
      }
      return;
    }

    const existingRecords = await db.getAll<unknown>(LOCAL_DB_STORES.submissions);
    const timestamp = this.now().toISOString();
    if (existingRecords.length > 0) {
      const normalized = existingRecords.map(migrateLegacyV2RecordIfNeeded);
      const validated = submissionStorageListSchema.safeParse(normalized);
      if (!validated.success) {
        this.lastRawSnapshot = JSON.stringify(existingRecords, null, 2);
        throw new StorageRepositoryError(
          'MALFORMED_DATA',
          'Struktur data dokumen pada IndexedDB tidak sesuai dan tetap dipertahankan.',
          this.lastRawSnapshot,
        );
      }
      await db.put(LOCAL_DB_STORES.meta, this.buildMeta(validated.data.length, timestamp));
      return;
    }

    const migrated = this.readLegacySubmissions() ?? [];
    if (migrated.length > 0) {
      await db.replaceAllWithMeta(
        LOCAL_DB_STORES.submissions,
        migrated,
        this.buildMeta(migrated.length, timestamp),
      );
      return;
    }

    await db.put(LOCAL_DB_STORES.meta, this.buildMeta(0, timestamp));
  }

  private async readAllValidated(): Promise<SubmissionRequest[]> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const rawRecords = await db.getAll<unknown>(LOCAL_DB_STORES.submissions);

    const hasForeignVersion = rawRecords.some(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        'schemaVersion' in entry &&
        !SUPPORTED_SUBMISSION_SCHEMA_VERSIONS.has(
          (entry as { schemaVersion?: unknown }).schemaVersion,
        ),
    );
    if (hasForeignVersion) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Sebagian data dokumen di IndexedDB memiliki versi berbeda dan tetap dipertahankan.',
        this.lastRawSnapshot,
      );
    }

    const normalized = rawRecords.map(migrateLegacyV2RecordIfNeeded);
    const result = submissionStorageListSchema.safeParse(normalized);
    if (!result.success) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data dokumen pada IndexedDB tidak sesuai dan tetap dipertahankan.',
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

  async list(): Promise<SubmissionRequest[]> {
    const items = await this.readAllValidated();
    return structuredClone(
      [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }

  async listByCategory(category: SubmissionCategory): Promise<SubmissionRequest[]> {
    const items = await this.list();
    return items.filter((item) => item.category === category);
  }

  async getById(id: string): Promise<SubmissionRequest | null> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const raw = await db.get<unknown>(LOCAL_DB_STORES.submissions, id);
    if (!raw) return null;

    const normalized = migrateLegacyV2RecordIfNeeded(raw);
    const parsed = submissionRequestSchema.safeParse(normalized);
    if (!parsed.success) {
      this.lastRawSnapshot = JSON.stringify(raw, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur dokumen pada IndexedDB tidak sesuai.',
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

  async create(input: CreateSubmissionInput): Promise<SubmissionRequest> {
    const enrichedInput = {
      ...input,
      details: enrichSubmissionDetails(input),
    } as CreateSubmissionInput;

    const parsedInput = createSubmissionInputSchema.safeParse(enrichedInput);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data dokumen tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
    const timestamp = this.now().toISOString();
    const prefix = CATEGORY_DOCUMENT_PREFIX[parsedInput.data.category];
    const documentNumber = generateLocalDocumentNumber(
      prefix,
      parsedInput.data.requestDate,
      existing.map((item) => item.documentNumber),
    );

    const registerEntries = await this.loadRegisterEntriesSafely();
    const finalizedDetails = applyOfficialHrgaNumbers(
      parsedInput.data.category,
      parsedInput.data.details as SubmissionRequest['details'],
      parsedInput.data.requestDate,
      existing,
      undefined,
      registerEntries,
    );

    const record = submissionRequestSchema.parse({
      id: this.idGenerator(),
      documentNumber,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: parsedInput.data.category,
      employee: parsedInput.data.employee,
      details: finalizedDetails,
      requestDate: parsedInput.data.requestDate,
      ...(parsedInput.data.issueCity !== undefined ? { issueCity: parsedInput.data.issueCity } : {}),
      ...(parsedInput.data.fontFamily !== undefined ? { fontFamily: parsedInput.data.fontFamily } : {}),
      ...(parsedInput.data.signatureConfig !== undefined
        ? { signatureConfig: parsedInput.data.signatureConfig }
        : {}),
      ...(parsedInput.data.ccList !== undefined ? { ccList: parsedInput.data.ccList } : {}),
      status: parsedInput.data.status,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.submissions,
        record,
        this.buildMeta(existing.length + 1, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan dokumen ke IndexedDB lokal.',
      );
    }

    return structuredClone(record);
  }

  async updateDraft(id: string, input: UpdateSubmissionInput): Promise<SubmissionRequest> {
    const enrichedInput = {
      ...input,
      details: enrichSubmissionDetails(input),
    } as UpdateSubmissionInput;

    const parsedInput = updateSubmissionInputSchema.safeParse(enrichedInput);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Perubahan draf dokumen tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
    const current = existing.find((item) => item.id === id);
    if (!current) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf dokumen yang ingin diubah tidak ditemukan.',
      );
    }

    if (current.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya dokumen berstatus draf lokal yang dapat diubah.',
      );
    }

    if (current.category !== parsedInput.data.category) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        'Kategori dokumen tidak boleh diubah saat memperbarui draf.',
      );
    }

    const timestamp = this.now().toISOString();
    const registerEntries = await this.loadRegisterEntriesSafely();
    const updatedDetails = applyOfficialHrgaNumbers(
      parsedInput.data.category,
      parsedInput.data.details as SubmissionRequest['details'],
      parsedInput.data.requestDate,
      existing,
      current.id,
      registerEntries,
    );

    const updated = submissionRequestSchema.parse({
      ...current,
      category: parsedInput.data.category,
      employee: parsedInput.data.employee,
      details: updatedDetails,
      requestDate: parsedInput.data.requestDate,
      issueCity: parsedInput.data.issueCity,
      fontFamily: parsedInput.data.fontFamily,
      signatureConfig: parsedInput.data.signatureConfig,
      ccList: parsedInput.data.ccList,
      status: parsedInput.data.status,
      updatedAt: timestamp,
    });

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.submissions,
        updated,
        this.buildMeta(existing.length, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal memperbarui draf dokumen pada IndexedDB lokal.',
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
        'Draf dokumen yang ingin dihapus tidak ditemukan.',
      );
    }

    if (target.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya dokumen berstatus draf lokal yang dapat dihapus.',
      );
    }

    const timestamp = this.now().toISOString();
    const db = this.requireDb();
    try {
      await db.deleteRecordWithMeta(
        LOCAL_DB_STORES.submissions,
        id,
        this.buildMeta(Math.max(0, existing.length - 1), timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menghapus draf dokumen dari IndexedDB lokal.',
      );
    }
  }

  async exportAll(category?: SubmissionCategory): Promise<SubmissionExportBundle> {
    const items = category ? await this.listByCategory(category) : await this.list();
    return {
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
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
    await db.clearStoreAndMeta(LOCAL_DB_STORES.submissions, INDEXED_SUBMISSIONS_META_KEY);
    this.initPromise = null;
    this.lastRawSnapshot = null;
  }
}
