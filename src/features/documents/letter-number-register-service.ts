import type {
  BulkCreateLetterNumberRegisterResult,
  LetterNumberRegisterExportBundle,
  LetterNumberRegisterRepository,
} from '../../data/repositories/repository-contracts';
import { normalizeRegisterLetterKey } from '../../data/repositories/local-storage-letter-number-register-repository';
import type {
  CreateLetterNumberRegisterInput,
  LetterBookId,
  LetterNumberRegisterEntry,
  UpdateLetterNumberRegisterInput,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import { getRepositories } from '../../data/services/repository-factory';
import { getTodayDateOnly, isValidDateOnly, parseDateOnly } from '../../lib/date-only';
import { parseCsvDateToIso } from '../employees/csv-employee-parser';
import { formatContractPersonName } from '../employees/employee-proper-case';
import { buildDocumentDetailPath } from './document-route-slugs';
import {
  computeAutoLetterNumberParts,
  extractLetterNumberMetadata,
  findLetterBookFromCategory,
  formatOfficialLetterNumber,
  getLetterBookDefinition,
  getStoredOfficialLetterNumber,
  LETTER_NUMBER_BOOKS,
  parseOfficialLetterNumber,
  resolveLetterBookFromCategory,
  resolveLetterBookFromLetterText,
  resolveLetterNumberFullYear,
  resolveRegisterEntryBook,
} from './hrga-letter-number';
import {
  getLetterNumberFormatSettingsSnapshot,
  isBookFormatCustomized,
  resolveEffectiveBookFormat,
  type LetterDateFormat,
  type LetterMonthFormat,
  type LetterNumberFormatSettings,
  type LetterNumberSeparator,
  type LetterYearFormat,
} from './letter-number-format-settings';

export interface ParsedBulkLetterRow {
  lineNumber: number;
  rawLine: string;
  input: CreateLetterNumberRegisterInput;
  letterBook: LetterBookId;
  categoryDetectedFromText: boolean;
  extractedSequence?: number;
  extractedYear: number;
}

export interface RejectedBulkLetterRow {
  lineNumber: number;
  rawLine: string;
  reason: string;
}

export interface BulkLetterNumberParseResult {
  rows: ParsedBulkLetterRow[];
  rejected: RejectedBulkLetterRow[];
  duplicateInPasteCount: number;
  totalNonEmptyLines: number;
}

export interface NextLetterNumberSummary {
  bookId: LetterBookId;
  category: SubmissionCategory;
  categories: readonly SubmissionCategory[];
  label: string;
  shortLabel: string;
  description: string;
  defaultCode: string;
  includeDate: boolean;
  dateFormat: LetterDateFormat;
  separator: LetterNumberSeparator;
  monthFormat: LetterMonthFormat;
  yearFormat: LetterYearFormat;
  seqPadding: number;
  resetYearly: boolean;
  isCustomized: boolean;
  csvFileName: string;
  createFormLabel: string;
  currentYear: number;
  highestSequence: number;
  latestRecordedNumber: string | null;
  nextAutoNumber: string;
  registerCount: number;
  documentCount: number;
}

export interface CombinedLetterNumberItem {
  key: string;
  source: 'register' | 'document';
  id: string;
  letterBook: LetterBookId;
  bookLabel: string;
  category: SubmissionCategory;
  categoryLabel: string;
  letterNumber: string;
  referenceDocumentNumber?: string;
  sequenceNumber?: number;
  year: number;
  letterDate?: string;
  recipientName?: string;
  notes?: string;
  updatedAt: string;
  detailPath?: string;
  registerEntry?: LetterNumberRegisterEntry;
}

const CATEGORY_TEXT_ALIASES: Array<{
  category: SubmissionCategory;
  exactTerms: readonly string[];
}> = [
  {
    category: 'surat-pkwt',
    exactTerms: ['surat pkwt', 'pkwt', 'pkwt baru', 'surat-pkwt'],
  },
  {
    category: 'surat-offering',
    exactTerms: ['surat offering', 'offering', 'offering letter', 'surat-offering'],
  },
  {
    category: 'pakta-integritas',
    exactTerms: ['pakta integritas', 'pakta', 'pakta-integritas'],
  },
  {
    category: 'perjanjian-kerahasiaan',
    exactTerms: [
      'perjanjian kerahasiaan',
      'surat perjanjian kerahasiaan',
      'nda',
      'kerahasiaan',
      'perjanjian-kerahasiaan',
    ],
  },
  {
    category: 'pb-kompensasi',
    exactTerms: ['pb kompensasi', 'kompensasi', 'pb-kompensasi'],
  },
  {
    category: 'surat-phk',
    exactTerms: ['surat phk', 'phk', 'surat-phk'],
  },
  {
    category: 'pb-pengakhiran',
    exactTerms: [
      'pb pengakhiran',
      'pb pemutusan hubungan kerja',
      'perjanjian bersama pemutusan hubungan kerja',
      'pb-pengakhiran',
    ],
  },
  {
    category: 'risalah-bipartite',
    exactTerms: [
      'risalah bipartit',
      'risalah bipartite',
      'risalah perundingan bipartit',
      'bipartit',
      'bipartite',
      'risalah-bipartite',
    ],
  },
  {
    category: 'sk-kerja',
    exactTerms: ['sk kerja', 'surat keterangan kerja', 'sk-kerja'],
  },
  {
    category: 'surat-referensi',
    exactTerms: ['surat referensi', 'surat referensi kerja', 'referensi', 'paklaring', 'surat-referensi'],
  },
  {
    category: 'surat-teguran',
    exactTerms: ['surat teguran', 'teguran', 'st 1', 'st 2', 'surat-teguran'],
  },
  {
    category: 'surat-peringatan-hrga',
    exactTerms: ['surat-peringatan-hrga', 'surat peringatan hrga', 'sph'],
  },
  {
    category: 'surat-umum',
    exactTerms: ['surat umum', 'internal memo', 'memo internal', 'umum hrga', 'surat resmi umum', 'surat-umum'],
  },
  {
    category: 'internal-memo',
    exactTerms: ['surat internal memo', 'internal-memo'],
  },
  {
    category: 'surat-pemberitahuan',
    exactTerms: ['surat pemberitahuan', 'pemberitahuan resmi', 'pemberitahuan', 'surat-pemberitahuan'],
  },
  {
    category: 'form-checklist',
    exactTerms: ['form checklist', 'checklist dokumen', 'checklist', 'form-checklist'],
  },
  {
    category: 'checklist-interview',
    exactTerms: [
      'form checklist hasil interview',
      'checklist interview',
      'hasil interview',
      'checklist-interview',
    ],
  },
  {
    category: 'checklist-daily',
    exactTerms: [
      'checklist daily',
      'checklist harian',
      'daily checklist',
      'checklist daily hrd',
      'checklist-daily',
    ],
  },
  {
    category: 'notulensi',
    exactTerms: [
      'notulensi',
      'notulen',
      'notulensi rapat',
      'notulensi & berita acara',
      'berita acara',
      'minutes of meeting',
      'mom',
    ],
  },
  {
    category: 'daily-report',
    exactTerms: [
      'daily report',
      'daily report hrd',
      'laporan harian',
      'laporan harian hrd',
      'daily-report',
    ],
  },
  {
    category: 'permohonan-cuti',
    exactTerms: ['permohonan cuti', 'cuti', 'permohonan-cuti'],
  },
  {
    category: 'izin-masuk-terlambat',
    exactTerms: ['izin masuk terlambat', 'masuk terlambat', 'izin-masuk-terlambat'],
  },
  {
    category: 'izin-keluar',
    exactTerms: ['izin keluar', 'izin-keluar'],
  },
  {
    category: 'izin-sakit',
    exactTerms: ['izin sakit', 'izin-sakit'],
  },
  {
    category: 'izin-tidak-masuk-kerja',
    exactTerms: ['izin tidak masuk kerja', 'izin tidak masuk', 'izin-tidak-masuk-kerja'],
  },
  {
    category: 'pengajuan-tali-asih',
    exactTerms: ['pengajuan tali asih', 'tali asih', 'pengajuan-tali-asih'],
  },
  {
    category: 'lupa-absen',
    exactTerms: ['karyawan lupa tidak absen', 'lupa absen', 'lupa-absen'],
  },
  {
    category: 'dispensasi-karyawan',
    exactTerms: ['dispensasi karyawan', 'dispensasi', 'dispensasi-karyawan'],
  },
  {
    category: 'surat-perintah',
    exactTerms: ['surat perintah', 'surat-perintah'],
  },
  {
    category: 'permohonan-tenaga-kerja',
    exactTerms: ['permohonan tenaga kerja', 'tenaga kerja', 'ptk', 'permohonan-tenaga-kerja'],
  },
  {
    category: 'mutasi-demosi',
    exactTerms: ['surat keputusan', 'sk mutasi', 'pengajuan mutasi demosi', 'mutasi & demosi', 'mutasi demosi', 'mutasi-demosi'],
  },
  {
    category: 'surat-peringatan',
    exactTerms: ['surat peringatan', 'permintaan surat peringatan', 'sp1', 'sp2', 'sp3', 'surat-peringatan'],
  },
];

function matchExplicitCategoryCell(raw: string): SubmissionCategory | null {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!normalized) return null;

  for (const item of CATEGORY_TEXT_ALIASES) {
    if (item.exactTerms.includes(normalized)) {
      return item.category;
    }
  }
  return null;
}

