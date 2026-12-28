import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { parseDateOnly } from '../../lib/date-only';
import { toRomanMonthUpper } from './hrga-legal-helpers';
import {
  getLetterNumberFormatSettingsSnapshot,
  pickMixedSeparatorOverrides,
  resolveEffectiveBookFormat,
  resolveLetterNumberSeparators,
  type LetterDateFormat,
  type LetterMonthFormat,
  type LetterNumberFormatSettings,
  type LetterNumberSeparator,
  type LetterYearFormat,
  type ResolvedLetterNumberSeparators,
} from './letter-number-format-settings';

export interface OfficialLetterNumberParts {
  seq: string;
  code: string;
  day?: string;
  includeDate?: boolean;
  dateFormat?: LetterDateFormat;
  month: string;
  year: string;
  separator?: LetterNumberSeparator;
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
}

export interface ExtractedLetterNumberMetadata {
  sequenceNumber?: number;
  letterCode?: string;
  monthToken?: string;
  year: number;
}

export interface LetterNumberBookDefinition {
  id: LetterBookId;
  label: string;
  shortLabel: string;
  defaultCode: string;
  includeDate: boolean;
  dateFormat: LetterDateFormat;
  separator: LetterNumberSeparator;
  monthFormat: LetterMonthFormat;
  yearFormat: LetterYearFormat;
  defaultCategory: SubmissionCategory;
  categories: readonly SubmissionCategory[];
  csvFileName: string;
  description: string;
  shortDescription: string;
  createFormLabel: string;
}

export const LETTER_NUMBER_BOOKS: readonly LetterNumberBookDefinition[] = [
  {
    id: 'pkwt',
    label: 'PKWT & Kontrak',
    shortLabel: 'PKWT',
    defaultCode: 'PKWT-PMPI',
    includeDate: false,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'roman',
    yearFormat: 'YYYY',
    defaultCategory: 'surat-pkwt',
    categories: ['surat-pkwt'],
    csvFileName: 'nomor-surat-kontrak-dan-pkwtt.csv',
    description: 'Nomor surat kontrak kerja PKWT / PKWTT (format bulan Romawi).',
    shortDescription: 'Surat kontrak kerja PKWT / PKWTT',
    createFormLabel: 'Buat Surat PKWT',
  },
  {
    id: 'perjanjian-kerja',
    label: 'Perjanjian Kerja',
    shortLabel: 'Perjanjian Kerja',
    defaultCode: 'PK/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    defaultCategory: 'surat-offering',
    categories: [
      'surat-offering',
      'perjanjian-kerahasiaan',
      'pb-kompensasi',
      'surat-phk',
      'pb-pengakhiran',
      'risalah-bipartite',
    ],
    csvFileName: 'nomor-perjanjian-kerja.csv',
    description:
      'Satu buku urutan untuk Offering Letter, Perjanjian Kerahasiaan (NDA), PB Kompensasi, PHK, PB Pengakhiran, dan Risalah Bipartit.',
    shortDescription: 'Offering Letter, NDA, PB Kompensasi, PHK & Bipartit',
    createFormLabel: 'Buat Offering / PK',
  },
  {
    id: 'paklaring',
    label: 'Paklaring & Keterangan Kerja',
    shortLabel: 'Paklaring',
    defaultCode: 'SK/HRGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    defaultCategory: 'sk-kerja',
    categories: ['sk-kerja', 'surat-referensi'],
    csvFileName: 'nomor-surat-paklaring.csv',
    description:
      'Satu buku urutan untuk Surat Keterangan Kerja aktif dan Surat Referensi / Paklaring.',
    shortDescription: 'Surat keterangan kerja & referensi / paklaring',
    createFormLabel: 'Buat SK / Paklaring',
  },
  {
    id: 'sk',
    label: 'Surat Keputusan (SK)',
    shortLabel: 'SK',
    defaultCode: 'SK/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    defaultCategory: 'mutasi-demosi',
    categories: ['mutasi-demosi'],
    csvFileName: 'nomor-surat-sk.csv',
    description: 'Buku register Surat Keputusan pengangkatan, penyesuaian, dan mutasi karyawan.',
    shortDescription: 'Surat keputusan pengangkatan & mutasi',
    createFormLabel: 'Buat Pengajuan Mutasi / SK',
  },
  {
    id: 'sp',
    label: 'Surat Peringatan (SP)',
    shortLabel: 'SP',
    defaultCode: 'SP/HRGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    defaultCategory: 'surat-peringatan',
    categories: ['surat-peringatan', 'surat-peringatan-hrga'],
    csvFileName: 'nomor-surat-sp.csv',
    description: 'Buku register penomoran Surat Peringatan (SP1, SP2, SP3) perusahaan.',
    shortDescription: 'Penomoran Surat Peringatan (SP1–SP3)',
    createFormLabel: 'Buat Pengajuan SP',
  },
  {
    id: 'st',
    label: 'Surat Teguran (ST)',
    shortLabel: 'ST',
    defaultCode: 'ST/HRGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    defaultCategory: 'surat-teguran',
    categories: ['surat-teguran'],
    csvFileName: 'nomor-surat-st.csv',
    description: 'Buku register penomoran Surat Teguran karyawan.',
    shortDescription: 'Penomoran Surat Teguran karyawan',
    createFormLabel: 'Buat Surat Teguran',
  },
  {
    id: 'umum',
    label: 'Surat Umum & Internal',
    shortLabel: 'Umum',
    defaultCode: 'IN/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    defaultCategory: 'surat-umum',
    categories: ['surat-umum', 'internal-memo', 'surat-pemberitahuan'],
    csvFileName: 'nomor-surat-umum.csv',
    description: 'Buku register surat internal / memo umum resmi (kode IN/HGA.PMPI).',
    shortDescription: 'Surat internal & memo umum resmi',
    createFormLabel: 'Buat Surat Umum',
  },
] as const;

