import {
  letterNumberRegisterEntrySchema,
  type CreateLetterNumberRegisterInput,
  type LetterBookId,
  type LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import {
  submissionCategorySchema,
  type SubmissionCategory,
} from '../../data/schemas/submission-type-schema';
import { parseDateOnly } from '../../lib/date-only';
import { generateId } from '../../lib/id';
import {
  escapeCsvCell,
  parseCsvRows,
  parseDatabaseImportFile,
  type DatabaseImportMode,
  type ParsedDatabaseImport,
} from '../database/database-transfer';
import {
  localDatabaseService,
  type ImportExecutionResult,
} from '../database/local-database-service';
import { parseOfficialBookCsvToRegisterEntries } from './csv-letter-register-parser';
import {
  extractLetterNumberMetadata,
  getLetterBookDefinition,
  LETTER_NUMBER_BOOKS,
  resolveLetterBookFromCategory,
  resolveLetterBookFromLetterText,
  resolveRegisterEntryBook,
} from './hrga-letter-number';
import {
  resolveEffectiveBookFormat,
  type LetterNumberFormatSettings,
} from './letter-number-format-settings';
import {
  inferCategoryFromLetterText,
  letterNumberRegisterService,
  parseBulkLetterNumberInput,
  parseFlexibleLetterDate,
} from './letter-number-register-service';

export type RegisterTransferScope = 'active' | 'all';

export const LETTER_REGISTER_CSV_HEADERS = [
  'No. Urut',
  'Nomor Surat',
  'Kode Buku',
  'Nama Buku',
  'Kategori',
  'Tanggal',
  'Tahun',
  'Penerima',
  'Keterangan',
  'ID Sistem',
  'Dibuat Pada',
  'Diperbarui Pada',
] as const;

export interface RegisterExportFilePayload {
  filename: string;
  content: string;
  mimeType: string;
  recordCount: number;
}

export interface ParsedLetterRegisterImport {
  kind: 'database-bundle' | 'register-inputs';
  formatLabel: string;
  summaryLabel: string;
  recordCount: number;
  warnings: string[];
  databaseImport?: ParsedDatabaseImport;
  registerInputs?: CreateLetterNumberRegisterInput[];
  detectedBook?: LetterBookId;
}

export interface RegisterImportExecutionSummary {
  formatLabel: string;
  mode: DatabaseImportMode;
  addedCount: number;
  updatedCount: number;
  skippedDuplicates: number;
  warnings: string[];
  detectedBook?: LetterBookId;
  message: string;
}

const BOOK_ORDER = new Map<LetterBookId, number>(
  LETTER_NUMBER_BOOKS.map((book, idx) => [book.id, idx]),
);

const VALID_BOOK_IDS = new Set<LetterBookId>(LETTER_NUMBER_BOOKS.map((b) => b.id));

function normalizeHeaderKey(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanText(raw?: string): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim();
}

function sortEntriesForBookExport(
  entries: readonly LetterNumberRegisterEntry[],
): LetterNumberRegisterEntry[] {
  return [...entries].sort((a, b) => {
    const bookA = resolveRegisterEntryBook(a);
    const bookB = resolveRegisterEntryBook(b);
    const orderDiff = (BOOK_ORDER.get(bookA) ?? 99) - (BOOK_ORDER.get(bookB) ?? 99);
    if (orderDiff !== 0) return orderDiff;
    if (b.year !== a.year) return b.year - a.year;
    const seqA = a.sequenceNumber ?? -1;
    const seqB = b.sequenceNumber ?? -1;
    if (seqB !== seqA) return seqB - seqA;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function selectRegisterEntriesByScope(
  entries: readonly LetterNumberRegisterEntry[],
  activeBook: LetterBookId,
  scope: RegisterTransferScope,
): LetterNumberRegisterEntry[] {
  const filtered =
    scope === 'active'
      ? entries.filter((entry) => resolveRegisterEntryBook(entry) === activeBook)
      : [...entries];
  return sortEntriesForBookExport(filtered);
}

export function serializeLetterRegisterCsv(params: {
  entries: readonly LetterNumberRegisterEntry[];
  activeBook: LetterBookId;
  scope: RegisterTransferScope;
  categoryLabelMap?: ReadonlyMap<SubmissionCategory, string>;
  formatSettings?: LetterNumberFormatSettings;
  dateTag?: string;
}): RegisterExportFilePayload {
  const delimiter = ';';
  const scopedEntries = selectRegisterEntriesByScope(
    params.entries,
    params.activeBook,
    params.scope,
  );
  const lines: string[] = [
    LETTER_REGISTER_CSV_HEADERS.map((h) => escapeCsvCell(h, delimiter)).join(delimiter),
  ];

  for (const entry of scopedEntries) {
    const bookId = resolveRegisterEntryBook(entry);
    const bookDef = getLetterBookDefinition(bookId);
    const effectiveFormat = params.formatSettings
      ? resolveEffectiveBookFormat(bookId, params.formatSettings)
      : null;
    const seqPadding = effectiveFormat?.seqPadding ?? 3;
    const seqDisplay =
      entry.sequenceNumber !== undefined
        ? String(entry.sequenceNumber).padStart(seqPadding, '0')
        : '';
    const categoryLabel = params.categoryLabelMap?.get(entry.category) ?? entry.category;

    const row: unknown[] = [
      seqDisplay,
      entry.letterNumber,
      bookId,
      bookDef.label,
      categoryLabel,
      entry.letterDate ?? '',
      entry.year,
      entry.recipientName ?? '',
      entry.notes ?? '',
      entry.id,
      entry.createdAt,
      entry.updatedAt,
    ];
    lines.push(row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter));
  }

  const dateTag = params.dateTag ?? new Date().toISOString().slice(0, 10);
  const filename =
    params.scope === 'active'
      ? `my-pmpi-register-${params.activeBook}-${dateTag}.csv`
      : `my-pmpi-register-semua-buku-${dateTag}.csv`;

  return {
    filename,
    content: `\uFEFF${lines.join('\r\n')}`,
    mimeType: 'text/csv;charset=utf-8',
    recordCount: scopedEntries.length,
  };
}

export function buildLetterRegisterJsonPayload(params: {
  entries: readonly LetterNumberRegisterEntry[];
  activeBook: LetterBookId;
  scope: RegisterTransferScope;
  exportedAt?: string;
}): RegisterExportFilePayload {
  const exportedAt = params.exportedAt ?? new Date().toISOString();
  const dateTag = exportedAt.slice(0, 10);
  const scopedEntries = selectRegisterEntriesByScope(
    params.entries,
    params.activeBook,
    params.scope,
  );

  const bundle = {
    format: 'my-pmpi-letter-number-register' as const,
    schemaVersion: 1 as const,
    exportedAt,
    source: 'local-browser-storage' as const,
    items: scopedEntries,
  };

  const filename =
    params.scope === 'active'
      ? `my-pmpi-register-${params.activeBook}-${dateTag}.json`
      : `my-pmpi-register-nomor-surat-${dateTag}.json`;

  return {
    filename,
    content: JSON.stringify(bundle, null, 2),
    mimeType: 'application/json;charset=utf-8',
    recordCount: scopedEntries.length,
  };
}

function resolveBookIdFromCell(raw: string | undefined): LetterBookId | null {
  const cleaned = cleanText(raw).toLowerCase();
  if (!cleaned) return null;
  if (VALID_BOOK_IDS.has(cleaned as LetterBookId)) {
    return cleaned as LetterBookId;
  }
  if (cleaned === 'sk hga') return 'sk';
  if (cleaned === 'sp hrga') return 'sp';
  if (cleaned === 'st hrga') return 'st';
  if (cleaned === 'pk / perjanjian') return 'perjanjian-kerja';
  if (cleaned === 'internal / umum') return 'umum';
  for (const book of LETTER_NUMBER_BOOKS) {
    if (
      book.label.toLowerCase() === cleaned ||
      book.shortLabel.toLowerCase() === cleaned ||
      book.defaultCode.toLowerCase() === cleaned
    ) {
      return book.id;
    }
  }
  return resolveLetterBookFromLetterText(raw ?? '');
}

function resolveCategoryFromCell(
  raw: string | undefined,
  categoryLabelMap?: ReadonlyMap<SubmissionCategory, string>,
): SubmissionCategory | null {
  const cleaned = cleanText(raw);
  if (!cleaned) return null;
  const direct = submissionCategorySchema.safeParse(cleaned.toLowerCase());
  if (direct.success) return direct.data;

  const lower = cleaned.toLowerCase();
  if (categoryLabelMap) {
    for (const [cat, label] of categoryLabelMap.entries()) {
      if (label.toLowerCase() === lower) {
        return cat;
      }
    }
  }
  return null;
}

function detectOfficialBookFromSignature(params: {
  fileName: string;
  headerKeys: readonly string[];
  rows: readonly string[][];
  activeBook: LetterBookId | 'auto';
}): LetterBookId | null {
  const h = params.headerKeys.join('|');
  const lowerName = params.fileName.toLowerCase();
  const sampleJoined = params.rows
    .slice(1, 8)
    .map((r) => r.join(' '))
    .join(' ')
    .toUpperCase();

  if (h === 'no|tanggal|nomor|keterangan|jabatan') {
    return 'perjanjian-kerja';
  }
  if (h === 'nomor|tanggal|nama|keterangan') {
    return 'paklaring';
  }
  if (h === 'no|tanggal|nama|jabatan|sp|keterangan') {
    return 'sp';
  }
  if (h === 'tanggal|nomor|keterangan|jabatan') {
    if (sampleJoined.includes('/IN/') || lowerName.includes('umum')) {
      return 'umum';
    }
    if (sampleJoined.includes('/SK/') || lowerName.includes('sk')) {
      return 'sk';
    }
    return params.activeBook === 'sk' || params.activeBook === 'umum'
      ? params.activeBook
      : 'sk';
  }
  if (h === 'no|tanggal|keterangan|jabatan') {
    if (lowerName.includes('st') || lowerName.includes('teguran')) return 'st';
    if (lowerName.includes('pkwt') || lowerName.includes('kontrak')) return 'pkwt';
    return params.activeBook === 'st' || params.activeBook === 'pkwt'
      ? params.activeBook
      : null;
  }

  return null;
}

function parseRegisterExportCsvRows(params: {
  rows: readonly string[][];
  activeBook: LetterBookId | 'auto';
  categoryLabelMap?: ReadonlyMap<SubmissionCategory, string>;
}): { inputs: CreateLetterNumberRegisterInput[]; warnings: string[]; detectedBook?: LetterBookId } {
  const headerKeys = params.rows[0].map(normalizeHeaderKey);
  const idxOf = (candidates: readonly string[]) =>
    headerKeys.findIndex((key) => candidates.includes(key));

  const nomorIdx = idxOf(['nomor surat', 'no surat', 'letter number', 'nomor']);
  const seqIdx = idxOf(['no urut', 'sequence number', 'no', 'urut']);
  const bookIdx = idxOf(['kode buku', 'buku', 'letter book', 'nama buku']);
  const catIdx = idxOf(['kategori', 'category', 'jenis']);
  const dateIdx = idxOf(['tanggal', 'tgl', 'letter date', 'tanggal surat']);
  const yearIdx = idxOf(['tahun', 'year']);
  const recipientIdx = idxOf(['penerima', 'nama karyawan', 'nama', 'recipient name']);
  const notesIdx = idxOf(['keterangan', 'catatan', 'notes', 'jabatan']);

  const inputs: CreateLetterNumberRegisterInput[] = [];
  const warnings: string[] = [];
  const bookSet = new Set<LetterBookId>();

  for (let rowIndex = 1; rowIndex < params.rows.length; rowIndex += 1) {
    const row = params.rows[rowIndex];
    const lineNum = rowIndex + 1;
    const rawNumber = cleanText(nomorIdx >= 0 ? row[nomorIdx] : '');

    if (!rawNumber || !/\d/.test(rawNumber)) {
      warnings.push(`Baris ${lineNum}: kolom Nomor Surat kosong atau tidak memuat angka.`);
      continue;
    }

    const rawDate = dateIdx >= 0 ? row[dateIdx] : undefined;
    const letterDate = parseFlexibleLetterDate(rawDate);

    const rawYear = yearIdx >= 0 ? cleanText(row[yearIdx]) : '';
    const parsedYear = /^\d{4}$/.test(rawYear) ? Number.parseInt(rawYear, 10) : undefined;

    const extracted = extractLetterNumberMetadata(rawNumber, {
      letterDate,
      fallbackYear: parsedYear,
    });

    const seqCell = seqIdx >= 0 ? cleanText(row[seqIdx]) : '';
    const explicitSeq = /^\d+$/.test(seqCell) ? Number.parseInt(seqCell, 10) : undefined;

    const rawBookCell = bookIdx >= 0 ? row[bookIdx] : undefined;
    const explicitBook = resolveBookIdFromCell(rawBookCell);
    const explicitCat = resolveCategoryFromCell(
      catIdx >= 0 ? row[catIdx] : undefined,
      params.categoryLabelMap,
    );

    const notes = cleanText(notesIdx >= 0 ? row[notesIdx] : '') || undefined;
    const recipientName = cleanText(recipientIdx >= 0 ? row[recipientIdx] : '') || undefined;

    const inferred = inferCategoryFromLetterText(
      rawNumber,
      [notes ?? '', recipientName ?? ''].join(' '),
    );

    const resolvedBook: LetterBookId =
      explicitBook ??
      (explicitCat ? resolveLetterBookFromCategory(explicitCat) : null) ??
      (inferred.detected ? inferred.letterBook : null) ??
      (params.activeBook !== 'auto' ? params.activeBook : 'umum');

    const bookDef = getLetterBookDefinition(resolvedBook);
    const resolvedCategory: SubmissionCategory =
      explicitCat && bookDef.categories.includes(explicitCat)
        ? explicitCat
        : inferred.detected && inferred.letterBook === resolvedBook
          ? inferred.category
          : bookDef.defaultCategory;

    bookSet.add(resolvedBook);

    inputs.push({
      letterBook: resolvedBook,
      category: resolvedCategory,
      letterNumber: rawNumber,
      sequenceNumber: extracted.sequenceNumber ?? explicitSeq,
      letterCode: extracted.letterCode ?? bookDef.defaultCode,
      monthToken: extracted.monthToken,
      year: parsedYear ?? extracted.year,
      letterDate,
      recipientName,
      notes,
    });
  }

  return {
    inputs,
    warnings,
    detectedBook: bookSet.size === 1 ? Array.from(bookSet)[0] : undefined,
  };
}

export function parseLetterRegisterImportFile(
  fileName: string,
  rawText: string,
  options: {
    activeBook: LetterBookId | 'auto';
    defaultYear?: number;
    categoryLabelMap?: ReadonlyMap<SubmissionCategory, string>;
  },
): ParsedLetterRegisterImport {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('File yang dipilih kosong.');
  }

  const lowerName = fileName.toLowerCase();
  const looksLikeJson =
    lowerName.endsWith('.json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');

  if (looksLikeJson && !lowerName.endsWith('.csv') && !lowerName.endsWith('.txt')) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(trimmed);
    } catch {
      throw new Error('File JSON tidak valid atau formatnya rusak.');
    }

    if (
      typeof rawJson === 'object' &&
      rawJson !== null &&
      'format' in rawJson &&
      (rawJson as { format?: unknown }).format === 'my-pmpi-letter-number-register' &&
      'items' in rawJson &&
      Array.isArray((rawJson as { items?: unknown }).items)
    ) {
      const itemsRaw = (rawJson as { items: unknown[] }).items;
      const warnings: string[] = [];
      const entries: LetterNumberRegisterEntry[] = [];
      itemsRaw.forEach((item, index) => {
        const res = letterNumberRegisterEntrySchema.safeParse(item);
        if (res.success) {
          entries.push({
            ...res.data,
            letterBook: res.data.letterBook ?? resolveRegisterEntryBook(res.data),
          });
        } else {
          warnings.push(
            `Entri #${index + 1}: ${res.error.issues[0]?.message ?? 'Struktur tidak valid.'}`,
          );
        }
      });

      const dbImport: ParsedDatabaseImport = {
        format: 'letter-number-registers-json',
        formatLabel: 'JSON Register Nomor Surat',
        hasEmployees: false,
        hasSubmissions: false,
        hasKpiRecords: false,
        hasKpiGeneral: false,
        hasLeaveRequests: false,
        hasLetterNumberRegisters: true,
        stores: {
          employees: [],
          submissions: [],
          kpiRecords: [],
          kpiGeneral: null,
          leaveRequests: [],
          letterNumberRegisters: entries,
        },
        warnings,
      };

      const books = new Set(entries.map((e) => resolveRegisterEntryBook(e)));
      return {
        kind: 'database-bundle',
        formatLabel: dbImport.formatLabel,
        summaryLabel: `${entries.length} register nomor`,
        recordCount: entries.length,
        warnings,
        databaseImport: dbImport,
        detectedBook: books.size === 1 ? Array.from(books)[0] : undefined,
      };
    }

    const dbParsed = parseDatabaseImportFile(fileName, trimmed);
    if (!dbParsed.hasLetterNumberRegisters) {
      throw new Error(
        `File "${fileName}" berisi ${dbParsed.formatLabel} dan tidak memuat tabel Register Nomor Surat.`,
      );
    }
    const books = new Set(
      dbParsed.stores.letterNumberRegisters.map((e) => resolveRegisterEntryBook(e)),
    );
    return {
      kind: 'database-bundle',
      formatLabel: dbParsed.formatLabel,
      summaryLabel:
        dbParsed.format === 'full-json'
          ? `${dbParsed.stores.letterNumberRegisters.length} register · semua tabel database`
          : `${dbParsed.stores.letterNumberRegisters.length} register nomor`,
      recordCount: dbParsed.stores.letterNumberRegisters.length,
      warnings: dbParsed.warnings,
      databaseImport: dbParsed,
      detectedBook: books.size === 1 ? Array.from(books)[0] : undefined,
    };
  }

  // CSV or TXT text input
  const { delimiter, rows } = parseCsvRows(trimmed);
  if (rows.length === 0) {
    throw new Error('File CSV / teks kosong.');
  }

  const headerKeys = rows[0].map(normalizeHeaderKey);

  // Full database CSV
  if (headerKeys.includes('tabel') && headerKeys.includes('data json lengkap')) {
    const dbParsed = parseDatabaseImportFile(fileName, trimmed);
    if (!dbParsed.hasLetterNumberRegisters) {
      throw new Error('CSV database menyeluruh ini tidak memiliki baris register nomor surat.');
    }
    return {
      kind: 'database-bundle',
      formatLabel: dbParsed.formatLabel,
      summaryLabel: `${dbParsed.stores.letterNumberRegisters.length} register · database menyeluruh`,
      recordCount: dbParsed.stores.letterNumberRegisters.length,
      warnings: dbParsed.warnings,
      databaseImport: dbParsed,
    };
  }

  // Register CSV exported by My PMPI (has Nomor Surat + metadata columns)
  if (
    headerKeys.includes('nomor surat') &&
    (headerKeys.includes('kode buku') ||
      headerKeys.includes('nama buku') ||
      headerKeys.includes('penerima') ||
      headerKeys.includes('keterangan') ||
      headerKeys.includes('kategori'))
  ) {
    const parsed = parseRegisterExportCsvRows({
      rows,
      activeBook: options.activeBook,
      categoryLabelMap: options.categoryLabelMap,
    });
    if (parsed.inputs.length === 0) {
      throw new Error(
        parsed.warnings[0] ?? 'Tidak ada baris register nomor surat yang valid dalam CSV.',
      );
    }
    return {
      kind: 'register-inputs',
      formatLabel: 'CSV Register Nomor Surat',
      summaryLabel: `${parsed.inputs.length} nomor surat siap diimpor`,
      recordCount: parsed.inputs.length,
      warnings: parsed.warnings,
      registerInputs: parsed.inputs,
      detectedBook: parsed.detectedBook,
    };
  }

  // Official 7-book semicolon CSV format (matching public/nomor-surat/*.csv)
  if (delimiter === ';') {
    const officialBook = detectOfficialBookFromSignature({
      fileName,
      headerKeys,
      rows,
      activeBook: options.activeBook,
    });
    if (officialBook) {
      const entries = parseOfficialBookCsvToRegisterEntries({
        bookId: officialBook,
        rawCsv: trimmed,
      });
      if (entries.length > 0) {
        const inputs: CreateLetterNumberRegisterInput[] = entries.map((e) => ({
          letterBook: e.letterBook,
          category: e.category,
          letterNumber: e.letterNumber,
          sequenceNumber: e.sequenceNumber,
          letterCode: e.letterCode,
          monthToken: e.monthToken,
          year: e.year,
          letterDate: e.letterDate,
          recipientName: e.recipientName,
          notes: e.notes,
        }));
        const bookDef = getLetterBookDefinition(officialBook);
        return {
          kind: 'register-inputs',
          formatLabel: `CSV Buku ${bookDef.shortLabel}`,
          summaryLabel: `${inputs.length} nomor buku ${bookDef.shortLabel}`,
          recordCount: inputs.length,
          warnings: [],
          registerInputs: inputs,
          detectedBook: officialBook,
        };
      }
    }
  }

  // Generic delimited CSV/TSV/TXT fallback -> normalize quoted CSV cells to tab-separated lines
  const tabNormalizedText =
    lowerName.endsWith('.csv') || rows.some((r) => r.length > 1)
      ? rows.map((row) => row.map((cell) => cleanText(cell)).join('\t')).join('\n')
      : trimmed;

  const bulk = parseBulkLetterNumberInput(tabNormalizedText, {
    defaultBook: options.activeBook,
    defaultYear: options.defaultYear,
  });

  if (bulk.rows.length === 0) {
    throw new Error(
      bulk.rejected[0]?.reason ??
        'Tidak ada baris nomor surat yang dapat dibaca dari file ini.',
    );
  }

  const warnings = bulk.rejected.map((r) => `Baris ${r.lineNumber}: ${r.reason}`);
  if (bulk.duplicateInPasteCount > 0) {
    warnings.push(`${bulk.duplicateInPasteCount} baris duplikat dalam file dilewati.`);
  }
  const books = new Set(bulk.rows.map((r) => r.letterBook));

  return {
    kind: 'register-inputs',
    formatLabel: lowerName.endsWith('.txt') ? 'Teks Daftar Nomor' : 'CSV / Excel Daftar Nomor',
    summaryLabel: `${bulk.rows.length} nomor surat siap diimpor`,
    recordCount: bulk.rows.length,
    warnings,
    registerInputs: bulk.rows.map((row) => row.input),
    detectedBook: books.size === 1 ? Array.from(books)[0] : undefined,
  };
}