export function inferCategoryFromLetterText(
  letterNumber: string,
  extraText = '',
): { category: SubmissionCategory; letterBook: LetterBookId; detected: boolean } {
  const combined = `${letterNumber} ${extraText}`.toUpperCase();

  // 1. Prioritize exact official slash-codes & document prefixes
  if (combined.includes('PKWT')) {
    return { category: 'surat-pkwt', letterBook: 'pkwt', detected: true };
  }
  if (combined.includes('PMPI-OFF')) {
    return { category: 'surat-offering', letterBook: 'perjanjian-kerja', detected: true };
  }
  if (combined.includes('PMPI-PBK')) {
    return { category: 'pb-kompensasi', letterBook: 'perjanjian-kerja', detected: true };
  }
  if (combined.includes('PMPI-PHK')) {
    return { category: 'surat-phk', letterBook: 'perjanjian-kerja', detected: true };
  }
  if (combined.includes('NDA/') || combined.includes('PMPI-NDA')) {
    return {
      category: 'perjanjian-kerahasiaan',
      letterBook: 'perjanjian-kerja',
      detected: true,
    };
  }
  if (combined.includes('PK/HGA')) {
    if (/\bKOMPENSASI\b|\bPBK\b/.test(combined)) {
      return { category: 'pb-kompensasi', letterBook: 'perjanjian-kerja', detected: true };
    }
    if (/\bPHK\b/.test(combined)) {
      return { category: 'surat-phk', letterBook: 'perjanjian-kerja', detected: true };
    }
    if (/\bNDA\b|\bKERAHASIAAN\b/.test(combined)) {
      return {
        category: 'perjanjian-kerahasiaan',
        letterBook: 'perjanjian-kerja',
        detected: true,
      };
    }
    return { category: 'surat-offering', letterBook: 'perjanjian-kerja', detected: true };
  }
  if (combined.includes('PMPI-REF')) {
    return { category: 'surat-referensi', letterBook: 'paklaring', detected: true };
  }
  if (combined.includes('SK/HRGA') || combined.includes('PMPI-SKK')) {
    if (/\bPAKLARING\b|\bREFERENSI\b|\bREFRENSI\b/.test(combined)) {
      return { category: 'surat-referensi', letterBook: 'paklaring', detected: true };
    }
    return { category: 'sk-kerja', letterBook: 'paklaring', detected: true };
  }
  if (combined.includes('SK/HGA') || combined.includes('PMPI-MTD')) {
    return { category: 'mutasi-demosi', letterBook: 'sk', detected: true };
  }
  if (combined.includes('PMPI-SPH')) {
    return { category: 'surat-peringatan-hrga', letterBook: 'sp', detected: true };
  }
  if (
    combined.includes('SP/HRGA') ||
    combined.includes('SP/HGA') ||
    combined.includes('PMPI-SP')
  ) {
    return { category: 'surat-peringatan', letterBook: 'sp', detected: true };
  }
  if (
    combined.includes('ST/HRGA') ||
    combined.includes('ST/HGA') ||
    combined.includes('PMPI-STG')
  ) {
    return { category: 'surat-teguran', letterBook: 'st', detected: true };
  }
  if (combined.includes('PMPI-MEMO')) {
    return { category: 'internal-memo', letterBook: 'umum', detected: true };
  }
  if (combined.includes('PMPI-PBT')) {
    return { category: 'surat-pemberitahuan', letterBook: 'umum', detected: true };
  }
  if (
    combined.includes('IN/HGA') ||
    combined.includes('UM/HRGA') ||
    combined.includes('PMPI-UM')
  ) {
    return { category: 'surat-umum', letterBook: 'umum', detected: true };
  }

  // 2. Fallback keyword matching with word boundaries
  if (/\bOFFER(?:ING)?\b|\bOL\b/.test(combined)) {
    return { category: 'surat-offering', letterBook: 'perjanjian-kerja', detected: true };
  }
  if (/\bKOMPENSASI\b|\bPBK\b|\bPB\s+KOMPENSASI\b/.test(combined)) {
    return { category: 'pb-kompensasi', letterBook: 'perjanjian-kerja', detected: true };
  }
  if (/\bPHK\b/.test(combined)) {
    return { category: 'surat-phk', letterBook: 'perjanjian-kerja', detected: true };
  }
  if (/\bNDA\b|\bKERAHASIAAN\b/.test(combined)) {
    return {
      category: 'perjanjian-kerahasiaan',
      letterBook: 'perjanjian-kerja',
      detected: true,
    };
  }
  if (/\bPAKLARING\b|\bREFERENSI\b|\bREFRENSI\b/.test(combined)) {
    return { category: 'surat-referensi', letterBook: 'paklaring', detected: true };
  }
  if (/\bSK\s*KERJA\b|\bKETERANGAN\s+KERJA\b/.test(combined)) {
    return { category: 'sk-kerja', letterBook: 'paklaring', detected: true };
  }
  if (/\bSURAT\s+KEPUTUSAN\b|\bMUTASI\b|\bDEMOSI\b/.test(combined)) {
    return { category: 'mutasi-demosi', letterBook: 'sk', detected: true };
  }
  if (/\bSURAT\s+PERINGATAN\b|\bSP\s*[123]\b/.test(combined)) {
    return { category: 'surat-peringatan', letterBook: 'sp', detected: true };
  }
  if (/\bTEGURAN\b/.test(combined)) {
    return { category: 'surat-teguran', letterBook: 'st', detected: true };
  }
  if (/\bSURAT\s+UMUM\b|\bINTERNAL\s+MEMO\b/.test(combined)) {
    return { category: 'surat-umum', letterBook: 'umum', detected: true };
  }
  if (combined.includes('INTERVIEW') || combined.includes('PMPI-INT')) {
    return { category: 'checklist-interview', letterBook: 'umum', detected: true };
  }
  if (
    combined.includes('PMPI-NTL') ||
    combined.includes('NOTULEN') ||
    combined.includes('BERITA ACARA') ||
    /\bMOM\b/.test(combined)
  ) {
    return { category: 'notulensi', letterBook: 'umum', detected: true };
  }
  if (
    combined.includes('PMPI-DLR') ||
    combined.includes('DAILY REPORT') ||
    combined.includes('LAPORAN HARIAN')
  ) {
    return { category: 'daily-report', letterBook: 'umum', detected: true };
  }
  if (combined.includes('DAILY') || combined.includes('PMPI-CLD')) {
    return { category: 'checklist-daily', letterBook: 'umum', detected: true };
  }
  if (combined.includes('CHECKLIST') || combined.includes('PMPI-FCL')) {
    return { category: 'form-checklist', letterBook: 'umum', detected: true };
  }
  if (/\bPAKTA\b/.test(combined)) {
    return { category: 'pakta-integritas', letterBook: 'umum', detected: true };
  }
  if (/\bCUTI\b/.test(combined)) {
    return { category: 'permohonan-cuti', letterBook: 'umum', detected: true };
  }
  return { category: 'surat-pkwt', letterBook: 'pkwt', detected: false };
}