const BOOK_BY_ID = new Map<LetterBookId, LetterNumberBookDefinition>(
  LETTER_NUMBER_BOOKS.map((book) => [book.id, book]),
);

const CATEGORY_TO_BOOK = new Map<SubmissionCategory, LetterBookId>();
for (const book of LETTER_NUMBER_BOOKS) {
  for (const cat of book.categories) {
    CATEGORY_TO_BOOK.set(cat, book.id);
  }
}

export const SEGMENTED_LETTER_NUMBER_CATEGORIES: ReadonlySet<SubmissionCategory> = new Set([
  'surat-pkwt',
  'surat-offering',
  'perjanjian-kerahasiaan',
  'pb-kompensasi',
  'surat-phk',
  'pb-pengakhiran',
  'risalah-bipartite',
  'sk-kerja',
  'surat-referensi',
  'surat-teguran',
  'surat-peringatan-hrga',
  'surat-umum',
  'internal-memo',
  'surat-pemberitahuan',
]);

export function supportsSegmentedLetterNumber(category: SubmissionCategory): boolean {
  return SEGMENTED_LETTER_NUMBER_CATEGORIES.has(category);
}

export function getLetterBookDefinition(bookId: LetterBookId): LetterNumberBookDefinition {
  const found = BOOK_BY_ID.get(bookId);
  if (!found) {
    return LETTER_NUMBER_BOOKS[0];
  }
  return found;
}

export function findLetterBookFromCategory(
  category: SubmissionCategory,
): LetterBookId | null {
  return CATEGORY_TO_BOOK.get(category) ?? null;
}

export function resolveLetterBookFromCategory(category: SubmissionCategory): LetterBookId {
  return CATEGORY_TO_BOOK.get(category) ?? 'umum';
}

export function resolveLetterBookFromLetterText(
  letterNumber?: string | null,
  extraText = '',
): LetterBookId | null {
  const combined = `${letterNumber ?? ''} ${extraText}`.toUpperCase();
  if (!combined.trim()) return null;

  // 1. Exact official book letter codes & internal document prefixes take priority
  if (combined.includes('PKWT')) {
    return 'pkwt';
  }
  if (
    combined.includes('PK/HGA') ||
    combined.includes('PMPI-OFF') ||
    combined.includes('PMPI-NDA') ||
    combined.includes('PMPI-PBK') ||
    combined.includes('PMPI-PHK')
  ) {
    return 'perjanjian-kerja';
  }
  if (
    combined.includes('SK/HRGA') ||
    combined.includes('PMPI-SKK') ||
    combined.includes('PMPI-REF')
  ) {
    return 'paklaring';
  }
  if (combined.includes('SK/HGA') || combined.includes('PMPI-MTD')) {
    return 'sk';
  }
  if (
    combined.includes('SP/HRGA') ||
    combined.includes('SP/HGA') ||
    combined.includes('PMPI-SP')
  ) {
    return 'sp';
  }
  if (
    combined.includes('ST/HRGA') ||
    combined.includes('ST/HGA') ||
    combined.includes('PMPI-STG')
  ) {
    return 'st';
  }
  if (
    combined.includes('IN/HGA') ||
    combined.includes('UM/HRGA') ||
    combined.includes('PMPI-UM') ||
    combined.includes('PMPI-MEMO') ||
    combined.includes('PMPI-PBT')
  ) {
    return 'umum';
  }

  // 2. Keyword fallback with safe word boundaries (avoids substring hits like WINDA matching NDA)
  if (
    /\bOFFER(?:ING)?\b/.test(combined) ||
    /\bNDA\b/.test(combined) ||
    /\bKERAHASIAAN\b/.test(combined) ||
    /\bKOMPENSASI\b/.test(combined) ||
    /\bPBK\b/.test(combined) ||
    /\bPB\s+PHK\b/.test(combined) ||
    /\bPHK\b/.test(combined) ||
    /\bOL\b/.test(combined)
  ) {
    return 'perjanjian-kerja';
  }
  if (
    /\bSK\s*KERJA\b/.test(combined) ||
    /\bKETERANGAN\s+KERJA\b/.test(combined) ||
    /\bPAKLARING\b/.test(combined) ||
    /\bREFERENSI\b/.test(combined) ||
    /\bREFRENSI\b/.test(combined)
  ) {
    return 'paklaring';
  }
  if (
    /\bSURAT\s+KEPUTUSAN\b/.test(combined) ||
    /\bMUTASI\b/.test(combined) ||
    /\bDEMOSI\b/.test(combined)
  ) {
    return 'sk';
  }
  if (/\bSURAT\s+PERINGATAN\b/.test(combined) || /\bSP\s*[123]\b/.test(combined)) {
    return 'sp';
  }
  if (/\bTEGURAN\b/.test(combined)) {
    return 'st';
  }
  if (
    /\bSURAT\s+UMUM\b/.test(combined) ||
    /\bINTERNAL\s+MEMO\b/.test(combined) ||
    /\bMEMO\s+INTERNAL\b/.test(combined) ||
    /\bPEMBERITAHUAN\b/.test(combined)
  ) {
    return 'umum';
  }
  return null;
}

