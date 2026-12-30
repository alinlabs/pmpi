import { resolveRegisterEntryBook } from '../../features/documents/hrga-letter-number';
import { generateId } from '../../lib/id';
import {
  LOCAL_DB_STORES,
  resolveBrowserIndexedDb,
  type LocalDatabaseDriver,
  type LocalDbMetaRecord,
} from '../../lib/indexed-db';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import { loadDefaultCsvLetterNumberRegisters } from '../json/letter-number-register-seed';
import {
  letterNumberRegisterEntrySchema,
  letterNumberRegisterStorageListSchema,
  updateLetterNumberRegisterInputSchema,
  type CreateLetterNumberRegisterInput,
  type LetterBookId,
  type LetterNumberRegisterEntry,
  type UpdateLetterNumberRegisterInput,
} from '../schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../schemas/submission-type-schema';
import {
  buildLetterNumberRegisterEntry,
  CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
  DEFAULT_LETTER_REGISTER_SEED_TAG,
  LETTER_NUMBER_REGISTER_STORAGE_KEY,
  mergeLetterNumberRegisterSeeds,
  normalizeRegisterLetterKey,
  sortLetterNumberRegisterEntries,
} from './local-storage-letter-number-register-repository';
import {
  StorageRepositoryError,
  type BulkCreateLetterNumberRegisterResult,
  type LetterNumberRegisterExportBundle,
  type LetterNumberRegisterRepository,
} from './repository-contracts';

export const INDEXED_LETTER_NUMBER_REGISTERS_META_KEY = 'letterNumberRegisters:meta';

export interface IndexedDbLetterNumberRegisterRepositoryOptions {
  db?: LocalDatabaseDriver | null;
  legacyStorage?: StorageLike | null;
  now?: () => Date;
  idGenerator?: () => string;
  seedDefaults?: boolean;
  seedProvider?: () => LetterNumberRegisterEntry[];
}