const MONTH_NAME_MAP: Record<string, string> = {
  januari: '01',
  january: '01',
  jan: '01',
  februari: '02',
  february: '02',
  feb: '02',
  maret: '03',
  march: '03',
  mar: '03',
  april: '04',
  apr: '04',
  mei: '05',
  may: '05',
  juni: '06',
  june: '06',
  jun: '06',
  juli: '07',
  july: '07',
  jul: '07',
  agustus: '08',
  august: '08',
  agu: '08',
  agt: '08',
  aug: '08',
  september: '09',
  sep: '09',
  sept: '09',
  oktober: '10',
  october: '10',
  okt: '10',
  oct: '10',
  november: '11',
  nov: '11',
  nop: '11',
  desember: '12',
  december: '12',
  des: '12',
  dec: '12',
};

export function parseFlexibleLetterDate(raw: string | undefined): string | undefined {
  const cleaned = (raw ?? '').trim();
  if (!cleaned) return undefined;

  const fromCsvParser = parseCsvDateToIso(cleaned);
  if (fromCsvParser) return fromCsvParser;

  const dmyMatch = cleaned.match(/^(\d{1,2})[-.](\d{1,2})[-.](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    const iso = `${year}-${month}-${day}`;
    return isValidDateOnly(iso) ? iso : undefined;
  }

  const namedMonthMatch = cleaned.match(/^(\d{1,2})[\s-]+([A-Za-z]+)[\s-]+(\d{4})$/);
  if (namedMonthMatch) {
    const month = MONTH_NAME_MAP[namedMonthMatch[2].toLowerCase()];
    if (month) {
      const iso = `${namedMonthMatch[3]}-${month}-${namedMonthMatch[1].padStart(2, '0')}`;
      return isValidDateOnly(iso) ? iso : undefined;
    }
  }

  return undefined;
}

function splitBulkLineColumns(line: string): string[] {
  let rawCols: string[];
  if (line.includes('\t')) {
    rawCols = line.split('\t');
  } else if (line.includes('|')) {
    rawCols = line.split('|');
  } else if (line.includes(';')) {
    rawCols = line.split(';');
  } else if (line.includes(',')) {
    rawCols = line.split(',');
  } else {
    rawCols = [line];
  }

  const trimmed = rawCols.map((cell) => cell.trim());
  while (trimmed.length > 1 && trimmed[trimmed.length - 1] === '') {
    trimmed.pop();
  }
  return trimmed;
}

function isLikelyHeaderLine(columns: readonly string[]): boolean {
  const normalized = columns.map((col) =>
    col
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );

  if (normalized.length === 1) {
    return (
      normalized[0] === 'no' ||
      normalized[0] === 'nomor' ||
      normalized[0] === 'no surat' ||
      normalized[0] === 'nomor surat' ||
      normalized[0] === 'letter number'
    );
  }

  const joined = normalized.join(' | ');
  const hasNumberHeader =
    /\b(no|nomor|no surat|nomor surat|nomor dokumen|letter number)\b/.test(joined);
  const hasSecondaryHeader =
    /\b(nama|karyawan|penerima|tanggal|tgl|jenis|kategori|keterangan|catatan|tahun|jabatan)\b/.test(
      joined,
    );
  const hasAnyDigit = columns.some((cell) => /\d/.test(cell));

  return hasNumberHeader && hasSecondaryHeader && !hasAnyDigit;
}

function looksLikeYearOnly(cell: string): number | undefined {
  const trimmed = cell.trim();
  if (!/^(19\d{2}|20\d{2}|2100)$/.test(trimmed)) return undefined;
  return Number.parseInt(trimmed, 10);
}

export function parseBulkLetterNumberInput(
  rawText: string,
  options: {
    defaultCategory?: SubmissionCategory | 'auto';
    defaultBook?: LetterBookId | 'auto';
    defaultYear?: number;
  },
): BulkLetterNumberParseResult {
  const lines = rawText.split(/\r?\n/);
  const rows: ParsedBulkLetterRow[] = [];
  const rejected: RejectedBulkLetterRow[] = [];
  const seenKeys = new Set<string>();
  let duplicateInPasteCount = 0;
  let totalNonEmptyLines = 0;
  let checkedHeader = false;

  const targetModeBook = options.defaultBook && options.defaultBook !== 'auto'
    ? options.defaultBook
    : options.defaultCategory && options.defaultCategory !== 'auto'
      ? resolveLetterBookFromCategory(options.defaultCategory)
      : 'auto';

  const explicitDefaultCategory =
    options.defaultCategory && options.defaultCategory !== 'auto'
      ? options.defaultCategory
      : targetModeBook !== 'auto'
        ? getLetterBookDefinition(targetModeBook).defaultCategory
        : null;

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index].trim();
    if (!rawLine) continue;

    const lineNumber = index + 1;
    const cols = splitBulkLineColumns(rawLine);
    if (!checkedHeader) {
      checkedHeader = true;
      if (isLikelyHeaderLine(cols)) {
        continue;
      }
    }

    totalNonEmptyLines += 1;

    const workingCols = [...cols];
    if (
      workingCols.length >= 2 &&
      /^\d{1,4}\.?$/.test(workingCols[0]) &&
      workingCols[1] &&
      (/[A-Za-z/-]/.test(workingCols[1]) || workingCols[1].length >= 4)
    ) {
      workingCols.shift();
    }

    let explicitCategory: SubmissionCategory | null = null;
    if (workingCols.length >= 2) {
      const catFromFirst = matchExplicitCategoryCell(workingCols[0]);
      if (catFromFirst && /\d/.test(workingCols[1])) {
        explicitCategory = catFromFirst;
        workingCols.shift();
      }
    }

    const letterNumber = (workingCols[0] ?? '').replace(/\s+/g, ' ').trim();
    if (!letterNumber || !/\d/.test(letterNumber)) {
      rejected.push({
        lineNumber,
        rawLine,
        reason: 'Kolom nomor surat tidak ditemukan atau tidak memuat angka urutan.',
      });
      continue;
    }

    let letterDate: string | undefined;
    let explicitYear: number | undefined;
    const textCells: string[] = [];

    for (let colIdx = 1; colIdx < workingCols.length; colIdx += 1) {
      const cell = workingCols[colIdx]?.trim() ?? '';
      if (!cell) continue;

      if (!explicitCategory) {
        const matchedCat = matchExplicitCategoryCell(cell);
        if (matchedCat) {
          explicitCategory = matchedCat;
          continue;
        }
      }

      if (!letterDate) {
        const parsedDate = parseFlexibleLetterDate(cell);
        if (parsedDate) {
          letterDate = parsedDate;
          continue;
        }
      }

      if (explicitYear === undefined) {
        const yr = looksLikeYearOnly(cell);
        if (yr !== undefined) {
          explicitYear = yr;
          continue;
        }
      }

      textCells.push(cell);
    }

    const recipientRaw = textCells[0];
    const recipientName = recipientRaw
      ? formatContractPersonName(recipientRaw)
      : undefined;
    const extraNotes = textCells.slice(1).join(' · ').trim() || undefined;

    let resolvedCategory: SubmissionCategory;
    let resolvedBook: LetterBookId;
    let categoryDetectedFromText = false;

    if (targetModeBook === 'auto') {
      if (explicitCategory) {
        resolvedCategory = explicitCategory;
        resolvedBook = resolveLetterBookFromCategory(explicitCategory);
        categoryDetectedFromText = true;
      } else {
        const inferred = inferCategoryFromLetterText(letterNumber, textCells.join(' '));
        resolvedCategory = inferred.category;
        resolvedBook = inferred.letterBook;
        categoryDetectedFromText = inferred.detected;
      }
    } else {
      resolvedBook = targetModeBook;
      const bookDef = getLetterBookDefinition(resolvedBook);
      if (explicitCategory && bookDef.categories.includes(explicitCategory)) {
        resolvedCategory = explicitCategory;
        categoryDetectedFromText = true;
      } else {
        const inferred = inferCategoryFromLetterText(letterNumber, textCells.join(' '));
        if (inferred.detected && inferred.letterBook === resolvedBook) {
          resolvedCategory = inferred.category;
          categoryDetectedFromText = true;
        } else {
          resolvedCategory = explicitDefaultCategory ?? bookDef.defaultCategory;
        }
      }
    }

    const extracted = extractLetterNumberMetadata(letterNumber, {
      letterDate,
      fallbackYear: explicitYear ?? options.defaultYear,
    });

    const dedupeKey = normalizeRegisterLetterKey(
      resolvedCategory,
      letterNumber,
      resolvedBook,
    );
    if (seenKeys.has(dedupeKey)) {
      duplicateInPasteCount += 1;
      continue;
    }
    seenKeys.add(dedupeKey);

    rows.push({
      lineNumber,
      rawLine,
      input: {
        letterBook: resolvedBook,
        category: resolvedCategory,
        letterNumber,
        sequenceNumber: extracted.sequenceNumber,
        letterCode: extracted.letterCode,
        monthToken: extracted.monthToken,
        year: explicitYear ?? extracted.year,
        letterDate,
        recipientName,
        notes: extraNotes,
      },
      letterBook: resolvedBook,
      categoryDetectedFromText,
      extractedSequence: extracted.sequenceNumber,
      extractedYear: explicitYear ?? extracted.year,
    });
  }

  return {
    rows,
    rejected,
    duplicateInPasteCount,
    totalNonEmptyLines,
  };
}