export function resolveRegisterEntryBook(
  entry: Pick<
    LetterNumberRegisterEntry,
    'letterBook' | 'category' | 'letterNumber' | 'letterCode' | 'notes'
  >,
): LetterBookId {
  if (entry.letterBook && BOOK_BY_ID.has(entry.letterBook)) {
    return entry.letterBook;
  }
  const fromCategory = findLetterBookFromCategory(entry.category);
  if (fromCategory) {
    return fromCategory;
  }
  const fromText = resolveLetterBookFromLetterText(
    entry.letterNumber,
    [entry.letterCode, entry.notes].filter(Boolean).join(' '),
  );
  return fromText ?? 'umum';
}

export function getDefaultLetterCode(
  category: SubmissionCategory,
  formatSettings?: LetterNumberFormatSettings,
): string {
  const bookId = findLetterBookFromCategory(category);
  if (bookId) {
    return getDefaultLetterCodeForBook(bookId, formatSettings);
  }
  return 'HRGA.PMPI';
}

export function getDefaultLetterCodeForBook(
  bookId: LetterBookId,
  formatSettings?: LetterNumberFormatSettings,
): string {
  const settings = formatSettings ?? getLetterNumberFormatSettingsSnapshot();
  return resolveEffectiveBookFormat(bookId, settings).code;
}

export function resolveLetterNumberFullYear(
  yearToken?: string | number | null,
): number | null {
  if (typeof yearToken === 'number') {
    if (Number.isFinite(yearToken) && yearToken >= 1900 && yearToken <= 2100) {
      return Math.trunc(yearToken);
    }
    return null;
  }
  const trimmed = (yearToken ?? '').trim();
  if (/^\d{4}$/.test(trimmed)) {
    const num = Number.parseInt(trimmed, 10);
    return num >= 1900 && num <= 2100 ? num : null;
  }
  if (/^\d{2}$/.test(trimmed)) {
    const two = Number.parseInt(trimmed, 10);
    return two >= 90 ? 1900 + two : 2000 + two;
  }
  return null;
}

const ROMAN_DAYS_UPPER = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
  'XVI',
  'XVII',
  'XVIII',
  'XIX',
  'XX',
  'XXI',
  'XXII',
  'XXIII',
  'XXIV',
  'XXV',
  'XXVI',
  'XXVII',
  'XXVIII',
  'XXIX',
  'XXX',
  'XXXI',
] as const;

export function toRomanDayUpper(day: number): string {
  const safe = Math.trunc(day);
  if (!Number.isFinite(safe) || safe < 1 || safe > 31) {
    return ROMAN_DAYS_UPPER[0];
  }
  return ROMAN_DAYS_UPPER[safe - 1];
}

export function formatDaySegment(day: number, dateFormat: LetterDateFormat): string {
  const safe = Math.min(31, Math.max(1, Math.trunc(day) || 1));
  if (dateFormat === 'roman') {
    return toRomanDayUpper(safe);
  }
  if (dateFormat === 'd') {
    return String(safe);
  }
  return String(safe).padStart(2, '0');
}

export function parseDaySegmentNumber(token?: string | null): number | null {
  const trimmed = (token ?? '').trim();
  if (!trimmed) return null;
  if (/^\d{1,2}$/.test(trimmed)) {
    const num = Number.parseInt(trimmed, 10);
    return num >= 1 && num <= 31 ? num : null;
  }
  const romanIdx = ROMAN_DAYS_UPPER.indexOf(
    trimmed.toUpperCase() as (typeof ROMAN_DAYS_UPPER)[number],
  );
  return romanIdx >= 0 ? romanIdx + 1 : null;
}