function buildEntryFromInput(
  input: CreateLetterNumberRegisterInput,
  timestamp: string,
): LetterNumberRegisterEntry {
  const bookId = input.letterBook ?? resolveLetterBookFromCategory(input.category);
  const extracted = extractLetterNumberMetadata(input.letterNumber, {
    letterDate: input.letterDate,
    fallbackYear: input.year,
  });
  const parsedYear = input.letterDate ? parseDateOnly(input.letterDate)?.year : undefined;

  return letterNumberRegisterEntrySchema.parse({
    id: generateId(),
    schemaVersion: 1,
    letterBook: bookId,
    category: input.category,
    letterNumber: input.letterNumber.replace(/\s+/g, ' ').trim(),
    sequenceNumber: input.sequenceNumber ?? extracted.sequenceNumber,
    letterCode: input.letterCode ?? extracted.letterCode,
    monthToken: input.monthToken ?? extracted.monthToken,
    year: input.year ?? parsedYear ?? extracted.year,
    letterDate: input.letterDate || undefined,
    recipientName: input.recipientName || undefined,
    notes: input.notes || undefined,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

function formatDatabaseResultMessage(
  result: ImportExecutionResult,
  mode: DatabaseImportMode,
): string {
  if (mode === 'replace') {
    return `Import ${result.formatLabel} selesai (${result.letterNumberRegistersAdded} entri register diganti).`;
  }
  const parts: string[] = [];
  if (result.letterNumberRegistersAdded > 0) {
    parts.push(`${result.letterNumberRegistersAdded} ditambah`);
  }
  if (result.letterNumberRegistersUpdated > 0) {
    parts.push(`${result.letterNumberRegistersUpdated} diperbarui`);
  }
  if (parts.length === 0) {
    return `Import ${result.formatLabel} selesai tanpa perubahan baru.`;
  }
  return `Import ${result.formatLabel} berhasil (${parts.join(' · ')}).`;
}

export async function applyLetterRegisterImport(
  parsed: ParsedLetterRegisterImport,
  mode: DatabaseImportMode,
): Promise<RegisterImportExecutionSummary> {
  if (parsed.kind === 'database-bundle' && parsed.databaseImport) {
    const result = await localDatabaseService.applyImport(parsed.databaseImport, mode);
    return {
      formatLabel: parsed.formatLabel,
      mode,
      addedCount: result.letterNumberRegistersAdded,
      updatedCount: result.letterNumberRegistersUpdated,
      skippedDuplicates: 0,
      warnings: result.warnings,
      detectedBook: parsed.detectedBook,
      message: formatDatabaseResultMessage(result, mode),
    };
  }

  const inputs = parsed.registerInputs ?? [];
  if (mode === 'replace') {
    const timestamp = new Date().toISOString();
    const entries = inputs.map((input) => buildEntryFromInput(input, timestamp));
    const dbImport: ParsedDatabaseImport = {
      format: 'letter-number-registers-json',
      formatLabel: parsed.formatLabel,
      hasEmployees: false,
      hasSubmissions: false,
      hasKpiRecords: false,
      hasKpiGeneral: false,
      hasLeaveRequests: false,
      hasLetterNumberRegisters: true,
      stores: {
        employees: [],
        submissions: [],
        kpiRecords: [],
        kpiGeneral: null,
        leaveRequests: [],
        letterNumberRegisters: entries,
      },
      warnings: parsed.warnings,
    };
    const result = await localDatabaseService.applyImport(dbImport, 'replace');
    return {
      formatLabel: parsed.formatLabel,
      mode,
      addedCount: result.letterNumberRegistersAdded,
      updatedCount: 0,
      skippedDuplicates: 0,
      warnings: parsed.warnings,
      detectedBook: parsed.detectedBook,
      message: `Import ${parsed.formatLabel} selesai (${result.letterNumberRegistersAdded} entri register diganti).`,
    };
  }

  const bulkResult = await letterNumberRegisterService.bulkCreate(inputs);
  const parts: string[] = [`${bulkResult.created.length} nomor ditambahkan ke register`];
  if (bulkResult.skippedDuplicates > 0) {
    parts.push(`${bulkResult.skippedDuplicates} duplikat yang sudah ada dilewati`);
  }
  return {
    formatLabel: parsed.formatLabel,
    mode,
    addedCount: bulkResult.created.length,
    updatedCount: 0,
    skippedDuplicates: bulkResult.skippedDuplicates,
    warnings: parsed.warnings,
    detectedBook: parsed.detectedBook,
    message: `Import ${parsed.formatLabel} berhasil (${parts.join(' · ')}).`,
  };
}
