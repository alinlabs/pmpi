import {
  extractLetterNumberMetadata,
  findLetterBookFromCategory,
  resolveLetterBookFromLetterText,
  resolveRegisterEntryBook,
} from '../../features/documents/hrga-letter-number';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import { generateId } from '../../lib/id';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import { loadDefaultCsvLetterNumberRegisters } from '../json/letter-number-register-seed';
import {
  createLetterNumberRegisterInputSchema,
  letterBookSchema,
  letterNumberRegisterEntrySchema,
  letterNumberRegisterStorageListSchema,
  letterNumberRegisterStorageMetaSchema,
  updateLetterNumberRegisterInputSchema,
  type CreateLetterNumberRegisterInput,
  type LetterBookId,
  type LetterNumberRegisterEntry,
  type LetterNumberRegisterStorageMeta,
  type UpdateLetterNumberRegisterInput,
} from '../schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../schemas/submission-type-schema';
import {
  StorageRepositoryError,
  type BulkCreateLetterNumberRegisterResult,
  type LetterNumberRegisterExportBundle,
  type LetterNumberRegisterRepository,
} from './repository-contracts';

export const LETTER_NUMBER_REGISTER_STORAGE_KEY = 'my-pmpi:v1:letter-number-register';
export const LETTER_NUMBER_REGISTER_STORAGE_META_KEY =
  'my-pmpi:v1:letter-number-register-meta';
export const CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION = 1;
export const DEFAULT_LETTER_REGISTER_SEED_TAG = 'csv-nomor-surat-7books-v1';

export interface LocalStorageLetterNumberRegisterRepositoryOptions {
  storage?: StorageLike | null;
  now?: () => Date;
  idGenerator?: () => string;
  seedDefaults?: boolean;
  seedProvider?: () => LetterNumberRegisterEntry[];
}

export function normalizeRegisterLetterKey(
  categoryOrBook: SubmissionCategory | LetterBookId,
  letterNumber: string,
  explicitBook?: LetterBookId,
): string {
  const parsedBook = explicitBook
    ? explicitBook
    : letterBookSchema.safeParse(categoryOrBook).success
      ? (categoryOrBook as LetterBookId)
      : (findLetterBookFromCategory(categoryOrBook as SubmissionCategory) ??
        resolveLetterBookFromLetterText(letterNumber) ??
        categoryOrBook);

  return `${parsedBook}::${letterNumber.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID')}`;
}

export function mergeLetterNumberRegisterSeeds(
  existing: readonly LetterNumberRegisterEntry[],
  seedEntries: readonly LetterNumberRegisterEntry[],
): LetterNumberRegisterEntry[] {
  const next: LetterNumberRegisterEntry[] = existing.map((entry) => ({
    ...entry,
    letterBook: entry.letterBook ?? resolveRegisterEntryBook(entry),
  }));
  const seenKeys = new Set(
    next.map((entry) =>
      normalizeRegisterLetterKey(entry.category, entry.letterNumber, entry.letterBook),
    ),
  );
  const seenIds = new Set(next.map((entry) => entry.id));

  for (const seed of seedEntries) {
    const key = normalizeRegisterLetterKey(
      seed.category,
      seed.letterNumber,
      seed.letterBook,
    );
    if (seenKeys.has(key) || seenIds.has(seed.id)) {
      continue;
    }
    seenKeys.add(key);
    seenIds.add(seed.id);
    next.push({ ...seed });
  }

  return next;
}