export function inferDateFormatFromDayToken(token?: string | null): LetterDateFormat {
  const trimmed = (token ?? '').trim();
  if (!trimmed) return 'dd';
  const upper = trimmed.toUpperCase();
  if (ROMAN_DAYS_UPPER.includes(upper as (typeof ROMAN_DAYS_UPPER)[number])) {
    return 'roman';
  }
  if (/^[1-9]$/.test(trimmed)) {
    return 'd';
  }
  return 'dd';
}

export function formatBookMonthAndYear(
  bookId: LetterBookId,
  dateIso?: string,
  fallbackDateIso?: string,
  formatSettings?: LetterNumberFormatSettings,
): {
  day: string;
  includeDate: boolean;
  dateFormat: LetterDateFormat;
  month: string;
  year: string;
  fullYear: number;
  separator: LetterNumberSeparator;
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
} {
  const settings = formatSettings ?? getLetterNumberFormatSettingsSnapshot();
  const effectiveFormat = resolveEffectiveBookFormat(bookId, settings);
  const mixedSeps = pickMixedSeparatorOverrides({
    separator: effectiveFormat.separator,
    seqSeparator: effectiveFormat.seqSeparator,
    codeSeparator: effectiveFormat.codeSeparator,
    dateSeparator: effectiveFormat.includeDate ? effectiveFormat.dateSeparator : undefined,
    monthSeparator: effectiveFormat.monthSeparator,
  });
  const effectiveIso =
    dateIso && parseDateOnly(dateIso)
      ? dateIso
      : fallbackDateIso && parseDateOnly(fallbackDateIso)
        ? fallbackDateIso
        : '';
  const parsed = effectiveIso ? parseDateOnly(effectiveIso) : null;
  const fullYear = parsed ? parsed.year : new Date().getFullYear();
  const yearToken =
    effectiveFormat.yearFormat === 'YY' ? String(fullYear).slice(-2) : String(fullYear);

  if (!parsed) {
    const fallbackMonth = effectiveFormat.monthFormat === 'roman' ? 'I' : '01';
    return {
      day: formatDaySegment(1, effectiveFormat.dateFormat),
      includeDate: effectiveFormat.includeDate,
      dateFormat: effectiveFormat.dateFormat,
      month: fallbackMonth,
      year: yearToken,
      fullYear,
      separator: effectiveFormat.separator,
      ...mixedSeps,
    };
  }

  const monthPart =
    effectiveFormat.monthFormat === 'roman'
      ? toRomanMonthUpper(parsed.month)
      : String(parsed.month).padStart(2, '0');
  const dayPart = formatDaySegment(parsed.day, effectiveFormat.dateFormat);

  return {
    day: dayPart,
    includeDate: effectiveFormat.includeDate,
    dateFormat: effectiveFormat.dateFormat,
    month: monthPart,
    year: yearToken,
    fullYear,
    separator: effectiveFormat.separator,
    ...mixedSeps,
  };
}

export function formatLetterMonthAndYear(
  category: SubmissionCategory,
  dateIso?: string,
  fallbackDateIso?: string,
  formatSettings?: LetterNumberFormatSettings,
): {
  day: string;
  includeDate: boolean;
  dateFormat: LetterDateFormat;
  month: string;
  year: string;
  fullYear: number;
  separator: LetterNumberSeparator;
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
} {
  const bookId = resolveLetterBookFromCategory(category);
  return formatBookMonthAndYear(bookId, dateIso, fallbackDateIso, formatSettings);
}

const ROMAN_MONTH_PATTERN = '(?:XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)';
const ROMAN_DAY_PATTERN =
  '(?:XXXI|XXX|XXIX|XXVIII|XXVII|XXVI|XXV|XXIV|XXIII|XXII|XXI|XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)';

