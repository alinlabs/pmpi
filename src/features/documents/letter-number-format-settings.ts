import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import type { LetterBookId } from '../../data/schemas/letter-number-register-schema';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';

const LETTER_BOOK_IDS: readonly LetterBookId[] = [
  'pkwt',
  'perjanjian-kerja',
  'paklaring',
  'sk',
  'sp',
  'st',
  'umum',
] as const;

export const LETTER_NUMBER_FORMATS_STORAGE_KEY = 'my-pmpi:v1:letter-number-formats';

export const letterMonthFormatSchema = z.enum(['roman', 'mm']);
export type LetterMonthFormat = z.infer<typeof letterMonthFormatSchema>;

export const letterDateFormatSchema = z.enum(['dd', 'd', 'roman']);
export type LetterDateFormat = z.infer<typeof letterDateFormatSchema>;

export const letterYearFormatSchema = z.enum(['YYYY', 'YY']);
export type LetterYearFormat = z.infer<typeof letterYearFormatSchema>;

export const letterNumberSeparatorSchema = z.enum(['/', '.', '-']);
export type LetterNumberSeparator = z.infer<typeof letterNumberSeparatorSchema>;

export interface ResolvedLetterNumberSeparators {
  seq: LetterNumberSeparator;
  code: LetterNumberSeparator;
  date: LetterNumberSeparator;
  month: LetterNumberSeparator;
}

export function resolveLetterNumberSeparators(input: {
  separator?: LetterNumberSeparator;
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
}): ResolvedLetterNumberSeparators {
  const base: LetterNumberSeparator =
    input.separator === '.' || input.separator === '-' ? input.separator : '/';
  return {
    seq: input.seqSeparator ?? base,
    code: input.codeSeparator ?? base,
    date: input.dateSeparator ?? base,
    month: input.monthSeparator ?? base,
  };
}

export const letterBookFormatSchema = z.object({
  code: z.string().trim().min(1, 'Kode format wajib diisi.').max(40, 'Kode maksimal 40 karakter.'),
  includeDate: z.boolean(),
  dateFormat: letterDateFormatSchema,
  separator: letterNumberSeparatorSchema,
  seqSeparator: letterNumberSeparatorSchema.optional(),
  codeSeparator: letterNumberSeparatorSchema.optional(),
  dateSeparator: letterNumberSeparatorSchema.optional(),
  monthSeparator: letterNumberSeparatorSchema.optional(),
  monthFormat: letterMonthFormatSchema,
  yearFormat: letterYearFormatSchema,
  seqPadding: z.number().int().min(2).max(5),
  resetYearly: z.boolean(),
});

export type LetterBookFormatConfig = z.infer<typeof letterBookFormatSchema>;

export const letterNumberFormatBooksSchema = z.object({
  pkwt: letterBookFormatSchema.optional(),
  'perjanjian-kerja': letterBookFormatSchema.optional(),
  paklaring: letterBookFormatSchema.optional(),
  sk: letterBookFormatSchema.optional(),
  sp: letterBookFormatSchema.optional(),
  st: letterBookFormatSchema.optional(),
  umum: letterBookFormatSchema.optional(),
});

export const letterNumberFormatSettingsSchema = z.object({
  schemaVersion: z.literal(1),
  books: letterNumberFormatBooksSchema,
  updatedAt: z.string(),
});

export type LetterNumberFormatSettings = z.infer<typeof letterNumberFormatSettingsSchema>;
export type LetterNumberFormatBooksMap = Partial<Record<LetterBookId, LetterBookFormatConfig>>;