export class IndexedDbLetterNumberRegisterRepository
  implements LetterNumberRegisterRepository
{
  private readonly db: LocalDatabaseDriver | null;
  private readonly legacyStorage: StorageLike | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private readonly seedDefaults: boolean;
  private readonly seedProvider: () => LetterNumberRegisterEntry[];
  private initPromise: Promise<void> | null = null;
  private activeSeedTag: string | undefined;
  private lastRawSnapshot: string | null = null;

  constructor(options: IndexedDbLetterNumberRegisterRepositoryOptions = {}) {
    this.db = options.db === undefined ? resolveBrowserIndexedDb() : options.db;
    this.legacyStorage =
      options.legacyStorage === undefined
        ? resolveBrowserLocalStorage()
        : options.legacyStorage;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
    this.seedDefaults = options.seedDefaults ?? true;
    this.seedProvider = options.seedProvider ?? loadDefaultCsvLetterNumberRegisters;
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

  private buildMeta(
    recordCount: number,
    timestamp: string,
    seedTag: string | undefined = this.activeSeedTag,
  ): LocalDbMetaRecord {
    return {
      key: INDEXED_LETTER_NUMBER_REGISTERS_META_KEY,
      schemaVersion: CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount,
      seedTag,
    };
  }

  private readLegacyItems(): LetterNumberRegisterEntry[] | null {
    if (!this.legacyStorage) return null;
    const raw = this.legacyStorage.getItem(LETTER_NUMBER_REGISTER_STORAGE_KEY);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      const result = letterNumberRegisterStorageListSchema.safeParse(parsed);
      return result.success ? result.data : null;
    } catch {
      return null;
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
      INDEXED_LETTER_NUMBER_REGISTERS_META_KEY,
    );

    if (existingMeta) {
      if (existingMeta.schemaVersion !== CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION) {
        const rawItems = await db.getAll<unknown>(
          LOCAL_DB_STORES.letterNumberRegisters,
        );
        this.lastRawSnapshot = JSON.stringify(rawItems, null, 2);
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Versi data register nomor surat pada IndexedDB tidak cocok dengan versi aplikasi saat ini.',
          this.lastRawSnapshot,
        );
      }

      this.activeSeedTag = existingMeta.seedTag;

      if (
        this.seedDefaults &&
        existingMeta.seedTag !== DEFAULT_LETTER_REGISTER_SEED_TAG
      ) {
        const rawItems = await db.getAll<unknown>(LOCAL_DB_STORES.letterNumberRegisters);
        const validated = letterNumberRegisterStorageListSchema.safeParse(rawItems);
        if (!validated.success) {
          this.lastRawSnapshot = JSON.stringify(rawItems, null, 2);
          throw new StorageRepositoryError(
            'MALFORMED_DATA',
            'Struktur data register nomor surat pada IndexedDB tidak sesuai dan tetap dipertahankan.',
            this.lastRawSnapshot,
          );
        }

        const merged = mergeLetterNumberRegisterSeeds(
          validated.data,
          this.seedProvider(),
        );
        this.activeSeedTag = DEFAULT_LETTER_REGISTER_SEED_TAG;
        await db.replaceAllWithMeta(
          LOCAL_DB_STORES.letterNumberRegisters,
          merged,
          this.buildMeta(
            merged.length,
            this.now().toISOString(),
            DEFAULT_LETTER_REGISTER_SEED_TAG,
          ),
        );
      }
      return;
    }

    const existingRecords = await db.getAll<unknown>(
      LOCAL_DB_STORES.letterNumberRegisters,
    );
    const timestamp = this.now().toISOString();
    let initialItems: LetterNumberRegisterEntry[] = [];

    if (existingRecords.length > 0) {
      const validated = letterNumberRegisterStorageListSchema.safeParse(existingRecords);
      if (!validated.success) {
        this.lastRawSnapshot = JSON.stringify(existingRecords, null, 2);
        throw new StorageRepositoryError(
          'MALFORMED_DATA',
          'Struktur data register nomor surat pada IndexedDB tidak sesuai dan tetap dipertahankan.',
          this.lastRawSnapshot,
        );
      }
      initialItems = validated.data;
    } else {
      initialItems = this.readLegacyItems() ?? [];
    }

    if (this.seedDefaults) {
      const merged = mergeLetterNumberRegisterSeeds(initialItems, this.seedProvider());
      this.activeSeedTag = DEFAULT_LETTER_REGISTER_SEED_TAG;
      await db.replaceAllWithMeta(
        LOCAL_DB_STORES.letterNumberRegisters,
        merged,
        this.buildMeta(merged.length, timestamp, DEFAULT_LETTER_REGISTER_SEED_TAG),
      );
      return;
    }

    this.activeSeedTag = undefined;
    if (initialItems.length > 0) {
      await db.replaceAllWithMeta(
        LOCAL_DB_STORES.letterNumberRegisters,
        initialItems,
        this.buildMeta(initialItems.length, timestamp, undefined),
      );
      return;
    }

    await db.put(LOCAL_DB_STORES.meta, this.buildMeta(0, timestamp, undefined));
  }

  private async readAllValidated(): Promise<LetterNumberRegisterEntry[]> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const rawRecords = await db.getAll<unknown>(LOCAL_DB_STORES.letterNumberRegisters);

    const hasForeignVersion = rawRecords.some(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        'schemaVersion' in entry &&
        (entry as { schemaVersion?: unknown }).schemaVersion !==
          CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
    );
    if (hasForeignVersion) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Sebagian data register nomor surat di IndexedDB memiliki versi berbeda dan tetap dipertahankan.',
        this.lastRawSnapshot,
      );
    }

    const result = letterNumberRegisterStorageListSchema.safeParse(rawRecords);
    if (!result.success) {
      this.lastRawSnapshot = JSON.stringify(rawRecords, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data register nomor surat pada IndexedDB tidak sesuai dan tetap dipertahankan.',
        this.lastRawSnapshot,
      );
    }

    this.lastRawSnapshot = null;
    return result.data;
  }

  async list(): Promise<LetterNumberRegisterEntry[]> {
    const items = await this.readAllValidated();
    return structuredClone(sortLetterNumberRegisterEntries(items));
  }

  async listByCategory(
    category: SubmissionCategory,
  ): Promise<LetterNumberRegisterEntry[]> {
    const items = await this.list();
    return items.filter((entry) => entry.category === category);
  }

  async listByBook(book: LetterBookId): Promise<LetterNumberRegisterEntry[]> {
    const items = await this.list();
    return items.filter((entry) => resolveRegisterEntryBook(entry) === book);
  }

  async getById(id: string): Promise<LetterNumberRegisterEntry | null> {
    await this.ensureInitialized();
    const db = this.requireDb();
    const raw = await db.get<unknown>(LOCAL_DB_STORES.letterNumberRegisters, id);
    if (!raw) return null;

    const parsed = letterNumberRegisterEntrySchema.safeParse(raw);
    if (!parsed.success) {
      this.lastRawSnapshot = JSON.stringify(raw, null, 2);
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data register nomor surat pada IndexedDB tidak sesuai.',
        this.lastRawSnapshot,
      );
    }

    return structuredClone(parsed.data);
  }

  async create(
    input: CreateLetterNumberRegisterInput,
  ): Promise<LetterNumberRegisterEntry> {
    const existing = await this.readAllValidated();
    const timestamp = this.now().toISOString();
    const record = buildLetterNumberRegisterEntry({
      id: this.idGenerator(),
      input,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const targetKey = normalizeRegisterLetterKey(
      record.category,
      record.letterNumber,
      record.letterBook,
    );
    if (
      existing.some(
        (entry) =>
          normalizeRegisterLetterKey(
            entry.category,
            entry.letterNumber,
            entry.letterBook,
          ) === targetKey,
      )
    ) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        `Nomor surat "${record.letterNumber}" sudah terdaftar pada buku register ini.`,
      );
    }

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.letterNumberRegisters,
        record,
        this.buildMeta(existing.length + 1, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan register nomor surat ke IndexedDB lokal.',
      );
    }

    return structuredClone(record);
  }

  async bulkCreate(
    inputs: readonly CreateLetterNumberRegisterInput[],
  ): Promise<BulkCreateLetterNumberRegisterResult> {
    if (inputs.length === 0) {
      return { created: [], skippedDuplicates: 0 };
    }

    const existing = await this.readAllValidated();
    const timestamp = this.now().toISOString();
    const seenKeys = new Set(
      existing.map((entry) =>
        normalizeRegisterLetterKey(
          entry.category,
          entry.letterNumber,
          entry.letterBook,
        ),
      ),
    );

    const created: LetterNumberRegisterEntry[] = [];
    let skippedDuplicates = 0;

    for (const input of inputs) {
      const candidate = buildLetterNumberRegisterEntry({
        id: this.idGenerator(),
        input,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      const key = normalizeRegisterLetterKey(
        candidate.category,
        candidate.letterNumber,
        candidate.letterBook,
      );
      if (seenKeys.has(key)) {
        skippedDuplicates += 1;
        continue;
      }
      seenKeys.add(key);
      created.push(candidate);
    }

    if (created.length > 0) {
      const db = this.requireDb();
      const nextAll = [...created, ...existing];
      try {
        await db.replaceAllWithMeta(
          LOCAL_DB_STORES.letterNumberRegisters,
          nextAll,
          this.buildMeta(nextAll.length, timestamp),
        );
      } catch {
        throw new StorageRepositoryError(
          'WRITE_FAILED',
          'Gagal mengimpor daftar nomor surat ke IndexedDB lokal.',
        );
      }
    }

    return {
      created: structuredClone(created),
      skippedDuplicates,
    };
  }

  async update(
    id: string,
    input: UpdateLetterNumberRegisterInput,
  ): Promise<LetterNumberRegisterEntry> {
    const parsedInput = updateLetterNumberRegisterInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Perubahan register nomor tidak valid.',
      );
    }

    const existing = await this.readAllValidated();
    const current = existing.find((entry) => entry.id === id);
    if (!current) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data register nomor surat yang ingin diubah tidak ditemukan.',
      );
    }

    const timestamp = this.now().toISOString();
    const updated = buildLetterNumberRegisterEntry({
      id: current.id,
      input,
      createdAt: current.createdAt,
      updatedAt: timestamp,
    });

    const targetKey = normalizeRegisterLetterKey(
      updated.category,
      updated.letterNumber,
      updated.letterBook,
    );
    if (
      existing.some(
        (entry) =>
          entry.id !== id &&
          normalizeRegisterLetterKey(
            entry.category,
            entry.letterNumber,
            entry.letterBook,
          ) === targetKey,
      )
    ) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        `Nomor surat "${updated.letterNumber}" sudah terdaftar pada buku register ini.`,
      );
    }

    const db = this.requireDb();
    try {
      await db.putRecordWithMeta(
        LOCAL_DB_STORES.letterNumberRegisters,
        updated,
        this.buildMeta(existing.length, timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal memperbarui register nomor surat pada IndexedDB lokal.',
      );
    }

    return structuredClone(updated);
  }

  async delete(id: string): Promise<void> {
    const existing = await this.readAllValidated();
    const target = existing.find((entry) => entry.id === id);
    if (!target) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data register nomor surat yang ingin dihapus tidak ditemukan.',
      );
    }

    const timestamp = this.now().toISOString();
    const db = this.requireDb();
    try {
      await db.deleteRecordWithMeta(
        LOCAL_DB_STORES.letterNumberRegisters,
        id,
        this.buildMeta(Math.max(0, existing.length - 1), timestamp),
      );
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menghapus register nomor surat dari IndexedDB lokal.',
      );
    }
  }

  async exportAll(
    category?: SubmissionCategory,
  ): Promise<LetterNumberRegisterExportBundle> {
    const items = category ? await this.listByCategory(category) : await this.list();
    return {
      schemaVersion: CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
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
      LOCAL_DB_STORES.letterNumberRegisters,
      INDEXED_LETTER_NUMBER_REGISTERS_META_KEY,
    );
    this.initPromise = null;
    this.activeSeedTag = undefined;
    this.lastRawSnapshot = null;
  }
}
