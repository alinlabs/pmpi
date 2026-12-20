import {
  letterNumberRegisterEntrySchema,
  type LetterBookId,
  type LetterNumberRegisterEntry,
} from '../../data/schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import { isValidDateOnly, parseDateOnly } from '../../lib/date-only';
import { parseCsvDateToIso } from '../employees/csv-employee-parser';
import { toRomanMonthUpper } from './hrga-legal-helpers';
import {
  extractLetterNumberMetadata,
  getDefaultLetterCodeForBook,
} from './hrga-letter-number';

export const CSV_REGISTER_SEED_TIMESTAMP = '2026-12-12T00:00:00.000Z';

function cleanCell(raw?: string): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim();
}

const INDONESIAN_OR_ENGLISH_MONTH_NUM: Record<string, string> = {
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

function parseCsvDateFlexible(raw?: string): string | undefined {
  const cleaned = cleanCell(raw);
  if (!cleaned) return undefined;
  const fromCsv = parseCsvDateToIso(cleaned);
  if (fromCsv && isValidDateOnly(fromCsv)) return fromCsv;
  const dmy = cleaned.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/);
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    return isValidDateOnly(iso) ? iso : undefined;
  }
  const namedMonth = cleaned.match(/^(\d{1,2})[\s-]+([A-Za-z]+)[\s-]+(\d{4})$/);
  if (namedMonth) {
    const month = INDONESIAN_OR_ENGLISH_MONTH_NUM[namedMonth[2].toLowerCase()];
    if (month) {
      const iso = `${namedMonth[3]}-${month}-${namedMonth[1].padStart(2, '0')}`;
      return isValidDateOnly(iso) ? iso : undefined;
    }
  }
  return undefined;
}

function formatDayMonthToken(dateIso: string): string | undefined {
  const parsed = parseDateOnly(dateIso);
  if (!parsed) return undefined;
  return `${String(parsed.day).padStart(2, '0')}.${String(parsed.month).padStart(2, '0')}`;
}

