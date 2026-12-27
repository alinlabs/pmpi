import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import type { StorageLike } from '../../lib/storage';
import {
  computeAutoLetterNumberParts,
  formatOfficialLetterNumber,
  parseOfficialLetterNumber,
} from './hrga-letter-number';
import {
  buildLetterBookFormatPattern,
  countCustomizedBookFormats,
  getDefaultLetterNumberFormatSettings,
  LETTER_NUMBER_FORMATS_STORAGE_KEY,
  loadLetterNumberFormatSettings,
  resetAllLetterNumberFormatSettings,
  resetBookFormatSetting,
  resolveEffectiveBookFormat,
  updateAllBookFormatSettings,
  updateBookFormatSettings,
} from './letter-number-format-settings';
import { buildNextLetterNumberSummaries } from './letter-number-register-service';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('loadLetterNumberFormatSettings safely falls back to defaults and migrates legacy dd.mm / dateSeparator entries', () => {
  const storage = createMemoryStorage();
  const initial = loadLetterNumberFormatSettings(storage);
  assert.equal(countCustomizedBookFormats(initial), 0);
  assert.deepEqual(resolveEffectiveBookFormat('pkwt', initial), {
    code: 'PKWT-PMPI',
    includeDate: false,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'roman',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  });
  assert.deepEqual(resolveEffectiveBookFormat('perjanjian-kerja', initial), {
    code: 'PK/HGA.PMPI',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 3,
    resetYearly: true,
  });

  // Legacy stored format with monthFormat: 'dd.mm' & obsolete minStartSequence migrates cleanly
  storage.setItem(
    LETTER_NUMBER_FORMATS_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      updatedAt: '2026-12-10T00:00:00.000Z',
      books: {
        pkwt: {
          code: 'PKWT-LEG',
          monthFormat: 'dd.mm',
          seqPadding: 4,
          minStartSequence: 10,
          resetYearly: true,
        },
      },
    }),
  );
  const migrated = loadLetterNumberFormatSettings(storage);
  assert.deepEqual(resolveEffectiveBookFormat('pkwt', migrated), {
    code: 'PKWT-LEG',
    includeDate: true,
    dateFormat: 'dd',
    separator: '/',
    monthFormat: 'mm',
    yearFormat: 'YYYY',
    seqPadding: 4,
    resetYearly: true,
  });

  storage.setItem(LETTER_NUMBER_FORMATS_STORAGE_KEY, '{invalid-json');
  const malformed = loadLetterNumberFormatSettings(storage);
  assert.equal(countCustomizedBookFormats(malformed), 0);
});

test('updateBookFormatSettings, updateAllBookFormatSettings, and reset helpers persist dateFormat, separator & yearFormat overrides cleanly', () => {
  const storage = createMemoryStorage();
  const fixedNow = () => new Date('2026-12-13T04:00:00.000Z');

  const updated = updateBookFormatSettings(
    'pkwt',
    {
      code: 'PKWT-OPS',
      includeDate: true,
      dateFormat: 'roman',
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
      seqPadding: 4,
      resetYearly: false,
    },
    { storage, now: fixedNow },
  );

  assert.equal(countCustomizedBookFormats(updated), 1);
  assert.deepEqual(resolveEffectiveBookFormat('pkwt', updated), {
    code: 'PKWT-OPS',
    includeDate: true,
    dateFormat: 'roman',
    separator: '-',
    monthFormat: 'mm',
    yearFormat: 'YY',
    seqPadding: 4,
    resetYearly: false,
  });

  const reloaded = loadLetterNumberFormatSettings(storage);
  assert.equal(reloaded.books.pkwt?.code, 'PKWT-OPS');
  assert.equal(reloaded.books.pkwt?.includeDate, true);
  assert.equal(reloaded.books.pkwt?.dateFormat, 'roman');
  assert.equal(reloaded.books.pkwt?.separator, '-');
  assert.equal(reloaded.books.pkwt?.monthFormat, 'mm');
  assert.equal(reloaded.books.pkwt?.yearFormat, 'YY');
  assert.equal(reloaded.books.pkwt?.seqPadding, 4);
  assert.equal(reloaded.books.pkwt?.resetYearly, false);

  const afterSingleReset = resetBookFormatSetting('pkwt', { storage, now: fixedNow });
  assert.equal(countCustomizedBookFormats(afterSingleReset), 0);

  const defaults = getDefaultLetterNumberFormatSettings();
  const allUpdated = updateAllBookFormatSettings(
    {
      pkwt: { ...resolveEffectiveBookFormat('pkwt', defaults), code: 'PKWT-NEW' },
      'perjanjian-kerja': resolveEffectiveBookFormat('perjanjian-kerja', defaults),
      paklaring: resolveEffectiveBookFormat('paklaring', defaults),
      sk: { ...resolveEffectiveBookFormat('sk', defaults), separator: '.', yearFormat: 'YY' },
      sp: resolveEffectiveBookFormat('sp', defaults),
      st: resolveEffectiveBookFormat('st', defaults),
      umum: resolveEffectiveBookFormat('umum', defaults),
    },
    { storage, now: fixedNow },
  );
  assert.equal(countCustomizedBookFormats(allUpdated), 2);

  const resetAll = resetAllLetterNumberFormatSettings({ storage, now: fixedNow });
  assert.equal(countCustomizedBookFormats(resetAll), 0);
});