export function sortLetterNumberRegisterEntries(
  items: readonly LetterNumberRegisterEntry[],
): LetterNumberRegisterEntry[] {
  return [...items].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    const seqA = a.sequenceNumber ?? -1;
    const seqB = b.sequenceNumber ?? -1;
    if (seqB !== seqA) return seqB - seqA;
    const dateA = a.letterDate || a.updatedAt;
    const dateB = b.letterDate || b.updatedAt;
    if (dateB !== dateA) return dateB.localeCompare(dateA);
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function buildLetterNumberRegisterEntry(params: {
  id: string;
  input: CreateLetterNumberRegisterInput;
  createdAt: string;
  updatedAt: string;
}): LetterNumberRegisterEntry {
  const { id, input, createdAt, updatedAt } = params;
  const parsed = createLetterNumberRegisterInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new StorageRepositoryError(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Data register nomor surat tidak valid.',
    );
  }

  const extracted = extractLetterNumberMetadata(parsed.data.letterNumber, {
    letterDate: parsed.data.letterDate,
    fallbackYear: parsed.data.year,
  });

  const recipientName = parsed.data.recipientName
    ? formatContractPersonName(parsed.data.recipientName)
    : undefined;

  const resolvedBook: LetterBookId =
    parsed.data.letterBook ??
    findLetterBookFromCategory(parsed.data.category) ??
    resolveLetterBookFromLetterText(
      parsed.data.letterNumber,
      [parsed.data.letterCode, parsed.data.notes].filter(Boolean).join(' '),
    ) ??
    'umum';

  return letterNumberRegisterEntrySchema.parse({
    id,
    schemaVersion: CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
    letterBook: resolvedBook,
    category: parsed.data.category,
    letterNumber: parsed.data.letterNumber,
    sequenceNumber: parsed.data.sequenceNumber ?? extracted.sequenceNumber,
    letterCode: parsed.data.letterCode ?? extracted.letterCode,
    monthToken: parsed.data.monthToken ?? extracted.monthToken,
    year: parsed.data.year ?? extracted.year,
    letterDate: parsed.data.letterDate,
    recipientName,
    notes: parsed.data.notes,
    createdAt,
    updatedAt,
  });
}