function formatReadableName(raw: string): string {
  const cleaned = cleanCell(raw);
  if (!cleaned) return '';
  if (cleaned === cleaned.toUpperCase() && /[A-Z]/.test(cleaned)) {
    return cleaned
      .split(' ')
      .map((word) => {
        if (word.length <= 2 && /^[A-Z]+$/.test(word)) {
          return word;
        }
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(' ');
  }
  return cleaned;
}

function extractPerjanjianKerjaDetails(
  rawKeterangan: string,
  rawJabatan: string,
): {
  category: SubmissionCategory;
  recipientName?: string;
  notes: string;
} {
  const ket = cleanCell(rawKeterangan);
  const jab = cleanCell(rawJabatan);

  if (!ket && !jab) {
    return {
      category: 'surat-offering',
      notes: 'Slot nomor dicadangkan (belum terisi)',
    };
  }

  let category: SubmissionCategory = 'surat-offering';
  if (/\bNDA\b/i.test(ket)) {
    category = 'perjanjian-kerahasiaan';
  } else if (/\bPB\s*KOMPENSASI\b/i.test(ket)) {
    category = 'pb-kompensasi';
  } else if (/\bPB\s*PHK\b|\bPHK\b/i.test(ket)) {
    category = 'surat-phk';
  }

  let recipientName: string | undefined;
  const stripped = cleanCell(
    ket
      .replace(/^PB\s+KOMPENSASI\s+/i, '')
      .replace(/^PB\s+PHK\s+/i, '')
      .replace(/^OL\s+(?:NSM\s+)?/i, '')
      .replace(/^NDA\s+(?:NSM\s+)?/i, ''),
  );
  if (stripped && stripped.toUpperCase() !== 'RSM') {
    recipientName = formatReadableName(stripped);
  }

  const notes = [ket, jab].filter(Boolean).join(' · ') || 'Perjanjian Kerja';
  return { category, recipientName, notes };
}

function parseDataLines(rawCsv: string): string[][] {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length <= 1) return [];
  return lines.slice(1).map((line) => line.split(';').map((cell) => cleanCell(cell)));
}

export function parseOfficialBookCsvToRegisterEntries(params: {
  bookId: LetterBookId;
  rawCsv: string;
  timestamp?: string;
}): LetterNumberRegisterEntry[] {
  const { bookId, rawCsv, timestamp = CSV_REGISTER_SEED_TIMESTAMP } = params;
  const rows = parseDataLines(rawCsv);
  const defaultCode = getDefaultLetterCodeForBook(bookId);
  const entries: LetterNumberRegisterEntry[] = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const cols = rows[idx];

    if (bookId === 'pkwt') {
      const seqRaw = cols[0] ?? '';
      const seqNum = Number.parseInt(seqRaw, 10);
      if (!Number.isFinite(seqNum)) continue;
      const seq3 = String(seqNum).padStart(3, '0');
      const letterDate = parseCsvDateFlexible(cols[1]);
      const parsedDate = letterDate ? parseDateOnly(letterDate) : null;
      const year = parsedDate?.year ?? 2026;
      const monthToken = parsedDate ? toRomanMonthUpper(parsedDate.month) : undefined;
      const letterNumber = monthToken
        ? `${seq3}/${defaultCode}/${monthToken}/${year}`
        : `${seq3}/${defaultCode}/${year}`;
      const recipientName = cleanCell(cols[2]) || undefined;
      const notes = cleanCell(cols[3]) || 'Kontrak PKWT / PKWTT';

      entries.push(
        letterNumberRegisterEntrySchema.parse({
          id: `seed-${bookId}-${year}-${seq3}`,
          schemaVersion: 1,
          letterBook: bookId,
          category: 'surat-pkwt',
          letterNumber,
          sequenceNumber: seqNum,
          letterCode: defaultCode,
          monthToken,
          year,
          letterDate,
          recipientName,
          notes,
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
      continue;
    }

    if (bookId === 'perjanjian-kerja') {
      const seqRaw = cols[0] ?? '';
      const seqNum = Number.parseInt(seqRaw, 10);
      const letterDate = parseCsvDateFlexible(cols[1]);
      const letterNumber = cleanCell(cols[2]);
      if (!letterNumber) continue;
      const seq3 = String(Number.isFinite(seqNum) ? seqNum : idx + 1).padStart(3, '0');
      const extracted = extractLetterNumberMetadata(letterNumber, {
        letterDate,
        fallbackYear: 2026,
      });
      const details = extractPerjanjianKerjaDetails(cols[3] ?? '', cols[4] ?? '');

      entries.push(
        letterNumberRegisterEntrySchema.parse({
          id: `seed-${bookId}-${extracted.year}-${seq3}`,
          schemaVersion: 1,
          letterBook: bookId,
          category: details.category,
          letterNumber,
          sequenceNumber: Number.isFinite(seqNum) ? seqNum : extracted.sequenceNumber,
          letterCode: extracted.letterCode ?? defaultCode,
          monthToken: extracted.monthToken,
          year: extracted.year,
          letterDate,
          recipientName: details.recipientName,
          notes: details.notes,
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
      continue;
    }

    if (bookId === 'paklaring') {
      const seqRaw = cols[0] ?? '';
      const seqNum = Number.parseInt(seqRaw, 10);
      if (!Number.isFinite(seqNum)) continue;
      const seq3 = String(seqNum).padStart(3, '0');
      const letterDate = parseCsvDateFlexible(cols[1]);
      const parsedDate = letterDate ? parseDateOnly(letterDate) : null;
      const year = parsedDate?.year ?? 2026;
      const monthToken = letterDate ? formatDayMonthToken(letterDate) : undefined;
      const letterNumber = monthToken
        ? `${seq3}/${defaultCode}/${monthToken}/${year}`
        : `${seq3}/${defaultCode}/${year}`;
      const recipientName = cleanCell(cols[2]) || undefined;
      const ket = cleanCell(cols[3]);
      const category: SubmissionCategory = /keterangan kerja/i.test(ket)
        ? 'sk-kerja'
        : 'surat-referensi';
      const notes =
        ket ||
        (recipientName
          ? 'Paklaring / Surat Referensi Kerja'
          : 'Slot nomor dicadangkan (belum terisi)');

      entries.push(
        letterNumberRegisterEntrySchema.parse({
          id: `seed-${bookId}-${year}-${seq3}`,
          schemaVersion: 1,
          letterBook: bookId,
          category,
          letterNumber,
          sequenceNumber: seqNum,
          letterCode: defaultCode,
          monthToken,
          year,
          letterDate,
          recipientName,
          notes,
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
      continue;
    }

    if (bookId === 'sk') {
      const letterDate = parseCsvDateFlexible(cols[0]);
      const letterNumber = cleanCell(cols[1]);
      if (!letterNumber) continue;
      const ket = cleanCell(cols[2]);
      const jab = cleanCell(cols[3]);
      const extracted = extractLetterNumberMetadata(letterNumber, {
        letterDate,
        fallbackYear: 2026,
      });
      const seqNum = extracted.sequenceNumber ?? idx + 1;
      const seq3 = String(seqNum).padStart(3, '0');
      const strippedName = cleanCell(
        ket.replace(/^SK\s+(?:Kartap|Promosi|Mutasi|Demosi|Pengangkatan)?\s*/i, ''),
      );

      entries.push(
        letterNumberRegisterEntrySchema.parse({
          id: `seed-${bookId}-${extracted.year}-${seq3}`,
          schemaVersion: 1,
          letterBook: bookId,
          category: 'mutasi-demosi',
          letterNumber,
          sequenceNumber: seqNum,
          letterCode: extracted.letterCode ?? defaultCode,
          monthToken: extracted.monthToken,
          year: extracted.year,
          letterDate,
          recipientName: strippedName || undefined,
          notes: [ket, jab].filter(Boolean).join(' · ') || 'Surat Keputusan HRGA',
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
      continue;
    }

    if (bookId === 'sp') {
      const seqRaw = cols[0] ?? '';
      const seqNum = Number.parseInt(seqRaw, 10);
      if (!Number.isFinite(seqNum)) continue;
      const seq3 = String(seqNum).padStart(3, '0');
      const letterDate = parseCsvDateFlexible(cols[1]);
      const parsedDate = letterDate ? parseDateOnly(letterDate) : null;
      const year = parsedDate?.year ?? 2026;
      const monthToken = letterDate ? formatDayMonthToken(letterDate) : undefined;
      const letterNumber = monthToken
        ? `${seq3}/${defaultCode}/${monthToken}/${year}`
        : `${seq3}/${defaultCode}/${year}`;
      const recipientName = cleanCell(cols[2]) || undefined;
      const jab = cleanCell(cols[3]);
      const spLevel = cleanCell(cols[4]);
      const ket = cleanCell(cols[5]);
      const notes =
        [spLevel, jab, ket].filter(Boolean).join(' · ') ||
        'Slot nomor dicadangkan (belum terisi)';

      entries.push(
        letterNumberRegisterEntrySchema.parse({
          id: `seed-${bookId}-${year}-${seq3}`,
          schemaVersion: 1,
          letterBook: bookId,
          category: 'surat-peringatan',
          letterNumber,
          sequenceNumber: seqNum,
          letterCode: defaultCode,
          monthToken,
          year,
          letterDate,
          recipientName,
          notes,
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
      continue;
    }

    if (bookId === 'st') {
      const seqRaw = cols[0] ?? '';
      const seqNum = Number.parseInt(seqRaw, 10);
      if (!Number.isFinite(seqNum)) continue;
      const seq3 = String(seqNum).padStart(3, '0');
      const letterDate = parseCsvDateFlexible(cols[1]);
      const parsedDate = letterDate ? parseDateOnly(letterDate) : null;
      const year = parsedDate?.year ?? 2026;
      const monthToken = letterDate ? formatDayMonthToken(letterDate) : undefined;
      const letterNumber = monthToken
        ? `${seq3}/${defaultCode}/${monthToken}/${year}`
        : `${seq3}/${defaultCode}/${year}`;
      const recipientName = cleanCell(cols[2]) || undefined;
      const notes = cleanCell(cols[3]) || 'Surat Teguran';

      entries.push(
        letterNumberRegisterEntrySchema.parse({
          id: `seed-${bookId}-${year}-${seq3}`,
          schemaVersion: 1,
          letterBook: bookId,
          category: 'surat-teguran',
          letterNumber,
          sequenceNumber: seqNum,
          letterCode: defaultCode,
          monthToken,
          year,
          letterDate,
          recipientName,
          notes,
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
      continue;
    }

    if (bookId === 'umum') {
      const letterDate = parseCsvDateFlexible(cols[0]);
      const letterNumber = cleanCell(cols[1]);
      if (!letterNumber) continue;
      const ket = cleanCell(cols[2]);
      const jab = cleanCell(cols[3]);
      const extracted = extractLetterNumberMetadata(letterNumber, {
        letterDate,
        fallbackYear: 2026,
      });
      const seqNum = extracted.sequenceNumber ?? idx + 1;
      const seq3 = String(seqNum).padStart(3, '0');

      entries.push(
        letterNumberRegisterEntrySchema.parse({
          id: `seed-${bookId}-${extracted.year}-${seq3}`,
          schemaVersion: 1,
          letterBook: bookId,
          category: 'surat-umum',
          letterNumber,
          sequenceNumber: seqNum,
          letterCode: extracted.letterCode ?? defaultCode,
          monthToken: extracted.monthToken,
          year: extracted.year,
          letterDate,
          notes: [ket, jab].filter(Boolean).join(' · ') || 'Surat Umum / Memo Internal',
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
    }
  }

  return entries;
}