export function parseOfficialLetterNumber(
  raw?: string | null,
): OfficialLetterNumberParts | null {
  const withoutPrefix = (raw ?? '')
    .trim()
    .replace(/^no\.?\s*:?\s*/i, '')
    .trim();
  if (!withoutPrefix) return null;

  const leadMatch = withoutPrefix.match(/^([^/.-]+)([/.-])(.+)$/);
  if (!leadMatch) return null;

  const rawSeq = leadMatch[1].trim();
  const seqSep = leadMatch[2] as LetterNumberSeparator;
  const rest = leadMatch[3].trim();
  if (!rawSeq || !rest) return null;

  const yearMatch = rest.match(/^(.+)([/.-])(\d{4}|\d{2})$/);
  if (!yearMatch) return null;

  const middle = yearMatch[1].trim();
  const monthSep = yearMatch[2] as LetterNumberSeparator;
  const year = yearMatch[3].trim();
  if (!middle) return null;

  const dayPattern = `(?:0?[1-9]|[12]\\d|3[01]|${ROMAN_DAY_PATTERN})`;
  const monthPattern = `(?:${ROMAN_MONTH_PATTERN}|(?:0[1-9]|1[0-2]))`;

  // 1. 5-part format allowing independent separators (/ . -) at every position
  const fivePartRegex = new RegExp(
    `^(.+)([/.-])(${dayPattern})([/.-])(${monthPattern})$`,
    'i',
  );
  const fivePartMatch = middle.match(fivePartRegex);
  if (fivePartMatch) {
    const code = fivePartMatch[1].trim();
    const codeSep = fivePartMatch[2] as LetterNumberSeparator;
    const day = fivePartMatch[3].trim();
    const dateSep = fivePartMatch[4] as LetterNumberSeparator;
    const month = fivePartMatch[5].trim();
    if (code) {
      const mixed = pickMixedSeparatorOverrides({
        separator: seqSep,
        seqSeparator: seqSep,
        codeSeparator: codeSep,
        dateSeparator: dateSep,
        monthSeparator: monthSep,
      });
      return {
        seq: rawSeq,
        code,
        day,
        includeDate: true,
        dateFormat: inferDateFormatFromDayToken(day),
        month,
        year,
        separator: seqSep,
        ...mixed,
      };
    }
  }

  // 2. Legacy dot-prefixed month segment without day (e.g. 033/PK/HGA.PMPI/.11/2026)
  const legacyDotMonthRegex = new RegExp(
    `^(.+)([/.-])(\\.(?:${monthPattern}))$`,
    'i',
  );
  const legacyDotMonthMatch = middle.match(legacyDotMonthRegex);
  if (legacyDotMonthMatch) {
    const code = legacyDotMonthMatch[1].trim();
    const codeSep = legacyDotMonthMatch[2] as LetterNumberSeparator;
    const month = legacyDotMonthMatch[3].trim();
    if (code) {
      const mixed = pickMixedSeparatorOverrides({
        separator: seqSep,
        seqSeparator: seqSep,
        codeSeparator: codeSep,
        monthSeparator: monthSep,
      });
      return {
        seq: rawSeq,
        code,
        includeDate: false,
        month,
        year,
        separator: seqSep,
        ...mixed,
      };
    }
  }

  // 3. 4-part format allowing independent separators (/ . -) at every position
  const fourPartRegex = new RegExp(
    `^(.+)([/.-])(${monthPattern})$`,
    'i',
  );
  const fourPartMatch = middle.match(fourPartRegex);
  if (fourPartMatch) {
    const code = fourPartMatch[1].trim();
    const codeSep = fourPartMatch[2] as LetterNumberSeparator;
    const month = fourPartMatch[3].trim();
    if (code) {
      const mixed = pickMixedSeparatorOverrides({
        separator: seqSep,
        seqSeparator: seqSep,
        codeSeparator: codeSep,
        monthSeparator: monthSep,
      });
      return {
        seq: rawSeq,
        code,
        includeDate: false,
        month,
        year,
        separator: seqSep,
        ...mixed,
      };
    }
  }

  return null;
}