test('computeAutoLetterNumberParts and buildNextLetterNumberSummaries respect unified separator (- / .), yearFormat (YY / YYYY), and yearly reset parity', () => {
  const storage = createMemoryStorage();
  const settings = updateBookFormatSettings(
    'pkwt',
    {
      code: 'PKWT-CABANG',
      includeDate: false,
      dateFormat: 'dd',
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
      seqPadding: 4,
      resetYearly: false,
    },
    { storage },
  );

  const registerEntries: LetterNumberRegisterEntry[] = [
    {
      id: 'reg-2025-150',
      schemaVersion: 1,
      letterBook: 'pkwt',
      category: 'surat-pkwt',
      letterNumber: '150/PKWT-PMPI/XII/2025',
      sequenceNumber: 150,
      letterCode: 'PKWT-PMPI',
      monthToken: 'XII',
      year: 2025,
      createdAt: '2025-12-20T00:00:00.000Z',
      updatedAt: '2025-12-20T00:00:00.000Z',
    },
  ];

  const autoParts = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2026-09-14',
    registerEntries,
    formatSettings: settings,
  });

  assert.deepEqual(autoParts, {
    seq: '0151',
    code: 'PKWT-CABANG',
    day: '14',
    includeDate: false,
    dateFormat: 'dd',
    month: '09',
    year: '26',
    separator: '-',
  });
  assert.equal(formatOfficialLetterNumber(autoParts), '0151-PKWT-CABANG-09-26');
  assert.deepEqual(parseOfficialLetterNumber('0151-PKWT-CABANG-09-26'), {
    seq: '0151',
    code: 'PKWT-CABANG',
    includeDate: false,
    month: '09',
    year: '26',
    separator: '-',
  });

  // Check dot separator + includeDate + Roman day & Roman month + 2-digit year
  const dotRomanSettings = updateBookFormatSettings(
    'umum',
    {
      code: 'IN/HGA.JKT',
      includeDate: true,
      dateFormat: 'roman',
      separator: '.',
      monthFormat: 'roman',
      yearFormat: 'YY',
      seqPadding: 2,
      resetYearly: true,
    },
    { storage },
  );
  // Check normal single-digit day format ('d') on SK book
  const skNormalDaySettings = updateBookFormatSettings(
    'sk',
    {
      code: 'SK/HGA.PMPI',
      includeDate: true,
      dateFormat: 'd',
      separator: '/',
      monthFormat: 'mm',
      yearFormat: 'YYYY',
      seqPadding: 3,
      resetYearly: true,
    },
    { storage },
  );
  const summaries = buildNextLetterNumberSummaries({
    existingDocuments: [],
    registerEntries: [
      ...registerEntries,
      {
        id: 'reg-umum-2026',
        schemaVersion: 1,
        letterBook: 'umum',
        category: 'surat-umum',
        letterNumber: '030/IN/HGA.JKT/10/IX/2026',
        sequenceNumber: 30,
        letterCode: 'IN/HGA.JKT',
        monthToken: '10/IX',
        year: 2026,
        createdAt: '2026-09-10T00:00:00.000Z',
        updatedAt: '2026-09-10T00:00:00.000Z',
      },
    ],
    referenceDateIso: '2026-09-04',
    formatSettings: skNormalDaySettings,
  });

  const pkwtSummary = summaries.find((s) => s.bookId === 'pkwt');
  const umumSummary = summaries.find((s) => s.bookId === 'umum');
  const skSummary = summaries.find((s) => s.bookId === 'sk');
  assert.equal(pkwtSummary?.nextAutoNumber, '0151-PKWT-CABANG-09-26');
  assert.equal(pkwtSummary?.isCustomized, true);
  // Day 4 in Roman is IV
  assert.equal(umumSummary?.nextAutoNumber, '31.IN/HGA.JKT.IV.IX.26');
  assert.equal(umumSummary?.dateFormat, 'roman');
  assert.equal(umumSummary?.highestSequence, 30);
  assert.equal(umumSummary?.defaultCode, 'IN/HGA.JKT');
  // Day 4 in Normal ('d') is '4' without leading zero
  assert.equal(skSummary?.nextAutoNumber, '001/SK/HGA.PMPI/4/09/2026');
  assert.equal(skSummary?.dateFormat, 'd');
  assert.equal(dotRomanSettings.books.umum?.dateFormat, 'roman');
});