export function buildNextLetterNumberSummaries(params: {
  categories?: readonly SubmissionCategoryCatalogItem[];
  existingDocuments: readonly SubmissionRequest[];
  registerEntries: readonly LetterNumberRegisterEntry[];
  referenceDateIso?: string;
  formatSettings?: LetterNumberFormatSettings;
}): NextLetterNumberSummary[] {
  const refIso = params.referenceDateIso ?? getTodayDateOnly('Asia/Jakarta');
  const currentYear = parseDateOnly(refIso)?.year ?? new Date().getFullYear();
  const effectiveSettings =
    params.formatSettings ?? getLetterNumberFormatSettingsSnapshot();

  return LETTER_NUMBER_BOOKS.map((book) => {
    const effectiveFormat = resolveEffectiveBookFormat(book.id, effectiveSettings);
    const customized = isBookFormatCustomized(book.id, effectiveSettings);
    const autoParts = computeAutoLetterNumberParts({
      category: book.defaultCategory,
      bookId: book.id,
      dateIso: refIso,
      fallbackDateIso: refIso,
      existingDocuments: params.existingDocuments,
      registerEntries: params.registerEntries,
      formatSettings: effectiveSettings,
    });
    const nextSeq = Number.parseInt(autoParts.seq, 10);
    const highestSequence = Number.isFinite(nextSeq) ? Math.max(0, nextSeq - 1) : 0;

    const bookDocs = params.existingDocuments.filter(
      (doc) => findLetterBookFromCategory(doc.category) === book.id,
    );
    const bookEntries = params.registerEntries.filter(
      (entry) => resolveRegisterEntryBook(entry) === book.id,
    );

    let bestRecordedSeq = -1;
    let latestRecordedNumber: string | null = null;

    for (const doc of bookDocs) {
      const num = getStoredOfficialLetterNumber(doc);
      if (!num) continue;
      const parsed = parseOfficialLetterNumber(num);
      if (!parsed) continue;
      const docYear = resolveLetterNumberFullYear(parsed.year);
      if (effectiveFormat.resetYearly && docYear !== currentYear) continue;
      const seq = /^\d+$/.test(parsed.seq) ? Number.parseInt(parsed.seq, 10) : 0;
      if (seq > bestRecordedSeq) {
        bestRecordedSeq = seq;
        latestRecordedNumber = num;
      }
    }

    for (const entry of bookEntries) {
      const parsed = parseOfficialLetterNumber(entry.letterNumber);
      const entryYear = resolveLetterNumberFullYear(parsed?.year ?? entry.year);
      if (effectiveFormat.resetYearly && entryYear !== currentYear) continue;
      const seq =
        parsed && /^\d+$/.test(parsed.seq)
          ? Number.parseInt(parsed.seq, 10)
          : (entry.sequenceNumber ?? 0);
      if (seq > bestRecordedSeq) {
        bestRecordedSeq = seq;
        latestRecordedNumber = entry.letterNumber;
      }
    }

    return {
      bookId: book.id,
      category: book.defaultCategory,
      categories: book.categories,
      label: book.label,
      shortLabel: book.shortLabel,
      description: book.description,
      defaultCode: effectiveFormat.code,
      includeDate: effectiveFormat.includeDate,
      dateFormat: effectiveFormat.dateFormat,
      separator: effectiveFormat.separator,
      monthFormat: effectiveFormat.monthFormat,
      yearFormat: effectiveFormat.yearFormat,
      seqPadding: effectiveFormat.seqPadding,
      resetYearly: effectiveFormat.resetYearly,
      isCustomized: customized,
      csvFileName: book.csvFileName,
      createFormLabel: book.createFormLabel,
      currentYear,
      highestSequence,
      latestRecordedNumber,
      nextAutoNumber: formatOfficialLetterNumber(autoParts),
      registerCount: bookEntries.length,
      documentCount: bookDocs.length,
    };
  });
}