export const DEFAULT_LETTER_BOOK_FORMATS: Record<LetterBookId, LetterBookFormatConfig> = {
  pkwt: {
    code: 'PKWT-PMPI',
    includeDate: false,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'roman',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  },
  'perjanjian-kerja': {
    code: 'PK/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  },
  paklaring: {
    code: 'SK/HRGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  },
  sk: {
    code: 'SK/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  },
  sp: {
    code: 'SP/HRGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  },
  st: {
    code: 'ST/HRGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  },
  umum: {
    code: 'IN/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  },
};

const DEFAULT_UPDATED_AT = '2026-12-10T00:00:00.000Z';

export function getDefaultBookFormat(bookId: LetterBookId): LetterBookFormatConfig {
  return { ...DEFAULT_LETTER_BOOK_FORMATS[bookId] };
}

export function getDefaultLetterNumberFormatSettings(
  updatedAt = DEFAULT_UPDATED_AT,
): LetterNumberFormatSettings {
  return {
    schemaVersion: 1,
    books: {},
    updatedAt,
  };
}

export function pickMixedSeparatorOverrides(input: {
  separator: LetterNumberSeparator;
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
}): {
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
} {
  const seps = resolveLetterNumberSeparators(input);
  const out: {
    seqSeparator?: LetterNumberSeparator;
    codeSeparator?: LetterNumberSeparator;
    dateSeparator?: LetterNumberSeparator;
    monthSeparator?: LetterNumberSeparator;
  } = {};
  if (seps.seq !== input.separator) out.seqSeparator = seps.seq;
  if (seps.code !== input.separator) out.codeSeparator = seps.code;
  if (seps.date !== input.separator) out.dateSeparator = seps.date;
  if (seps.month !== input.separator) out.monthSeparator = seps.month;
  return out;
}

export function areBookFormatsEqual(
  a: LetterBookFormatConfig,
  b: LetterBookFormatConfig,
): boolean {
  const sepsA = resolveLetterNumberSeparators(a);
  const sepsB = resolveLetterNumberSeparators(b);
  return (
    a.code.trim() === b.code.trim() &&
    a.includeDate === b.includeDate &&
    (!a.includeDate && !b.includeDate ? true : a.dateFormat === b.dateFormat) &&
    sepsA.seq === sepsB.seq &&
    sepsA.code === sepsB.code &&
    (!a.includeDate && !b.includeDate ? true : sepsA.date === sepsB.date) &&
    sepsA.month === sepsB.month &&
    a.monthFormat === b.monthFormat &&
    a.yearFormat === b.yearFormat &&
    a.seqPadding === b.seqPadding &&
    a.resetYearly === b.resetYearly
  );
}

export function resolveEffectiveBookFormat(
  bookId: LetterBookId,
  settings?: LetterNumberFormatSettings | null,
): LetterBookFormatConfig {
  const base = DEFAULT_LETTER_BOOK_FORMATS[bookId];
  const override = settings?.books?.[bookId];
  if (!override) {
    return { ...base };
  }
  const mixed = pickMixedSeparatorOverrides({
    separator: override.separator,
    seqSeparator: override.seqSeparator,
    codeSeparator: override.codeSeparator,
    dateSeparator: override.includeDate ? override.dateSeparator : undefined,
    monthSeparator: override.monthSeparator,
  });
  return {
    code: override.code.trim() || base.code,
    includeDate: override.includeDate,
    dateFormat: override.dateFormat,
    separator: override.separator,
    ...mixed,
    monthFormat: override.monthFormat,
    yearFormat: override.yearFormat,
    seqPadding: override.seqPadding,
    resetYearly: override.resetYearly,
  };
}

export function isBookFormatCustomized(
  bookId: LetterBookId,
  settings?: LetterNumberFormatSettings | null,
): boolean {
  const override = settings?.books?.[bookId];
  if (!override) return false;
  return !areBookFormatsEqual(override, DEFAULT_LETTER_BOOK_FORMATS[bookId]);
}

export function countCustomizedBookFormats(
  settings?: LetterNumberFormatSettings | null,
): number {
  return LETTER_BOOK_IDS.filter((bookId) => isBookFormatCustomized(bookId, settings)).length;
}

export function buildLetterBookFormatPattern(
  format: Pick<
    LetterBookFormatConfig,
    | 'code'
    | 'includeDate'
    | 'separator'
    | 'seqSeparator'
    | 'codeSeparator'
    | 'dateSeparator'
    | 'monthSeparator'
    | 'monthFormat'
    | 'yearFormat'
  > & { dateFormat?: LetterDateFormat },
): string {
  const cleanCode = format.code.trim() || 'SURAT';
  const seps = resolveLetterNumberSeparators(format);
  const yearPattern = format.yearFormat === 'YY' ? 'XX' : 'XXXX';
  if (!format.includeDate) {
    return `XX${seps.seq}${cleanCode}${seps.code}XX${seps.month}${yearPattern}`;
  }
  const dayPattern =
    format.dateFormat === 'roman' ? 'ROM' : format.dateFormat === 'd' ? 'X' : 'XX';
  return `XX${seps.seq}${cleanCode}${seps.code}${dayPattern}${seps.date}XX${seps.month}${yearPattern}`;
}

let cachedSnapshot: LetterNumberFormatSettings = getDefaultLetterNumberFormatSettings();
let hasLoadedSnapshot = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function isLetterNumberSeparator(value: unknown): value is LetterNumberSeparator {
  return value === '/' || value === '.' || value === '-';
}

function normalizeStoredFormatSettings(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') {
    return raw;
  }
  const obj = raw as Record<string, unknown>;
  if (!obj.books || typeof obj.books !== 'object') {
    return raw;
  }
  const rawBooks = obj.books as Record<string, unknown>;
  const normalizedBooks: Record<string, unknown> = {};

  for (const bookId of LETTER_BOOK_IDS) {
    const entry = rawBooks[bookId];
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const item = entry as Record<string, unknown>;
    const rawMonth = item.monthFormat;
    const isLegacyDdMm = rawMonth === 'dd.mm';
    const monthFormat = isLegacyDdMm ? 'mm' : rawMonth;
    const includeDate =
      typeof item.includeDate === 'boolean' ? item.includeDate : isLegacyDdMm;
    const dateFormat: LetterDateFormat =
      item.dateFormat === 'd' || item.dateFormat === 'roman' ? item.dateFormat : 'dd';
    const separator: LetterNumberSeparator = isLetterNumberSeparator(item.separator)
      ? item.separator
      : '/';
    const yearFormat: LetterYearFormat = item.yearFormat === 'YY' ? 'YY' : 'YYYY';
    const seqSeparator = isLetterNumberSeparator(item.seqSeparator)
      ? item.seqSeparator
      : undefined;
    const codeSeparator = isLetterNumberSeparator(item.codeSeparator)
      ? item.codeSeparator
      : undefined;
    const dateSeparator = isLetterNumberSeparator(item.dateSeparator)
      ? item.dateSeparator
      : undefined;
    const monthSeparator = isLetterNumberSeparator(item.monthSeparator)
      ? item.monthSeparator
      : undefined;

    normalizedBooks[bookId] = {
      ...item,
      includeDate,
      dateFormat,
      separator,
      ...(seqSeparator && seqSeparator !== separator ? { seqSeparator } : {}),
      ...(codeSeparator && codeSeparator !== separator ? { codeSeparator } : {}),
      ...(dateSeparator && dateSeparator !== separator ? { dateSeparator } : {}),
      ...(monthSeparator && monthSeparator !== separator ? { monthSeparator } : {}),
      monthFormat,
      yearFormat,
    };
  }

  return {
    ...obj,
    books: normalizedBooks,
  };
}

export function loadLetterNumberFormatSettings(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): LetterNumberFormatSettings {
  if (!storage) {
    return getDefaultLetterNumberFormatSettings();
  }
  try {
    const raw = storage.getItem(LETTER_NUMBER_FORMATS_STORAGE_KEY);
    if (!raw) {
      return getDefaultLetterNumberFormatSettings();
    }
    const normalized = normalizeStoredFormatSettings(JSON.parse(raw));
    const parsed = letterNumberFormatSettingsSchema.safeParse(normalized);
    if (!parsed.success) {
      return getDefaultLetterNumberFormatSettings();
    }
    return parsed.data;
  } catch {
    return getDefaultLetterNumberFormatSettings();
  }
}

export function saveLetterNumberFormatSettings(
  next: LetterNumberFormatSettings,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): LetterNumberFormatSettings {
  const validated = letterNumberFormatSettingsSchema.parse(next);
  if (storage) {
    try {
      storage.setItem(LETTER_NUMBER_FORMATS_STORAGE_KEY, JSON.stringify(validated));
    } catch {
      // Ignore quota write error; keep in-memory state consistent
    }
  }
  if (storage === resolveBrowserLocalStorage()) {
    cachedSnapshot = validated;
    hasLoadedSnapshot = true;
    notifyListeners();
  }
  return validated;
}

export function buildSettingsFromBookDrafts(
  drafts: Record<LetterBookId, LetterBookFormatConfig>,
  now: () => Date = () => new Date(),
): LetterNumberFormatSettings {
  const books: LetterNumberFormatBooksMap = {};
  for (const bookId of LETTER_BOOK_IDS) {
    const candidate = letterBookFormatSchema.parse(drafts[bookId]);
    if (!areBookFormatsEqual(candidate, DEFAULT_LETTER_BOOK_FORMATS[bookId])) {
      books[bookId] = candidate;
    }
  }
  return {
    schemaVersion: 1,
    books,
    updatedAt: now().toISOString(),
  };
}

export function updateAllBookFormatSettings(
  drafts: Record<LetterBookId, LetterBookFormatConfig>,
  options?: {
    storage?: StorageLike | null;
    now?: () => Date;
  },
): LetterNumberFormatSettings {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const next = buildSettingsFromBookDrafts(drafts, options?.now);
  return saveLetterNumberFormatSettings(next, storage);
}

export function updateBookFormatSettings(
  bookId: LetterBookId,
  patch: Partial<LetterBookFormatConfig>,
  options?: {
    storage?: StorageLike | null;
    now?: () => Date;
  },
): LetterNumberFormatSettings {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const current = loadLetterNumberFormatSettings(storage);
  const currentBook = resolveEffectiveBookFormat(bookId, current);
  const merged = letterBookFormatSchema.parse({
    ...currentBook,
    ...patch,
  });

  const nextBooks: LetterNumberFormatBooksMap = { ...current.books };
  if (areBookFormatsEqual(merged, DEFAULT_LETTER_BOOK_FORMATS[bookId])) {
    delete nextBooks[bookId];
  } else {
    nextBooks[bookId] = merged;
  }

  return saveLetterNumberFormatSettings(
    {
      schemaVersion: 1,
      books: nextBooks,
      updatedAt: (options?.now ?? (() => new Date()))().toISOString(),
    },
    storage,
  );
}

export function resetBookFormatSetting(
  bookId: LetterBookId,
  options?: {
    storage?: StorageLike | null;
    now?: () => Date;
  },
): LetterNumberFormatSettings {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const current = loadLetterNumberFormatSettings(storage);
  const nextBooks: LetterNumberFormatBooksMap = { ...current.books };
  delete nextBooks[bookId];
  return saveLetterNumberFormatSettings(
    {
      schemaVersion: 1,
      books: nextBooks,
      updatedAt: (options?.now ?? (() => new Date()))().toISOString(),
    },
    storage,
  );
}

export function resetAllLetterNumberFormatSettings(options?: {
  storage?: StorageLike | null;
  now?: () => Date;
}): LetterNumberFormatSettings {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const defaults = getDefaultLetterNumberFormatSettings(
    (options?.now ?? (() => new Date()))().toISOString(),
  );
  return saveLetterNumberFormatSettings(defaults, storage);
}

export function getLetterNumberFormatSettingsSnapshot(): LetterNumberFormatSettings {
  if (!hasLoadedSnapshot) {
    cachedSnapshot = loadLetterNumberFormatSettings();
    hasLoadedSnapshot = true;
  }
  return cachedSnapshot;
}

export function subscribeLetterNumberFormatSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLetterNumberFormatSettings(): LetterNumberFormatSettings {
  return useSyncExternalStore(
    subscribeLetterNumberFormatSettings,
    getLetterNumberFormatSettingsSnapshot,
    () => getDefaultLetterNumberFormatSettings(),
  );
}