test('buildLetterBookFormatPattern renders unified separator (/, ., -), dateFormat (XX / X / ROM), and 4/2 digit year patterns', () => {
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PKWT-PMPI',
      includeDate: false,
      dateFormat: 'roman',
      separator: '/',
      monthFormat: 'roman',
      yearFormat: 'YYYY',
    }),
    'XX/PKWT-PMPI/XX/XXXX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PK/HGA.PMPI',
      includeDate: true,
      dateFormat: 'dd',
      separator: '.',
      monthFormat: 'mm',
      yearFormat: 'YYYY',
    }),
    'XX.PK/HGA.PMPI.XX.XX.XXXX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PK/HGA.PMPI',
      includeDate: true,
      dateFormat: 'd',
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
    }),
    'XX-PK/HGA.PMPI-X-XX-XX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: 'PKWT-PMPI',
      includeDate: true,
      dateFormat: 'roman',
      separator: '/',
      monthFormat: 'roman',
      yearFormat: 'YYYY',
    }),
    'XX/PKWT-PMPI/ROM/XX/XXXX',
  );
  assert.equal(
    buildLetterBookFormatPattern({
      code: '  IN/HGA.PMPI  ',
      includeDate: false,
      separator: '-',
      monthFormat: 'mm',
      yearFormat: 'YY',
    }),
    'XX-IN/HGA.PMPI-XX-XX',
  );
});

test('mixed per-position separators (/ . -) parse, extract metadata, persist, format, and build patterns independently', () => {
  // 1. Slash + dot between day and month + slash before year (common HR format)
  const parsedDotDate = parseOfficialLetterNumber('023/PK/HGA.PMPI/16.11/2026');
  assert.ok(parsedDotDate);
  assert.equal(parsedDotDate.seq, '023');
  assert.equal(parsedDotDate.code, 'PK/HGA.PMPI');
  assert.equal(parsedDotDate.day, '16');
  assert.equal(parsedDotDate.month, '11');
  assert.equal(parsedDotDate.year, '2026');
  assert.equal(parsedDotDate.separator, '/');
  assert.equal(parsedDotDate.dateSeparator, '.');
  assert.equal(formatOfficialLetterNumber(parsedDotDate), '023/PK/HGA.PMPI/16.11/2026');

  // 2. All 4 positions different: hyphen after seq, slash after code, dot after day, hyphen before year
  const parsedAllMixed = parseOfficialLetterNumber('023-PK/HGA.PMPI/16.11-2026');
  assert.ok(parsedAllMixed);
  assert.equal(parsedAllMixed.seq, '023');
  assert.equal(parsedAllMixed.code, 'PK/HGA.PMPI');
  assert.equal(parsedAllMixed.day, '16');
  assert.equal(parsedAllMixed.month, '11');
  assert.equal(parsedAllMixed.year, '2026');
  assert.equal(parsedAllMixed.separator, '-');
  assert.equal(parsedAllMixed.codeSeparator, '/');
  assert.equal(parsedAllMixed.dateSeparator, '.');
  assert.equal(parsedAllMixed.monthSeparator, undefined); // same as seq '-'
  assert.equal(formatOfficialLetterNumber(parsedAllMixed), '023-PK/HGA.PMPI/16.11-2026');

  // 3. No-date mixed format: slash after seq, slash after code, dot before year
  const parsedNoDateMixed = parseOfficialLetterNumber('001/PKWT-PMPI/XII.2026');
  assert.ok(parsedNoDateMixed);
  assert.equal(parsedNoDateMixed.includeDate, false);
  assert.equal(parsedNoDateMixed.seq, '001');
  assert.equal(parsedNoDateMixed.code, 'PKWT-PMPI');
  assert.equal(parsedNoDateMixed.month, 'XII');
  assert.equal(parsedNoDateMixed.year, '2026');
  assert.equal(parsedNoDateMixed.monthSeparator, '.');
  assert.equal(formatOfficialLetterNumber(parsedNoDateMixed), '001/PKWT-PMPI/XII.2026');

  // 4. Hyphen between day & month + dot before year
  const parsedHyphenDot = parseOfficialLetterNumber('012/SP/HRGA.PMPI/05-12.26');
  assert.ok(parsedHyphenDot);
  assert.equal(formatOfficialLetterNumber(parsedHyphenDot), '012/SP/HRGA.PMPI/05-12.26');

  // 5. Persist mixed separators in format settings and compute auto number & pattern
  const storage = createMemoryStorage();
  const settings = updateBookFormatSettings(
    'perjanjian-kerja',
    {
      code: 'PK/HGA.PMPI',
      includeDate: true,
      dateFormat: 'dd',
      separator: '/',
      seqSeparator: '/',
      codeSeparator: '/',
      dateSeparator: '.',
      monthSeparator: '-',
      monthFormat: 'mm',
      yearFormat: 'YYYY',
      seqPadding: 3,
      resetYearly: true,
    },
    { storage },
  );
  const reloaded = loadLetterNumberFormatSettings(storage);
  const eff = resolveEffectiveBookFormat('perjanjian-kerja', reloaded);
  assert.equal(eff.dateSeparator, '.');
  assert.equal(eff.monthSeparator, '-');
  assert.equal(buildLetterBookFormatPattern(eff), 'XX/PK/HGA.PMPI/XX.XX-XXXX');

  const autoParts = computeAutoLetterNumberParts({
    category: 'pb-kompensasi',
    dateIso: '2026-12-24',
    formatSettings: settings,
  });
  assert.equal(formatOfficialLetterNumber(autoParts), '001/PK/HGA.PMPI/24.12-2026');
});