export class LocalStorageLetterNumberRegisterRepository
  implements LetterNumberRegisterRepository
{
  private readonly storage: StorageLike | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private readonly seedDefaults: boolean;
  private readonly seedProvider: () => LetterNumberRegisterEntry[];

  constructor(options: LocalStorageLetterNumberRegisterRepositoryOptions = {}) {
    this.storage =
      options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
    this.seedDefaults = options.seedDefaults ?? true;
    this.seedProvider = options.seedProvider ?? loadDefaultCsvLetterNumberRegisters;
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

  private readMetaOrThrow(storage: StorageLike): LetterNumberRegisterStorageMeta | null {
    const rawMeta = storage.getItem(LETTER_NUMBER_REGISTER_STORAGE_META_KEY);
    if (rawMeta === null) {
      return null;
    }

    let parsedMeta: unknown;
    try {
      parsedMeta = JSON.parse(rawMeta);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Metadata register nomor surat rusak dan tidak dapat dibaca. Data lama tetap dipertahankan.',
        storage.getItem(LETTER_NUMBER_REGISTER_STORAGE_KEY),
      );
    }

    if (
      typeof parsedMeta === 'object' &&
      parsedMeta !== null &&
      'schemaVersion' in parsedMeta &&
      (parsedMeta as { schemaVersion?: unknown }).schemaVersion !==
        CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION
    ) {
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi data register nomor surat tidak cocok dengan versi aplikasi saat ini.',
        storage.getItem(LETTER_NUMBER_REGISTER_STORAGE_KEY),
      );
    }

    const parsed = letterNumberRegisterStorageMetaSchema.safeParse(parsedMeta);
    if (!parsed.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Format metadata register nomor surat tidak valid.',
        storage.getItem(LETTER_NUMBER_REGISTER_STORAGE_KEY),
      );
    }
    return parsed.data;
  }

  private readRawItemsOrThrow(storage: StorageLike): LetterNumberRegisterEntry[] {
    const raw = storage.getItem(LETTER_NUMBER_REGISTER_STORAGE_KEY);
    if (raw === null) {
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data register nomor surat pada browser rusak dan tetap dipertahankan.',
        raw,
      );
    }

    const result = letterNumberRegisterStorageListSchema.safeParse(parsed);
    if (!result.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data register nomor surat pada browser tidak sesuai.',
        raw,
      );
    }

    return result.data;
  }

  private readAllOrThrow(): LetterNumberRegisterEntry[] {
    const storage = this.requireStorage();
    const meta = this.readMetaOrThrow(storage);
    const items = this.readRawItemsOrThrow(storage);

    if (
      this.seedDefaults &&
      meta?.seedTag !== DEFAULT_LETTER_REGISTER_SEED_TAG
    ) {
      const merged = mergeLetterNumberRegisterSeeds(items, this.seedProvider());
      this.writeAllAtomically(
        merged,
        this.now().toISOString(),
        DEFAULT_LETTER_REGISTER_SEED_TAG,
      );
      return merged;
    }

    return items;
  }

  private resolveCurrentSeedTag(storage: StorageLike): string | undefined {
    if (!this.seedDefaults) return undefined;
    try {
      return this.readMetaOrThrow(storage)?.seedTag ?? DEFAULT_LETTER_REGISTER_SEED_TAG;
    } catch {
      return DEFAULT_LETTER_REGISTER_SEED_TAG;
    }
  }

  private writeAllAtomically(
    items: LetterNumberRegisterEntry[],
    timestamp: string,
    seedTag?: string,
  ): void {
    const storage = this.requireStorage();
    const validatedItems = letterNumberRegisterStorageListSchema.parse(items);
    const effectiveSeedTag = seedTag ?? this.resolveCurrentSeedTag(storage);
    const meta: LetterNumberRegisterStorageMeta =
      letterNumberRegisterStorageMetaSchema.parse({
        schemaVersion: CURRENT_LETTER_NUMBER_REGISTER_SCHEMA_VERSION,
        updatedAt: timestamp,
        recordCount: validatedItems.length,
        seedTag: effectiveSeedTag,
      });

    try {
      storage.setItem(
        LETTER_NUMBER_REGISTER_STORAGE_KEY,
        JSON.stringify(validatedItems),
      );
      storage.setItem(LETTER_NUMBER_REGISTER_STORAGE_META_KEY, JSON.stringify(meta));
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan register nomor surat ke penyimpanan browser.',
      );
    }
  }

  async list(): Promise<LetterNumberRegisterEntry[]> {
    return structuredClone(sortLetterNumberRegisterEntries(this.readAllOrThrow()));
  }

  async listByCategory(
    category: SubmissionCategory,
  ): Promise<LetterNumberRegisterEntry[]> {
    const all = await this.list();
    return all.filter((entry) => entry.category === category);
  }

  async listByBook(book: LetterBookId): Promise<LetterNumberRegisterEntry[]> {
    const all = await this.list();
    return all.filter((entry) => resolveRegisterEntryBook(entry) === book);
  }

  async getById(id: string): Promise<LetterNumberRegisterEntry | null> {
    const all = this.readAllOrThrow();
    const found = all.find((entry) => entry.id === id);
    return found ? structuredClone(found) : null;
  }

  async create(
    input: CreateLetterNumberRegisterInput,
  ): Promise<LetterNumberRegisterEntry> {
    const existing = this.readAllOrThrow();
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

    this.writeAllAtomically([record, ...existing], timestamp);
    return structuredClone(record);
  }

  async bulkCreate(
    inputs: readonly CreateLetterNumberRegisterInput[],
  ): Promise<BulkCreateLetterNumberRegisterResult> {
    if (inputs.length === 0) {
      return { created: [], skippedDuplicates: 0 };
    }

    const existing = this.readAllOrThrow();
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
      this.writeAllAtomically([...created, ...existing], timestamp);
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

    const existing = this.readAllOrThrow();
    const index = existing.findIndex((entry) => entry.id === id);
    if (index === -1) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data register nomor surat yang ingin diubah tidak ditemukan.',
      );
    }

    const current = existing[index];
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

    const next = [...existing];
    next[index] = updated;
    this.writeAllAtomically(next, timestamp);
    return structuredClone(updated);
  }

  async delete(id: string): Promise<void> {
    const existing = this.readAllOrThrow();
    const exists = existing.some((entry) => entry.id === id);
    if (!exists) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Data register nomor surat yang ingin dihapus tidak ditemukan.',
      );
    }

    const next = existing.filter((entry) => entry.id !== id);
    this.writeAllAtomically(next, this.now().toISOString());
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
    if (!this.storage) return null;
    try {
      return this.storage.getItem(LETTER_NUMBER_REGISTER_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async clearCorruptedStorage(): Promise<void> {
    const storage = this.requireStorage();
    storage.removeItem(LETTER_NUMBER_REGISTER_STORAGE_KEY);
    storage.removeItem(LETTER_NUMBER_REGISTER_STORAGE_META_KEY);
  }
}