export function extractLetterNumberMetadata(
  letterNumber: string,
  options?: { letterDate?: string; fallbackYear?: number },
): ExtractedLetterNumberMetadata {
  const cleaned = letterNumber.trim();
  const parsedOfficial = parseOfficialLetterNumber(cleaned);
  const dateYear = options?.letterDate ? parseDateOnly(options.letterDate)?.year : undefined;
  const fallbackYear = options?.fallbackYear ?? dateYear ?? new Date().getFullYear();

  if (parsedOfficial) {
    const seqDigits = parsedOfficial.seq.match(/\d+/)?.[0];
    const sequenceNumber =
      seqDigits !== undefined && /^\d+$/.test(parsedOfficial.seq)
        ? Number.parseInt(parsedOfficial.seq, 10)
        : seqDigits !== undefined
          ? Number.parseInt(seqDigits, 10)
          : undefined;
    const parsedYear = resolveLetterNumberFullYear(parsedOfficial.year) ?? fallbackYear;
    const seps = resolveLetterNumberSeparators(parsedOfficial);
    const monthToken =
      parsedOfficial.includeDate && parsedOfficial.day
        ? `${parsedOfficial.day}${seps.date}${parsedOfficial.month}`
        : parsedOfficial.month;

    return {
      sequenceNumber:
        sequenceNumber !== undefined && Number.isFinite(sequenceNumber)
          ? sequenceNumber
          : undefined,
      letterCode: parsedOfficial.code || undefined,
      monthToken: monthToken || undefined,
      year: parsedYear >= 1990 && parsedYear <= 2100 ? parsedYear : fallbackYear,
    };
  }

  const slashSegments = cleaned.split('/').map((part) => part.trim()).filter(Boolean);
  const segments =
    slashSegments.length >= 2
      ? slashSegments
      : cleaned.split(/[-.]/).map((part) => part.trim()).filter(Boolean);
  let sequenceNumber: number | undefined;
  let letterCode: string | undefined;
  let year = fallbackYear;

  const leadingSeqMatch = (segments[0] ?? cleaned).match(/^(?:no\.?\s*:?\s*)?(\d{1,6})\b/i);
  if (leadingSeqMatch) {
    const parsedSeq = Number.parseInt(leadingSeqMatch[1], 10);
    if (Number.isFinite(parsedSeq)) {
      sequenceNumber = parsedSeq;
    }
  }

  const yearMatch = cleaned.match(/\b(19\d{2}|20\d{2}|2100)\b/);
  if (yearMatch) {
    const parsedYear = Number.parseInt(yearMatch[1], 10);
    if (parsedYear >= 1990 && parsedYear <= 2100) {
      year = parsedYear;
    }
  }

  if (segments.length >= 3) {
    const tailYear = /^\d{4}$/.test(segments[segments.length - 1]);
    const codeSlice = tailYear ? segments.slice(1, -1) : segments.slice(1);
    const joinedCode = codeSlice.join('/').trim();
    letterCode = joinedCode || undefined;
  } else if (segments.length === 2 && !/^\d{4}$/.test(segments[1])) {
    letterCode = segments[1] || undefined;
  }

  return {
    sequenceNumber,
    letterCode,
    year,
  };
}

export function getStoredOfficialLetterNumber(doc: SubmissionRequest): string | undefined {
  if (doc.category === 'surat-pkwt') {
    const num = doc.details.contractNumber?.trim();
    return num || undefined;
  }
  if ('letterNumber' in doc.details) {
    const num = (doc.details as { letterNumber?: string }).letterNumber?.trim();
    return num || undefined;
  }
  return undefined;
}

export interface ComputeAutoLetterNumberParams {
  category: SubmissionCategory;
  bookId?: LetterBookId;
  dateIso?: string;
  fallbackDateIso?: string;
  existingDocuments?: readonly SubmissionRequest[];
  registerEntries?: readonly LetterNumberRegisterEntry[];
  excludeDocumentId?: string;
  formatSettings?: LetterNumberFormatSettings;
}