export function buildCombinedLetterNumberLog(params: {
  registerEntries: readonly LetterNumberRegisterEntry[];
  submissions: readonly SubmissionRequest[];
  categoryLabelMap: ReadonlyMap<SubmissionCategory, string>;
}): CombinedLetterNumberItem[] {
  const items: CombinedLetterNumberItem[] = [];

  for (const entry of params.registerEntries) {
    const letterBook = resolveRegisterEntryBook(entry);
    const bookDef = getLetterBookDefinition(letterBook);
    items.push({
      key: `register:${entry.id}`,
      source: 'register',
      id: entry.id,
      letterBook,
      bookLabel: bookDef.label,
      category: entry.category,
      categoryLabel: params.categoryLabelMap.get(entry.category) ?? entry.category,
      letterNumber: entry.letterNumber,
      sequenceNumber: entry.sequenceNumber,
      year: entry.year,
      letterDate: entry.letterDate,
      recipientName: entry.recipientName,
      notes: entry.notes,
      updatedAt: entry.updatedAt,
      registerEntry: entry,
    });
  }

  for (const doc of params.submissions) {
    const officialNumber = getStoredOfficialLetterNumber(doc);
    const displayNumber = officialNumber || doc.documentNumber;
    const extracted = extractLetterNumberMetadata(displayNumber, {
      letterDate: doc.requestDate,
    });
    const statusLabel = doc.status === 'draft' ? 'Draf lokal' : 'Tersimpan lokal';
    const letterBook =
      findLetterBookFromCategory(doc.category) ??
      resolveLetterBookFromLetterText(displayNumber) ??
      'umum';
    const bookDef = getLetterBookDefinition(letterBook);

    items.push({
      key: `document:${doc.id}`,
      source: 'document',
      id: doc.id,
      letterBook,
      bookLabel: bookDef.label,
      category: doc.category,
      categoryLabel: params.categoryLabelMap.get(doc.category) ?? doc.category,
      letterNumber: displayNumber,
      referenceDocumentNumber: officialNumber ? doc.documentNumber : undefined,
      sequenceNumber: extracted.sequenceNumber,
      year: extracted.year,
      letterDate: doc.requestDate,
      recipientName: formatContractPersonName(doc.employee.fullName),
      notes: `${doc.employee.position} · ${statusLabel}`,
      updatedAt: doc.updatedAt,
      detailPath: buildDocumentDetailPath(doc.category, doc.id),
    });
  }

  return items.sort((a, b) => {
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

export function filterRegisterEntriesByCriteria(params: {
  entries: readonly LetterNumberRegisterEntry[];
  categoryLabelMap: ReadonlyMap<SubmissionCategory, string>;
  yearFilter?: string;
  query?: string;
  bookId?: LetterBookId;
}): LetterNumberRegisterEntry[] {
  const normalizedQuery = (params.query ?? '').trim().toLocaleLowerCase('id-ID');
  const yearFilter = params.yearFilter?.trim() ?? '';

  return params.entries.filter((entry) => {
    const entryBook = resolveRegisterEntryBook(entry);
    if (params.bookId && entryBook !== params.bookId) return false;
    if (yearFilter && String(entry.year) !== yearFilter) return false;
    if (!normalizedQuery) return true;

    const bookDef = getLetterBookDefinition(entryBook);
    const categoryLabel = params.categoryLabelMap.get(entry.category) ?? entry.category;
    const haystack = [
      entry.letterNumber,
      bookDef.label,
      bookDef.shortLabel,
      bookDef.defaultCode,
      categoryLabel,
      entry.recipientName ?? '',
      entry.notes ?? '',
      entry.letterDate ?? '',
      String(entry.year),
    ];
    return haystack.some((text) =>
      text.toLocaleLowerCase('id-ID').includes(normalizedQuery),
    );
  });
}

export function filterCombinedLogByCriteria(params: {
  items: readonly CombinedLetterNumberItem[];
  yearFilter?: string;
  query?: string;
  bookId?: LetterBookId;
}): CombinedLetterNumberItem[] {
  const normalizedQuery = (params.query ?? '').trim().toLocaleLowerCase('id-ID');
  const yearFilter = params.yearFilter?.trim() ?? '';

  return params.items.filter((item) => {
    if (params.bookId && item.letterBook !== params.bookId) return false;
    if (yearFilter && String(item.year) !== yearFilter) return false;
    if (!normalizedQuery) return true;

    const bookDef = getLetterBookDefinition(item.letterBook);
    const haystack = [
      item.letterNumber,
      item.referenceDocumentNumber ?? '',
      item.bookLabel,
      bookDef.shortLabel,
      bookDef.defaultCode,
      item.categoryLabel,
      item.recipientName ?? '',
      item.notes ?? '',
      item.letterDate ?? '',
      String(item.year),
    ];
    return haystack.some((text) =>
      text.toLocaleLowerCase('id-ID').includes(normalizedQuery),
    );
  });
}

export function countItemsByBook<T extends { letterBook?: LetterBookId }>(
  items: readonly T[],
  resolveBook: (item: T) => LetterBookId,
): Record<LetterBookId, number> {
  const counts: Record<LetterBookId, number> = {
    pkwt: 0,
    'perjanjian-kerja': 0,
    paklaring: 0,
    sk: 0,
    sp: 0,
    st: 0,
    umum: 0,
  };
  for (const item of items) {
    const bookId = item.letterBook ?? resolveBook(item);
    counts[bookId] = (counts[bookId] ?? 0) + 1;
  }
  return counts;
}

export class LetterNumberRegisterService {
  private readonly registerRepo: LetterNumberRegisterRepository;

  constructor(
    registerRepo: LetterNumberRegisterRepository = getRepositories().letterNumberRegisters,
  ) {
    this.registerRepo = registerRepo;
  }

  async list(): Promise<LetterNumberRegisterEntry[]> {
    return this.registerRepo.list();
  }

  async listByCategory(
    category: SubmissionCategory,
  ): Promise<LetterNumberRegisterEntry[]> {
    return this.registerRepo.listByCategory(category);
  }

  async listByBook(book: LetterBookId): Promise<LetterNumberRegisterEntry[]> {
    if (this.registerRepo.listByBook) {
      return this.registerRepo.listByBook(book);
    }
    const all = await this.registerRepo.list();
    return all.filter((entry) => resolveRegisterEntryBook(entry) === book);
  }

  async getById(id: string): Promise<LetterNumberRegisterEntry | null> {
    const trimmed = id.trim();
    if (!trimmed) return null;
    return this.registerRepo.getById(trimmed);
  }

  async create(
    input: CreateLetterNumberRegisterInput,
  ): Promise<LetterNumberRegisterEntry> {
    return this.registerRepo.create(input);
  }

  async bulkCreate(
    inputs: readonly CreateLetterNumberRegisterInput[],
  ): Promise<BulkCreateLetterNumberRegisterResult> {
    return this.registerRepo.bulkCreate(inputs);
  }

  async update(
    id: string,
    input: UpdateLetterNumberRegisterInput,
  ): Promise<LetterNumberRegisterEntry> {
    return this.registerRepo.update(id, input);
  }

  async delete(id: string): Promise<void> {
    return this.registerRepo.delete(id);
  }

  async exportBackup(
    category?: SubmissionCategory,
  ): Promise<LetterNumberRegisterExportBundle> {
    return this.registerRepo.exportAll(category);
  }

  inspectRawSnapshot(): string | null {
    return this.registerRepo.inspectRawSnapshot();
  }

  async clearCorruptedStorage(): Promise<void> {
    return this.registerRepo.clearCorruptedStorage();
  }
}

export const letterNumberRegisterService = new LetterNumberRegisterService();