export function computeAutoLetterNumberParts({
  category,
  bookId,
  dateIso,
  fallbackDateIso,
  existingDocuments = [],
  registerEntries = [],
  excludeDocumentId,
  formatSettings,
}: ComputeAutoLetterNumberParams): OfficialLetterNumberParts {
  const activeBook = bookId ?? findLetterBookFromCategory(category);
  const effectiveSettings = formatSettings ?? getLetterNumberFormatSettingsSnapshot();
  const bookOverride = activeBook ? effectiveSettings.books?.[activeBook] : undefined;
  const effectiveFormat = activeBook
    ? resolveEffectiveBookFormat(activeBook, effectiveSettings)
    : undefined;

  const {
    day,
    includeDate,
    dateFormat,
    month,
    year,
    fullYear,
    separator,
    seqSeparator,
    codeSeparator,
    dateSeparator,
    monthSeparator,
  } = activeBook
    ? formatBookMonthAndYear(activeBook, dateIso, fallbackDateIso, effectiveSettings)
    : formatLetterMonthAndYear(category, dateIso, fallbackDateIso, effectiveSettings);

  const shouldResetYearly = effectiveFormat?.resetYearly ?? true;
  const seqPadding = effectiveFormat?.seqPadding ?? 3;

  const matchesDocBook = (doc: SubmissionRequest): boolean => {
    if (activeBook) {
      return findLetterBookFromCategory(doc.category) === activeBook;
    }
    return doc.category === category;
  };

  const matchesEntryBook = (entry: LetterNumberRegisterEntry): boolean => {
    if (activeBook) {
      return resolveRegisterEntryBook(entry) === activeBook;
    }
    return entry.category === category;
  };

  const candidates = existingDocuments
    .filter((doc) => matchesDocBook(doc) && (!excludeDocumentId || doc.id !== excludeDocumentId))
    .sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
    );

  let latestCode = '';
  let maxSeq = 0;

  for (const doc of candidates) {
    const parsed = parseOfficialLetterNumber(getStoredOfficialLetterNumber(doc));
    if (!parsed) continue;

    if (!latestCode && parsed.code) {
      latestCode = parsed.code;
    }

    const docFullYear = resolveLetterNumberFullYear(parsed.year);
    if ((!shouldResetYearly || docFullYear === fullYear) && /^\d+$/.test(parsed.seq)) {
      const numericSeq = Number.parseInt(parsed.seq, 10);
      if (Number.isFinite(numericSeq) && numericSeq > maxSeq) {
        maxSeq = numericSeq;
      }
    }
  }

  const matchingRegisterEntries = registerEntries
    .filter((entry) => matchesEntryBook(entry))
    .sort((a, b) => {
      const seqDiff = (b.sequenceNumber ?? 0) - (a.sequenceNumber ?? 0);
      if (seqDiff !== 0) return seqDiff;
      return (b.letterDate || b.updatedAt || b.createdAt).localeCompare(
        a.letterDate || a.updatedAt || a.createdAt,
      );
    });

  for (const entry of matchingRegisterEntries) {
    const parsed = parseOfficialLetterNumber(entry.letterNumber);
    const entryFullYear = resolveLetterNumberFullYear(parsed?.year ?? entry.year);
    const entryCode = parsed?.code || entry.letterCode || '';
    const entrySeq =
      parsed && /^\d+$/.test(parsed.seq)
        ? Number.parseInt(parsed.seq, 10)
        : entry.sequenceNumber;

    // Only reuse full official codes or entries whose code matches a valid official pattern
    if (!latestCode && (!shouldResetYearly || entryFullYear === fullYear) && entryCode && parsed) {
      latestCode = entryCode;
    }

    if (
      (!shouldResetYearly || entryFullYear === fullYear) &&
      entrySeq !== undefined &&
      Number.isFinite(entrySeq)
    ) {
      if (entrySeq > maxSeq) {
        maxSeq = entrySeq;
      }
    }
  }

  const nextSequence = maxSeq + 1;
  const resolvedCode = bookOverride
    ? bookOverride.code.trim() ||
      (activeBook
        ? getDefaultLetterCodeForBook(activeBook, effectiveSettings)
        : getDefaultLetterCode(category, effectiveSettings))
    : latestCode ||
      (activeBook
        ? getDefaultLetterCodeForBook(activeBook, effectiveSettings)
        : getDefaultLetterCode(category, effectiveSettings));

  const mixedSeps = pickMixedSeparatorOverrides({
    separator,
    seqSeparator,
    codeSeparator,
    dateSeparator: includeDate ? dateSeparator : undefined,
    monthSeparator,
  });

  return {
    seq: String(nextSequence).padStart(seqPadding, '0'),
    code: resolvedCode,
    day,
    includeDate,
    dateFormat,
    month,
    year,
    separator,
    ...mixedSeps,
  };
}

export function formatOfficialLetterNumber(parts: OfficialLetterNumberParts): string {
  const seps = resolveLetterNumberSeparators(parts);
  const seq = parts.seq.trim();
  const code = parts.code.trim();
  const day = parts.day?.trim() ?? '';
  const month = parts.month.trim();
  const year = parts.year.trim();
  const shouldIncludeDay = Boolean(day) && (parts.includeDate ?? true);

  if (shouldIncludeDay) {
    return `${seq}${seps.seq}${code}${seps.code}${day}${seps.date}${month}${seps.month}${year}`;
  }
  return `${seq}${seps.seq}${code}${seps.code}${month}${seps.month}${year}`;
}

export interface SegmentedLetterNumberInput {
  seq?: string;
  code?: string;
  day?: string;
  includeDate?: boolean | null;
  dateFormat?: LetterDateFormat;
  month?: string;
  year?: string;
  separator?: LetterNumberSeparator;
  seqSeparator?: LetterNumberSeparator;
  codeSeparator?: LetterNumberSeparator;
  dateSeparator?: LetterNumberSeparator;
  monthSeparator?: LetterNumberSeparator;
}

export function resolveSegmentedLetterNumber(
  parts: SegmentedLetterNumberInput,
  autoParts: OfficialLetterNumberParts,
): {
  hasCustomInput: boolean;
  effectiveIncludeDate: boolean;
  effectiveDateFormat: LetterDateFormat;
  effectiveDayPlaceholder: string;
  effectiveSeparator: LetterNumberSeparator;
  resolvedSeparators: ResolvedLetterNumberSeparators;
  effectiveParts: OfficialLetterNumberParts;
  previewNumber: string;
  submittedValue: string;
} {
  const seq = parts.seq?.trim() ?? '';
  const code = parts.code?.trim() ?? '';
  const day = parts.day?.trim() ?? '';
  const month = parts.month?.trim() ?? '';
  const year = parts.year?.trim() ?? '';

  const autoIncludeDate = Boolean(autoParts.includeDate);
  const effectiveIncludeDate =
    parts.includeDate === true
      ? true
      : parts.includeDate === false
        ? false
        : day
          ? true
          : autoIncludeDate;
  const autoDateFormat: LetterDateFormat =
    autoParts.dateFormat ?? inferDateFormatFromDayToken(autoParts.day);
  const effectiveDateFormat: LetterDateFormat = parts.dateFormat ?? autoDateFormat;
  const autoDayNum = parseDaySegmentNumber(autoParts.day);
  const formattedAutoDay =
    autoDayNum !== null
      ? formatDaySegment(autoDayNum, effectiveDateFormat)
      : (autoParts.day?.trim() ?? '');

  const autoSeps = resolveLetterNumberSeparators(autoParts);
  const baseOverrideSep = parts.separator ?? autoParts.separator ?? '/';
  const resolvedSeparators: ResolvedLetterNumberSeparators = {
    seq: parts.seqSeparator ?? (parts.separator ? baseOverrideSep : autoSeps.seq),
    code: parts.codeSeparator ?? (parts.separator ? baseOverrideSep : autoSeps.code),
    date: parts.dateSeparator ?? (parts.separator ? baseOverrideSep : autoSeps.date),
    month: parts.monthSeparator ?? (parts.separator ? baseOverrideSep : autoSeps.month),
  };
  const effectiveSeparator: LetterNumberSeparator = resolvedSeparators.seq;
  const mixedSeps = pickMixedSeparatorOverrides({
    separator: effectiveSeparator,
    seqSeparator: resolvedSeparators.seq,
    codeSeparator: resolvedSeparators.code,
    dateSeparator: effectiveIncludeDate ? resolvedSeparators.date : undefined,
    monthSeparator: resolvedSeparators.month,
  });

  const hasSeparatorOverride =
    resolvedSeparators.seq !== autoSeps.seq ||
    resolvedSeparators.code !== autoSeps.code ||
    (effectiveIncludeDate && resolvedSeparators.date !== autoSeps.date) ||
    resolvedSeparators.month !== autoSeps.month;

  const hasCustomInput = Boolean(
    seq ||
      code ||
      (effectiveIncludeDate && (day || effectiveDateFormat !== autoDateFormat)) ||
      month ||
      year ||
      effectiveIncludeDate !== autoIncludeDate ||
      hasSeparatorOverride,
  );

  const effectiveDay = effectiveIncludeDate ? day || formattedAutoDay : '';

  const effectiveParts: OfficialLetterNumberParts = {
    seq: seq || autoParts.seq,
    code: code || autoParts.code,
    ...(effectiveIncludeDate && effectiveDay ? { day: effectiveDay } : {}),
    includeDate: effectiveIncludeDate,
    dateFormat: effectiveDateFormat,
    month: month || autoParts.month,
    year: year || autoParts.year,
    separator: effectiveSeparator,
    ...mixedSeps,
  };
  const previewNumber = formatOfficialLetterNumber(effectiveParts);

  return {
    hasCustomInput,
    effectiveIncludeDate,
    effectiveDateFormat,
    effectiveDayPlaceholder: formattedAutoDay || formatDaySegment(1, effectiveDateFormat),
    effectiveSeparator,
    resolvedSeparators,
    effectiveParts,
    previewNumber,
    submittedValue: hasCustomInput ? previewNumber : '',
  };
}

/**
 * Standarisasi tampilan nomor register dokumen/surat HRGA agar tidak diawali
 * teks "NO.", "NO:", atau "Nomor:" ketika dicetak langsung di bawah judul dokumen.
 */
export function stripLetterNumberDisplayPrefix(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^(?:nomor|no)(?=\s*[:.]|\s+\S)\s*[:.]?\s*(?:[:.]\s*)?/i, '')
    .trim();
}

export interface LetterCodeParts {
  docCode: string;
  companySeparator: LetterNumberSeparator;
  companyCode: string;
}

/**
 * Splits a combined official letter code (e.g. "PKWT-PMPI", "PK/HGA.PMPI") into
 * document code, separator, and company code while preserving internal slashes like "PK/HGA".
 */
export function splitLetterCodeParts(
  rawCode?: string | null,
  fallbackSeparator: LetterNumberSeparator = '-',
): LetterCodeParts {
  const trimmed = (rawCode ?? '').trim();
  if (!trimmed) {
    return {
      docCode: '',
      companySeparator: fallbackSeparator,
      companyCode: '',
    };
  }
  const match = trimmed.match(/^(.*?)([./-])([^./-]+)$/);
  if (!match || !match[1].trim() || !match[3].trim()) {
    return {
      docCode: trimmed,
      companySeparator: fallbackSeparator,
      companyCode: '',
    };
  }
  return {
    docCode: match[1].trim(),
    companySeparator: match[2] as LetterNumberSeparator,
    companyCode: match[3].trim(),
  };
}

export function joinLetterCodeParts(parts: LetterCodeParts): string {
  const docCode = parts.docCode.trim();
  const companyCode = parts.companyCode.trim();
  if (docCode && companyCode) {
    return `${docCode}${parts.companySeparator}${companyCode}`;
  }
  return docCode || companyCode;
}


